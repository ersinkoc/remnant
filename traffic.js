// Distances run clockwise around each freight circuit. Keep queueing local
// to the scene, without changing the colony's job ledger when a camera opens.
const gap = 3.12
const wrap = (d, n) => ((d % n) + n) % n
export function point(r, d) {
  const u = wrap(d, 8 * r),
    edge = Math.floor(u / (2 * r)) % 4
  const a = u - edge * 2 * r - r
  return { x: [a, r, -a, -r][edge], z: [-r, a, r, -a][edge], edge }
}
export function admit(traffic, run, visitor) {
  const { r, edge, within, leg } = run
  const target = 2 * r * (edge + Math.min(1, within / leg))
  let d = target
  for (let i = 0; i < 200; i++) {
    const p = point(r, d)
    if (
      !traffic.some((v) => v.r === r && Math.min(wrap(v.d - d, 8 * r), wrap(d - v.d, 8 * r)) < gap) &&
      (!visitor || Math.hypot(p.x - visitor.x, p.z - visitor.z) > 2.24)
    )
      break
    d -= 0.25
  }
  return { r, d, stop: d === target ? Math.max(0, within - leg) : 0, speed: 0 }
}
export function advanceTraffic(traffic, visitor, dt, responders = []) {
  const hazards = visitor ? [visitor, ...responders] : responders
  // Read every leader's old position before advancing any follower.
  for (const u of traffic) {
    const { d, r } = u
    const nextStop = (Math.floor((d + 0.000001) / (2 * r)) + 1) * 2 * r
    if (u.tripped) {
      u.speed = 0
      u.delta = 0
      continue
    }
    if (u.stop > 0) {
      u.stop += dt
      if (u.stop >= 4) u.stop = 0
      u.delta = 0
      u.speed = 0
      continue
    }
    let room = nextStop - d
    for (const v of traffic) if (v !== u && r === v.r) room = Math.min(room, wrap(v.d - d, 8 * r) - gap)
    for (const visitor of hazards)
      if (visitor.y < 3) {
        const p = point(r, d)
        const dist = Math.hypot(p.x - visitor.x, p.z - visitor.z)
        const ahead = point(r, d + 0.01)
        if (Math.hypot(ahead.x - visitor.x, ahead.z - visitor.z) < dist) room = Math.min(room, dist - 2.2)
      }
    // Reserve stopping distance on approach, including a full-load turn.
    u.speed = Math.min(
      u.speed + dt * 4,
      ((2 * r) / u.leg) * 1.065 * (1 - (u.slow || 0)),
      Math.sqrt(Math.max(0, room) * 8),
    )
    u.delta = Math.max(0, Math.min(room, u.speed * dt))
    if (nextStop - d - u.delta < 1e-6) {
      u.delta = nextStop - d
      u.stop = Number.EPSILON
    }
  }
  for (const u of traffic) u.d += u.delta
}
export function location(u) {
  const p = point(u.r, u.d)
  const edge = u.stop ? (p.edge + 3) % 4 : p.edge
  const turn = Math.min(1, Math.max(0, (u.stop - 3) / 1))
  const yaw = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][edge] - (turn * turn * (3 - 2 * turn) * Math.PI) / 2
  return { ...p, edge, yaw }
}
