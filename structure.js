import { splitWeb } from './fracture.js'
import * as T from 'three'
import { melt, section, loadSection, efficiency, needsRepair } from './metallurgy.js'

const displays = new WeakMap()
export function sections(bot) {
  return displays.get(bot)?.links || []
}

// Rebind when a robot fabricates a new frame. Never write into prefab buffers.
export function cleanReplica(source, map) {
  for (const l of sections(source)) {
    if (l.seam) map.get(l.seam)?.removeFromParent()
    for (const { mesh, original } of l.meshes) {
      const twin = map.get(mesh)
      if (twin) twin.geometry = original
    }
  }
}
function assemble(bot) {
  const links = []
  function add(key, node, width, depth, lever, side = 0) {
    if (!node) return
    const p = (bot.metal[key] ??= section(width / 1000, depth / 1000))
    links.push({ key, node, p, lever, side, meshes: [], bend: 0 })
  }
  add('body', bot.body, 40, 16, 0.14)
  add('head', bot.head, 15, 10, 0.065)
  for (const l of bot.limbs) {
    const i = l.i
    if (!bot.motor) {
      add('thigh' + i, l.thigh, 22, 12, 0.093, i)
      add('shin' + i, l.shin, 21, 12, 0.08, i)
      add('foot' + i, l.foot, 19, 12, 0.069, i)
    }
    add('arm' + i, l.arm, 18, 10, 0.19, i)
    add('fore' + i, l.fore, 16, i === 1 ? 10 : 9, 0.14, i)
    add('hand' + i, l.hand, 14, 8, 0.078, i)
    add('digits' + i, l.hand.getObjectByName('digits'), 10, 6, 0.035, i)
  }
  bot.helpers?.forEach((a, i) => {
    add('armh' + i, a.upper, 16, 10, 0.16, a.s)
    add('foreh' + i, a.lower, 14, 9, 0.11, a.s)
    add('handh' + i, a.wrist, 12, 8, 0.062, a.s)
    a.jaws.forEach((j, k) => add('jawh' + i + (k ? 1 : -1), j, 10, 6, 0.033, a.s))
  })
  if (bot.motor) {
    add('deck', bot.motor.jack, 34, 14, 0.105)
    add('post', bot.motor.post, 28, 14, 0.084)
    let n = 0
    for (const set of bot.motor.sets)
      for (const w of set.wheels) add('wheel' + n++, w.disk, 15, 10, 0.07, set.s)
  }
  bot.plates?.forEach((o, i) => add('plate' + i, o, 14, 8, 0.085, i === 1 ? -1 : i === 2 ? 1 : 0))
  for (const o of bot.boltOns || []) {
    if (!o.visible || !o.name) continue
    const side = bot.limbs.find((a) => [a.arm, a.fore, a.shin].includes(o.parent))?.i || 0
    add(o.name + (side < 0 ? ' L' : side ? ' R' : ''), o, 13, 8, 0.083, side)
  }
  const result = {
    count: bot.boltOns?.length,
    links,
    key: bot.frameKey,
    metal: bot.metal,
    revision: bot.plateRevision,
  }
  displays.set(bot, result)
  return result
}
function reset(link) {
  for (const { mesh, original, geometry } of link.meshes) {
    mesh.geometry = original
    geometry.dispose()
  }
  link.meshes = []
  link.bend = 0
  if (link.seam) {
    link.seam.removeFromParent()
    link.seam.geometry.dispose()
    link.seam.material.dispose()
    link.seam = null
  }
}
function bind(l, bot) {
  const { node } = l
  const bounds = new T.Box3()
  node.updateWorldMatrix(true, true)
  const inverse = node.matrixWorld.clone().invert()
  function visit(mesh) {
    if (
      !mesh.visible ||
      bot.boltOns?.some((o) => o.name && o === mesh) ||
      mesh === bot.head ||
      mesh.name === 'digits' ||
      bot.plates?.includes(mesh)
    )
      return
    if (
      mesh.isMesh &&
      !mesh.isInstancedMesh &&
      !mesh.material.transparent &&
      mesh.geometry.attributes.position
    ) {
      const matrix = inverse.clone().multiply(mesh.matrixWorld)
      const original = mesh.geometry
      if (!original.boundingBox) original.computeBoundingBox()
      bounds.union(original.boundingBox.clone().applyMatrix4(matrix))
      const geometry = original.clone()
      mesh.geometry = geometry
      l.meshes.push({ mesh, original, geometry, matrix, inv: matrix.clone().invert() })
    }
    for (const c of mesh.children) visit(c)
  }
  for (const c of node.children) visit(c)
  l.bounds = bounds
}
const subdivisions = 6
const point = new T.Vector3()
function shape(l, bot) {
  const { p } = l
  const damaged = needsRepair(p)
  if ((l.seam && !damaged) || (l.split && !p.broken)) {
    reset(l)
    l.split = false
  }
  const elastic = p.broken ? 0 : T.MathUtils.clamp(((p.stress / 200000) * 0.35) / p.depth, -0.04, 0.04)
  const bend = (p.broken ? (Math.sign(p.set) || 1) * 0.24 : p.set * 0.15) + elastic
  if (!damaged && Math.abs(elastic) < (bot.inspectMetal ? 0.001 : bot.playerMetal ? 0.017 : 0.04)) {
    if (l.meshes.length || l.seam) reset(l)
    return
  }
  if (!l.meshes.length) bind(l, bot)
  if (!l.meshes.length) return
  if (Math.abs(l.bend - bend) > (damaged ? 0.003 : 0.006) || p.broken !== l.split) {
    const h = Math.max(0.001, l.bounds.max.y - l.bounds.min.y)
    for (const { geometry, original, matrix, inv } of l.meshes) {
      const dst = geometry.attributes.position,
        src = original.attributes.position
      for (let i = 0; i < dst.count; i++) {
        point.fromBufferAttribute(src, i).applyMatrix4(matrix)
        const t = (point.y - l.bounds.min.y) / h
        // Both joint pivots stay fixed. A failed web folds along the crack.
        point.z += h * bend * (p.broken ? Math.min(t, 1 - t) : 2 * t * (1 - t))
        point.applyMatrix4(inv)
        dst.setXYZ(i, point.x, point.y, point.z)
      }
      if (p.broken) splitWeb(geometry, matrix, inv, l.bounds.min.y + h * 0.5, h)
      dst.needsUpdate = true
      geometry.computeBoundingSphere()
    }
    l.bend = bend
    l.split = p.broken
  }
  if (
    damaged &&
    (!l.seam ||
      l.split !== l.wasBroken ||
      Math.abs(l.length - p.crack) > 0.035 ||
      Math.abs(l.seamBend - bend) > 0.025)
  )
    makeSeam(l)
  if (l.seam) {
    l.seam.material.depthTest = !bot.inspectMetal
    l.seam.renderOrder = bot.inspectMetal ? 100 : 0
    const color = l.seam.geometry.attributes.color
    for (let i = 0; i < 9; i++) {
      const filled = p.bead[i]
      const heat = p.heat?.[i] || 0
      // The molten pool spreads and sags under gravity. Solid filler crowns
      // the seam, while excess heat leaves a recess instead of a full bead.
      if (p.heat) {
        const liquid = melt(heat)
        const burn = Math.max(0, (p.hottest[i] - 2490) / 1210)
        const dst = l.seam.geometry.attributes.position
        const localDown = new T.Vector3(0, -1, 0).applyQuaternion(
          l.node.getWorldQuaternion(new T.Quaternion()).invert(),
        )
        for (let j = 0; j < subdivisions * 6; j++) {
          const index = i * subdivisions * 6 + j
          const edge = j % 6 === 0 || j % 6 === 1 || j % 6 === 3 ? -1 : 1
          point.fromBufferAttribute(l.cold, index)
          const u = (Math.floor(j / 6) + (j % 6 === 1 || j % 6 === 3 || j % 6 === 4 ? 1 : 0)) / subdivisions
          const crest = 0.55 + 0.45 * Math.sin(Math.PI * u)
          point.y += edge * (0.0018 * filled + 0.004 * liquid) * crest
          point.addScaledVector(localDown, 0.003 * liquid * crest)
          point.addScaledVector(l.out, (0.003 * filled - 0.005 * burn) * crest)
          dst.setXYZ(index, point.x, point.y, point.z)
        }
        dst.needsUpdate = true
      }
      const c = new T.Color(
        heat > 2490
          ? 0xff33bb
          : heat > 1829
            ? 0xffffff
            : heat > 1480
              ? 0xffed60
              : heat > 680
                ? 0xfc4711
                : filled >= 1
                  ? 0xb7d8df
                  : filled
                    ? 0xffdc77
                    : bot.inspectMetal
                      ? 0xff632d
                      : 0x240e08,
      )
      for (let j = 0; j < 6 * subdivisions; j++) {
        const intensity = 0.68 + 0.32 * Math.sin(((j / 6) | 0) * 1.8) ** 2
        color.setXYZ(i * 6 * subdivisions + j, intensity * c.r, intensity * c.g, intensity * c.b)
      }
    }
    color.needsUpdate = true
  }
}
function makeSeam(l) {
  const { node, bounds, p } = l
  node.updateWorldMatrix(true, true)
  const center = bounds.getCenter(new T.Vector3()),
    size = bounds.getSize(new T.Vector3())
  const axis = l.side ? 'x' : 'z',
    across = l.side ? 'z' : 'x'
  const out = new T.Vector3()
  out[axis] = l.side || -1
  const ray = new T.Raycaster()
  const points = []
  const width = size[across] * (0.36 + 0.5 * p.crack)
  for (let i = 0; i <= 9 * subdivisions; i++) {
    const start = center.clone().addScaledVector(out, size[axis] + 0.05)
    start[across] += width * (i / (9 * subdivisions) - 0.5)
    const offset = size.y * (0.009 * Math.sin(i * 0.45) + 0.006 * Math.sin(i * 8.4))
    start.y += p.broken ? size.y * 0.016 : offset
    ray.set(node.localToWorld(start.clone()), out.clone().transformDirection(node.matrixWorld).negate())
    const hit = ray.intersectObjects(
      l.meshes.map((m) => m.mesh),
      false,
    )[0]
    if (hit) start.copy(node.worldToLocal(hit.point)).addScaledVector(out, 0.005)
    else start[axis] = center[axis] + out[axis] * size[axis] * 0.49
    if (p.broken) start.y = center.y + offset * 0.52
    points.push(start)
  }
  if (!l.seam) {
    const geometry = new T.BufferGeometry()
    for (const a of ['color', 'position'])
      geometry.setAttribute(a, new T.BufferAttribute(new Float32Array(54 * subdivisions * 3), 3))
    l.seam = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, toneMapped: false }),
    )
    l.seam.userData.fracture = true
    node.add(l.seam)
  }
  const dst = l.seam.geometry.attributes.position
  const radius = Math.min(0.019, size.y * (0.006 + 0.006 * p.crack))
  l.targets = []
  for (let i = 0; i < 9 * subdivisions; i++) {
    if (i % subdivisions === 3) l.targets.push(points[i])
    for (const [j, k] of [0, 1, 2, 1, 3, 2].entries()) {
      const a = points[i + (k % 2)]
      dst.setXYZ(i * 6 + j, a.x, a.y + (k < 2 ? -radius : radius), a.z)
    }
  }
  dst.needsUpdate = true
  l.cold = dst.clone()
  l.seam.geometry.computeBoundingSphere()
  l.wasBroken = p.broken
  l.length = p.crack
  l.seamBend = l.bend
  l.out = out
}

export function stressRobot(bot, walk, grip, shock = 0) {
  if (!bot.body?.isObject3D) return
  bot.metal ??= {}
  let state = displays.get(bot)
  if (
    !state ||
    state.count !== bot.boltOns?.length ||
    state.key !== bot.frameKey ||
    state.metal !== bot.metal ||
    state.revision !== bot.plateRevision
  ) {
    state?.links.forEach(reset)
    state = assemble(bot)
  }
  const mass = bot.mass || 64
  const payload = bot.crate ? (bot.crate.half >= 0.22 ? 16 : Math.max(4, bot.crate.top * 24)) : 0
  const weight = (mass + payload) * 9.81
  const accel = Math.min(24, bot.step?.physics?.accel.length() || 0)
  const collision = shock / 0.038
  const impact = bot.contactLoads || {}
  for (const l of state.links) {
    const { key, p, side } = l
    let force = 0,
      lever = l.lever
    const hit = impact[key] || 0
    if (key === 'body') force = weight * 0.3 + mass * accel * 0.46 + collision + payload * 22
    else if (key === 'head') force = 4 * (9.81 + accel) + collision * 0.06
    else if (key === 'post' || key === 'deck') force = weight
    else if (key.startsWith('wheel')) force = weight / bot.motor.sets.reduce((n, s) => n + s.wheels.length, 0)
    else if (/^(thigh|shin|foot)/.test(key)) {
      const leg = bot.limbs.find((a) => a.i === side)
      force = bot.fall ? 0 : (leg.normal ?? weight * 0.5) + mass * accel * 0.12
    } else if (key.startsWith('plate') || key.startsWith('Battery'))
      force = 8 + accel * 0.8 + collision * 0.11 + (impact.body || 0) * 0.15
    else {
      const hand = bot.limbs.find((a) => a.i === side)?.hand
      const reach = Math.abs(hand?.position.z || 0)
      force =
        0.5 * (bot.lineForce || 0) +
        payload * (9.81 + accel) * 0.5 +
        grip * 22 +
        walk * 17 +
        10 +
        collision * 0.035
      if (key.startsWith('arm')) lever += reach * 0.44
      if (key.startsWith('digits') || key.startsWith('jaw')) force *= 0.55
    }
    force += hit
    if (!bot.missing?.has(key)) loadSection(p, force, force * lever)
    shape(l, bot)
  }
  bot.contactLoads = null
  bot.structuralPace = efficiency(state.links.map((l) => l.p))
}
