import { integrate, atmosphere, momentum, localFlow } from './dynamics.js'
import * as T from 'three'
import { group, box, cyl, black, iron, steel, yellow, cyan } from './parts.js'
const clamp = T.MathUtils.clamp
export const rotorClearance = 1.675
const templates = new WeakMap()
function template(part) {
  if (templates.has(part)) return templates.get(part)
  const root = new T.Group()
  if (part.type === 'flight') {
    const radius = 0.24 + (0.1 * Math.min(2100, part.lift)) / 2100
    box(root, iron, 0, 1.58, -0.54, 0.48, 0.68, 0.26, 0.048)
    for (let i = 0; i < 6; i++) box(root, steel, 0, 1.42 + i * 0.067, -0.679, 0.354, 0.024, 0.031)
    for (const s of [-1, 1]) {
      box(root, yellow, s * 0.21, 1.58, -0.67, 0.04, 0.57, 0.06)
      cyl(root, cyan, s * 0.13, 1.84, -0.687, 0.032, 0.026, 'z')
      const arm = box(root, steel, s * 0.52, 1.95, -0.56, 1.03, 0.095, 0.105, 0.018)
      arm.rotation.z = s * 0.48
      box(root, iron, s * 0.91, 2.18, -0.34, 0.08, 0.08, 1.32)
      for (const z of [-0.93, 0.29]) {
        const hub = group(root, s * 0.91, 2.22, z)
        cyl(hub, yellow, 0, 0.02, 0, 0.092, 0.146)
        const ring = new T.Mesh(new T.TorusGeometry(radius, 0.022, 8, 32), steel)
        ring.rotation.x = Math.PI / 2
        ring.position.y = 0.12
        hub.add(ring)
        const rotor = group(hub, 0, 0.12, 0)
        rotor.name = 'rotor'
        for (let i = 0; i < 2; i++)
          box(rotor, black, 0, 0, 0, radius * 1.83, 0.026, 0.067).rotation.y = (i * Math.PI) / 2
        cyl(hub, cyan, 0, 0.15, 0, 0.042, 0.022)
      }
    }
  } else if (part.type === 'swim') {
    const r = Math.sqrt(part.litres / 1000 / Math.PI / 2.65)
    for (const s of [-1, 1]) {
      box(root, iron, 0.46 * s, 0.68, -0.12, 0.69, 0.084, 0.28)
      const brace = box(root, steel, 0.376 * s, 0.843, -0.13, 0.53, 0.069, 0.112)
      brace.rotation.z = -s * 0.69
      cyl(root, iron, s * 0.23, 0.965, -0.13, 0.076, 0.122, 'z')
      cyl(root, yellow, 0.73 * s, 0.68, -0.08, r, 1.33, 'z')
      for (const z of [-0.51, 0.35]) cyl(root, black, 0.73 * s, 0.68, z, r + 0.008, 0.08, 'z')
      cyl(root, steel, 0.73 * s, 0.68, -0.79, 0.084, 0.15, 'z')
      cyl(root, cyan, 0.73 * s, 0.68, -0.87, 0.051, 0.022, 'z')
    }
  } else if (part.type === 'reach') {
    // Wrist-mounted magnetic shoe. Follow the IK end effector rather
    // than extending a rod through the torso from the root transform.
    cyl(root, iron, 0, 0.006, 0, 0.078, 0.051)
    cyl(root, yellow, 0, 0.032, 0, 0.079, 0.014)
    for (const z of [-0.046, 0.046]) {
      box(root, steel, 0.078, -0.066, z, 0.033, 0.161, 0.025, 0.006)
      box(root, black, 0.064, -0.139, z, 0.052, 0.04, 0.034, 0.005)
    }
  } else {
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) box(root, yellow, s * 0.216, 0.089, i * 0.102 - 0.13, 0.26, 0.043, 0.039)
  }
  templates.set(part, root)
  return root
}
export function attachMobility(bot, part, t = 0, moving = 1, motion = null) {
  if (bot.transport !== part) {
    for (const shoe of bot.shoes || []) shoe.removeFromParent()
    bot.shoes = []
    bot.transportMesh?.removeFromParent()
    bot.transport = part
    bot.transportMesh = null
    if (part?.type === 'reach') {
      for (const limb of bot.limbs) {
        const shoe = template(part).clone()
        shoe.rotation.y = limb.i < 0 ? Math.PI : 0
        limb.hand.add(shoe)
        bot.shoes.push(shoe)
      }
      bot.spinners = []
    } else if (part) {
      const o = (bot.transportMesh = template(part).clone())
      bot.root.add(o)
      bot.spinners = []
      o.traverse((v) => {
        if (v.name) bot.spinners.push(v)
      })
    }
  }
  if (!part) return
  if (part.type === 'flight') {
    const rpm = motion ? Math.sqrt(Math.max(0, motion.force / part.lift)) : 1
    bot.bladeAngle =
      ((bot.bladeAngle || 0) + Math.min(0.1, Math.max(0, t - (bot.spinTime ?? t))) * rpm * 76) % (2 * Math.PI)
    bot.spinTime = t
  }
  for (const [j, v] of bot.spinners.entries()) {
    if (v.name === 'rotor') v.rotation.y = bot.bladeAngle * (j % 2 ? 1 : -1)
  }
}
export function canal(x, z, active) {
  return active && x > -1.64 && Math.abs(x - 9 * Math.round(x / 9)) < 1.64 && Math.abs(z + 4.5) < 2.06
}
// Clearance for a swept rotor, including its diagonal at a quarter turn.
export function clearance(obstacles, x, z, y, r = 0.68) {
  let top = 0
  for (const b of obstacles) {
    const dx = Math.max(0, Math.abs(x - b.x) - b.w)
    const dz = Math.max(0, Math.abs(z - b.z) - (b.d ?? b.w))
    if (dx * dx + dz * dz < (b.h <= 0.32 ? Math.min(r, 0.94) : r) ** 2 && (!b.bottom || y + 2.55 > b.bottom))
      top = Math.max(top, b.h)
  }
  return top
}

export function telemetry(bot) {
  const s = bot.motion
  if (!s) return null
  return {
    kg: s.mass,
    load: s.payload,
    watts: s.watts,
    speed: Math.hypot(s.vx, s.vy, s.vz),
    vertical: s.vy,
    wind: Math.hypot(s.env.wx, s.env.wy || 0, s.env.wz),
    current: Math.hypot(s.env.cx, s.env.cz),
    buoyancy: s.buoyancy,
    thrust: s.force,
  }
}
export function instruments(m) {
  if (!m) return ''
  return (
    Math.round(m.kg) +
    ' kg' +
    (m.load ? ' (' + m.load + ' cargo)' : '') +
    ' · ' +
    m.speed.toFixed(1) +
    ' m/s · ' +
    (m.watts / 1000).toFixed(1) +
    ' kW · Wind ' +
    m.wind.toFixed(1) +
    (m.buoyancy ? ' · Current ' + m.current.toFixed(1) : '') +
    ' m/s'
  )
}
export function pilot(
  network,
  bot,
  p,
  offset,
  dt,
  t,
  keys,
  hasWater,
  ground,
  load = 0,
  obstacles = [],
  drive = new T.Vector3(),
  site = null,
  fitted = {},
) {
  const kit = network.loadout
  const flight = kit.flight && network.adapt('flight', 7, 0, t, kit.flight)
  const swim = kit.swim && network.adapt('swim', 7, 0, t, kit.swim)
  const wet = typeof hasWater === 'function' ? hasWater(p.x, p.z) : canal(p.x, p.z - offset, hasWater)
  const before = p.y
  const top = clearance(obstacles, p.x, p.z - offset, before, rotorClearance)
  const up =
    keys.has('Space') &&
    kit.charge > 0 &&
    clearance(obstacles, p.x, p.z - offset, before + 0.1, rotorClearance) <= Math.max(ground, before)
  const down = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyX')
  const surface = ground + 0.01
  const air = flight && (up || p.y > ground + 0.001 || (wet && !swim))
  const part = air ? flight : wet && swim ? swim : null
  if (!part) {
    bot.motion = null
    bot.root.rotation.x = bot.root.rotation.z = 0
    attachMobility(bot, null)
    kit.charge = Math.min(100, kit.charge + dt * 2.7)
    p.y += clamp(ground - p.y, -dt * 3.4, dt * 3.4)
    return 0
  }
  const s = (bot.motion ??= momentum())
  if (s.mode !== part.type) {
    s.force = 0
    s.mode = part.type
  }
  s.y = before
  const env = (s.env = localFlow(atmosphere(site, t, p.x, p.z - offset), bot.flow))
  const payload = (s.payload = load * 4)
  const mass = (s.mass =
    64 +
    payload +
    2 * (fitted.arms || 0) +
    2.5 * (fitted.battery || 0) +
    1.5 * (fitted.drive || 0) +
    (flight ? flight.lift * 0.007 : 0) +
    (swim ? swim.litres * 0.055 : 0))
  const wh = s.wh
  const speed = air ? 7 : 2.9
  // On descent, center the rotor disk in narrow street corridors. Only
  // steer through the thrust controller when the pilot releases WASD.
  if (air && down && !drive.lengthSq() && obstacles.length) {
    const x = 9 * Math.round(p.x / 9) - p.x,
      z = 9 * Math.round((p.z - offset) / 9) - (p.z - offset)
    if (Math.abs(x) < 0.7) drive.x = clamp(2 * x - 0.45 * s.vx, -1, 1) / speed
    if (Math.abs(z) < 0.7) drive.z = clamp(2 * z - 0.45 * s.vz, -1, 1) / speed
  }
  const floor = top > 0 && top <= before ? top : wet ? -Math.max(1.05, site?.depth || 1.2) + ground : ground
  const result = integrate(s, dt, {
    mass,
    payload,
    env,
    rig: part,
    x: drive.x * speed,
    z: drive.z * speed,
    vertical: up ? 4.7 : down ? -4 : 0,
    floatLitres: wet && swim ? swim.litres : 0,
    floor,
    ceiling: ground + 42,
    surface,
    power: clamp(kit.charge / 6, 0, 1),
    wash: bot.flow,
  })
  p.y = s.y
  kit.charge = Math.max(
    0,
    kit.charge - (100 * (s.wh - wh)) / (110 + (flight?.cells || 0) + (swim?.cells || 0)),
  )
  drive.set(result.dx / Math.max(0.0001, dt), 0, result.dz / Math.max(0.0001, dt))
  attachMobility(bot, part, t, Math.hypot(s.vx, s.vz) > 0.25 && s.force > 3, s)
  if (!keys.has('KeyW') && !keys.has('KeyA') && !keys.has('KeyS') && !keys.has('KeyD'))
    bot.root.rotation.y += s.turnRate * dt
  const yaw = bot.root.rotation.y
  bot.root.rotation.order = 'YXZ'
  bot.root.rotation.x = (Math.cos(yaw) * s.tz + Math.sin(yaw) * s.tx) * 0.65
  bot.root.rotation.z = (Math.sin(yaw) * s.tz - Math.cos(yaw) * s.tx) * 0.65
  return 1
}
