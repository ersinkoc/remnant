// SI units. Local axes are east, up and south. Angular state tracks the
// horizontal tilt of the thrust vector in the world frame.
export const gravity = 9.81
const clamp = (v, a, b) => Math.max(a, Math.min(v, b))
export function atmosphere(site, t, x = 0, z = 0) {
  const wind = site?.wind ?? 2.3
  const angle = (site?.width ?? 10) * 2.1 + 0.31 * Math.sin(t * 0.19)
  const gust = wind * (1 + 0.31 * Math.sin(t * 0.83 + x * 0.11) + 0.16 * Math.sin(t * 1.67 + z * 0.13))
  return { wx: Math.cos(angle) * gust, wz: Math.sin(angle) * gust, cx: 0, cz: site?.current ?? 0.32 }
}
export function localFlow(env, wash) {
  const air = wash?.air,
    water = wash?.water
  if (air) Object.assign(env, { wx: air.x, wy: air.y, wz: air.z, airCurl: air.curl })
  if (water) Object.assign(env, { cx: water.x, cy: water.y, cz: water.z, curl: water.curl })
  return env
}
export function momentum() {
  return { vx: 0, vy: 0, vz: 0, tx: 0, tz: 0, rx: 0, rz: 0, force: 0, watts: 0, wh: 0, buoyancy: 0 }
}
export function displacement(depth, r) {
  const c = clamp(depth / r, -1, 1)
  return 0.5 + (Math.asin(c) + c * Math.sqrt(1 - c * c)) / Math.PI
}
export function rotorArea(lift) {
  return 4 * Math.PI * (0.24 + (0.1 * Math.min(2100, lift)) / 2100) ** 2
}
export function shaftPower(thrust, area) {
  return (thrust * Math.sqrt(thrust / (2 * 1.225 * area))) / 0.72
}
// Semi-implicit Euler. The control system requests acceleration. Rotor
// torque, available thrust and shaft power limit the delivered acceleration.
export function integrate(s, dt, c) {
  const { mass, env, rig } = c
  const count = Math.max(1, Math.ceil(dt * 120)),
    h = dt / count
  const startY = s.y
  let dx = 0,
    dz = 0
  for (let i = 0; i < count; i++) {
    const ux = env.wx - s.vx,
      uz = env.wz - s.vz
    const uy = (env.wy || 0) - s.vy
    const drag = 0.5 * 1.225 * (0.76 + c.payload * 0.006) * Math.hypot(ux, uz, uy)
    let fx = drag * ux,
      fz = drag * uz,
      fy = -mass * gravity + drag * uy
    s.watts = 0
    s.buoyancy = 0
    if (c.wash) {
      const area = rig.type === 'flight' ? 0.55 : 0.82
      fx += area * c.wash.fx
      fz += area * c.wash.fz
      fy -= 0.46 * c.wash.down
    }
    const flying = rig.type === 'flight'
    const power = c.power ?? 1
    if (flying && c.floatLitres) {
      const radius = Math.sqrt(c.floatLitres / 1000 / Math.PI / 2.65)
      const submerged = displacement(c.surface + (c.wash?.wave || 0) - s.y - 0.68, radius)
      s.buoyancy = c.floatLitres * gravity * submerged
      fy += s.buoyancy - 500 * submerged * s.vy
    }
    if (flying) {
      const area = rotorArea(rig.lift)
      const available = power * (rig.motorW ?? shaftPower(rig.lift, area))
      let ceiling = Math.min(rig.lift, Math.cbrt((available * 0.72) ** 2 * 2 * 1.225 * area))
      const climb = Math.max(0, s.vy)
      if (climb > 0)
        ceiling = Math.min(ceiling, available / (Math.sqrt(ceiling / (2 * 1.225 * area)) / 0.72 + climb))
      const ay = clamp((c.vertical - s.vy) * 4, -6, 6)
      const vertical = mass * (gravity + ay)
      const ax = clamp((c.x - s.vx) * 1.75, -6, 6)
      const az = clamp((c.z - s.vz) * 1.75, -6, 6)
      const inertia = mass * 0.26 + c.payload * 0.44
      const leverage = clamp(ceiling * 0.17, 0, 320)
      for (const axis of ['x', 'z']) {
        const target = Math.atan2((axis === 'x' ? ax : az) * mass, vertical)
        const angle = 't' + axis,
          omega = 'r' + axis
        const torque = clamp((target - s[angle]) * 920 - s[omega] * 225, -leverage, leverage)
        s[omega] += (h * (torque - 0.65 * s[omega])) / inertia
        s[angle] = clamp(s[angle] + h * s[omega], -0.64, 0.64)
      }
      const nx = Math.tan(s.tx),
        nz = Math.tan(s.tz),
        norm = Math.hypot(1, nx, nz)
      const demand = Math.min(ceiling, vertical * norm)
      s.force += (demand - s.force) * (1 - Math.exp(-h * 17))
      const thrust = s.force / norm
      fx += thrust * nx
      fy += thrust
      fz += thrust * nz
      s.watts = power ? Math.min(available, shaftPower(s.force, area) + climb * thrust) + 65 : 0
    } else {
      const radius = Math.sqrt(rig.litres / 1000 / Math.PI / (c.length ?? 2.65))
      const depth = c.surface + (c.wash?.wave || 0) - (s.y + (c.center ?? 0.68))
      const fraction = displacement(depth, radius)
      const wet = clamp((depth + radius + 0.14) / (0.14 + radius), 0, 1)
      s.buoyancy = 1000 * gravity * rig.litres * 0.001 * fraction
      fy +=
        s.buoyancy +
        Math.min(rig.lift || 0, (c.assist || 0) * mass * gravity) * power -
        wet * ((s.vy - (env.cy || 0)) * 490 + 175 * s.vy * Math.abs(s.vy))
      const vx = env.cx - s.vx,
        vz = env.cz - s.vz
      const flow = Math.hypot(vx, vz)
      const resistance = 0.5 * 1000 * (0.041 + 0.061 * fraction) * flow * wet
      fx += resistance * vx
      fz += resistance * vz
      const x = (c.x - s.vx) * mass * 2,
        z = (c.z - s.vz) * mass * 2
      const requested = Math.hypot(x, z)
      const maxW = rig.motorW ?? rig.jet * 6
      const limit = Math.min(rig.jet, (maxW * 0.65) / (flow + 1.6)) * wet * power
      s.force += (Math.min(requested, limit) - s.force) * (1 - Math.exp(-h * 10))
      fx += (x * s.force) / Math.max(0.001, requested)
      fz += (z * s.force) / Math.max(0.001, requested)
      s.watts = power
        ? 45 +
          (s.force * (flow + 1.6)) / 0.65 +
          shaftPower((c.assist || 0) * mass * gravity, rotorArea(rig.lift || 0))
        : 0
      s.tx += (clamp(vx * 0.04, -0.15, 0.15) - s.tx) * h * 4
      s.tz += (clamp(vz * 0.04, -0.15, 0.15) - s.tz) * h * 4
    }
    // A submerged body tends towards half the local vorticity. A heading
    // servo resists the turn, with slower recovery under load.
    const spin = flying ? (env.airCurl || 0) * 0.05 : (env.curl || 0) * 0.5
    const coupling = flying ? 0.8 : 3.6
    s.turnRate =
      (s.turnRate || 0) + (h * (coupling * (spin - (s.turnRate || 0)) - 2.8 * (s.turnRate || 0)) * 80) / mass
    s.yawSlip = clamp((s.yawSlip || 0) + h * (s.turnRate - 1.6 * (s.yawSlip || 0)), -0.43, 0.43)
    s.wh += (s.watts * h) / 3600
    s.vx += (h * fx) / mass
    s.vy += (h * fy) / mass
    s.vz += (h * fz) / mass
    s.y += h * s.vy
    if (s.y < c.floor) {
      s.y = c.floor
      s.vy = Math.max(0, s.vy)
    }
    if (s.y > c.ceiling) {
      s.y = c.ceiling
      s.vy = Math.min(0, s.vy)
    }
    dx += h * s.vx
    dz += h * s.vz
  }
  return { dx, dz, dy: s.y - startY }
}

// A route is a guidance target, not a velocity override. The pilot tracks
// moving waypoints with finite thrust and corrects cross-track drift.
export function track(body, t, goal, rig, site, mass, payload, options = {}) {
  const airborne = rig?.type === 'flight'
  const floor = options.ground ?? 0.04
  if (!rig) {
    // Roll onto the dock without snapping to a timetable coordinate.
    const prev = body.guidance
    if (prev && t > prev.t && t - prev.t < 0.35) {
      const step = t - prev.t
      const blend = Math.exp(-step * 6)
      const deltaX = (prev.x - prev.gx) * blend,
        deltaZ = (prev.z - prev.gz) * blend
      const deltaY = (prev.y - prev.gy) * blend
      if (Math.hypot(deltaX, deltaZ, deltaY) > 0.004) {
        return (body.guidance = {
          ...prev,
          t,
          mode: 'dock',
          x: goal.x + deltaX,
          y: goal.y + deltaY,
          z: goal.z + deltaZ,
          gx: goal.x,
          gy: goal.y,
          gz: goal.z,
          tx: prev.tx * blend,
          tz: prev.tz * blend,
        })
      }
    }
    body.guidance = null
    return goal
  }
  let s = body.guidance
  if (!s || s.mode !== rig.type || t < s.t || t - s.t > 0.35) {
    s = body.guidance = {
      ...momentum(),
      mode: rig.type,
      t,
      x: goal.x,
      z: goal.z,
      y: goal.y,
      gx: goal.x,
      gz: goal.z,
      gy: goal.y,
      force: airborne ? Math.min(mass * gravity, rig.lift) : 0,
    }
  }
  const dt = t - s.t
  if (dt > 0) {
    const env = localFlow(atmosphere(site, t, s.x, s.z), body.flow)
    const vx = (goal.x - s.gx) / dt,
      vz = (goal.z - s.gz) / dt,
      vy = (goal.y - s.gy) / dt
    if (!s.started) {
      s.vx = vx
      s.vz = vz
      s.started = true
    }
    const result = integrate(s, dt, {
      mass,
      payload,
      env,
      rig,
      x: clamp(vx + 2.6 * (goal.x - s.x), -6, 6),
      z: clamp(vz + 2.6 * (goal.z - s.z), -6, 6),
      vertical: clamp(vy + 3.1 * (goal.y - s.y), -4.8, 5),
      floor: airborne ? floor : (options.bed ?? -1.15),
      ceiling: 50,
      surface: floor + 0.008,
      center: options.center,
      length: options.length,
      assist: options.assist,
      wash: body.flow,
    })
    s.x += result.dx
    s.z += result.dz
    s.gx = goal.x
    s.gy = goal.y
    s.gz = goal.z
    s.t = t
  }
  return s
}
