import { righting } from './righting.js'
import R from '@dimforge/rapier3d-compat'
import { Vector3, Quaternion } from 'three'
import { TowLine } from './tow-line.js'
export { cableLoad } from './tow-line.js'
if (typeof window === 'undefined') await R.init()
const V = (...a) => new Vector3(...a),
  Q = () => new Quaternion()
const up = V(0, 1, 0),
  face = Q().setFromAxisAngle(up, -Math.PI / 2)
const hz = 90,
  dt = 1 / hz
const cache = new Map(),
  settings = new WeakMap()
function discard(m) {
  cache.get(m)?.world.free()
  cache.delete(m)
}
// Keep the simulation in a street-local 3D frame. The axes turn with the response lane.
export function recoverySite(m, obstacles, bot) {
  if (!m) return
  const prior = settings.get(m)
  if (prior?.source === obstacles && (!bot || prior.frame === bot.frame)) return
  const dx = m.dx ?? 1,
    dz = m.dz ?? 0
  const boxes = []
  for (const o of obstacles) {
    const x = o.x - (m.px ?? 0),
      z = o.z - (m.pz ?? 0)
    const b = {
      x: x * dx + z * dz,
      z: z * dx - x * dz,
      w: dx ? o.w : (o.d ?? o.w),
      d: dx ? (o.d ?? o.w) : o.w,
      h: o.h,
      bottom: o.bottom ?? 0,
    }
    if (Math.abs(b.x - m.origin) < 9 + b.w && Math.abs(b.z) < 5 + b.d && b.bottom < 3) boxes.push(b)
  }
  const frame = bot ? bot.frame : prior?.frame
  const data = {
    boxes,
    frame,
    source: obstacles,
    head: bot?.head.position.clone() ?? prior?.head ?? V(0, 0.87, 0),
    wheels:
      bot?.motor?.sets.flatMap((s) =>
        s.wheels.map((w) => ({ center: w.bearing.position.clone(), radius: w.size })),
      ) ??
      prior?.wheels ??
      [],
    helpers:
      bot?.helpers?.map(({ base, a, b, s, high }) => ({ base, a, b, s, high })) ?? prior?.helpers ?? [],
  }
  if (!prior || prior.frame !== frame || JSON.stringify(boxes) !== JSON.stringify(prior.boxes)) discard(m)
  settings.set(m, data)
}

function start(m, walking = false) {
  const { boxes = [], frame, head = V(0, 0.87, 0), helpers = [], wheels = [] } = settings.get(m) ?? {}
  const initial = m.heading == null ? face : Q().setFromAxisAngle(up, m.heading)
  const world = new R.World(V(0, -9.81, 0))
  world.timestep = dt
  world.numSolverIterations = 6
  const friction = m.water ? 0.125 : 0.225
  const solid = (x, y, z, w, h, d) =>
    world.createCollider(R.ColliderDesc.cuboid(w, h, d).setTranslation(x, y, z).setFriction(friction))
  const floor = solid(m.origin, -0.06, 0, 20, 0.1, 15)
  for (const o of boxes) {
    const h = (o.h - o.bottom) * 0.5
    solid(o.x, o.bottom + h, o.z, o.w, h, o.d)
  }
  const list = [],
    springs = []
  const rolling = frame && frame.layout.base !== 'legs'
  const {
    hip = 0.182,
    thigh = 0.46,
    shin = 0.46,
    axle = 0.586,
    shoulder = 0.455,
    upper = 0.384,
    lower = 0.371,
  } = frame ?? {}
  const height = rolling ? frame.layout.deck : thigh + shin + 0.154
  // Each transform is rooted at its proximal joint. Collider offsets put the centre of mass inside the link.
  function part(key, parent, anchor, size, offset, weight, limits, rest = 0) {
    const p = parent ? anchor.clone().applyQuaternion(initial).add(parent.p) : V(m.origin, height + 0.041, 0)
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation(initial)
        .setLinvel(m.vx ?? 0, 0, m.vz ?? 0)
        .setLinearDamping(m.water ? 0.72 : 0.38)
        .setAngularDamping(key === 'head' ? 5 : 1.7),
    )
    if (key.startsWith('digit'))
      body.setAdditionalMassProperties(0.015, V(0, -0.022, 0), V(0.0005, 0.0005, 0.0005), Q(), true)
    const [x, y, z] = size
    const radius = Math.min(0.035, x * 0.5, y * 0.5, z * 0.5)
    const wheel = key.startsWith('wheel')
    const shape = wheel
      ? R.ColliderDesc.cylinder(x, y).setRotation(Q().setFromAxisAngle(V(0, 0, 1), Math.PI / 2))
      : R.ColliderDesc.roundCuboid(x - radius, y - radius, z - radius, radius)
    const collider = world.createCollider(
      shape
        .setTranslation(...offset)
        .setFriction(friction)
        .setMass(weight),
      body,
    )
    let joint
    if (parent) {
      const finger = key.startsWith('digit')
      const jaw = key.startsWith('jaw')
      const desc = jaw
        ? R.JointData.prismatic(anchor, V(), V(1, 0, 0))
        : wheel || limits
          ? R.JointData.revolute(anchor, V(), finger ? V(0, 0, 1) : V(1, 0, 0))
          : R.JointData.spherical(anchor, V())
      joint = world.createImpulseJoint(desc, parent.body, body, true)
      joint.setContactsEnabled(false)
      if (wheel) {
        joint.configureMotorVelocity(0, 0.8)
      } else if (limits) {
        joint.setLimits(...limits)
        joint.configureMotorPosition(rest, finger ? 110 : 18, finger ? 9 : 3.8)
      } else {
        // Three short mechanical stops limit swing and twist on the neck.
        if (key === 'head') {
          for (const d of [V(0.15, 0, 0), V(0, 0.15, 0), V(0, 0, 0.15)]) {
            const stop = world.createImpulseJoint(
              R.JointData.rope(0.093, anchor.clone().add(d), d),
              parent.body,
              body,
              true,
            )
            stop.setContactsEnabled(false)
          }
        }
        const stiff = key === 'head' ? 120 : key.startsWith('thigh') ? 52 : 23
        springs.push({
          a: parent.body,
          b: body,
          rest: Q().setFromAxisAngle(V(0, 0, 1), rest),
          k: stiff * 0.06,
        })
      }
    }
    const link = { joint, key, body, p, parent, anchor, collider, weight }
    list.push(link)
    return link
  }
  const root = part(
    'body',
    null,
    null,
    [Math.min(0.32, shoulder - 0.105), 0.434, 0.345],
    [0, 0.32, -0.047],
    rolling ? 37 : 27,
  )
  part('head', root, head, [0.19, 0.15, 0.19], [0, 0.11, 0], 4)
  if (rolling) {
    world.createCollider(
      R.ColliderDesc.cuboid(0.29, 0.103, 0.37)
        .setTranslation(0, frame.layout.radius * 2 - 0.08 - height, 0)
        .setMass(3)
        .setFriction(friction),
      root.body,
    )
    wheels.forEach(({ center, radius }, i) =>
      part('wheel' + i, root, center.clone().sub(V(0, height, 0)), [0.085, radius, radius], [0, 0, 0], 0.84),
    )
  }
  function arm(id, base, a, b, sign, small = false) {
    const r = small ? 0.059 : 0.106
    const upper = part(
      'arm' + id,
      root,
      base,
      [r, a / 2, r],
      [0, -a / 2, 0],
      small ? 1 : 3,
      null,
      sign * (small ? 0.72 : 0.18),
    )
    const fore = part(
      'fore' + id,
      upper,
      V(0, -a, 0),
      [r * 0.9, b / 2, r],
      [0, -b / 2, 0],
      small ? 0.8 : 2.4,
      [-2.45, 0.04],
      -0.48,
    )
    const palm = part(
      'hand' + id,
      fore,
      V(0, -b, 0),
      [0.065, 0.063, 0.085],
      [0, -0.059, 0],
      0.85,
      [-0.94, 0.97],
      -0.12,
    )
    if (small)
      for (const i of [-1, 1])
        part(
          'jaw' + id + i,
          palm,
          V(i * 0.071, 0, 0),
          [0.014, 0.028, 0.056],
          [0, 0, 0.066],
          0.09,
          [-0.027, 0.027],
          -i * 0.012,
        )
    if (!small)
      for (let f = 0; f < 4; f++) {
        let parent = palm
        for (let j = 0; j < 3; j++) {
          parent = part(
            'digit' + id + ':' + f + ':' + j,
            parent,
            j ? V(0, -0.044, 0) : V(0, -0.117, (f - 1.5) * 0.041),
            [0.016, 0.022, 0.015],
            [0, -0.022, 0],
            0.052,
            sign === 1 ? [-1.28, 0.05] : [-0.05, 1.28],
            -sign * (j ? 0.35 : 0.18),
          )
        }
      }
  }
  for (const i of [-1, 1]) {
    if (!rolling) {
      const l = part(
        'thigh' + i,
        root,
        V(i * hip, 0, 0),
        [0.12, thigh / 2, 0.132],
        [0, -thigh / 2, 0],
        5,
        null,
        0.065 * i,
      )
      const k = part(
        'shin' + i,
        l,
        V(0, -thigh, 0),
        [0.11, shin / 2, 0.12],
        [0, -shin / 2, 0],
        3.7,
        [-0.025, 2.32],
        0.26,
      )
      part('foot' + i, k, V(0, -shin, 0), [0.14, 0.083, 0.218], [0, -0.068, 0.055], 2, [-0.65, 0.64])
    }
    arm(i, V(i * shoulder, axle, 0), upper, lower, i)
  }
  helpers.forEach(({ base, a, b, s }, i) => arm('h' + i, base, a, b, s, true))
  const factor = (m.mass - (rolling ? 3 : 0)) / list.reduce((sum, o) => sum + o.weight, 0)
  for (const l of list) l.collider.setMass(l.weight * factor)
  const sim = {
    world,
    floor,
    springs,
    list,
    body: root.body,
    height,
    n: 0,
    peak: 0,
    impact: 0,
    line: new TowLine(boxes),
  }
  if (walking) return sim
  if (cache.size >= 6) discard(cache.keys().next().value)
  cache.set(m, sim)
  return sim
}
function asVector(p) {
  return V(p.x, p.y, p.z)
}
// Connect to the exposed side of the harness once the robot is down.
function anchor(sim) {
  const q = sim.body.rotation()
  if (!sim.hitch) {
    const normal = up.clone().applyQuaternion(Q().copy(q).invert())
    sim.hitch =
      normal.y > 0.75
        ? V(0, 0.35, -0.4)
        : Math.abs(normal.z) > Math.abs(normal.x)
          ? V(0, -0.066, normal.z >= 0 ? 0.3 : -0.4)
          : V(Math.sign(normal.x) * 0.31, -0.066, 0)
  }
  return sim.hitch.clone().applyQuaternion(q).add(sim.body.translation())
}
const nearby = new WeakMap(),
  grips = new WeakMap()
export function guideTow(m, hand) {
  if (!m) return
  if (hand) grips.set(m, hand)
  else grips.delete(m)
}
export function ropeBodies(m, limbs, t) {
  if (m) nearby.set(m, { limbs, t })
}
function step(s, m, time) {
  const { body, world, line } = s
  const before = body.linvel().y
  const surge = Math.max(0, 1 - time / (m.trip ? 0.24 : m.water ? 2.36 : 1.55))
  if (m.trip && s.n === 0) {
    const foot = s.list.find((l) => l.key === m.caught) || s.list.find((l) => l.key === 'shin1')
    foot?.body.applyImpulse(V(-m.brake, 0, 0), true)
  }
  if (surge) {
    const power = m.force * surge * dt
    const side = m.cross ?? (m.victim % 2 ? 1 : -1) * 0.118
    const point = V(0.07, m.water ? 0.39 : 0.67, 0)
      .applyQuaternion(body.rotation())
      .add(body.translation())
    body.applyImpulseAtPoint(V(power, 0, power * side), point, true)
  }
  const restart = time + m.start >= m.deadlines[3]
  if (time >= m.hook && !restart) {
    const [start, end] = m.deadlines
    const reel = Math.min(1, Math.max(0, (time + m.start - start) / (end - start)))
    const hitch = anchor(s)
    const force = line.update(
      V(m.anchor + (m.anchorZ ? 0 : 0.59), 1.04, m.anchorZ ? m.anchorZ - 0.59 : 0),
      hitch,
      2.03 * reel,
      dt,
      s.movers,
      m.gust ?? 0,
      grips.get(m),
    )
    body.applyImpulseAtPoint(force.multiplyScalar(dt), hitch, true)
    s.peak = Math.max(s.peak, line.load)
  }
  for (const { a, b, rest, k } of s.springs) {
    const error = Q().copy(a.rotation()).multiply(rest).multiply(Q().copy(b.rotation()).invert())
    const angle = 2 * Math.acos(Math.min(1, Math.abs(error.w)))
    const torque = V(error.x, error.y, error.z)
      .normalize()
      .multiplyScalar(Math.sign(error.w) * k * (angle + 10 * Math.max(0, angle - 1.15)))
    torque.addScaledVector(asVector(a.angvel()).sub(b.angvel()), 0.27).clampLength(0, 17).multiplyScalar(dt)
    b.applyTorqueImpulse(torque, true)
    a.applyTorqueImpulse(torque.negate(), true)
  }
  if (restart) {
    const h = dt / 3
    world.timestep = h
    for (let i = 0; i < 3; i++) {
      righting(s, h)
      world.step()
    }
    world.timestep = dt
  } else if (time < 1.6) {
    world.timestep = dt / 2
    world.step()
    world.step()
    world.timestep = dt
  } else world.step()
  s.impact = Math.max(s.impact, ((body.linvel().y - before + 9.81 * dt) * body.mass()) / dt)
}
export function recoveryMotion(m, t) {
  const online = m.deadlines[3] ?? Infinity
  const n = Math.floor(Math.max(0, t - m.start) * hz)
  let s = cache.get(m)
  if (s && n < s.n) {
    discard(m)
    s = null
  }
  s ??= start(m)
  const scene = nearby.get(m)
  s.movers = scene && Math.abs(scene.t - t) < 0.15 ? scene.limbs : []
  while (s.n < n) {
    // Sleeping time before attachment or winding carries no new external impulse.
    const age = s.n / hz
    if (s.control?.stable > 0.24) {
      s.n = n
      break
    }
    if (s.control?.elapsed > 12 && n - s.n > hz) s.n = n - hz
    if (
      !grips.has(m) &&
      !s.line.repair &&
      !s.movers.length &&
      age + m.start >= m.deadlines[1] + 2 &&
      s.n < Math.ceil((online - m.start) * hz)
    )
      s.n = Math.min(n, Math.ceil((online - m.start) * hz))
    else if (!m.trip && age >= 7 && age < m.hook) s.n = Math.min(n, m.hook * hz)
    else if (
      !grips.has(m) &&
      !s.line.repair &&
      !s.movers.length &&
      age >= m.hook + 2 &&
      s.n < Math.floor((m.deadlines[0] - m.start) * hz)
    )
      s.n = Math.min(n, Math.floor((m.deadlines[0] - m.start) * hz))
    else {
      step(s, m, age)
      s.n++
    }
  }
  if (s.snapshot?.n === n) return s.snapshot
  const joints = {}
  for (const { body, key, parent, anchor } of s.list) {
    const p = asVector(body.translation()),
      q = Q().copy(body.rotation()).normalize()
    joints[key] = { p, q, parent: parent?.key, anchor }
  }
  const { p, q } = joints.body
  const rotation = q.clone()
  const origin = V(0, -s.height, 0).applyQuaternion(rotation).add(p)

  const tilt = Math.acos(Math.min(1, Math.max(-1, up.clone().applyQuaternion(rotation).y)))
  const center = V(0, s.height + 0.23, 0)
    .applyQuaternion(rotation)
    .add(origin)
  return (s.snapshot = {
    n,
    raised: s.control?.stable > 0.24 ? 1 : 0,
    control: s.control ? { ...s.control } : null,
    joints,
    rotation,
    origin,
    deck: s.height,
    hitch: s.hitch,
    x: origin.x,
    z: origin.z,
    height: origin.y,
    tilt,
    point: center.x,
    pointZ: center.z,
    rope: s.control ? [] : s.line.nodes,
    load: s.control ? 0 : s.line.load,
    bends: s.line.pins.length,
    hits: s.control ? [] : [...(s.line.hits?.values() || [])],
    guided: s.control ? null : (s.line.guided ?? null),
    unpicking: s.control ? null : (s.line.repair?.point ?? null),
    knotted: !s.control && !!s.line.knotted,
    contacts: s.line.contacts || 0,
    peak: s.peak,
    impact: s.impact,
  })
}

// Transfer the physical link frames to Three's flat render hierarchy. Rebuild the
// chain from joint pivots so small solver tolerances cannot open seams in the mesh.
export function applyRecovery(bot, m, s) {
  const { joints } = s
  const yaw = Q().setFromAxisAngle(up, -Math.atan2(m.dz ?? 0, m.dx ?? 1))
  bot.root.position
    .copy(s.origin)
    .applyQuaternion(yaw)
    .add(V(m.px ?? 0, 0, m.pz ?? 0))
  bot.root.quaternion.copy(yaw).multiply(s.rotation)
  const inverse = joints.body.q.clone().invert()
  const objects = { body: bot.body, head: bot.head }
  for (const limb of bot.limbs)
    for (const k of ['thigh', 'shin', 'foot', 'arm', 'fore', 'hand']) objects[k + limb.i] = limb[k]
  bot.helpers?.forEach((a, i) => {
    for (const [j, jaw] of a.jaws.entries()) {
      const link = joints['jawh' + i + (j ? 1 : -1)]
      if (link) {
        const hand = joints[link.parent]
        jaw.position.copy(link.p).sub(hand.p).applyQuaternion(hand.q.clone().invert())
      }
    }
    objects['armh' + i] = a.upper
    objects['foreh' + i] = a.lower
    objects['handh' + i] = a.wrist
  })
  let index = 0
  for (const set of bot.motor?.sets ?? [])
    for (const { bearing, disk } of set.wheels) {
      const wheel = joints['wheel' + index++]
      if (wheel) {
        bearing.rotation.y = 0
        disk.quaternion.copy(inverse).multiply(wheel.q)
      }
    }
  const body = bot.body
  body.position.set(0, s.deck, 0)
  body.quaternion.identity()
  for (const [key, link] of Object.entries(joints)) {
    if (key === 'body') continue
    if (key.startsWith('digit')) continue
    const node = objects[key],
      parent = objects[link.parent]
    if (!node || !parent) continue
    node.quaternion.copy(inverse).multiply(link.q)
    if (key !== 'head')
      node.position.copy(link.anchor).applyQuaternion(parent.quaternion).add(parent.position)
  }
}

// A balance failure starts at the current joint transforms in chassis space.
// Keep these live bodies out of the replay cache for scripted rescues.
export function loseBalance(bot, state) {
  const v = bot.step.velocity.clone().applyAxisAngle(up, -bot.root.rotation.y).clampLength(0, 3)
  const m = {
    origin: 0,
    heading: 0,
    mass: (bot.mass || 64) + (bot.crate ? 16 : 0),
    vx: v.x,
    vz: v.z,
    force: 0,
    hook: Infinity,
    start: 0,
    deadlines: [Infinity, Infinity, Infinity, 1.4],
  }
  recoverySite(m, [], bot)
  const s = start(m, true)
  const inv = bot.root.quaternion.clone().invert()
  for (const o of bot.floorObstacles || []) {
    if (o.disabled || o.cargo || !o.h) continue
    const base = o.bottom ?? o.y ?? 0
    const high = o.bottom == null ? o.h : o.h - base
    if (high <= 0 || base > 2.6) continue
    const center = V(o.x, base + high / 2 + 0.04, o.z)
      .sub(bot.root.position)
      .applyQuaternion(inv)
    if (center.length() > 5 + Math.hypot(o.w, o.d ?? o.w, high)) continue
    s.world.createCollider(
      R.ColliderDesc.cuboid(o.w, high / 2, o.d ?? o.w)
        .setRotation(inv)
        .setTranslation(center.x, center.y, center.z),
    )
  }
  const nodes = { body: bot.body, head: bot.head }
  for (const l of bot.limbs)
    for (const k of ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot']) nodes[k + l.i] = l[k]
  bot.helpers?.forEach((a, i) => {
    nodes['armh' + i] = a.upper
    nodes['foreh' + i] = a.lower
    nodes['handh' + i] = a.wrist
    a.jaws.forEach((jaw, j) => (nodes['jawh' + i + (j ? 1 : -1)] = jaw))
  })
  const omega = V(state.rate.z, 0, -state.rate.x).clampLength(0, 6)
  for (const link of s.list) {
    const { body, key, parent, anchor } = link
    const node = nodes[key]
    const q = node?.quaternion.clone() || Q().copy(parent.body.rotation())
    if (key === 'head' || key.startsWith('jaw')) q.premultiply(parent.body.rotation())
    const p = parent
      ? anchor.clone().applyQuaternion(parent.body.rotation()).add(parent.body.translation())
      : bot.body.position.clone()
    p.y += parent ? 0 : 0.04
    body.setTranslation(p, true)
    body.setRotation(q, true)
    body.setLinvel(omega.clone().cross(p).add(v), true)
    body.setAngvel(omega, true)
    link.collider.setFriction(0.82)
  }
  s.floor.setFriction(0.84)
  bot.fall = { s, m, nodes, time: 0 }
}
export function fallingPose(bot, elapsed) {
  const { s, m, nodes } = bot.fall
  bot.fall.time += Math.min(elapsed, 0.12)
  while (s.n * dt < bot.fall.time) {
    step(s, m, s.n * dt)
    const loads = (bot.contactLoads ??= {})
    for (const link of s.list) {
      s.world.contactPair(link.collider, s.floor, (manifold) => {
        let impulse = 0
        for (let i = 0; i < manifold.numContacts(); i++) impulse += manifold.contactImpulse(i)
        const key = link.key.replace(/^digit(-?1):.*/, 'digits$1')
        loads[key] = Math.max(loads[key] || 0, impulse / 0.023)
      })
    }
    s.n++
  }
  const joints = {}
  for (const { body, key, parent } of s.list) {
    const node = nodes[key]
    const q = Q().copy(body.rotation()).normalize()
    joints[key] = { q, parent: parent?.key }
    if (!node) continue
    if (key === 'head' || key.startsWith('jaw')) {
      node.quaternion.copy(parent.body.rotation()).invert().multiply(q)
      if (key.startsWith('jaw'))
        node.position
          .copy(body.translation())
          .sub(parent.body.translation())
          .applyQuaternion(Q().copy(parent.body.rotation()).invert())
    } else {
      node.position.copy(body.translation())
      node.position.y -= 0.04
      node.quaternion.copy(q)
    }
  }
  if (s.control?.stable > 0.24) {
    s.world.free()
    bot.fall = null
    bot.step = null
  }
  return { joints, raised: !bot.fall }
}
