// Rescue clocks are independent of rendering. Only completed player
// interventions are journalled. Weather and crew assignments replay by seed.
import { recoveryMotion } from './recovery-physics.js'
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const smooth = (x) => {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
const modules = ['Drive motor', 'Shoulder actuator', 'Power regulator', 'Optical sensor']
export const jobs = ['Secure tow line', 'Replace module', 'Restart power']
export function rescueState(m, t) {
  if (!m) return null
  const age = Math.max(0, t - m.start)
  const [secure, towed, fixed, online, end] = m.deadlines

  const tow = smooth((t - secure) / (towed - secure))
  const motion = recoveryMotion(m, t)

  const phase =
    t < m.start
      ? 'Storm patrol'
      : age < 8
        ? m.water
          ? 'Swept away'
          : 'Knocked down'
        : t < secure
          ? 'Securing line'
          : t < towed
            ? 'Winching'
            : t < fixed
              ? 'Replacing module'
              : t < online
                ? 'Restarting'
                : (motion.control?.phase ?? 'Planting hands')
  const job = age < 8 ? -1 : t < secure ? 0 : t < towed ? -1 : t < fixed ? 1 : t < online ? 2 : -1
  const active = job >= 0 && !m.aid.includes(job) && m.deadlines[[0, 2, 3][job]] - t >= 4
  return {
    ...motion,
    phase,
    job,
    active,
    tow,
    broken: t >= m.start && t < fixed,

    remaining: Math.max(0, Math.ceil(end - t)),
  }
}

export class RescueNetwork {
  constructor(world) {
    this.world = world
    this.since = 0
    this.current = new Map()
    this.queue = new Map()
    this.actions = []
    this.history = []
    this.calls = []
    this.replay = []
    this.player = null
    this.counts = { swept: 0, falls: 0, saved: 0, assisted: 0 }
  }
  schedule(m, at) {
    if (!this.queue.has(at)) this.queue.set(at, [])
    this.queue.get(at).push(m)
  }
  prepare(c, w, t) {
    if (t < this.since || !c.lab) return
    const water = w.depth > 0.16
    const free = c.workers.filter((a) => !a.route && a.id !== w.unit && !a.response)
    if (free.length < 3 || (!water && w.gust < 17)) return
    const victim = free.pop()
    const mass = 72 + (victim.id % 29)
    const current = (c.field?.site.current || 0.32) + w.rain * 0.012 + w.depth * 0.75
    const force = water ? 500 * w.depth * 0.89 * current ** 2 : 0.5 * 1.225 * 0.95 * w.gust ** 2
    const resistance = mass * 9.81 * (water ? 0.13 : 0.226)
    if (force < resistance) return
    const start = t + 48
    const crew = free.slice(-2).map((a) => a.id)

    const component = (victim.id + c.seed + Math.abs(w.front)) % modules.length
    const m = {
      city: c.id,
      start,
      victim: victim.id,
      crew,
      water,
      mass,
      force: clamp(force, 1.8 * mass, 5.1 * mass),
      hook: 17,
      gust: water ? 0 : w.gust,
      // Stage on the cross street when approaching from the southern depot.
      anchor: c.id % 3 === 0 ? -12.35 : c.id % 2 ? -8.24 : -7.15,
      anchorZ: c.id % 3 === 0 ? 0 : c.id % 2 ? 3.08 : 0,
      origin: water ? -5.4 : -4.6,
      component,
      part: modules[component],
      aid: [],
      deadlines: [42, 60, 99, 126, 135].map((d) => start + d),
    }
    c.rescue = m
    for (const a of c.workers) if (a.id === victim.id || crew.includes(a.id)) a.response = t
    this.schedule(m, start)
  }
  note(m, time, message) {
    this.history.unshift({ city: m.city, victim: m.victim, crew: m.crew, time, message })
    if (this.history.length > 3) this.history.pop()
  }
  distress(c, input) {
    if (this.player || (this.calls.at(-1)?.watch === c.weather.watch && this.calls.at(-1)?.city === c.id))
      return
    const free = c.workers.filter((w) => !w.route && w.response == null && w.id !== c.weather.unit)
    if (free.length < 2) return
    const component = (Math.floor(input.force) + c.id + Math.abs(c.weather.front)) % 4
    const start = this.world.age
    const m = {
      ...input,
      city: c.id,
      watch: c.weather.watch,
      start,
      component,
      part: modules[component],
      victim: 7,
      crew: free.slice(0, 2).map((w) => w.id),
      origin: 0,
      anchor: -2.45,
      hook: 13,
      aid: [],
      deadlines: [16, 24, 31, 36, 42].map((d) => Math.ceil((start + d) / 3) * 3),
    }
    this.begin(m)
    return m
  }
  begin(m) {
    const c = this.world.cities[m.city - 1]
    this.calls.push(m)
    this.player = m
    for (const w of c.workers) if (m.crew.includes(w.id)) w.response = m.start
    this.note(m, m.start, 'Unit 07 · ' + m.part + ' offline')
  }
  step(t) {
    const p = this.player
    if (p && t >= p.deadlines[4]) {
      for (const w of this.world.cities[p.city - 1].workers)
        if (p.crew.includes(w.id)) {
          w.downtime = (w.downtime || 0) + t - w.response
          w.rescues = (w.rescues || 0) + 1
          delete w.response
        }
      this.note(p, t, 'Unit 07 recovered · ' + p.part + ' replaced')
      this.player = null
    }
    const events = this.queue.get(t)
    if (!events) return
    this.queue.delete(t)
    for (const m of events) {
      const c = this.world.cities[m.city - 1]
      if (c.rescue !== m) continue
      const victim = c.workers.find((a) => a.id === m.victim)
      if (t === m.start) {
        this.current.set(c.id, m)
        this.counts[m.water ? 'swept' : 'falls']++
        victim.failedPart = m.part
        victim.failures = (victim.failures || 0) + 1
        this.note(m, t, (m.water ? 'Flood' : 'Storm') + ' · ' + m.part + ' offline')
        for (const a of this.actions) if (a.city === m.city && a.start === t) this.apply(m, a)
        this.schedule(m, m.deadlines[4])
      } else if (t === m.deadlines[4]) {
        for (const a of c.workers)
          if (a.id === m.victim || m.crew.includes(a.id)) {
            a.downtime = (a.downtime || 0) + t - a.response
            delete a.response
            if (a.id !== m.victim) a.rescues = (a.rescues || 0) + 1
          }
        delete victim.failedPart
        this.current.delete(c.id)
        delete c.rescue
        this.counts.saved++
        if (m.aid.length) this.counts.assisted++
        this.note(m, t, m.part + ' replaced · Operational' + (m.aid.length ? ' · Unit 07 assisted' : ''))
      }
    }
  }
  apply(m, a) {
    const i = [0, 2, 3][a.job]
    const gain = Math.floor((m.deadlines[i] - Math.max(a.at, m.start + 17) - 1) / 3) * 3
    if (gain <= 0 || m.aid.includes(a.job)) return false
    for (let n = i; n < m.deadlines.length; n++) m.deadlines[n] -= gain
    m.aid.push(a.job)
    return true
  }
  assist(c, job, p) {
    const m = this.current.get(c.id)
    const at = this.world.age
    const state = rescueState(m, at)
    if (
      !state?.active ||
      state.job !== job ||
      Math.hypot(p.x - state.point, p.z - state.pointZ) > 2.8 ||
      p.y > 0.25
    )
      return false
    const action = { city: c.id, start: m.start, at, job }
    if (!this.apply(m, action)) return false
    this.actions.push(action)
    this.schedule(m, m.deadlines[4])
    return true
  }
  save() {
    return {
      since: this.since,
      calls: this.calls.slice(),
      ...this.counts,
      active: this.current.size,
      history: this.history.slice(),
      actions: this.actions.slice(),
    }
  }
}
