import * as T from 'three'
import { V, group, box, cyl, iron, steel, black, yellow, amber, mat, batch } from './parts.js'
import { TowLine, bounds, crosses } from './tow-line.js'

const up = V(0, 1, 0),
  clamp = T.MathUtils.clamp
function join(mesh, a, b) {
  const axis = b.clone().sub(a)
  mesh.position.lerpVectors(a, b, 0.5)
  mesh.scale.y = Math.max(0.001, axis.length())
  mesh.quaternion.setFromUnitVectors(up, axis.normalize())
}
const bark = mat(0x655340, 0.06, 0.94),
  foliage = mat(0x455b36, 0.03, 0.92)
export function tree(parent, x, z) {
  const base = group(parent, x, 0, z)
  function branch(a, b, r, s) {
    const limb = new T.Mesh(new T.CylinderGeometry(s, r, 1, 9), bark)
    base.add(limb)
    join(limb, a, b)
  }
  branch(V(), V(0, 2.1, 0), 0.205, 0.131)
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.39 + x,
      c = Math.cos(angle),
      s = Math.sin(angle)
    branch(V(0, 0.37, 0), V(c * 0.54, 0.015, s * 0.54), 0.09, 0.017)
    const end = V(c * (1 - i * 0.09), 2.42 + 0.37 * i, s * (1 - i * 0.09))
    branch(V(0, 1.38 + i * 0.11, 0), end, 0.105 - i * 0.008, 0.028)
    for (let j = 0; j < 4; j++) {
      const p = end.clone().add(V(0.44 * Math.cos(angle + j), 0.44 + 0.09 * j, 0.44 * Math.sin(angle + j)))
      branch(end, p, 0.037, 0.008)
      const leaves = new T.Mesh(new T.DodecahedronGeometry(0.47 + 0.06 * Math.cos(j + x)), foliage)
      leaves.position.copy(p)
      leaves.rotation.set(j, x, i)
      leaves.scale.y = 0.74
      base.add(leaves)
    }
  }
  batch(base)
  return { x, z, w: 0.205, d: 0.205, y: 0, h: 4.7, tree: true }
}

export function sledModel(parent) {
  const mesh = group(parent)
  for (const s of [-1, 1]) {
    box(mesh, steel, s * 0.29, 0.086, 0, 0.065, 0.09, 0.79, 0.02)
    box(mesh, black, s * 0.22, 0.295, 0, 0.048, 0.376, 0.64)
  }
  box(mesh, iron, 0, 0.134, 0, 0.72, 0.098, 0.76, 0.018)
  box(mesh, yellow, 0, 0.322, 0, 0.616, 0.29, 0.61, 0.032)
  box(mesh, steel, 0, 0.475, 0, 0.65, 0.046, 0.64)
  box(mesh, amber, 0, 0.326, 0.311, 0.21, 0.046, 0.015)
  batch(mesh)
  return mesh
}
// Ground-plane integration for runners. Contact friction opposes motion and
// axis sweeps preserve tangential movement at walls.
export function slide(load, force, dt, clear) {
  const { p, v, mass } = load
  for (let left = dt; left > 1e-8; left -= 1 / 90) {
    const h = Math.min(left, 1 / 90)
    v.x += (force.x * h) / mass
    v.z += (force.z * h) / mass
    const speed = v.length()
    if (speed) v.multiplyScalar((Math.max(0, Math.min(4.2, speed - 1.42 * h)) * Math.exp(-1.35 * h)) / speed)
    for (const k of ['x', 'z']) {
      const old = p[k]
      p[k] += v[k] * h
      if (!clear(p)) {
        p[k] = old
        v[k] = 0
      }
    }
  }
}
export function lineMesh(parent) {
  const root = group(parent),
    parts = []
  return {
    root,
    draw(nodes) {
      root.visible = nodes.length > 1
      while (parts.length < nodes.length - 1) parts.push(cyl(root, yellow, 0, 0, 0, 0.018, 1, 'y', 8))
      for (const [i, o] of parts.entries()) {
        o.visible = i < nodes.length - 1
        if (o.visible) join(o, nodes[i], nodes[i + 1])
      }
    },
  }
}
export function dailyHaul(scene, unit, loaded, dt, obstacles) {
  if (!loaded) {
    if (unit.trailer) {
      unit.trailer.root.visible = false
      unit.trailer.live = false
    }
    return
  }
  if (!unit.trailer) {
    const root = group(scene),
      mesh = sledModel(root)
    unit.trailer = { root, mesh, line: lineMesh(root), p: mesh.position, v: V(), mass: 18 }
  }
  const a = unit.trailer,
    bot = unit.bot
  const hitch = V(0, 0.74, -0.45).applyQuaternion(bot.root.quaternion).add(bot.root.position)
  const clear = (p) =>
    !obstacles.some(
      (o) =>
        (o.bottom ?? 0) < 0.52 &&
        Math.abs(o.x - p.x) < o.w + 0.44 &&
        Math.abs(o.z - p.z) < (o.d ?? o.w) + 0.44,
    )
  if (!a.live) {
    a.p.copy(hitch).add(V(0, 0, -1.27).applyQuaternion(bot.root.quaternion))
    a.p.y = 0
    a.v.setScalar(0)
    if (!clear(a.p)) return
    a.live = true
  }
  a.root.visible = true
  const eye = a.p.clone().add(V(0, 0.24, 0))
  const axis = hitch.clone().sub(eye)
  const dist = axis.length()
  if (dist > 3.1) {
    a.live = a.root.visible = false
    return
  }
  const pull = clamp((dist - 1.19) * 630 - 31 * a.v.dot(axis.normalize()), 0, 380)
  a.mass = 12 + 4 * unit.profile.capacity
  slide(a, axis.multiplyScalar(pull), dt, clear)
  a.mesh.rotation.y = Math.atan2(hitch.x - a.p.x, hitch.z - a.p.z)
  const nose = V(0, 0.25, 0.35).applyQuaternion(a.mesh.quaternion).add(a.p)
  const mid = nose.clone().lerp(hitch, 0.5)
  mid.y -= Math.min(0.18, 5 / (pull + 1))
  a.line.draw([nose, mid, hitch])
  if (unit.route) unit.cargo.visible = false
  unit.role = 'Towing · ' + unit.profile.capacity + ' loads · ' + Math.round(pull) + ' N'
  if (unit.route) unit.route.towDrag = pull / 1300
  else unit.lineDrag = Math.max(unit.lineDrag || 0, pull / 1300)
}

export function surface(o, player) {
  if (o.tree) {
    const dir = V(player.x - o.x, 0, player.z - o.z).normalize()
    return V(o.x, 1.05, o.z).addScaledVector(dir, 0.17)
  }
  const d = o.d ?? o.w
  const p = V(
    clamp(player.x, o.x - o.w, o.x + o.w),
    Math.min(1.05, o.h * 0.7),
    clamp(player.z, o.z - d, o.z + d),
  )
  const dir = player.clone().sub(p)
  dir.y = 0
  return p.addScaledVector(dir.normalize(), 0.065)
}
export function makeTargets(solids, staff, player) {
  const result = []
  for (const [i, o] of solids.entries()) {
    if (o.disabled || o.cargo || (o.bottom ?? o.y ?? 0) > 0.35 || o.h < 0.52 || o.sled) continue
    result.push({
      id: (o.tree ? 'tree' : 'fixed') + ':' + [o.x, o.z, o.w, o.d ?? o.w].join('/'),
      name: o.tree ? 'Tree' : o.w > 1 || (o.d ?? 0) > 1 ? 'Structure' : 'Post',
      p: surface(o, player),
      box: o,
    })
  }
  for (const u of staff) {
    if (!u.bot.root.visible || u.onCall || u.snag?.trip) continue
    const id = u.w?.id ?? u.id
    result.push({
      id: 'r' + id,
      name: 'Unit ' + id,
      p: V(0, 1, -0.38).applyQuaternion(u.bot.root.quaternion).add(u.bot.root.position),
      unit: u,
    })
  }
  return result
}
export function fieldLine(scene, bot, offset = () => V()) {
  const root = group(scene),
    cable = lineMesh(root)
  const looseLine = new TowLine([])
  const ring = new T.Mesh(new T.TorusGeometry(0.117, 0.017, 8, 24), amber)
  root.add(ring)
  const cuffs = [0, 1].map(() => {
    const o = group(root)
    box(o, steel, 0, 0, 0, 0.105, 0.1, 0.105, 0.019)
    box(o, yellow, 0, 0.04, 0, 0.112, 0.033, 0.112)
    return o
  })
  root.visible = false
  const hud = document.getElementById('lineHUD')
  let loose = null
  let active = false,
    ends = [],
    choice = 0,
    selected = null,
    targets = [],
    length = 0,
    auto = true,
    line,
    load = 0,
    reason = '',
    pins = 0
  const collars = cuffs.map(() => {
    const o = new T.Mesh(new T.TorusGeometry(0.181, 0.024, 7, 24), yellow)
    root.add(o)
    o.rotation.x = Math.PI / 2
    return o
  })
  const player = () => bot.root.position.clone().sub(offset())
  function drop() {
    ends = []
    length = load = pins = 0
    auto = true
    line = null
    reason = ''
    choice = 0
  }
  function toggle(value) {
    active = root.visible = value
    if (hud) hud.hidden = !value
    if (!value) drop()
  }
  function key(code) {
    if (!active) return false
    if (code === 'Tab') choice++
    else if (code === 'KeyE') {
      if (ends.length === 2) {
        ends.pop()
        auto = true
        line = null
      } else if (selected) {
        ends.push({ id: selected.id, p: selected.p.clone() })
        auto = ends.length < 2
        choice = 0
        selected = null
        line = null
      } else reason = 'Move within 3.2 m of a tie point'
    } else if (code === 'KeyF') auto = !auto
    else if (code === 'KeyR') drop()
    else if (code === 'Escape' || code === 'KeyY') toggle(false)
    else return ['KeyZ', 'KeyX', 'KeyV', 'KeyG'].includes(code)
    return true
  }
  function constrain(p, previous) {
    if (!active || ends.length !== 1 || auto || load < 30) return
    const diff = p.clone().sub(previous)
    const toward = ends[0].p.clone().sub(previous.clone().sub(offset()))
    toward.y = 0
    toward.normalize()
    p.addScaledVector(toward, Math.max(0, -diff.dot(toward)) * clamp(load / 480, 0, 1))
  }
  function tick(dt, keys, items, solids) {
    if (!active) return
    root.position.copy(offset())
    const pos = player()
    const byId = new Map(items.map((o) => [o.id, o]))
    const blockers = solids
      .filter((o) => !o.disabled && !o.cargo && !o.sled)
      .map((o) => ({
        x: o.x,
        z: o.z,
        w: o.w,
        d: o.d ?? o.w,
        bottom: o.bottom ?? o.y ?? 0,
        h: o.h + (o.y ?? 0),
        source: o,
      }))
    const near = items.filter(
      (o) =>
        !ends.some((e) => e.id === o.id) &&
        o.p.distanceTo(pos) < 3.2 &&
        !blockers.some(
          (b) => b.source !== o.box && crosses(pos.clone().add(V(0, 1, 0)), o.p, bounds(b, 0.015)),
        ),
    )
    near.sort((a, b) => a.p.distanceTo(pos) - b.p.distanceTo(pos))
    targets = near.map((o) => o.name)
    selected = near[choice % near.length] || null
    if (ends.length === 2) selected = null
    ring.visible = !!selected
    if (selected) {
      ring.position.copy(selected.p)
      ring.lookAt(pos.clone().add(V(0, 1.25, 0)))
      reason = ''
    }
    const itemsAt = ends.map((e) => byId.get(e.id))
    if (itemsAt.some((o) => !o)) {
      drop()
      reason = 'Attachment left the district'
    }
    const hand = V(0.37, 1, 0.54).applyQuaternion(bot.root.quaternion).add(pos)
    for (const [i, c] of cuffs.entries()) {
      c.visible = i < ends.length
      collars[i].visible = c.visible && !!itemsAt[i].box?.tree
      if (c.visible) {
        const e = ends[i],
          o = itemsAt[i]
        if (!o.box || o.box.sled) e.p.copy(o.p)
        if (collars[i].visible) collars[i].position.set(o.box.x, e.p.y, o.box.z)
        c.position.copy(e.p)
      }
    }
    const knot = loose?.knotted
    if (!ends.length) {
      if (loose?.cross.length) {
        const held = loose.nodes.map(({ p }) =>
          V(-p.x * 0.59, 0.84 - p.z * 0.44, 0.54 + p.y * 0.55)
            .applyQuaternion(bot.root.quaternion)
            .add(pos),
        )
        cable.draw([hand, ...held, V(-0.37, 1, 0.54).applyQuaternion(bot.root.quaternion).add(pos)])
      } else {
        const second = V(-0.37, 1, 0.54).applyQuaternion(bot.root.quaternion).add(pos)
        looseLine.initial = 1.16
        looseLine.update(hand, second, 0, Math.min(dt, 1 / 30))
        cable.draw(looseLine.nodes)
      }
    } else {
      const a = ends[0].p,
        b = ends[1]?.p ?? hand
      if (!line) {
        line = new TowLine(blockers.filter((o) => !itemsAt.some((i) => i.box === o.source)))
        if (!length) length = Math.max(1.38, a.distanceTo(b) + 0.16)
      }
      if (keys.has('KeyZ') || keys.has('KeyX')) {
        auto = false
        length = clamp(length + (keys.has('KeyZ') ? -1 : 1) * dt * 1.65, 1.38, 36)
      }
      const path = line.path(a, b)
      let dist = 0
      for (let j = 1; j < path.length; j++) dist += path[j].distanceTo(path[j - 1])
      if (auto) length = Math.min(36, Math.max(length, dist + 0.09))
      if (!path.length || dist > length + (knot ? 1.7 : 2.6)) {
        drop()
        reason = 'Safety release · Overload'
        cable.draw([])
      } else {
        line.initial = length
        const fb = line.update(a, b, 0, dt)
        load = line.load
        pins = line.pins.length
        const fa = line.nodes[1].clone().sub(a).normalize().multiplyScalar(load)
        for (const [j, o] of itemsAt.entries()) {
          const force = j ? fb : fa
          o.pull?.(force, dt)
          if (o.unit) o.unit.lineDrag = clamp(load / 530, 0, 1)
        }
        cable.draw(line.nodes)
      }
    }
    const names = ends.map((e) => byId.get(e.id)?.name)
    const text = [
      (names.join(' ↔ ') || 'Unit 07 · Field rope') + (knot ? ' · Knotted lead' : ''),
      ends.length === 2
        ? 'E  Release second end'
        : selected
          ? 'E  Tie to ' + selected.name + '  ·  Tab  Cycle'
          : reason || 'Approach a tree, structure, robot or load',
      length
        ? length.toFixed(1) +
          ' m · ' +
          Math.round(load) +
          ' N · ' +
          (auto ? 'Free spool' : 'Locked') +
          (pins ? ' · ' + pins + ' bends' : '')
        : 'G  Work loose end',
      'Z  Reel in   X  Feed   F  Lock / free   R  Untie   Y  Stow',
    ].join('\n')
    if (hud && hud.textContent !== text) hud.textContent = text
  }
  return {
    useCord(c) {
      loose = c
    },
    key,
    tick,
    toggle,
    constrain,
    get active() {
      return active
    },
    get held() {
      return active && ends.length < 2
    },
    state: () => ({
      active,
      ends: ends.map((e) => e.id),
      selected: selected?.name,
      targets,
      length,
      load,
      auto,
      pins,
    }),
    save: () => (active ? { ends: ends.map((e) => ({ id: e.id, p: e.p.toArray() })), length, auto } : null),
    restore(data) {
      if (data) {
        toggle(true)
        ends = data.ends.map((e) => ({ id: e.id, p: V(...e.p) }))
        length = data.length
        auto = data.auto
      }
    },
  }
}
