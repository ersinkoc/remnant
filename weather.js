// Each front moves one map cell east every 18 seconds and north every
// 12 seconds. The same seed, coordinates and clock drive the server and view.
const period = 600
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
function sample(seed, a, b) {
  let x = seed ^ Math.imul(a, 1597334677) ^ Math.imul(b, 3812015801)
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
export function localWeather(c, t) {
  const w = c.weather
  const site = c.field?.site
  const base = site?.wind ?? 2.3
  const elapsed = t - w.watch
  const inside = elapsed >= 0 && elapsed < 162
  const intensity = inside ? clamp(Math.min(elapsed / 69, (162 - elapsed) / 70), 0, 1) : 0
  const rain = w.rain * intensity
  const wind = base * (0.85 + 0.22 * Math.sin(t * 0.017 + c.x * 0.4)) + w.gust * intensity
  const depth = inside ? w.depth * clamp(Math.min((elapsed - 32) / 50, (162 - elapsed) / 65), 0, 1) : 0
  const repair = w.repair > t
  const alert = inside && w.gust >= 10 && elapsed < 42
  const status = alert
    ? 'Storm watch'
    : depth > 0.12
      ? 'Flood'
      : intensity > 0.35 && w.gust >= 10
        ? 'Storm'
        : repair
          ? 'Repairs'
          : rain > 1
            ? 'Rain'
            : 'Clear'
  return {
    status,
    rain,
    wind,
    depth,
    alert,
    repair,
    intensity,
    current: (site?.current ?? 0.32) + rain * 0.012 + depth * 0.75,
    next: inside ? 162 - elapsed : w.watch - t,
  }
}
export const defenses = ['Storm braces', 'Flood gates']
export class Weather {
  constructor(world) {
    this.world = world
    this.since = 0
    this.queue = new Map()
    this.proven = [null, null]
    this.totals = {
      storms: 0,
      floods: 0,
      damage: 0,
      repaired: 0,
      designs: 0,
      shared: 0,
      prevented: 0,
      lost: 0,
    }
    this.latest = []
  }
  schedule(c, t, stage) {
    const bucket = this.queue.get(t)
    c.weather.stage = stage
    if (bucket) bucket.push(c)
    else this.queue.set(t, [c])
  }
  add(c) {
    const origin = this.since + (this.since ? 24 : 120) + c.x * 18 + c.z * 12
    const front = Math.ceil((Math.max(75, c.founded, this.since) - origin) / period)
    const w = (c.weather = {
      watch: origin + front * period,
      front,
      damage: 0,
      repair: 0,
      depth: 0,
      rain: 0,
      gust: 0,
      reserve: 14,
      plans: [null, null],
      incidents: 0,
      avoided: 0,
      history: [],
      target: -1,
    })
    this.schedule(c, w.watch, 0)
  }
  note(c, t, message) {
    const w = c.weather
    const row = { time: t, city: c.id, unit: w.unit || null, message }
    w.history.unshift(row)
    if (w.history.length > 5) w.history.pop()
    this.latest.unshift(row)
    if (this.latest.length > 12) this.latest.pop()
  }
  next(c) {
    const w = c.weather
    w.ready = false
    w.front++
    w.watch += period
    w.depth = w.rain = w.gust = 0
    this.schedule(c, w.watch, 0)
  }
  step(t) {
    const batch = this.queue.get(t)
    if (!batch) return
    this.queue.delete(t)
    for (const c of batch) {
      const w = c.weather
      if (w.stage === 0) this.forecast(c, w, t)
      else if (w.stage === 1) this.hit(c, w, t)
      else if (w.stage === 2) this.next(c)
      else this.restore(c, w, t)
    }
  }
  forecast(c, w, t) {
    const world = this.world
    const region = Math.floor((c.z - c.x) / 6)
    const core = sample(world.seed, w.front, region)
    const pressure = w.front === 0 ? 0.85 : 0.57 * core + 0.43 * sample(world.seed, w.front, 42)
    const gust = sample(c.seed, w.front, 51)
    w.gust = pressure < 0.34 ? 4 : Math.round(4 + pressure * 16 + gust * 5)
    w.rain = Math.round(pressure * (20 + sample(world.seed, w.front, region + 800) * 64))
    const river = c.field?.site?.depth || 0
    w.runoff = Math.max(0, w.rain * 0.013 + river * 0.105 + [0, 0.23, -0.27, 0.09, -0.09][c.type] - 0.57)
    w.reserve = Math.min(48, w.reserve + Math.round(c.sunlight * 1.6) + c.workers.length)
    const worker = c.workers.length ? c.workers[Math.abs(w.front + c.id) % c.workers.length] : null
    w.unit = (
      c.workers.find((a) => !a.route && a.id >= worker?.id) ||
      c.workers.find((a) => !a.route) ||
      worker
    )?.id
    w.ready = !!worker && w.gust >= 10 && w.reserve >= 3
    if (w.ready) w.reserve -= 3
    // Exposure fatigues installations. Long-lived cities still need service.
    for (const plan of w.plans) if (plan) plan.strength *= 0.984
    w.depth = Math.max(0, w.runoff - (w.plans[1]?.strength || 0) * (w.ready ? 1 : 0.4))
    world.rescues.prepare(c, w, t)
    this.schedule(c, t + 42, 1)
  }
  hit(c, w, t) {
    const total = this.totals
    if (w.gust >= 10) total.storms++
    if (w.depth > 0.12) total.floods++
    const wind = Math.max(0, (w.gust - 12) * 0.067)
    const bare = wind + w.runoff
    const residual = Math.max(0, wind - (w.plans[0]?.strength || 0)) + w.depth
    const risk = Math.max(0, residual - (w.ready ? 0.18 : 0))
    const threshold = 0.39 + sample(c.seed, w.front, 9) * 0.26
    if (bare > threshold && risk <= threshold) {
      total.prevented++
      w.avoided++
    }
    for (let i = 0; i < 2; i++) {
      const plan = w.plans[i]
      if (!plan || (i ? w.runoff : wind) < 0.18 || plan.strength < 0.18) continue
      const record = this.proven[i]
      if (!record || plan.strength > record.strength) this.proven[i] = { ...plan }
    }
    if (risk <= threshold || !c.buildings.length || !c.workers.length) {
      this.schedule(c, t + 120, 2)
      return
    }
    if (!w.unit) w.unit = c.workers[0].id
    w.kind = w.depth > wind - (w.plans[0]?.strength || 0) ? 1 : 0
    const preferred = w.kind ? [0, 3, 4, 5] : [1, 6, 9, 11]
    let target = Math.floor(sample(c.seed, w.front, 23) * c.buildings.length)
    for (let i = 0; i < c.buildings.length; i++) {
      const j = (target + i) % c.buildings.length
      if (preferred.includes(c.buildings[j])) {
        target = j
        break
      }
    }
    w.target = target
    w.damage = Math.min(95, Math.ceil(12 + 55 * (risk - threshold)))
    w.incidents++
    total.damage++
    // Preserve energy committed to freight and new routes. Maintenance
    // consumes emergency storage first, then uncommitted grid surplus.
    const loss = c.next === null ? Math.min(Math.max(0, c.stock[2] - 110), Math.ceil(w.damage * 0.24)) : 0
    c.stock[2] -= loss
    total.lost += loss
    w.loss = loss
    const cost = Math.ceil(w.damage * 0.26)
    const shortage = Math.max(0, cost - w.reserve)
    w.reserve = Math.max(0, w.reserve - cost)
    w.repair = t + 120 + 3 * Math.ceil((w.damage + shortage * 4) / (1 + Math.sqrt(c.workers.length)))
    this.note(
      c,
      t,
      (w.kind ? 'Flood' : 'Wind') +
        ' damage · site ' +
        (target + 1) +
        ' · ' +
        w.damage +
        '%' +
        (loss ? ' · ' + loss + ' kWh lost' : ''),
    )
    this.schedule(c, w.repair, 3)
  }
  restore(c, w, t) {
    const total = this.totals
    total.repaired++
    const worker = c.workers.find((a) => a.id === w.unit)
    if (worker) worker.repairs = (worker.repairs || 0) + 1
    this.note(c, t, 'Repaired site ' + (w.target + 1) + (w.loss ? ' · ' + w.loss + ' kWh lost' : ''))
    w.damage = 0
    w.repair = 0
    const slot = w.kind
    if (c.lab) {
      const prior = w.plans[slot]
      const shared = this.proven[slot]
      const parent = shared && shared.strength > (prior?.strength || 0) ? shared : prior
      const demand = slot ? w.runoff : Math.max(0, (w.gust - 12) * 0.067)
      // Vary installed area and the number of sections. Compare
      // measured protection on this event with the cost of running it.
      let best = prior,
        score = prior ? Math.min(demand, prior.strength) - prior.cost * 0.003 : -Infinity
      for (let j = 0; j < 6; j++) {
        const span = clamp(
          (parent?.span || demand * 0.56) + sample(c.seed, w.front, j + 101) * 0.27 - 0.05,
          0.12,
          1.22,
        )
        const count = 2 + Math.floor(sample(c.seed, w.front, j + 120) * 7)
        const cost = Math.ceil(span * count * 1.45)
        if (cost > w.reserve) continue
        const strength = span * (0.62 + count * 0.071)
        const value = Math.min(demand, strength) - cost * 0.003
        if (value > score && strength > (prior?.strength || 0) + 0.01) {
          best = { span, count, strength, cost }
          score = value
        }
      }
      if (best && best !== prior) {
        best.id = ++total.designs
        best.author = w.unit
        best.city = c.id
        best.parent = parent?.id || 0
        best.generation = (parent?.generation || 0) + 1
        if (parent && parent.city !== c.id) total.shared++
        w.reserve -= best.cost
        w.plans[slot] = best
        this.note(
          c,
          t,
          'Built ' + defenses[slot] + ' D-' + best.id + (best.parent ? ' from D-' + best.parent : ''),
        )
      }
    }
    this.next(c)
  }
  save() {
    return { since: this.since, ...this.totals, recent: this.latest.slice(0, 5) }
  }
}
