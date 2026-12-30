import { Vector3, Quaternion } from 'three'
const v = (...args) => new Vector3(...args)
const up = v(0, 1, 0)
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))

function load(s, link, h) {
  let n = 0
  s.world.contactPair(link.collider, s.floor, (manifold) => {
    for (let i = 0; i < manifold.numContacts(); i++) n += manifold.contactImpulse(i) / h
  })
  return n
}
function drive(body, to, k, d, max, h, reaction) {
  const q = to.clone().multiply(new Quaternion().copy(body.rotation()).invert())
  const angle = 2 * Math.acos(Math.min(1, Math.abs(q.w)))
  const impulse = v(q.x, q.y, q.z)
    .normalize()
    .multiplyScalar(Math.sign(q.w) * angle * k)
    .addScaledVector(body.angvel(), -d)
    .clampLength(0, max)
    .multiplyScalar(h)
  body.applyTorqueImpulse(impulse, true)
  reaction?.applyTorqueImpulse(impulse.negate(), true)
}
export function righting(s, h) {
  const root = s.body,
    q = new Quaternion().copy(root.rotation())
  const vertical = up.clone().applyQuaternion(q)
  const upright = vertical.y,
    hip = root.translation()
  if (!s.control) {
    const lateral = v(1, 0, 0).applyQuaternion(q)
    const heading = Math.atan2(-lateral.z, lateral.x)
    s.control = { heading, elapsed: 0, stable: 0, peak: 0, press: 0, hands: 0, feet: 0 }
    s.floor.setFriction(1.05)
    for (const l of s.list) l.collider.setFriction(1.15)
  }
  const c = s.control
  c.elapsed += h
  const yaw = new Quaternion().setFromAxisAngle(up, c.heading)
  const com = v(),
    velocity = v(),
    base = v()
  let mass = 0,
    feet = 0,
    hands = 0,
    count = 0
  for (const l of s.list) {
    const w = l.body.mass()
    mass += w
    com.addScaledVector(l.body.worldCom(), w)
    velocity.addScaledVector(l.body.linvel(), w)
    if (/^(hand|digit)/.test(l.key)) hands += load(s, l, h)
    if (/^(foot|wheel)/.test(l.key)) {
      feet += load(s, l, h)
      base.add(l.body.worldCom())
      count++
    }
  }
  com.divideScalar(mass)
  velocity.divideScalar(mass)
  base.divideScalar(Math.max(1, count))
  c.hands = hands
  c.feet = feet
  c.peak = Math.max(c.peak, hands)
  c.press += hands * h
  const lean = v().subVectors(base, com)
  lean.y = 0
  const balance = lean.length()
  lean.addScaledVector(v(velocity.x, 0, velocity.z), -0.2).clampLength(0, 0.14)
  const target = new Quaternion().setFromUnitVectors(up, up.clone().add(lean).normalize()).multiply(yaw)
  const contact = c.press > 18 || c.elapsed > 1.15 || hip.y > s.height * 0.83
  const rising = contact && upright > 0.73
  const gain = contact ? clamp((c.elapsed - 0.1) * 2.5, 0.1, 1) : 0.05
  const extension = clamp((hip.y - 0.42) / 0.55, 0, 1)
  for (const l of s.list) {
    const name = l.key
    const sign = name.endsWith('-1') ? -1 : 1
    if (name.startsWith('foot')) {
      const p = l.body.worldCom()
      const goal = v(sign * 0.2, 0, 0.045)
        .applyQuaternion(yaw)
        .add(hip)
      const delta = goal.sub(p)
      delta.y = 0
      l.collider.setFriction(delta.length() > 0.23 ? 0.02 : 1.2)
      const pull = delta.multiplyScalar(870).addScaledVector(l.body.linvel(), -60)
      pull.y = rising ? -Math.min(350, Math.max(0, (s.height + 0.04 - hip.y) * 900)) : 0
      pull.clampLength(0, 410 * gain).multiplyScalar(h)
      l.body.applyImpulse(pull, true)
      root.applyImpulseAtPoint(pull.negate(), p, true)
    }
    if (name.startsWith('arm')) {
      const goal = yaw.clone().multiply(new Quaternion().setFromAxisAngle(v(0, 0, 1), sign * 0.2))
      drive(l.body, goal, 110, 7, 78, h, root)
    } else if (name.startsWith('fore')) l.joint.configureMotorPosition(-0.23, 320, 31)
    else if (name.startsWith('hand')) {
      l.joint.configureMotorPosition(-0.35, 230, 18)
      if (!rising) {
        const p = l.body.worldCom()
        const thrust = v(0, -h * mass * 3.6, 0)
        l.body.applyImpulse(thrust, true)
        root.applyImpulseAtPoint(thrust.negate(), p, true)
      }
    } else if (name.startsWith('thigh')) {
      const goal = yaw.clone().multiply(new Quaternion().setFromAxisAngle(v(1, 0, 0), rising ? -0.075 : -0.5))
      drive(l.body, goal, 570 * gain, 32, 280 * gain, h, root)
    } else if (name.startsWith('shin')) l.joint.configureMotorPosition(rising ? 0.14 : 0.98, 2200 * gain, 80)
    else if (name.startsWith('foot')) l.joint.configureMotorPosition(rising ? -0.06 : -0.38, 1400 * gain, 75)
  }
  // Stabilizer applies angular impulse only. Vertical translation must come from road contacts.
  drive(root, target, contact ? 940 : 120, contact ? 166 : 39, contact ? 400 : 90, h)
  c.error = balance
  c.stable =
    upright > 0.978 &&
    hip.y > s.height * 0.87 &&
    feet > mass * 2 &&
    balance < 0.22 &&
    velocity.length() < 0.48
      ? c.stable + h
      : 0
  c.phase =
    c.stable > 0.24
      ? 'Standing'
      : !contact
        ? 'Planting hands'
        : !rising
          ? 'Pushing up'
          : extension < 0.7
            ? 'Extending legs'
            : 'Balancing'
}
