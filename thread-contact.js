import { BufferGeometry, Float32BufferAttribute } from 'three'

const tau = 2 * Math.PI
export const pitch = 0.0045,
  travel = 0.036,
  fullAngle = (tau * travel) / pitch
const lead = pitch / tau,
  radius = 0.0105,
  height = 0.0024,
  slope = Math.sqrt(3)
const clearance = 0.000075,
  ramp = height / slope
const crest = (pitch / 2 - ramp) / 2
const low = radius - height / 2,
  high = radius + height / 2
const limit = (n, a, b) => Math.max(a, Math.min(b, n))

// The same truncated V profile defines both rendered surfaces and collision
// queries. Phase is an axial coordinate in metres, not an angle.
function profile(phase) {
  return high - limit((Math.abs(phase) - crest) * slope, 0, height)
}
export function threadMesh(internal = false) {
  const vertices = [],
    indices = []
  const phases = [-pitch / 2, -crest - ramp, -crest, crest, crest + ramp]
  const segments = 24
  for (let i = 0; i <= segments; i++) {
    const a = (tau * i) / segments
    for (let n = -9; n <= 1; n++)
      for (const p of phases) {
        const r = profile(p) + (internal ? clearance : 0)
        const z = limit(n * pitch + lead * a + p, -travel, 0)
        vertices.push(r * Math.cos(a), r * Math.sin(a), z + (internal ? 0 : -0.015))
      }
  }
  const stride = 11 * phases.length
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < stride - 1; j++) {
      const a = i * stride + j,
        b = a + stride
      if (internal) indices.push(a, a + 1, b, b, a + 1, b + 1)
      else indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Samples on both flanks of each lead. Transform into bore coordinates
// around the tip, then query the radial gap and its axial gradient.
const probes = []
for (let i = 0; i < 12; i++) {
  const phi = (tau * i) / 12
  for (const sign of [-1, 1]) {
    const phase = sign * (crest + 0.32 * ramp)
    const z = (pitch + lead * phi + phase) % pitch
    probes.push({ phi, z, r: profile(phase), phase })
  }
}
export function contacts(h) {
  const tilt = h.tilt || 0,
    ct = Math.cos(tilt),
    st = Math.sin(tilt)
  let force = 0,
    load = 0,
    stiffness = 0,
    pressure = 0,
    count = 0,
    blocked = 0
  for (const sample of probes) {
    const phi = sample.phi - h.angle
    const x = sample.r * Math.cos(phi),
      y = sample.r * Math.sin(phi)
    for (let z = sample.z; z < travel; z += pitch) {
      const axial = ct * z - st * x - h.advance
      if (axial > 0) break
      if (axial < -travel) continue
      const u = ct * x + st * z
      const r = tilt ? Math.hypot(u, y) : sample.r
      const phase = tilt ? axial - lead * Math.atan2(y, u) : sample.phase + lead * h.angle - h.advance
      const p = phase - pitch * Math.round(phase / pitch)
      const gap = profile(p) + clearance - r
      if (gap >= 0) continue
      const gradient = Math.abs(p) > crest && Math.abs(p) < crest + ramp ? slope * Math.sign(p) : 0
      const k = 260000
      const normal = (-gap * k) / Math.sqrt(1 + gradient * gradient)
      const push = (normal * gradient) / Math.sqrt(1 + gradient * gradient)
      force += push
      load += Math.abs(push)
      pressure += normal
      stiffness += (k * gradient * gradient) / (1 + gradient * gradient)
      blocked += gradient ? 0 : normal
      count++
    }
  }
  return { count, force, pressure, stiffness, interference: load - Math.abs(force) + blocked }
}
export function initialize(h, angle, tilt = 0) {
  Object.assign(h, {
    angle,
    tilt,
    advance: lead * angle,
    velocity: 0,
    omega: 0,
    torque: 0,
    preload: 0,
    failure: '',
    damage: 0,
    pilot: 0,
    contactCount: 0,
    twist: 0,
  })
}

// Two independent generalized coordinates: axial speed and shaft spin.
// Compliant contact with implicit axial damping keeps thin flanks stable.
// Bearing pressure follows axial compression, not the driver's rotation.
export function driveThread(h, dt, command, friction = 0.155, boost = false) {
  if (h.advance == null) initialize(h, h.angle, h.tilt)
  const n = Math.max(1, Math.ceil(dt * 4800)),
    step = dt / n
  for (let i = 0; i < n; i++) {
    const c = contacts(h)
    h.contactCount = c.count
    const dir = Math.sign(h.omega || command)
    const mu = friction * (h.omega ? 1 : 1.18)
    const bearing = 2.8e6 * Math.max(0, h.advance - travel + 0.00078)
    h.preload = bearing
    const motor = command * (boost ? 48 : 14) - 0.14 * h.omega
    const drag = mu * (c.pressure * radius + bearing * 0.017 + 0.6)
    const reaction = lead * c.force
    h.torque = Math.abs(reaction + dir * drag)
    const jam = c.interference > 65 || (Math.abs(h.tilt) > 0.035 && c.pressure > 95)
    if (jam && command > 0) h.failure = 'crossed'
    if (h.failure === 'crossed') {
      if (command < 0) {
        h.tilt *= Math.exp(-step * 60)
        if (Math.abs(h.tilt) < 0.008) {
          h.tilt = 0
          h.failure = ''
        }
      } else {
        h.omega = h.velocity = 0
        h.torque = Math.abs(motor)
        h.damage += step * (h.torque / 14) ** 2 * (1 + c.interference / 2500)
        if (h.damage > 0.32) {
          h.failure = boost ? 'broken' : 'stripped'
          return 2
        }
        continue
      }
    }
    const torque = motor - reaction
    if (h.omega || Math.abs(torque) > drag) {
      const next = h.omega + ((torque - dir * drag) * step) / 0.0028
      h.omega = h.omega * next < 0 ? 0 : next
    }
    const feed = command * 12
    const stiffness = c.stiffness + (bearing ? 2.8e6 : 0)
    const carry = lead * h.omega
    const damping = 1.5 * Math.sqrt(stiffness * 0.336)
    const compliance = step * (damping + step * stiffness)
    h.velocity =
      (0.336 * h.velocity + step * (c.force + feed - bearing) + compliance * carry) / (0.336 + compliance)
    h.advance += h.velocity * step
    h.angle += h.omega * step
    if (command < 0 && h.advance <= 0) {
      h.advance = h.angle = 0
      return -1
    }
    if (h.angle >= fullAngle && command > 0 && bearing > 500) {
      h.angle = fullAngle
      h.velocity = 0
      return 1
    }
  }
  return 0
}

// Additional strokes after seating wind up the drive shaft. Bearing overload
// tears the female thread. A faster high-torque stroke can shear the neck first.
export function overload(h, dt, boost) {
  const stiffness = 55
  const max = boost ? 48 : 27
  h.twist += (max / stiffness - h.twist) * (1 - Math.exp(-dt * 28))
  h.torque = h.twist * stiffness
  const neck = 0.013
  const shear = (16 * h.torque) / (Math.PI * neck ** 3)
  h.damage += dt * Math.max(0, (h.torque - 17) / 1.45)
  if (shear > 85e6) h.failure = 'broken'
  else if (h.damage >= 1) h.failure = 'stripped'
  return !!h.failure
}
