import { applyRecovery, recoverySite } from './recovery-physics.js'
import { clearance, attachMobility } from './mobility.js'
import { rescueState } from './rescue.js'
import { pose, recoveryHands } from './robot.js'
import { V } from './parts.js'

export function exposure(weather, mass) {
  const water = weather.depth > 0.16
  const force = water ? 445 * weather.depth * weather.current ** 2 : 0.582 * weather.wind ** 2
  const ratio = force / (mass * 9.81 * (water ? 0.16 : 0.23))
  if (weather.intensity < 0.35 || ratio < 1) return null
  return { mass, water, force: Math.min(force, 5.1 * mass), ratio }
}
// Sweep a capsule along each candidate street, leaving room for the operator and the mechanic.
function lane(p, obstacles, span, other) {
  const clear = (x, z, r) =>
    Math.max(Math.abs(x), Math.abs(z)) < span - 0.65 &&
    clearance(obstacles, x, z, 0.04, r) <= 0.04 &&
    (!other || z > 1.3 || z < -2.7 || x > -0.72 || x < -8.5)
  for (const [dx, dz] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    const open = (i, d) => clear(p.x + i * dx - d * dz, p.z + i * dz + d * dx, d ? 0.48 : 0.64)
    let side = 0
    for (const s of [-1.38, 1.38, -1.19, 1.19]) {
      let ok = true
      for (let i = -2.5; i < 5.4; i += 0.3)
        if (!open(i, 0) || (i >= -0.4 && i < 4.4 && !open(i, s))) {
          ok = false
          break
        }
      if (ok) {
        side = s
        break
      }
    }
    if (side) return { dx, dz, side, px: p.x, pz: p.z }
  }
}
export function approachPath(p, end, obstacles) {
  const start = { x: Math.round(p.x), z: Math.round(p.z) }
  const queue = [start],
    seen = new Set()
  for (let i = 0; i < queue.length && i < 15000; i++) {
    const q = queue[i]
    if (Math.hypot(end.x - q.x, end.z - q.z) < 1.15) {
      const path = []
      for (let k = q; k.prev; k = k.prev) path.push({ x: k.x, z: k.z })
      return path.reverse()
    }
    for (const [x, z] of [
      [q.x - 1, q.z],
      [q.x + 1, q.z],
      [q.x, q.z - 1],
      [q.x, q.z + 1],
    ]) {
      const key = x + ',' + z
      if (seen.has(key)) continue
      seen.add(key)
      if (clearance(obstacles, x, z, 0.04, 0.67) <= 0.04) queue.push({ x, z, prev: q })
    }
  }
  return []
}
export function playerRescue(world, bot) {
  let risk = 0,
    previous,
    display = null
  function place(m, t, dt) {
    const s = rescueState(m, t),
      p = bot.root.position
    p.set(m.px + s.x * m.dx - s.z * m.dz, s.height, m.pz + s.x * m.dz + s.z * m.dx)
    bot.root.rotation.set(-s.tilt, Math.atan2(-m.dx, -m.dz), 0, 'YXZ')
    bot.step = null
    bot.motion = null
    attachMobility(bot, null)
    const limp = s.broken && m.component === 1
    pose(bot, t, 0, 0, 0, limp ? (i) => V(i > 0 ? 0.96 : -0.48, 0.97, 0.05) : null, limp ? 1 : 0, dt)
    applyRecovery(bot, m, s)
    recoveryHands(bot, s)
    return s
  }
  return {
    tick(c, t, dt, weather, keys, obstacles, span, tether) {
      const net = world.rescues,
        p = bot.root.position
      display = null
      if (previous && !net.player) {
        place(previous, t, dt)
        previous = null
        risk = 0
      }
      if (!net.player) {
        const kit = world.exchange.fitted
        const mass = 64 + 2 * kit.arms + 2.5 * kit.battery + 1.5 * kit.drive
        const hazard = exposure(weather, mass)
        const exposed =
          hazard &&
          !tether &&
          !bot.transport &&
          p.y < 0.12 &&
          !net.calls.some((a) => a.city === c.id && a.watch === c.weather.watch)
        const braced = keys.has('KeyQ')
        risk = Math.max(
          0,
          Math.min(1, risk + (exposed && !braced ? (Math.min(2, hazard.ratio) * dt) / 6 : -dt)),
        )
        if (exposed) display = { risk, braced, water: hazard.water }
        if (risk >= 1) {
          const route = lane(p, obstacles, span, c.rescue)
          if (route) {
            const { dx, dz } = route
            const flow = (hazard.water ? bot.flow?.water : bot.flow?.air) ?? bot.flow?.air
            const cross =
              flow?.x != null ? Math.max(-0.35, Math.min(0.35, (flow.z * dx - flow.x * dz) * 0.055)) : 0.118
            const { x, z } = bot.streetVelocity ?? { x: 0, z: 0 }
            net.distress(c, {
              ...route,
              ...hazard,
              gust: hazard.water ? 0 : weather.wind,
              cross,
              heading: bot.root.rotation.y + Math.atan2(dz, dx),
              vx: x * dx + z * dz,
              vz: z * dx - x * dz,
            })
          }
          if (!net.player) {
            risk = 0.7
            display.sheltered = true
          }
        }
      }
      const m = net.player
      if (!m || m.city !== c.id) return null
      recoverySite(m, obstacles, bot)
      const state = place(m, t, dt)
      display = {
        phase: state.phase,
        support: state.control,
        lineAlert: state.unpicking
          ? 'Clearing crossed line'
          : state.knotted
            ? 'Knot under load'
            : state.hits.length
              ? 'Line caught · Unit ' + state.hits[0].id
              : '',
        water: m.water,
        crew: m.crew,
        part: m.part,
        broken: state.broken,
        bends: state.bends,
        tension: Math.round(state.raised ? 0 : state.load),
        remaining: state.remaining,
        first: previous !== m,
      }
      previous = m
      return { state, m }
    },
    restore(data, t) {
      risk = data.exposure || 0
      const m = world.rescues.calls.at(-1)
      if (m && data.incident === m.start) place(m, t, 0.001)
    },
    save() {
      return { exposure: risk, incident: previous?.start }
    },
    reset() {
      risk = 0
      display = null
      previous = null
    },
    get display() {
      return display
    },
  }
}
