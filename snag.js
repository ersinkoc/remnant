import { Vector3 as V } from 'three'
import { applyRecovery, recoverySite, recoveryMotion, ropeBodies } from './recovery-physics.js'
import { recoveryHands, pose } from './robot.js'
import { attachMobility } from './mobility.js'

function joint(bot, node) {
  return node.position.clone().applyQuaternion(bot.root.quaternion).add(bot.root.position)
}
function local(m, p) {
  const x = p.x - (m.px ?? 0),
    z = p.z - (m.pz ?? 0),
    dx = m.dx ?? 1,
    dz = m.dz ?? 0
  return new V(x * dx + z * dz, p.y, z * dx - x * dz)
}
export function bodiesNear(m, s, actors, t) {
  const limbs = []
  if (s.rope.length)
    for (const { id, bot } of actors) {
      if (m.crew.includes(id) || id === m.victim || !bot.root.visible || bot.root.position.y > 1.3) continue
      const base = local(m, bot.root.position)
      if (!s.rope.some((p) => Math.hypot(p.x - base.x, p.z - base.z) < 1.9)) continue
      const add = (name, a, b, radius) => limbs.push({ id, name, a: local(m, a), b: local(m, b), radius })
      const core = joint(bot, bot.body)
      add('body', core, new V(0, 0.64, 0).applyQuaternion(bot.root.quaternion).add(core), 0.34)
      if (bot.motor) add('drive', bot.root.position, core, 0.47)
      for (const l of bot.limbs) {
        if (!bot.motor) {
          add('shin' + l.i, joint(bot, l.foot), joint(bot, l.shin), 0.142)
          add('thigh' + l.i, joint(bot, l.shin), joint(bot, l.thigh), 0.14)
        }
        add('arm' + l.i, joint(bot, l.arm), joint(bot, l.fore), 0.12)
        add('fore' + l.i, joint(bot, l.fore), joint(bot, l.hand), 0.112)
      }
    }
  ropeBodies(m, limbs, t)
}
export function snagThreshold(speed, mass, duration, load, depth) {
  const drag = Math.min(680, load + depth * 2900)
  return speed > 0.42 && duration > 0.046 && drag * duration * speed > mass * 0.19
}
export function tangle(actors, m, s, t, dt, obstacles) {
  for (const a of actors) {
    if (a.trip || a.immune > t || a.bot.motor || a.bot.root.position.y > 0.38) continue
    const hit = s.hits.find((h) => h.id === a.id)
    if (!hit || !/^(shin|thigh)/.test(hit.name)) {
      a.drag = Math.max(0, (a.drag || 0) - dt * 2)
      continue
    }
    const p = a.bot.root.position
    const velocity = a.bot.streetVelocity || new V()
    const speed = Math.hypot(velocity.x, velocity.z)
    a.drag = (a.drag || 0) + dt
    if (a.unit?.route) a.unit.route.snagDrag = 0.14
    if (!snagThreshold(speed, a.mass, a.drag, s.load, hit.depth)) continue
    const horizontal = Math.abs(velocity.x) > Math.abs(velocity.z)
    const dx = horizontal ? Math.sign(velocity.x) : 0,
      dz = horizontal ? 0 : Math.sign(velocity.z)
    const brake = Math.min(28, a.mass * speed * 0.27 + s.load * 0.04)
    const trip = (a.trip = {
      trip: true,
      city: m.city,
      victim: a.id,
      px: p.x,
      pz: p.z,
      dx,
      dz,
      origin: 0,
      heading: a.bot.root.rotation.y + Math.atan2(dz, dx),
      caught: hit.name,
      brake,
      vx: velocity.x * dx + velocity.z * dz,
      vz: velocity.z * dx - velocity.x * dz,
      mass: a.mass,
      start: t,
      water: m.water,
      force: brake * 4,
      cross: 0,
      hook: Infinity,
      deadlines: [Infinity, Infinity, Infinity, t + 2.25],
    })
    a.drag = 0
    if (a.unit?.route) a.unit.route.tripped = true
    a.state = null
    recoverySite(trip, obstacles, a.bot)
  }
}
export function updateTrip(a, t, dt) {
  if (!a.trip) return
  const { bot, trip, unit } = a
  const s = recoveryMotion(trip, t)
  if (unit) {
    unit.role = s.control?.phase || 'Caught in tow line'
    unit.cargo.visible = unit.platform.visible = false
  }
  bot.step = null
  bot.crate = null
  attachMobility(bot, null)
  pose(bot, t, 0, 0, 0, null, 0, dt)
  applyRecovery(bot, trip, s)
  recoveryHands(bot, s)
  a.state = s
  if (s.raised) {
    a.immune = t + 3
    a.trip = null
    bot.root.rotation.set(0, bot.root.rotation.y, 0, 'YXZ')
    bot.step = null
    if (unit?.route) {
      unit.route.tripped = false
      unit.route.speed = 0
      unit.resume = bot.root.position.clone()
    }
  }
}
