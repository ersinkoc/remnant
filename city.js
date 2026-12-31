import { cleanReplica } from './structure.js'
import { bodiesNear, tangle, updateTrip } from './snag.js'
import { guideTow } from './recovery-physics.js'
import { fieldLine, tree, sledModel, slide, dailyHaul, makeTargets } from './world-line.js'
import { ropeWork } from './rope-work.js'
import { playerRescue } from './player-rescue.js'
import { rescueView } from './rescue-view.js'
import { rescueState } from './rescue.js'
import { weatherView } from './weather-view.js'
import { streamlines } from './streamlines.js'
import { FlowScene } from './wash.js'
import { track } from './dynamics.js'
import { admit, location, advanceTraffic } from './traffic.js'
import { attachMobility, canal, pilot, telemetry, clearance, rotorClearance } from './mobility.js'
import { expedition } from './field-view.js'
import { fitPrototype } from './evolved-part.js'
import { production, slots } from './industry.js'
import { linkKey, shipment } from './trade.js'
import * as T from 'three'
import {
  V,
  mat,
  black,
  iron,
  copper,
  steel,
  rust,
  white,
  blue,
  yellow,
  amber,
  cyan,
  pi,
  group,
  add,
  label,
  glow,
} from './parts.js'
import { groundDrive } from './locomotion.js'
import { pivot, pose, robot, outfit, fitHardware } from './robot.js'
import { biomes, noise, structures, tileKey } from './frontier.js'

const Y = V(0, 1, 0)
const plot = 9
// A growing street grid. The first four plots surround the founding crossroads.
function parcel(i, seed) {
  const size = Math.floor(Math.sqrt(i / 4)) + 1
  const j = i - 4 * (size - 1) ** 2,
    quadrant = (j + seed) % 4
  let x = (Math.floor(j / 4) < size ? size : 2 * size - 1 - Math.floor(j / 4)) - 0.5
  let z = (Math.floor(j / 4) < size ? Math.floor(j / 4) + 1 : size) - 0.5
  for (let k = 0; k < quadrant; k++) [x, z] = [-z, x]
  return [x * plot, z * plot]
}
const dims = (city) => Math.max(2, Math.ceil(Math.sqrt((city.buildings.length + 1) / 4)))
function duplicate(source, scene, id, accent) {
  const root = source.root.clone(),
    map = new Map()
  function pair(a, b) {
    map.set(a, b)
    a.children.forEach((v, j) => pair(v, b.children[j]))
  }
  pair(source.root, root)
  cleanReplica(source, map)
  scene.add(root)
  const limbs = source.limbs.map((l) =>
    Object.fromEntries(
      Object.entries(l).map(([k, v]) => [
        k,
        k === 'i' ? v : k === 'fingers' ? v.map((o) => map.get(o)) : map.get(v),
      ]),
    ),
  )
  const serial = root.getObjectByName('serial')
  const decal = label(serial.parent, String(id), 0, 0.015, 0.048, 0.29, 0.12)
  serial.removeFromParent()
  root.traverse((o) => {
    if (o.material === yellow || o.material === white) o.material = accent
  })
  return { root, serial: decal, body: map.get(source.body), head: map.get(source.head), limbs }
}
export function cityView(home, world, fx, embedded = false) {
  const scene = embedded ? group(home) : new T.Scene(),
    camera = new T.PerspectiveCamera(48, 1, 0.04, 380)
  let sun, conditions, weatherLayer
  if (!embedded) {
    sun = add(scene, new T.DirectionalLight(0xffe0b0, 4.7), 25, 42, -19)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -48, right: 48, bottom: -48, top: 48, near: 0.1, far: 132 })
    sun.shadow.normalBias = 0.012
    sun.shadow.bias = -0.00015
    add(scene, new T.HemisphereLight(0xd0edf7, 0xb49675, 1.31))
  }
  const groundBox = new T.BoxGeometry(),
    round = new T.CylinderGeometry(1, 1, 1, 16),
    rock = new T.DodecahedronGeometry(1)
  const metal = mat(0x56737a, 0.58, 0.47),
    glass = mat(0x163948, 0.68, 0.21),
    road = mat(0x363e41, 0.25, 0.68),
    glint = mat(0xe4eeed, 0.88, 0.25)
  const setup = group(scene),
    model = robot(setup)
  setup.visible = false
  const visitor = robot(scene)
  const casualty = playerRescue(world, visitor)
  const cord = embedded ? null : ropeWork(scene, visitor)
  let holding = null
  function releaseLine() {
    if (holding) guideTow(holding.m, null)
    holding = null
  }
  const rope = embedded ? null : fieldLine(scene, visitor)
  if (rope) rope.useCord(cord.cord)
  const pallet = { p: V(1.95, 0, 0), v: V(), mass: 23 }
  const cargoSled = sledModel(scene)
  let sledBox
  const depots = new Map()
  function freightTick(dt, keys, line, owner, position) {
    if (line.active) {
      const targets = makeTargets(obstacles, staff, position)
      targets.push({
        id: 'sled',
        name: 'Salvage sled',
        p: pallet.p.clone().add(V(0, 0.35, 0)),
        box: sledBox,
        pull: (force, h) => pallet.v.addScaledVector(force, h / pallet.mass),
      })
      line.tick(dt, keys, targets, obstacles)
    }
    slide(
      pallet,
      V(),
      dt,
      (p) =>
        Math.abs(p.x) < span - 0.6 &&
        Math.abs(p.z) < span - 0.6 &&
        !obstacles.some(
          (o) =>
            !o.sled &&
            (o.bottom ?? 0) < 0.55 &&
            Math.abs(p.x - o.x) < o.w + 0.44 &&
            Math.abs(p.z - o.z) < (o.d ?? o.w) + 0.44,
        ) &&
        (p.distanceTo(position) > 0.96 || p.distanceTo(position) > cargoSled.position.distanceTo(position)) &&
        !staff.some((u) => u.bot.root.visible && p.distanceTo(u.bot.root.position) < 0.92),
    )
    cargoSled.position.copy(pallet.p)
    sledBox.x = pallet.p.x
    sledBox.z = pallet.p.z
  }
  const walker = { bot: visitor, id: 7, mass: 64 }
  let team,
    tether = false
  const network = world.evolution.field
  let response,
    assisting = false
  let overlay = 0,
    paths = null,
    flow,
    rider
  let canals = false,
    airLanes = false,
    visitorKit = ''
  let exits = [],
    city,
    base,
    current = -1,
    staff = [],
    obstacles = [],
    dynamic = [],
    temps = [],
    tint,
    soil,
    survey,
    span = 22
  const focus = V(),
    dummy = new T.Object3D()
  let yaw = 0.65,
    tilt = 0.64,
    radius = 52,
    walking = false,
    phase = 0,
    speed = 0,
    targetId = 0
  function clear() {
    if (!base) return
    flow?.dispose()
    base.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      if (o.userData.placard) {
        o.geometry.dispose()
        o.material.map.dispose()
        o.material.dispose()
      }
      if (o.isSprite) o.material.dispose()
    })
    for (const material of temps) material.dispose()
    base.removeFromParent()
    temps = []
    dynamic = []
    obstacles = []
  }
  function build(c) {
    clear()
    base = group(scene)
    flow = new FlowScene(base, obstacles)
    const [, sand, stone, accent] = biomes[c.type]
    const sky = new T.Color(sand).lerp(new T.Color(0xe8eddf), 0.67)
    scene.background = sky
    scene.fog = new T.FogExp2(sky, 0.0105)
    tint = mat(accent, 0.31, 0.52)
    soil = mat(sand, 0.08, 0.92)
    const cliff = mat(stone, 0.16, 0.82),
      ore = mat(0x98633e, 0.49, 0.59)
    temps.push(tint, soil, cliff, ore)
    const batches = new Map()
    function instance(g, m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
      const key = g.id + ',' + m.id
      if (!batches.has(key)) batches.set(key, { g, m, transforms: [] })
      dummy.position.set(x, y, z)
      dummy.scale.set(w, h, d)
      dummy.rotation.set(rx, ry, rz, 'YXZ')
      dummy.updateMatrix()
      batches.get(key).transforms.push(dummy.matrix.clone())
    }
    function block(...v) {
      instance(groundBox, ...v)
    }
    function pipe(m, x, y, z, r, h, rx = 0, rz = 0) {
      instance(round, m, x, y, z, r, h, r, rx, 0, rz)
    }
    function prop(g, m, parent, x, y, z, w, h, d) {
      const mesh = add(parent, new T.Mesh(g, m), x, y, z)
      mesh.scale.set(w, h, d)
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    }
    function mark(text, x, y, z, w, h) {
      const tag = label(base, text, x, y, z, w, h, '#fae1a4')
      tag.userData.placard = true
    }
    canals = network.catalog.swim.length > 0
    airLanes = network.catalog.flight.length > 0
    const n = dims(c)
    span = plot * n + 3
    survey = !embedded && c.field ? expedition(base, c, soil, span, flow) : null
    if (survey) temps.push(survey)
    function terrainSlab(left, right, extent) {
      function slab(a, b, c, d) {
        block(soil, (a + b) / 2, -0.339, (c + d) / 2, b - a, 0.59, d - c)
      }
      if (!canals) return slab(left, right, -extent, extent)
      slab(left, right, -extent, -6.56)
      slab(left, right, -2.44, extent)
      let start = left
      for (let j = 0; j <= n; j++) {
        const x = plot * j
        slab(start, x - 1.64, -6.56, -2.44)
        block(iron, x, -1.34, -4.5, 3.28, 0.2, 4.12)
        for (const side of [-1, 1]) block(iron, x + side * 1.67, -0.62, -4.5, 0.08, 1.3, 4.12)
        start = x + 1.64
      }
      slab(start, right, -6.56, -2.44)
    }
    if (survey && c.field.site.depth) {
      const x = span + 8,
        w = c.field.site.width
      terrainSlab(-180, x, 180)
      block(soil, (x + w + 180) / 2, -0.339, 0, 180 - x - w, 0.59, 360)
      block(soil, x + w / 2, -0.339, -87.5, w, 0.59, 185)
      block(soil, x + w / 2, -0.339, 118.5, w, 0.59, 123)
      block(soil, x + w / 2, -0.339 - c.field.site.depth, 31, w, 0.59, 52)
    } else if (embedded) terrainSlab(-span, span, span)
    else terrainSlab(-180, 180)
    if (survey && c.field.site.depth) {
      block(road, span + 3.99, 0.001, 9, 7.99, 0.06, 3.54)
      for (const side of [-1, 1]) block(yellow, span + 4, 0.042, 9 + side * 1.6, 8, 0.014, 0.11)
      for (const x of [span + 0.7, span + 3.3]) pipe(steel, x, 0.97, 7.43, 0.045, 2)
      mark('RIVER  /  EAST', span + 2, 1.95, 7.43, 3.05, 0.46)
    }
    for (let i = 0; i < (embedded ? 0 : 960); i++) {
      let angle = noise(i, 0, c.seed) * 2 * pi,
        d = span + 2 + noise(i, 5, c.seed) ** 2 * 118
      if (Math.min(Math.abs(Math.cos(angle) * d), Math.abs(Math.sin(angle) * d)) < 10) continue
      if (
        survey &&
        Math.cos(angle) * d > span - 6 &&
        Math.cos(angle) * d < span + 44 &&
        Math.sin(angle) * d < 64
      )
        continue
      const w = 1.5 + noise(i, 12, c.seed) * 7
      if (d - w < span + 1) continue
      const h = Math.min((d - span) * 0.37, 30) * (0.12 + noise(i, 4, c.seed) ** 3)
      instance(
        rock,
        i % 7 ? cliff : soil,
        Math.cos(angle) * d,
        -0.06,
        Math.sin(angle) * d,
        w,
        h,
        w * 0.66,
        0.14,
        angle,
        0.17,
      )
    }
    for (let i = -n; i <= n; i++) {
      const x = plot * i
      for (const axis of [0, 1]) {
        const lane = (m, offset, y, pos, w, h, d) => {
          if (axis) return block(m, pos, y, x + offset, d, h, w)
          if (canals && i >= 0 && Math.abs(offset) < 1.64 && Math.abs(pos + 4.5) < 2.06 + d / 2) {
            if (d < 3) return
            for (const [a, b] of [
              [-span, -6.56],
              [-2.44, span],
            ])
              block(m, x + offset, y, (a + b) / 2, w, h, b - a)
            return
          }
          block(m, x + offset, y, pos, w, h, d)
        }
        // Keep intersections flush. Curbs and markings end at each junction.
        if (!axis) lane(road, 0, 0.002, 0, 3.54, 0.065, 2 * span)
        for (let j = -n - 1; j <= n; j++) {
          const start = Math.max(-span, j * plot + 1.77),
            end = Math.min(span, (j + 1) * plot - 1.77)
          const length = end - start,
            mid = (start + end) / 2
          if (axis) lane(road, 0, 0.002, mid, 3.54, 0.065, length)
          const inlet = !axis && i >= 0 && j === -1 && canals
          for (const side of [-1, 1]) {
            lane(iron, side * 1.72, 0.059, mid, 0.15, 0.106, length)
            if (!inlet) lane(tint, side * 1.48, 0.041, mid, 0.058, 0.015, length)
          }
          if (!inlet && length > 3)
            for (const side of [-1, 1]) lane(white, 0, 0.043, mid + side * 1.35, 0.073, 0.018, 1.21)
        }
      }
    }
    if (canals) {
      for (let i = 0; i <= n; i++) {
        const x = i * 9
        const canalPool = flow.water(x, -4.5, 3.3, 4.14)
        const side = i % 2 ? -1 : 1
        const piling = { x: x + 1.41 * side, z: -4.8, radius: 0.29, w: 0.29, h: 0.29, bottom: -1.22 }
        canalPool.rocks = [piling]
        obstacles.push(piling)
        pipe(iron, piling.x, -0.49, piling.z, 0.29, 1.46)
        pipe(yellow, piling.x, 0.25, piling.z, 0.3, 0.08)
        for (const s of [-1, 1]) {
          block(steel, x + 1.69 * s, 0.11, -4.5, 0.09, 0.16, 4.04)
          for (const z of [-6.4, -2.6]) block(cyan, x + 1.69 * s, 0.2, z, 0.085, 0.025, 0.22)
        }
        for (const z of [-6.65, -2.35]) {
          block(yellow, x, 0.045, z, 3.24, 0.018, 0.12)
          for (let j = -4; j <= 4; j++) block(black, x + j * 0.36, 0.057, z, 0.13, 0.01, 0.11)
        }
      }
    }
    if (airLanes)
      for (let i = 1; i <= n; i++) {
        const x = -9 * i
        // Guard the opening of a service hatch with two warning rails.
        block(black, x, 0.046, 4.5, 1.2, 0.03, 1.24)
        for (let j = -3; j <= 3; j++) block(steel, x + j * 0.165, 0.07, 4.5, 0.084, 0.025, 1.01)
        for (const z of [4, 5]) {
          for (const side of [-1, 1]) {
            block(iron, x + side * 0.52, 0.55, z, 0.093, 1.06, 0.105)
            pipe(amber, x + side * 0.52, 1.15, z, 0.067, 0.135)
          }
          block(yellow, x, 0.94, z, 1.16, 0.19, 0.075)
          for (let j = -2; j <= 2; j++) block(black, x + j * 0.21, 0.94, z, 0.086, 0.2, 0.08, 0, 0, -0.4)
        }
        obstacles.push({ x, z: 4.5, w: 0.63, h: 1.24 })
      }
    exits = []
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      obstacles.push({
        x: dx * (span - 1),
        z: dz * (span - 1),
        w: dx ? 0.18 : 2.26,
        d: dz ? 0.18 : 2.26,
        bottom: 3.34,
        h: 4.45,
      })
      for (const s of [-1, 1])
        obstacles.push({
          x: dx * (span - 1) + s * dz * 1.94,
          z: dz * (span - 1) + s * dx * 1.94,
          w: 0.14,
          h: 4.37,
        })
      const gate = group(base, dx * (span - 1), 0, dz * (span - 1))
      gate.rotation.y = Math.atan2(-dx, -dz)
      for (const side of [-1, 1]) {
        prop(groundBox, iron, gate, side * 1.94, 1.98, 0, 0.187, 4, 0.196)
        prop(groundBox, tint, gate, side * 1.94, 0.76, 0, 0.231, 1.51, 0.231)
      }
      prop(groundBox, black, gate, 0, 3.8, 0, 4.16, 0.71, 0.192)
      const bar = prop(groundBox, cyan, gate, 0, 3.406, 0.09, 3.57, 0.045, 0.043)
      const trail = prop(groundBox, soil, gate, 0, -0.005, -32, 3.54, 0.06, 62)
      const track = group(gate)
      prop(groundBox, iron, track, 3.14, 0.055, -32, 2.52, 0.146, 62)
      for (const s of [-1, 1]) prop(groundBox, steel, track, 3.14 + s * 0.8, 0.177, -32, 0.086, 0.137, 62)
      const ties = new T.InstancedMesh(groundBox, rust, 90)
      for (let j = 0; j < 90; j++) {
        dummy.position.set(3.14, 0.14, -1.34 - j * 0.68)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(2.21, 0.085, 0.16)
        dummy.updateMatrix()
        ties.setMatrixAt(j, dummy.matrix)
      }
      track.add(ties)
      const beacon = prop(round, amber, gate, 1.94, 4.27, 0, 0.114, 0.261, 0.114)
      exits.push({ trail, track, beacon, dx, dz, gate, bar, key: tileKey(c.x + dx, c.z + dz), caption: null })
    }
    function building(type, i) {
      const [x, z] = parcel(i, c.seed),
        r = noise(i, 2, c.seed),
        paint = [blue, white, metal, tint][(i + c.seed) % 4]
      const b = (m, dx, y, dz, ...v) => block(m, x + dx, y, z + dz, ...v)
      const tube = (m, dx, y, dz, ...v) => pipe(m, x + dx, y, z + dz, ...v)
      const h = type === 11 ? 14 + 12 * r : type === 7 ? 8 + 9 * r : type === 4 ? 6 + 7 * r : 3.2 + r * 2.7
      // Only a roof can carry a landed robot. Reserve turbine sweep
      // and the full height of chimneys independently of the podium.
      const gantry = type === 3 || type === 5
      const top =
        type === 1
          ? 2.96
          : type === 0
            ? 7.44
            : type === 2
              ? h + 3.9
              : type === 8 || type === 4
                ? h + 0.83
                : gantry
                  ? h + 4.6
                  : h + 2.81
      obstacles.push({ x, z, w: 2.81, h: top })
      b(iron, 0, 0.21, 0, 5.46, 0.42, 5.46)
      b(steel, 0, 0.46, 0, 5.19, 0.1, 5.2)
      for (const s of [-1, 1]) {
        b(tint, 0, 0.38, s * 2.745, 4.89, 0.072, 0.064)
        for (const k of [-1, 1]) {
          // Reinforced outer corner guards also act as cable fairleads.
          b(iron, 2.715 * s, 0.89, k * 2.715, 0.19, 0.97, 0.19)
          b(yellow, 2.715 * s, 1.28, k * 2.715, 0.196, 0.1, 0.196)
          tube(iron, 2.4 * s, 0.847, k * 2.4, 0.109, 0.68)
          tube(amber, 2.4 * s, 1.2, k * 2.4, 0.091, 0.102)
        }
      }
      if (type === 1) {
        for (let j = -1; j <= 1; j++) {
          tube(iron, j * 1.64, 1.54, 0, 0.14, 2.19)
          for (let q = -3; q <= 3; q++) {
            b(steel, j * 1.67, 2.4, q * 0.676, 1.64, 0.12, 0.65, 0, 0, 0.51)
            b(glass, j * 1.67 - 0.039, 2.48, q * 0.676, 1.54, 0.046, 0.591, 0, 0, 0.51)
            b(cyan, j * 1.67 - 0.74, 2.09, q * 0.676, 0.026, 0.067, 0.6)
          }
        }
      } else if (type === 9 || type === 6) {
        const high = type === 9 ? 12 + r * 6 : 16 + 12 * r
        obstacles.push({ x, z, w: 1.48, h: high + 1.1 })
        if (type === 9) obstacles.push({ x, z: z + 1, w: 3.26, d: 0.31, bottom: high - 3.3, h: high + 3.3 })
        tube(paint, 0, high * 0.5, 0, 0.42, high)
        for (let j = 1; j < high; j += 1.3) tube(j % 2 > 1 ? tint : iron, 0, j, 0, 0.472, 0.19)
        tube(iron, 0, high, 0, 0.68, 1.68, pi / 2)
        if (type === 9) {
          const rotor = group(base, x, high, z + 1)
          for (let j = 0; j < 3; j++) {
            const blade = group(rotor)
            blade.rotation.z = (2 * pi * j) / 3
            prop(groundBox, white, blade, 0, 1.52, 0, 0.4, 3.04, 0.163).rotation.y = 0.38
            prop(groundBox, tint, blade, 0, 3.01, 0, 0.4, 0.4, 0.163).rotation.y = 0.38
          }
          prop(round, metal, rotor, 0, 0, 0.16, 0.53, 0.48, 0.53).rotation.x = pi / 2
          dynamic.push(
            (t) => (rotor.rotation.z = c.weather.damage && c.weather.target === i ? 0 : t * (0.64 + r)),
          )
        } else {
          for (let j = 1; j <= 4; j++) {
            tube(iron, 0, (high * j) / 5, 0, 1.42, 0.34)
            tube(cyan, 0, (high * j) / 5 + 0.243, 0, 1.18, 0.15)
          }
          tube(amber, 0, high + 0.87, 0, 0.16, 0.24)
          glow(base, x, high + 1, z, 3.4, 0xff8822, 0.94)
        }
      } else if (type === 2 || type === 8 || type === 4) {
        for (const s of [-1, 1]) {
          tube(paint, 1.14 * s, h / 2 + 0.5, 0, 1.063, h)
          for (let j = 1; j < h + 0.5; j += 0.667) tube(iron, 1.14 * s, j, 0, 1.1, 0.08)
          tube(type === 2 ? amber : cyan, 1.14 * s, h + 0.35, 0, 1.124, 0.142)
          tube(iron, 1.14 * s, h + 0.64, 0, 1.13, 0.37)
          tube(copper, s * 0.85, h * 0.5 + 0.35, 1.23, 0.14, h + 0.12)
          tube(copper, s * 0.85, h + 0.32, 0.53, 0.137, 1.68, pi / 2)
          if (type === 2) {
            tube(rust, s * 1.14, h + 2.01, 0, 0.42, 3.34)
            tube(black, s * 1.14, h + 3.74, 0, 0.56, 0.31)
            tube(amber, s * 1.14, h + 3.51, 0, 0.49, 0.156)
          }
        }
        b(black, 0, 1.52, 1.86, 3.62, 2, 1.09)
        for (let j = 0; j < 6; j++) b(steel, 0, 0.81 + j * 0.275, 2.45, 3.35, 0.094, 0.084)
      } else if (type === 0) {
        for (let s of [-1, 1]) for (let q of [-1, 1]) b(tint, s * 1.69, 3.66, q * 1.71, 0.31, 6.51, 0.31)
        for (let j = 0; j < 6; j++) b(iron, 0, 1.26 + j, 0, 3.91, 0.158, 3.91)
        b(yellow, 0, 7.12, 0, 4.41, 0.63, 4.33)
        const press = prop(round, steel, base, x, 2.96, z, 1.11, 4.61, 1.11)
        dynamic.push(
          (t) =>
            (press.position.y =
              c.weather.damage && c.weather.target === i ? 3.5 : 3.63 + 0.8 * Math.cos(t * 2.3)),
        )
        for (let j = 0; j < 18; j++)
          instance(
            rock,
            ore,
            x + Math.cos(j * 2.4) * 1.76,
            0.95,
            z + Math.sin(j * 2.4) * 1.76,
            0.49,
            0.46,
            0.54,
            0.2,
            j,
            0.43,
          )
      } else {
        b(paint, 0, h * 0.5 + 0.54, 0, 4.57, h, 4.51)
        for (const s of [-1, 1]) {
          b(iron, 2.27 * s, h * 0.5, 0, 0.257, h, 4.73)
          for (let k of [-1, 1]) b(iron, s * 2.18, h * 0.5 + 0.3, k * 2.27, 0.291, h, 0.38)
          for (let j = 2.63; j < h + 0.3; j += 1.37) {
            b(black, 0, j, 2.29 * s, 4.29, 0.82, 0.16)
            b(glass, 2.43 * s, j, 0, 0.12, 0.85, 4.5)
            for (let k = -3; k <= 3; k++) {
              const m = noise(i + j, k, c.seed) > 0.57 ? (k % 3 ? amber : cyan) : glass
              b(m, k * 0.548, j, 2.38 * s, 0.48, 0.53, 0.054)
              b(m, 2.51 * s, j, k * 0.56, 0.04, 0.5, 0.443)
            }
            b(steel, 0, j + 0.52, 0, 5.25, 0.114, 5.02)
          }
          b(black, 0, 1.45, s * 2.34, 2.52, 1.99, 0.23)
          b(amber, 0, 2.4, s * 2.464, 2.23, 0.09, 0.04)
          for (let j = 0; j < 7; j++) b(metal, 0, 0.66 + j * 0.233, 2.47 * s, 2.22, 0.128, 0.045)
        }
        b(iron, 0, h + 0.5, 0, 5.11, 0.332, 4.89)
        b(tint, 0, h + 0.735, 0, 4.95, 0.162, 4.76)
        b(blue, 0.69, h + 1.23, gantry ? -1.27 : -0.24, 2.26, 0.91, 2.92)
        for (let j = 0; j < 5; j++)
          b(iron, 0.74, h + 0.937 + j * 0.143, gantry ? -0.18 : 1.26, 1.81, 0.069, 0.061)
        tube(steel, -1.47, h + 1.61, 0.71, 0.076, 2.13)
        tube(amber, -1.47, h + 2.71, 0.71, 0.129, 0.19)
        b(black, 0, h - 0.19, 2.461, 4.2, 0.73, 0.11)
        mark(structures[type].toUpperCase(), x, h - 0.19, z + 2.522, 3.67, 0.63)
        if (type === 3 || type === 5) {
          b(yellow, 0, h + 3.95, 1.45, 5.2, 0.49, 0.41)
          for (let s of [-1, 1]) b(iron, s * 2.35, h + 2.36, 1.45, 0.29, 3.09, 0.27)
          const carriage = group(base, x, h + 4.08, z + 1.45)
          prop(groundBox, black, carriage, 0, 0, 0, 0.82, 0.77, 0.71)
          prop(round, steel, carriage, 0, -0.96, 0, 0.026, 1.79, 0.026)
          prop(groundBox, amber, carriage, 0, -1.85, 0, 0.39, 0.29, 0.29)
          if (type === 3) {
            const payload = group(carriage, 0, -2.14, 0)
            const casing = prop(groundBox, blue, payload, 0, 0, 0, 1.08, 0.38, 0.54)
            for (const dir of [-1, 1]) prop(groundBox, iron, payload, dir * 0.31, 0, 0, 0.063, 0.425, 0.61)
            const chassis = group(carriage, 0, -1.98, 0)
            prop(groundBox, steel, chassis, 0, 0, 0, 1.08, 0.18, 0.61)
            const belts = [],
              wheels = [],
              booms = []
            for (const side of [-1, 1]) {
              belts.push(prop(groundBox, black, chassis, 0, -0.116, side * 0.305, 1.26, 0.23, 0.166))
              for (let j = 0; j < 4; j++) {
                const w = prop(round, black, chassis, 0, -0.123, side * 0.32, 0.147, 0.14, 0.147)
                w.rotation.x = pi / 2
                wheels.push(w)
              }
              for (let j = 0; j < 3; j++)
                booms.push(
                  prop(groundBox, yellow, chassis, side * 0.56, 0.078, (j - 1) * 0.198, 0.348, 0.12, 0.108),
                )
            }
            const fixture = { factory: true, body: group(carriage, 0, -2.14, 0) }
            temps.push({ dispose: () => fitPrototype(fixture, null) })
            let check = -1,
              order
            dynamic.push((t) => {
              if (c.weather.damage && c.weather.target === i) {
                chassis.visible = payload.visible = false
                fitPrototype(fixture, null)
                return
              }
              if (t >= check) {
                const trial = Array.from(world.evolution.trials.values()).find(
                  (p) => p.city === c.id && t >= p.created && t < p.start,
                )
                fitPrototype(fixture, trial)
                order = world.exchange.payroll(c, t).staff.find((p) => p.readyAt > t)
                check = t + 0.25
              }
              if (fixture.blueprint) {
                chassis.visible = payload.visible = false
                carriage.position.x = x + 1.45 * Math.sin(t * 0.63)
                return
              }
              chassis.visible = !!order && t < order.readyAt
              if (chassis.visible) {
                const plan = order.layout
                payload.visible = false
                for (const belt of belts) belt.visible = plan.base === 'tracks'
                wheels.forEach((v, j) => {
                  v.visible = plan.base === 'wheels' && j % 4 < plan.axles
                  v.position.x = 0.94 * ((j % 4) / (plan.axles - 1) - 0.5)
                })
                booms.forEach((v, j) => (v.visible = j % 3 < plan.arms / 2))
                carriage.position.x = x + 1.45 * Math.sin(t * 0.63)
                return
              }
              const branch = slots.findIndex((slot) => production(c.lab, slot, t)?.building)
              payload.visible = branch >= 0
              if (payload.visible) casing.material = [yellow, blue, white][branch]
              carriage.position.x = x + 1.45 * Math.sin(t * 0.63)
            })
          } else dynamic.push((t) => (carriage.position.x = x + 1.45 * Math.sin(t * 0.38)))
        }
      }
    }
    c.buildings.forEach(building)
    if (c.next) {
      const [x, z] = parcel(c.buildings.length, c.seed)
      obstacles.push({ x, z, w: 2.81, h: 6 })
      const frame = group(base, x, 0, z)
      prop(groundBox, iron, frame, 0, 0.15, 0, 5.17, 0.29, 5.15)
      for (let i of [-2, 2])
        for (let j of [-2, 2]) prop(groundBox, yellow, frame, i, 1.83, j, 0.175, 3.58, 0.175)
      const lift = prop(groundBox, tint, frame, 0, 3.4, 0, 4.58, 0.26, 4.58)
      dynamic.push((t) => (lift.position.y = 2 + 1.46 * Math.sin(t * 0.95)))
    }
    for (const { g, m, transforms } of batches.values()) {
      const o = new T.InstancedMesh(g, m, transforms.length)
      transforms.forEach((v, i) => o.setMatrixAt(i, v))
      o.castShadow = o.receiveShadow = true
      base.add(o)
    }
    for (let i = -n; i <= n; i++) {
      flow.scatter(9 * i, 0, 9, 1.65)
      flow.scatter(9 * i, 3, 7, 1.37)
      flow.scatter(9 * i, -7.76, 8, 1.45)
    }
    flow.scatter(0, -1.23, 9, 1.32)
    if (survey) flow.scatter(span + 5, 31, 16, 2.4)
    weatherLayer = weatherView(base, c, span, scene, sun, parcel)
    temps.push(weatherLayer)
    response = rescueView(base, c, false, obstacles)
    team = rescueView(
      base,
      {
        get rescue() {
          const m = world.rescues.player
          return !embedded && m?.city === c.id ? m : null
        },
      },
      true,
      obstacles,
    )
    temps.push(response, team)
    for (const [x, z] of [
      [2.88, -1.23],
      [-5.7, 1.26],
      [1.21, 6.42],
    ])
      obstacles.push(tree(base, x, z))
    sledBox = { x: pallet.p.x, z: pallet.p.z, w: 0.36, d: 0.4, h: 0.5, sled: true }
    obstacles.push(sledBox)
    flow.configure(c.field?.site, span, embedded)
    paths = null
    current = c.buildings.length
  }
  function enter(next) {
    if (next !== city) {
      overlay = 0
      if (city) depots.set(city.id, pallet.p.toArray())
      rope?.toggle(false)
      pallet.p.fromArray(depots.get(next.id) ?? [1.95, 0, 0])
      pallet.v.setScalar(0)
      cargoSled.position.copy(pallet.p)
      city = next
      releaseLine()
      casualty.reset()
      walker.trip = null
      walker.drag = 0
      walker.immune = 0
      current = -1
      focus.set(0, 0, 0)
      walking = false
      targetId = 0
      yaw = 0.69
      tilt = 0.59
      radius = 23 + dims(next) * 10
      visitor.motion = null
      visitor.streetVelocity = null
      visitor.root.position.set(0, 0.039, 0)
      visitor.step = null
      for (const u of staff) {
        for (const set of u.bot.motor?.sets || []) {
          set.belt?.pads.dispose()
          set.belt?.bars.dispose()
        }
        fitPrototype(u.bot, null)
        if (u.bot.frameLabel) {
          u.bot.frameLabel.geometry.dispose()
          u.bot.frameLabel.material.map.dispose()
          u.bot.frameLabel.material.dispose()
        }
        u.trailer?.root.removeFromParent()
        u.bot.root.removeFromParent()
        u.color.dispose()
        u.serial.geometry.dispose()
        u.serial.material.map.dispose()
        u.serial.material.dispose()
      }
      staff = []
    }
  }
  function actors(t, dt) {
    while (staff.length < city.workers.length) {
      const w = city.workers[staff.length],
        color = white.clone()
      color.color.setHex([0xffab5b, 0x71e0d9, 0xc0adff, 0xfb6954][w.id % 4])
      const bot = duplicate(model, scene, w.id, color)
      const cargo = group(bot.root, 0, 1.16, 0.58)
      add(cargo, new T.Mesh(groundBox, yellow)).scale.set(0.54, 0.32, 0.38)
      for (const i of [-1, 1])
        add(cargo, new T.Mesh(groundBox, black), i * 0.151, 0, 0).scale.set(0.049, 0.338, 0.41)
      const trays = [1, 2].map((n) => {
        const tray = add(cargo, new T.Mesh(groundBox, n === 1 ? blue : yellow), 0, 0.11 + n * 0.1, 0)
        tray.scale.set(0.5, 0.1, 0.37)
        return tray
      })
      const platform = group(bot.root, 0, 0, 0.58)
      add(platform, new T.Mesh(groundBox, iron)).scale.set(0.72, 0.084, 0.53)
      add(platform, new T.Mesh(round, steel), 0, -0.39, 0).scale.set(0.084, 0.72, 0.084)
      for (const s of [-1, 1])
        add(platform, new T.Mesh(groundBox, yellow), s * 0.32, 0, 0).scale.set(0.06, 0.091, 0.54)
      staff.push({ w, bot, cargo, color, trays, platform, serial: bot.serial })
    }
    const visitorAt = walking || embedded ? visitor.root.position : null
    const queue = []
    for (const [j, unit] of staff.entries()) {
      const { bot, w } = unit
      const line = w.route && world.exchange.lines[w.route - 1]
      if (unit.trailer) unit.trailer.root.visible = false
      bot.root.visible = !line || shipment(line, t).idle
      if (!bot.root.visible) {
        unit.route = null
        continue
      }
      const run = world.exchange.workerCareer(w, j, t)
      unit.profile = world.evolution.fit(run.profile, t)
      unit.homeRadius = run.r
      if (bot.fall) {
        unit.lastTick = t
        unit.role = bot.fall.s.control?.phase || 'Balance lost'
        pose(bot, t, 0, 0, 0, null, 0, dt)
        if (unit.route) {
          unit.route.tripped = !!bot.fall
          queue.push(unit.route)
        }
        continue
      }
      if (!embedded && team.actor(unit, t, dt, conditions.depth)) continue
      if (response.actor(unit, t, dt, conditions.depth)) continue
      if (!unit.route || Math.abs(t - unit.lastTick) > 0.5) {
        unit.route = admit(
          staff.flatMap((v) => (v.route ? [v.route] : [])),
          unit.rejoin ? { ...run, edge: 3, within: run.leg / 2 } : run,
          visitorAt,
        )
        bot.step = null
      }
      unit.rejoin = false
      unit.lastTick = t
      unit.route.slow = Math.min(
        0.72,
        (unit.flow?.slow || 0) + conditions.depth * 0.58 + city.weather.damage * 0.0025,
      )
      if (unit.route.snagDrag) {
        unit.route.slow = Math.min(0.9, unit.route.slow + unit.route.snagDrag)
        unit.route.snagDrag = 0
      }
      unit.route.slow = Math.min(0.99, unit.route.slow + (unit.lineDrag || 0) + (unit.route.towDrag || 0))
      unit.lineDrag = unit.route.towDrag = 0
      unit.route.leg = run.leg
      queue.push(unit.route)
    }
    advanceTraffic(
      queue,
      visitorAt,
      Math.min(dt, 0.1),
      staff.filter((u) => u.onCall).map((u) => u.bot.root.position),
    )
    for (const unit of staff) {
      const { bot, w, cargo, profile, route } = unit
      if (!route || unit.snag?.trip || bot.fall) continue
      const { x, z, edge, yaw } = location(route)
      const { r, d, leg, stop } = route
      const period = leg + 4,
        resting = stop > 0
      const within = resting ? leg + stop : ((((d % (2 * r)) + 2 * r) % (2 * r)) * leg) / (2 * r)
      const cycle = edge * period + within
      const loading = edge % 2 === 0
      const bend = resting && edge !== 3 ? 0.62 * Math.sin((pi * (within - leg)) / 4) ** 2 : 0
      // Transfer on the receiving platform before turning the chassis.
      const transfer = T.MathUtils.smoothstep(stop, 1.53, 2.45)
      const grip = loading ? transfer : 1 - transfer
      const loaded = grip > 0.5
      unit.role = resting
        ? edge === 3
          ? 'Charging'
          : loading
            ? 'Collecting'
            : 'Unloading'
        : loaded
          ? 'Hauling'
          : city.job
      unit.battery =
        cycle < period * 3 + leg ? 100 - (72 * cycle) / (period * 3 + leg) : 28 + (72 * (within - leg)) / 4
      unit.battery = 100 - ((100 - unit.battery) * 100 * (profile.energyFactor ?? 1)) / profile.wh
      outfit(bot, w.id, profile, unit.battery, t)
      unit.trays.forEach((tray, i) => (tray.visible = i < profile.capacity - 1))
      if (loaded && !resting) unit.role = 'Hauling ' + profile.capacity
      const p = V(x, 0.04, z)
      const water = canal(x, z, canals)
      const air = airLanes && edge === 3 && Math.abs(z - 4.5) < 4.4
      const part = network.adapt(
        water ? 'swim' : air ? 'flight' : resting && edge !== 3 ? 'reach' : 'grip',
        w.id,
        loaded ? profile.capacity : 0,
        t,
      )
      if (water) p.y -= 0.68 * Math.min(1, (2.06 - Math.abs(z + 4.5)) * 2)
      if (air) p.y += 2.2 * T.MathUtils.smoothstep(4.4 - Math.abs(z - 4.5), 0, 2.7)
      if ((water || air) && part)
        unit.role =
          (water ? 'Swimming' : 'Flying') +
          (loaded ? ' · hauling ' + profile.capacity : '') +
          ' · F-' +
          part.id
      if (part?.type === 'reach') unit.role += ' · F-' + part.id + ' grapple'

      const payload = loaded ? profile.capacity * 4 : 0
      const mass = (unit.mass =
        66 + payload + Math.min(16, profile.battery * 2 + profile.arms + profile.drive))
      const guided = track(unit, t, p, air || water ? part : null, city.field?.site, mass, payload, {
        bed: 0.04 - 0.95 * T.MathUtils.smoothstep(2.06 - Math.abs(z + 4.5), 0, 0.76),
      })
      if (unit.guidance && part)
        unit.battery = Math.max(0, unit.battery - (100 * guided.wh) / (profile.wh + part.cells))
      if (unit.resume) {
        const dist = unit.resume.distanceTo(guided)
        unit.resume.lerp(guided, Math.min(1, (dt * 2.7) / Math.max(0.001, dist)))
        if (dist < 0.08) unit.resume = null
      }
      const next = unit.resume || guided
      const velocity = V().copy(next).sub(bot.root.position).divideScalar(Math.max(dt, 0.001))
      bot.streetVelocity = velocity.length() < 5 ? velocity : V()
      bot.root.position.copy(next)
      bot.root.rotation.order = 'YXZ'
      bot.root.rotation.x = unit.guidance
        ? 0.45 * guided.tz * Math.cos(yaw) + 0.45 * guided.tx * Math.sin(yaw)
        : 0
      bot.root.rotation.z = unit.guidance
        ? 0.45 * guided.tz * Math.sin(yaw) - 0.45 * guided.tx * Math.cos(yaw)
        : 0
      bot.root.rotation.y = yaw + (guided.yawSlip || 0)
      bot.mass = unit.mass
      bot.flow = unit.flow
      bot.floorObstacles = obstacles
      if (unit.flow && !unit.guidance && bot.motor) {
        const fx = unit.flow.fx + (unit.flow.windX || 0),
          fz = unit.flow.fz + (unit.flow.windZ || 0)
        // Short, critically damped correction while planted; keep the lane reserved.
        const lean = (unit.lean ??= V())
        const side = T.MathUtils.clamp(
          ((fx * Math.cos(yaw) - fz * Math.sin(yaw)) * 0.18) / unit.mass,
          -0.18,
          0.18,
        )
        lean.x = T.MathUtils.damp(lean.x, side * Math.cos(yaw), 7, dt)
        lean.z = T.MathUtils.damp(lean.z, -side * Math.sin(yaw), 7, dt)
        bot.root.position.add(lean)
        bot.root.rotation.x += T.MathUtils.clamp(
          (fx * Math.sin(yaw) + fz * Math.cos(yaw)) * 0.0018,
          -0.12,
          0.12,
        )
        bot.root.rotation.z += T.MathUtils.clamp(
          (fz * Math.sin(yaw) - fx * Math.cos(yaw)) * 0.0018,
          -0.12,
          0.12,
        )
      }
      flow.source(unit, bot.root.position, part, unit.guidance, yaw)
      attachMobility(bot, part?.type === 'grip' ? null : part, t, route.speed > 0.05, unit.guidance)
      if (!resting && route.speed < 0.04) unit.role = 'Yielding'
      if (city.weather.unit === w.id && conditions.repair) unit.role += ' · Repair control'
      else if (conditions.alert && city.weather.unit === w.id) unit.role += ' · Storm prep'
      // Raise/lower intact loads on a recessed pallet at the stop.
      const dock = loading
        ? T.MathUtils.smoothstep(stop, 0.25, 1.56)
        : 1 - T.MathUtils.smoothstep(stop, 2.38, 2.98)
      cargo.visible = dock > 0
      cargo.position.y = (1.098 - bend * 0.34) * grip + (1 - grip) * (1.55 * dock - 0.65)
      unit.platform.visible = resting && dock > 0 && grip < 1
      unit.platform.position.y = Math.min(0.698, cargo.position.y - 0.202)
      unit.platform.position.z = 0.58
      bot.crate = loaded
        ? { center: cargo.position, half: 0.16, top: 0.16 + 0.1 * Math.min(2, profile.capacity - 1) }
        : null
      dailyHaul(
        scene,
        unit,
        loaded && !water && !air && !resting && dock > 0.95 && w.id % 2 === 1,
        dt,
        obstacles,
      )
      const towing = unit.trailer?.live
      if (towing) bot.crate = null
      pose(
        bot,
        t,
        d * 5.2,
        resting || water || air ? 0 : Math.min(0.93, route.speed / 1.5),
        bend,
        !towing && grip > 0 ? (i) => V(0.338 * i, cargo.position.y + 0.04, 0.49) : null,
        towing ? 0 : grip,
        dt,
      )
      if (targetId === w.id && bot.contact) fx.foot(bot.contact, loaded)
    }
  }
  function tick(t, dt, keys) {
    if (!city) return
    if (
      canals !== !!network.catalog.swim.length ||
      airLanes !== !!network.catalog.flight.length ||
      current !== city.buildings.length ||
      (!embedded && !!survey !== !!city.field)
    )
      build(city)
    conditions = weatherLayer.tick(t)
    flow.weather = conditions
    for (const animate of dynamic) animate(t)
    for (const exit of exits) {
      const destination = world.tiles.get(exit.key)
      const freight = destination && world.exchange.links.get(linkKey(city.id, destination.id))
      const marker =
        freight && t >= freight.open
          ? (t >= freight.railAt ? 'RAIL' : freight.bridge ? 'BRIDGE' : 'ROAD') + ' / '
          : ''
      const caption = marker + (destination?.name || 'UNSURVEYED')
      exit.trail.material = marker ? road : soil
      exit.track.visible = !!(freight && t >= freight.railAt)
      exit.beacon.visible = !!freight
      if (freight) {
        const trip = shipment(freight, t)
        exit.beacon.material = trip.to === city.id && trip.status === 'In transit' ? cyan : amber
      }
      if (exit.caption === caption) continue
      exit.caption = caption
      exit.bar.material = destination ? cyan : amber
      if (exit.text) {
        exit.text.removeFromParent()
        exit.text.material.map.dispose()
        exit.text.material.dispose()
        exit.text.geometry.dispose()
      }
      exit.text = label(exit.gate, caption.toUpperCase(), 0, 3.81, 0.101, 3.89, 0.52, '#d7f0e2')
      exit.text.userData.placard = true
    }
    scene.environment = home.environment
    scene.environmentIntensity = 0.57

    const dir = V(Math.sin(yaw), 0, Math.cos(yaw))
    const step = V(dir.z, 0, -dir.x)
      .multiplyScalar(+keys.has('KeyD') - keys.has('KeyA'))
      .addScaledVector(dir, +keys.has('KeyS') - keys.has('KeyW'))
      .normalize()
    if (
      !walking ||
      walker.trip ||
      cord?.active ||
      !keys.has('KeyV') ||
      holding?.m !== city.rescue ||
      world.rescues.player
    )
      releaseLine()
    visitor.root.visible = walking
    if (walking) {
      const p = visitor.root.position
      const fitted = world.exchange.fitted
      const signature = [fitted.arms, fitted.drive, fitted.battery].join('/')
      if (visitorKit !== signature) {
        fitHardware(visitor, fitted)
        visitorKit = signature
      }
      walker.mass = 64 + 2 * fitted.arms + 2.5 * fitted.battery + 1.5 * fitted.drive
      visitor.mass = walker.mass
      visitor.floorObstacles = obstacles
      const incident =
        !visitor.fall &&
        !walker.trip &&
        casualty.tick(
          city,
          t,
          dt,
          conditions,
          keys,
          obstacles,
          span,
          tether && city.rescue && Math.hypot(p.x - rescueState(city.rescue, t).point, p.z) < 5,
        )
      if (incident || walker.trip) {
        cord?.toggle(false)
        if (rope?.active) rope.toggle(false)
      }
      if (visitor.fall) {
        pose(visitor, t, 0, 0, 0, null, 0, dt)
        focus.copy(p)
        focus.y = 1
      } else if (cord?.active) {
        cord.tick(t, dt)
        visitor.streetVelocity = null
      } else if (walker.trip) {
        focus.copy(p)
        focus.y = 1.1
      } else if (incident) {
        const { m, state } = incident
        focus.set(
          m.px + m.dx * (state.point - 0.88) - m.dz * state.pointZ,
          0.93,
          m.pz + m.dz * (state.point - 0.88) + m.dx * state.pointZ,
        )
        if (casualty.display.first) {
          tilt = 0.98
          radius = 6.9
          yaw = Math.atan2(m.dx, m.dz) + 0.43
        }
      } else {
        const width = survey && city.field.site.depth ? city.field.site.width : 0
        const waterAt = (x, z) =>
          canal(x, z, canals) || (width > 0 && x > span + 8 && x < span + 8 + width && z >= 5 && z <= 57)
        visitor.flow = flow.react(visitor, p, visitor.motion?.mass)
        const rate = pilot(
          network,
          visitor,
          p,
          0,
          dt,
          t,
          keys,
          waterAt,
          0.039,
          0,
          obstacles,
          step,
          city.field?.site,
          fitted,
        )
        const coast = (x, z) => width > 0 && x >= span - 1 && x < span + 13 + width && z > 7 && z < 26
        step.multiplyScalar(
          (rate ? 1 : (1 - (visitor.flow?.slow || 0)) * Math.max(0.4, 1 - conditions.depth * 0.62)) *
            (rate || (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.05 : 2.38)),
        )
        if (!rate) groundDrive(visitor, step, dt)
        step.multiplyScalar(dt)
        if (casualty.display?.braced) step.set(0, 0, 0)
        const prev = p.clone()
        for (const axis of ['x', 'z']) {
          const q = p.clone()
          q[axis] += step[axis]
          rope?.constrain(q, p)
          if (p.y < 0.1 && Math.abs(q[axis]) >= span && Math.abs(q[axis === 'x' ? 'z' : 'x']) < 1.46) {
            const dx = axis === 'x' ? Math.sign(q.x) : 0,
              dz = axis === 'z' ? Math.sign(q.z) : 0
            const tile = world.tiles.get(tileKey(city.x + dx, city.z + dz))
            if (tile) return { tile, dx, dz, yaw }
          }
          if (
            ((Math.abs(q.x) < span && Math.abs(q.z) < span) || coast(q.x, q.z)) &&
            !staff.some((u) => {
              if (!u.bot.root.visible) return false
              const other = u.bot.root.position
              if (city.rescue?.victim === u.w.id && q.y < 1.6) {
                const { joints } = rescueState(city.rescue, t)
                const gap = (v) =>
                  Math.min(...Object.values(joints).map(({ p }) => Math.hypot(v.x - p.x, v.z - p.z)))
                if (gap(q) < 1.02 && gap(q) < gap(p)) return true
              }
              const radius = visitor.transport || u.bot.transport?.type === 'flight' ? 2.15 : 1.55
              return (
                Math.abs(q.y - other.y) < 2.4 &&
                Math.hypot(q.x - other.x, q.z - other.z) < radius &&
                q.distanceToSquared(other) < p.distanceToSquared(other)
              )
            }) &&
            clearance(
              obstacles,
              q.x,
              q.z,
              p.y,
              visitor.transport?.type === 'flight' ? rotorClearance : 0.74,
            ) <= Math.max(0.039, p.y) &&
            (network.loadout.swim || q.y > 0.41 || !waterAt(q.x, q.z))
          )
            p.copy(q)
          else if (visitor.motion) visitor.motion['v' + axis] = 0
        }
        visitor.streetVelocity = {
          x: (p.x - prev.x) / Math.max(0.001, dt),
          z: (p.z - prev.z) / Math.max(0.001, dt),
        }
        const moved = prev.distanceTo(p)
        phase += moved * 5.2
        speed = T.MathUtils.damp(speed, Math.min(1, moved / (dt * 1.5)), 12, dt)
        if (
          moved > 0 &&
          (!rate || keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD'))
        ) {
          const a = Math.atan2(step.x, step.z) - visitor.root.rotation.y
          visitor.root.rotation.y += T.MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -4 * dt, 4 * dt)
        } else if (!rate) pivot(visitor, keys, dt, fitted)
        let grabbed = null
        const mission = city.rescue
        if (
          mission &&
          keys.has('KeyV') &&
          t >= mission.start + mission.hook &&
          t < mission.deadlines[3] &&
          !rate &&
          !assisting
        ) {
          const s = rescueState(mission, t)
          if (!holding) {
            const from = s.rope
              .slice(1, -1)
              .sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p))[0]
            if (from && p.distanceTo(from) < 1.65) {
              holding = { m: mission, from: from.clone(), to: from.clone(), height: 1.04 }
              guideTow(mission, holding)
            }
          }
          if (holding) {
            grabbed = s.guided || holding.from
            if (grabbed.distanceTo(p) > 1.94) {
              releaseLine()
              grabbed = null
            } else {
              const angle = Math.atan2(grabbed.x - p.x, grabbed.z - p.z)
              const turn = angle - visitor.root.rotation.y
              visitor.root.rotation.y += T.MathUtils.clamp(
                Math.atan2(Math.sin(turn), Math.cos(turn)),
                -5 * dt,
                5 * dt,
              )
              holding.to.copy(p).add(V(0, holding.height, 0.71).applyQuaternion(visitor.root.quaternion))
            }
          }
        } else releaseLine()
        if (assisting) {
          const s = rescueState(city.rescue, t)
          if (s) {
            const a = Math.atan2(s.point - p.x, s.pointZ - p.z) - visitor.root.rotation.y
            visitor.root.rotation.y += T.MathUtils.clamp(
              Math.atan2(Math.sin(a), Math.cos(a)),
              -5 * dt,
              5 * dt,
            )
          }
        }
        pose(
          visitor,
          t,
          phase,
          rate ? 0 : speed,
          assisting ? 0.56 : grabbed ? 0.45 : casualty.display?.braced ? 0.65 : 0,
          rope?.held
            ? (i) => V(0.37 * i, 1, 0.54)
            : grabbed
              ? (i) =>
                  i === 1
                    ? grabbed
                        .clone()
                        .sub(p)
                        .applyQuaternion(visitor.root.quaternion.clone().invert())
                        .add(V(0, 0.1, -0.12))
                    : V(-0.4, 0.95, 0.28)
              : assisting
                ? (i) => V(0.24 * i, 0.91, 0.68)
                : null,
          rope?.held || assisting || grabbed ? 1 : 0,
          dt,
        )

        if (visitor.contact) fx.foot(visitor.contact, false)
        focus.copy(p)
        focus.y = 1.34 + p.y
      }
    } else if (!targetId) {
      focus.addScaledVector(step, dt * radius * 0.55)
      focus.x = T.MathUtils.clamp(focus.x, -span, overlay === 2 ? span + 26 : span)
      focus.z = T.MathUtils.clamp(focus.z, -span, overlay === 2 ? 57 : span)
      focus.y = overlay === 2 ? 0.18 : overlay === 1 ? 1.55 : 2.1
    }
    flow.sources.length = 0
    const human = embedded ? rider : walking ? visitor : null
    if (human) flow.source(human, visitor.root.position, human.transport, human.motion, human.root.rotation.y)
    actors(t, dt)
    if (!embedded) freightTick(dt, keys, rope, visitor, visitor.root.position)
    if (!embedded) {
      const nearby = []
      for (const unit of staff) {
        if (!unit.bot.root.visible || unit.onCall || unit.returning) continue
        const a = (unit.snag ??= { id: unit.w.id, bot: unit.bot, unit })
        a.mass = unit.mass || 72
        nearby.push(a)
      }
      if (walking && !world.rescues.player) nearby.push(walker)
      for (const m of [city.rescue, world.rescues.player]) {
        if (!m || m.city !== city.id || t < m.start + m.hook || t >= m.deadlines[3]) continue
        const s = rescueState(m, t)
        tangle(nearby, m, s, t, dt, obstacles)
        bodiesNear(m, s, nearby, t)
      }
      for (const a of nearby) if (a.trip) updateTrip(a, t, dt)
    }
    response.tick(t, staff, conditions.depth, visitor, assisting && walking)
    if (!embedded) team.tick(t, staff, conditions.depth, visitor, false)
    const scout = survey?.tick(t)
    flow.tick(dt, t)
    if (overlay) {
      const water = overlay === 2
      const volume = water ? flow.basins[0]?.volume : flow.air
      if (volume) {
        paths ??= streamlines(flow.root, volume, water)
        paths.update(t)
      }
    }
    if (human && embedded) human.flow = flow.react(human, visitor.root.position, human.motion?.mass)
    for (const unit of staff)
      if (unit.route) {
        unit.flow = flow.react(unit, unit.bot.root.position, unit.mass)
        if (human && human.transport?.type === 'flight' && Math.hypot(unit.flow.fx, unit.flow.fz) > 1)
          flow.stats.reactingUnit = unit.w.id
      }

    if (targetId === -1 && scout) {
      focus.copy(scout)
      focus.y += 0.75
    }
    if (targetId) {
      const unit = staff.find((u) => u.w.id === targetId)
      if (unit) {
        focus.copy(unit.bot.root.position)
        focus.y = 1.29 + unit.bot.root.position.y
        if (city.rescue?.victim === targetId) {
          const s = rescueState(city.rescue, t)
          focus.x = s.point - 1.18 * Math.sin(s.tilt)
          focus.z = s.pointZ
          if (city.rescue.anchor < -10) {
            focus.x = -8.4
            focus.z = 0
          } else if (city.rescue.anchorZ) {
            focus.x = (s.point + city.rescue.anchor) / 2 + 0.4
            focus.z = 0.68
          }
          focus.y = 1.1
          if (s.knotted && s.rope.length) {
            focus.copy(s.rope[Math.floor(s.rope.length * 0.48)])
            focus.y = Math.max(0.48, focus.y)
          }
        }
      }
    }
    const snag = city.rescue && city.rescue.victim === targetId && staff.find((u) => u.snag?.trip)
    if (snag) {
      const { body, root } = snag.bot
      focus.copy(body.position).applyQuaternion(root.quaternion).add(root.position)
      focus.y = Math.max(0.68, focus.y + 0.21)
      camera.position.copy(focus).add(V(0.28, 3.8, 3.25))
    } else {
      camera.position.copy(focus).addScaledVector(dir, Math.cos(tilt) * radius)
      camera.position.y += Math.sin(tilt) * radius
    }
    if (walking || targetId) {
      for (let j = 1; j <= 28; j++) {
        const q = focus.clone().lerp(camera.position, j / 28)
        if (
          obstacles.some(
            (o) =>
              q.y < o.h &&
              q.y >= (o.bottom ?? 0) &&
              Math.abs(q.x - o.x) < o.w + 0.14 &&
              Math.abs(q.z - o.z) < (o.d ?? o.w) + 0.14,
          )
        ) {
          camera.position.lerpVectors(focus, camera.position, (j - 1) / 28)
          break
        }
      }
    }
    camera.fov = walking || targetId ? 59 : 46
    camera.lookAt(focus)
  }
  function draw(renderer, source) {
    if (cord?.active) return cord.draw(renderer, source)
    camera.aspect = source.aspect
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  function mode(id) {
    targetId = id || 0
    walking = id === 0
    if (id == null) {
      walking = false
      targetId = 0
      focus.set(0, 2, 0)
      tilt = 0.59
      radius = 23 + dims(city) * 10
    } else {
      tilt = 0.26
      radius = 5.28
      if (walking) yaw = 0
      if (id === -1) {
        yaw = 0.51
        tilt = 0.34
        radius = 8.4
      }
    }
  }
  return {
    cord,
    rope,
    get sled() {
      return pallet.p.toArray()
    },
    releaseLine,
    adjustLine(delta) {
      if (!holding) return false
      holding.height = T.MathUtils.clamp(holding.height - Math.sign(delta) * 0.09, 0.23, 1.56)
      return true
    },
    setTether(value) {
      tether = value
    },
    get snags() {
      return staff
        .filter((u) => u.snag?.trip)
        .map((u) => ({ id: u.w.id, role: u.role, hands: Math.round(u.snag.state?.control?.hands || 0) }))
    },
    get injury() {
      if (walking && walker.trip)
        return {
          trip: true,
          phase: walker.state?.control?.phase || 'Caught in tow line',
          support: walker.state?.control,
          first: !walker.state?.n,
        }
      return walking ? casualty.display : null
    },
    setAid(active) {
      assisting = active
    },
    incidentCamera(walk) {
      if (!city?.rescue) return
      if (walk) {
        yaw = Math.PI / 2 - 0.29
        tilt = 0.68
        radius = 4.4
      } else {
        yaw = city.rescue.anchorZ ? 0.3 : 1.09
        tilt = city.rescue.anchorZ ? 1.49 : 0.89
        radius = city.rescue.anchorZ ? 9.65 : 5.75
        if (city.rescue.gust >= 20 && !city.rescue.anchorZ) {
          yaw = 0.46
          tilt = 1.24
          radius = 4.75
        }
        if (city.rescue.anchor < -10) {
          yaw = 0.02
          tilt = 1.49
          radius = 11.6
        }
      }
    },
    inspectDamage() {
      if (!city?.weather.damage) return
      const [x, z] = parcel(city.weather.target, city.seed)
      focus.set(x, 2.1, z + 2.8)
      yaw = 0.915
      radius = 4.65
      tilt = 0.22
    },
    get overlay() {
      return overlay
    },
    get readings() {
      if (!flow?.air) return null
      const x = focus.x,
        z = focus.z
      const { air, water } = flow.local(x, overlay === 2 ? 0.82 : Math.max(1.55, focus.y), z)
      const u = overlay === 2 ? water : air
      return u ? { speed: Math.hypot(u.x, u.y, u.z), curl: u.curl, x, z } : null
    },
    cycleFlow() {
      if (!flow?.air) return
      if (paths) {
        paths.lines.removeFromParent()
        paths.lines.geometry.dispose()
        paths.lines.material.dispose()
        paths = null
      }
      overlay = (overlay + 1) % (flow.basins.length ? 3 : 2)
      if (!walking && !targetId) {
        if (!overlay) mode(null)
        else if (overlay === 1) {
          focus.set(0, 1.55, 0)
          tilt = 1.27
          radius = 30
          yaw = 0.14
        } else {
          const b = flow.basins[0]
          focus.set(b.x, 0, b.w > 6 ? b.z - 9 : b.z)
          tilt = 1.33
          radius = b.w > 6 ? 17 : 5
          yaw = 0.06
        }
      }
    },
    get wash() {
      return flow?.stats
    },
    setVisitor(p, operator) {
      rider = operator
      visitor.root.position.copy(p)
    },
    get districtId() {
      return city?.id
    },
    get district() {
      return { scene, base, span, obstacles, staff, canals, conditions, freightTick }
    },
    draw,
    tick,
    enter,
    mode,
    save() {
      return {
        ...casualty.save(),
        fieldRope: rope?.save(),
        sled: pallet.p.toArray(),
        depots: [...depots],
        cord: cord?.save(),
        trip: walker.trip,
        motion: visitor.motion,
        p: visitor.root.position.toArray(),
        face: visitor.root.rotation.y,
        focus: focus.toArray(),
        yaw,
        tilt,
        radius,
        targetId,
      }
    },
    restore(state) {
      visitor.motion = state.motion ?? null
      visitor.root.position.fromArray(state.p)
      visitor.root.rotation.y = state.face
      visitor.step = null
      focus.fromArray(state.focus)
      yaw = state.yaw
      tilt = state.tilt
      radius = state.radius
      targetId = state.targetId
      casualty.restore(state, world.age)
      if (state.sled) {
        pallet.p.fromArray(state.sled)
        cargoSled.position.copy(pallet.p)
      }
      for (const [id, p] of state.depots || []) depots.set(id, p)
      rope?.restore(state.fieldRope)
      cord?.restore(state.cord)
      if (state.trip)
        walker.trip = {
          ...state.trip,
          hook: Infinity,
          deadlines: [Infinity, Infinity, Infinity, state.trip.start + 2.25],
        }
    },
    get position() {
      return visitor.root.position.toArray()
    },
    get followed() {
      return staff.find((u) => u.w.id === targetId)
    },
    arrive(route) {
      yaw = route.yaw
      const d = plot * dims(city) + 1
      visitor.root.position.set(-d * route.dx, 0.04, -d * route.dz)
      visitor.step = null
    },
    rotate(dx, dy) {
      yaw -= dx * 0.006
      tilt = T.MathUtils.clamp(tilt + dy * 0.005, 0.09, 1.49)
    },
    zoom(amount) {
      radius = T.MathUtils.clamp(radius * Math.exp(amount * 0.001), walking ? 2 : 3, walking ? 7 : 129)
    },
    get staff() {
      return staff
    },
    get dynamics() {
      return telemetry(visitor)
    },
    get mobility() {
      return visitor.transport?.type || 'ground'
    },
    get walking() {
      return walking
    },
    get targetId() {
      return targetId
    },
  }
}
