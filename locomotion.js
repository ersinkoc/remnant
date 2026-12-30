import { Vector3, Matrix4, MathUtils } from 'three'
const V = (...a) => new Vector3(...a)
const { clamp } = MathUtils
const gravity = 9.81

// Limit the change in ground velocity, including when reversing at full speed.
// Use actual motion on the previous frame so a wall cannot store up speed.
export function groundDrive(bot, target, dt) {
  const before = bot.step?.drive || V()
  const limit = target.lengthSq() === 0 ? 11 : 7.6
  return target
    .sub(before)
    .clampLength(0, limit * dt)
    .add(before)
}
const Y = V(0, 1, 0)

// Lumped joint masses, in metres, kilograms and seconds. Integrate forces
// before enforcing inextensible links. No joint angle is inferred from reach.
function particle(p, mass) {
  return { p: p.clone(), old: p.clone(), v: V(), mass }
}
function advance(node, h, force) {
  node.old.copy(node.p)
  node.v.addScaledVector(force, h / node.mass)
  node.v.y -= gravity * h
  node.p.addScaledVector(node.v, h)
}
function finish(node, h) {
  node.v.subVectors(node.p, node.old).multiplyScalar(1 / h)
}
function drive(node, target, h, k, d, max) {
  const force = target.clone().sub(node.p).multiplyScalar(k).addScaledVector(node.v, -d)
  force.y += gravity * node.mass
  advance(node, h, force.clampLength(0, max))
}
// A coupled pair of length constraints. Solve J M^-1 J^T for the
// constraint impulses, including the shared elbow or knee mass.
function links(base, joint, tip, a, b, locked) {
  const u = V(),
    v = V()
  const w = locked ? 0 : joint.mass / tip.mass
  for (let n = 0; n < 12; n++) {
    u.subVectors(joint.p, base)
    v.subVectors(joint.p, tip.p)
    const x = u.length(),
      y = v.length()
    if (Math.max(Math.abs(x - a), Math.abs(y - b)) < 1e-10) break
    u.divideScalar(Math.max(x, 1e-9))
    v.divideScalar(Math.max(y, 1e-9))
    const c = u.dot(v)
    const j = (b - y - c * (a - x)) / Math.max(1e-7, 1 + w - c * c)
    joint.p.addScaledVector(u, a - x - c * j).addScaledVector(v, j)
    if (w) tip.p.addScaledVector(v, -j * w)
  }
}
function orient(node, end, hinge) {
  const up = node.position.clone().sub(end).normalize()
  node.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(hinge, up, V().crossVectors(hinge, up)))
}
export function articulate(state, upper, lower, base, end, pole, a, b, min, max, leg = false, grasp = false) {
  const axis = end.clone().sub(base)
  const length = axis.length()
  axis.normalize()
  pole.addScaledVector(axis, -pole.dot(axis)).normalize()
  const pinned = leg || grasp
  if (pinned && (length > max || length < min)) end.copy(base).addScaledVector(axis, clamp(length, min, max))
  let chain = state.chains.get(upper)
  if (!chain) {
    const initial = base.clone().lerp(end, 0.5).addScaledVector(pole, 0.16)
    chain = {
      joint: particle(initial, leg ? 4.4 : 2.7),
      tip: particle(end, leg ? 2 : 0.91),
      hinge: V(1, 0, 0),
    }
    state.chains.set(upper, chain)
  }
  const { joint, tip, hinge } = chain
  const h = state.dt / state.count
  const center = base.clone().lerp(end, 0.5)
  const muscle = center.clone().addScaledVector(pole, leg ? 0.21 : 0.19)
  for (let n = 0; n < state.count; n++) {
    if (pinned) tip.p.copy(end)
    else drive(tip, end, h, 1700, 69, 235)
    drive(joint, muscle, h, leg ? 5400 : 2400, leg ? 172 : 102, leg ? 1600 : 470)
    // Mechanical stop prevents hyperextension through a straight chain.
    const bend = joint.p.clone().sub(center).dot(pole)
    if (bend < 0.022) joint.p.addScaledVector(pole, 0.022 - bend)
    links(base, joint, tip, a, b, pinned)
    finish(joint, h)
    joint.v.clampLength(0, 6)
    if (!pinned) finish(tip, h)
  }
  upper.position.copy(base)
  lower.position.copy(joint.p)
  end.copy(tip.p)
  const normal = joint.p.clone().sub(base).cross(tip.p.clone().sub(joint.p))
  if (normal.dot(hinge) < 0) normal.negate()
  if (normal.lengthSq() > 1e-12) hinge.copy(normal).normalize()
  orient(upper, lower.position, hinge)
  orient(lower, end, hinge)
}

// Implicit angular spring. The velocity persists across frames even when
// the controller changes its set point or an impact interrupts the swing.
export function servo(state, node, axis, target, inertia, stiffness, limit, property = 'rotation') {
  let motor = state.motors.get(node)
  if (!motor) {
    motor = {}
    state.motors.set(node, motor)
  }
  const s = (motor[axis] ??= { angle: target, speed: 0 })
  const h = state.dt / state.count
  const damping = 1.8 * Math.sqrt(inertia * stiffness)
  for (let n = 0; n < state.count; n++) {
    const torque = stiffness * (target - s.angle - h * s.speed) - damping * s.speed
    const accel = torque / (inertia + h * damping + h * h * stiffness)
    s.speed += clamp(accel, -limit / inertia, limit / inertia) * h
    s.angle += s.speed * h
  }
  node[property][axis] = s.angle
}

export function dynamics(bot, dt) {
  const s = bot.step
  const state = (s.physics ??= {
    chains: new Map(),
    motors: new Map(),
    tilt: V(),
    rate: V(),
    velocity: V(),
    accel: V(),
    vertical: 0,
    unsupported: 0,
  })
  state.dt = clamp(dt, 1e-5, 0.12)
  state.count = Math.ceil(state.dt * 120)
  return state
}

// A sole in static contact supplies a unilateral reaction. While unloaded,
// a bounded ankle drive follows the swing path under gravity.
export function sole(l, origin, yaw, h) {
  const target = l.plant.clone()
  target.y = l.lift
  const foot = (l.sole ??= particle(target, 2))
  if (foot.yaw === undefined) {
    foot.yaw = l.yaw
    foot.spin = 0
  }
  if (l.load > 0 && foot.p.y <= 0.00001) {
    foot.spin = 0
    foot.v.setScalar(0)
    foot.p.y = 0
  } else {
    const delta = l.yaw - foot.yaw
    const torque = (0.05 * (Math.atan2(Math.sin(delta), Math.cos(delta)) / h - foot.spin)) / h
    foot.spin += (clamp(torque, -155, 155) * h) / 0.05
    foot.yaw += foot.spin * h
    const v = target
      .clone()
      .sub(l.lastTarget || target)
      .divideScalar(h)
    const force = v
      .sub(foot.v)
      .multiplyScalar(foot.mass / h)
      .addScaledVector((l.lastTarget || target).clone().sub(foot.p), 4600)
    // Prioritize landing over a horizontal retarget when the actuator
    // saturates. Reserve only the remaining force for horizontal travel.
    const vertical = clamp(force.y + foot.mass * gravity, -1750, 1750)
    force.y = 0
    force.clampLength(0, Math.sqrt(1750 ** 2 - vertical ** 2))
    force.y = vertical
    advance(foot, h, force)
    if (foot.p.y < 0) {
      foot.p.y = 0
      foot.v.y = 0
    }
  }
  l.lastTarget = target
  l.foot.position.copy(foot.p).sub(origin).applyAxisAngle(Y, -yaw)
  l.foot.position.y = 0.151 + foot.p.y
}

export function stabilize(bot, state, desired) {
  const { body, limbs, step } = bot
  const mass = (bot.mass || 64) + (bot.crate ? 16 : 0)
  const h = state.dt / state.count
  const yaw = bot.root.rotation.y
  const flow = bot.flow
  const wind = V(
    (flow?.fx || 0) + (flow?.windX || 0),
    0,
    (flow?.fz || 0) + (flow?.windZ || 0),
  ).applyAxisAngle(Y, -yaw)
  const acceleration = step.velocity.clone().sub(state.velocity).divideScalar(state.dt)
  state.velocity.copy(step.velocity)
  state.accel.lerp(acceleration, 1 - Math.exp(-state.dt * 7))
  const accel = state.accel.clone().applyAxisAngle(Y, -yaw)
  const height = Math.max(0.5, desired.y)
  const inertia = mass * height * height
  const lean = accel
    .clone()
    .multiplyScalar(0.055)
    .clampLength(0, bot.crate ? 0.09 : 0.34)
  if (!state.pelvis) state.pelvis = desired.clone()
  const p = state.pelvis
  const contact = limbs.filter((l) => l.sole.p.y <= 1e-6 && l.load > 0)
  const total = contact.reduce((n, l) => n + l.load, 0)
  const support = V()
  for (const l of contact) support.addScaledVector(l.foot.position, l.load / total)
  // Estimate the projected centre of mass from the previous constrained
  // joint positions. A carried load shifts pressure toward the toes.
  const com = p.clone().multiplyScalar(31)
  let weight = 31
  for (const { joint, tip } of state.chains.values()) {
    com.addScaledVector(joint.p, joint.mass).addScaledVector(tip.p, tip.mass)
    weight += joint.mass + tip.mass
  }
  if (bot.crate?.center) {
    com.addScaledVector(bot.crate.center, 16)
    weight += 16
  }
  com.divideScalar(weight)
  state.com = com
  const impulse = bot.balanceImpulse
  if (impulse) {
    state.rate.addScaledVector(impulse.clone().applyAxisAngle(Y, -yaw), height / inertia)
    bot.balanceImpulse = null
  }
  for (let n = 0; n < state.count; n++) {
    // Brake before full extension. A rapid transition out of a crouch
    // must not launch the chassis beyond the stance leg's reach.
    const rise = desired.y - p.y
    const speed =
      Math.sign(rise) * Math.min(1.7, 14 * Math.abs(rise), Math.sqrt(1.6 * gravity * Math.abs(rise)))
    const demand = mass * (gravity + 42 * (speed - state.vertical))
    let reaction = 0
    for (const l of limbs) {
      l.normal = contact.includes(l) ? clamp((demand * l.load) / total, 0, 1750) : 0
      reaction += l.normal
    }
    state.vertical += (reaction / mass - gravity) * h
    p.y += state.vertical * h
    // A knee can unload while the sole is still in contact.
    state.unsupported = contact.length ? 0 : state.unsupported + h
    // Balance about the loaded sole. Ankle torque is limited by the
    // support patch. Beyond the recoverable angle gravity wins.
    for (const k of ['x', 'z']) {
      const tilt = state.tilt[k],
        rate = state.rate[k]
      const extent = k === 'x' ? 0.142 : 0.218
      const error = desired[k] - p[k]
      const bias = clamp((support[k] - desired[k]) * 0.14, -extent, extent) - (com[k] - p[k])
      const gravityTorque = mass * gravity * (height * Math.sin(tilt + lean[k]) - bias)
      const disturbance = (wind[k] - mass * accel[k]) * height
      const command =
        -inertia * (38 * tilt + 10 * rate) +
        mass * gravity * bias +
        mass * (accel[k] - gravity * Math.sin(lean[k])) * height
      const limit = reaction * (extent + 0.38)
      const motor = clamp(command, -limit, limit)
      state.rate[k] += ((gravityTorque + disturbance + motor) * h) / inertia
      state.tilt[k] += state.rate[k] * h
      p[k] += error * (1 - Math.exp(-45 * h))
    }
  }
  body.position.copy(p)
  body.rotation.x += state.tilt.z + lean.z
  body.rotation.z -= state.tilt.x + lean.x
  state.reaction = limbs.reduce((sum, l) => sum + l.normal, 0)
  state.falling = state.unsupported > 0.18 || state.tilt.length() > 0.62 || p.y < 0.35
}
