import { shaftPower, rotorArea } from './dynamics.js'
// A field robot is a laboratory instrument operated by a city's workers.
// The planner tests forces on each segment, including the heavier return leg.
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const traits = ['litres', 'jet', 'lift', 'grip', 'cells']
const limits = [175, 400, 2100, 1.9, 110]
export const stockRig = { litres: 0, jet: 0, lift: 0, grip: 0.34, cells: 10 }
function rng(seed) {
  let x = seed
  return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296
}
export function terrainScan(city) {
  const r = rng(city.seed)
  const wet = city.id === 1 || city.type === 1 || r() < 0.65
  const depth = wet ? 1.2 + 2 * r() : 0
  const width = 10 + 6 * r()
  const current = wet ? (city.id === 1 ? 0.4 : 3 * r()) : 0
  const ridge = city.id === 1 ? 0 : r() < 0.32 ? 1 + 2 * r() : 0
  const slip = wet ? 0.18 : 0.55 + 0.75 * r()
  return {
    depth,
    width,
    current,
    ridge,
    slip,
    payload: 8 + Math.floor(23 * r()),
    wind: r() * 4,
    reach: 1.75 + r() * 1.45,
  }
}
// Synthesize a nested boom from the measured gap and bending moment.
// Inherit the actuator pitch, then resize and taper each successive sleeve.
function retrieval(s, previous, r) {
  const pitch = clamp(previous ? previous.pitch + (r() - 0.5) * 0.09 : 0.26 + r() * 0.24, 0.24, 0.52)
  const n = Math.ceil(s.reach / pitch)
  const stroke = s.reach / n
  const sleeves = Array.from({ length: n }, (_, i) => {
    const torque = (s.reach - i * stroke) * s.payload * 9.81
    return { stroke, radius: 0.022 + 0.004 * (n - i) + Math.cbrt(torque) * 0.003 }
  })
  const mass = sleeves.reduce((sum, v) => sum + v.radius * v.stroke * 12 + 0.23, 0)
  return { pitch, sleeves, mass }
}
export function evaluate(g, s) {
  const mass =
    53 +
    (g.tool?.mass || 0) +
    g.litres * 0.13 +
    g.jet * 0.025 +
    g.lift * 0.012 +
    g.cells * 0.11 +
    g.grip * 4 +
    s.payload
  const weight = mass * 9.81
  const speed = s.width / 9
  const drag = 24 * (speed + s.current) ** 2
  const lift = g.lift / (weight * 1.14 + 3 * s.wind ** 2)
  const traction = g.grip / s.slip
  // Spinning impellers and sealed displacement are independent design variables.
  const float = g.litres / (mass * 1.13)
  const assisted = Math.min(0.65, lift)
  const swim = Math.min(float + assisted, g.jet / drag, traction)
  const land = Math.min(traction + assisted, 0.28 / Math.max(0.01, s.ridge))
  let support = s.depth ? swim : land
  if (s.depth && s.ridge > 0.28) support = 0
  const air = lift >= 1 || lift > support
  const margin = Math.max(lift, support)
  const height = air ? s.ridge + 1.65 + s.wind * 0.08 : 0
  const assist = air ? 0 : s.depth ? Math.max(0, 1 - float) : Math.max(0, 1 - traction)
  const watts = air
    ? weight * (5 + weight / 340) + (weight * height) / 4
    : s.depth
      ? (drag * speed) / 0.57 + 80
      : weight * speed * 0.19
  const energy = ((watts + assist * weight * 7) * 24) / 3600 + 0.6
  const reach = g.tool?.sleeves.reduce((sum, v) => sum + v.stroke, 0) || 0
  const shortfall = Math.max(0, s.reach - reach - 1e-6)
  const deficit = shortfall + Math.max(0, 1 - margin) + Math.max(0, 1 - g.cells / energy)
  const score = deficit * 10000 + energy + 0.18 * mass + g.lift * 0.003 + g.jet * 0.006
  const failure =
    s.ridge > 0.28
      ? 'Ledge exceeds clearance'
      : s.depth
        ? float < 1
          ? 'Insufficient buoyancy'
          : 'Current exceeds thrust'
        : 'Wheel slip'
  return {
    mass,
    energy,
    score,
    height,
    assist,
    margin,
    ok: deficit === 0,
    reason:
      margin < 1
        ? failure
        : shortfall
          ? 'Sample out of reach'
          : g.cells < energy
            ? 'Battery depleted'
            : 'Route clear',
    action: air
      ? 'Powered flight'
      : (assist > 0 ? 'Rotor-assisted ' : '') + (s.depth ? 'Jet swimming' : 'High-grip crawl'),
  }
}
function invent(f, library) {
  const r = rng(f.seed + f.attempt * 953)
  let best
  const source = library
    .filter((p) => p.author !== f.author)
    .map((p) => ({ ...p, test: evaluate(p.rig, f.site) }))
    .sort((a, b) => a.test.score - b.test.score)[0]
  for (let i = 0; i < 24; i++) {
    const parent = source && r() < 0.55 ? source : null
    const rig = { ...(parent?.rig || stockRig) }
    for (const [j, key] of traits.entries()) {
      if (parent && r() < 0.55) continue
      const value = parent ? rig[key] + (r() - 0.5) * limits[j] * 0.55 : r() * limits[j]
      rig[key] = r() < 0.32 ? stockRig[key] : clamp(value, stockRig[key], limits[j])
    }
    rig.tool = retrieval(f.site, parent?.rig.tool, rng(f.seed + f.attempt * 4093 + 7919 * i))
    if (!f.site.depth || f.site.ridge) {
      rig.jet = rig.litres = 0
    }
    if (rig.lift > 0 && evaluate(rig, f.site).height) {
      rig.jet = rig.litres = 0
    }
    const test = evaluate(rig, f.site)
    if (!best || test.score < best.test.score) best = { rig, test, parent: parent?.id || 0 }
  }
  return best
}
export function fieldState(f, t) {
  const age = t - f.start
  const u = f.published ? (t - f.published + 27) % 36 : age - 18
  let phase = 'Surveying',
    x = -2,
    build = 0,
    load = false
  const span = f.site.width + 4
  const smooth = (v) => v * v * (3 - 2 * v)
  if (u < 0) {
    if (!f.attempt) x = -4 + 2 * smooth(clamp(age / 4, 0, 1))
    if (age >= 4) phase = 'Blocked'
    if (age >= 9) {
      phase = 'Fabricating'
      build = clamp((age - 9) / 9, 0, 1)
    }
  } else if (u < 12) {
    phase = f.test.action
    build = 1
    x += span * smooth(u / 12)
  } else if (u < 15) {
    x += span
    phase = 'Collecting sample'
    build = 1
    load = u >= 13.5
  } else if (u < 27) {
    build = 1
    phase = f.test.action
    load = true
    x += span * (1 - smooth((u - 15) / 12))
  } else {
    phase = 'Recharging'
    build = 1
  }
  const along = clamp(Math.min(x + 2, f.site.width + 2 - x) / 1.8, 0, 1)
  const lift = f.test?.height || 0
  const wet = !lift && f.site.depth > 0 && x > 0 && x < f.site.width
  const immersion = wet ? smooth(clamp((Math.min(x, f.site.width - x) - 0.77) / 0.88, 0, 1)) : 0
  const displaced = wet
    ? ((f.test.mass - (load ? 0 : f.site.payload)) * (1 - f.test.assist)) / f.rig.litres
    : 0
  const y = lift * smooth(along) + immersion * (-0.31 + (0.5 - displaced) * 0.21 + 0.014 * Math.sin(t * 4))
  return {
    phase,
    extension: u >= 12 && u < 15 ? smooth(clamp(Math.min(u - 12, 15 - u) / 1.2, 0, 1)) : 0,
    x,
    y,
    immersion,
    load,
    build,
    wet,
    charge:
      100 - ((f.test?.energy || 0) / (f.rig?.cells || 1)) * 100 * clamp(Math.min(u / 27, (36 - u) / 9), 0, 1),
  }
}
export class FieldNetwork {
  constructor() {
    this.pending = new Set()
    this.actions = new Set()
    this.library = []
    this.catalog = { flight: [], swim: [], grip: [], reach: [] }
    this.loadout = { flight: 0, swim: 0, charge: 100 }
    this.variants = new WeakMap()
    this.completed = 0
    this.derivatives = 0
    this.failed = 0
    this.copied = 0
  }
  // Scale a released drawing to this robot's payload and reserve power.
  adapt(type, id, load = 0, at = Infinity, preferred = 0) {
    const choices = this.catalog[type]
    if (!choices?.length) return null
    const serial = Number(String(id).replace('R', '')) || 7
    let i = choices.length - 1
    while (i >= 0 && choices[i].published > at) i--
    if (i < 0) return null
    const need = 72 + Math.ceil(load) * 4 + (serial % 9)
    let source
    if (preferred) source = choices.find((p) => p.id === preferred && p.published <= at)
    else {
      let best = Infinity
      for (let j = i; j >= Math.max(0, i - 12); j--) {
        const p = choices[j],
          g = p.rig
        const insufficient =
          (type === 'flight' && g.lift < need * 11) || (type === 'swim' && g.litres < need * 1.1)
        const score =
          (insufficient ? 1000 : 0) +
          (type === 'flight'
            ? Math.abs(g.lift - need * 13) / 100 + need / g.cells
            : type === 'swim'
              ? Math.abs(g.litres - need * 1.35) / 10 + need / g.jet
              : type === 'reach'
                ? Math.abs(p.site.reach - (1.6 + Math.min(load, 10) * 0.13))
                : Math.abs(g.grip - (0.6 + need / 125)))
        if (score < best) {
          best = score
          source = p
        }
      }
    }
    if (!source) return null
    const cache = this.variants.get(source) ?? new Map()
    this.variants.set(source, cache)
    const weight = need
    const key = type + weight + (preferred ? 'fitted' : 'auto')
    if (!cache.has(key)) {
      const g = source.rig
      const lift = g.lift
      const litres = g.litres
      const jet = g.jet
      cache.set(key, {
        type,
        id: source.id,
        author: source.author,
        weight,
        lift,
        litres,
        jet,
        cells: g.cells,
        motorW: type === 'flight' ? shaftPower(lift, rotorArea(lift)) : jet * 6,
        grip: g.grip,
        reach: g.tool.sleeves.reduce((a, b) => a + b.stroke, 0),
        drain:
          type === 'flight'
            ? (weight * 8.6) / (36 * g.cells)
            : type === 'swim'
              ? (weight * 0.12) / g.cells
              : 0,
      })
    }
    return cache.get(key)
  }
  // A delivery gives the worker a measured design load. Size a derivative of
  // a proven scout rig for that service and bench-test it before sharing.
  refine(part) {
    const type = part.work.distance > 40 || part.work.draw > 55 ? 'flight' : 'swim'
    const list = this.catalog[type]
    const source = list.at(-1)
    if (!source) return
    const site = {
      ...source.site,
      payload: Math.ceil(part.work.load * 4),
      width: clamp(part.work.distance * 0.35, 8, 18),
    }
    const rig = { ...source.rig }
    const mass = 78 + site.payload + rig.tool.mass
    if (type === 'flight') {
      rig.lift = mass * (13 + part.metrics.mass * 0.42)
      rig.cells = Math.ceil(mass * 0.78 + site.ridge * 3)
    } else {
      rig.litres = mass * (1.39 + part.metrics.flex * 0.04)
      rig.jet = Math.ceil(27 * (site.width / 9 + site.current) ** 2)
      rig.cells = Math.ceil(14 + part.work.draw * 0.24)
    }
    const test = evaluate(rig, site)
    if (!test.ok || !!test.height !== (type === 'flight')) return
    const draft = {
      id: 'E' + part.id,
      parent: source.id,
      author: part.author,
      published: part.finished,
      site,
      rig,
      test,
    }
    list.push(draft)
    this.derivatives++
  }
  equip(type, id) {
    if (!['flight', 'swim'].includes(type) || (id && !this.catalog[type].some((p) => p.id === id)))
      return false
    this.loadout[type] = id
    return true
  }
  deploy(city, t) {
    const author = city.workers[city.seed % city.workers.length].id
    const site = terrainScan(city)
    city.field = { site, author, seed: city.seed, start: Math.ceil(t / 3) * 3, attempt: 0 }
    this.pending.add(city)
  }
  step(t) {
    for (const city of this.pending) {
      const f = city.field,
        elapsed = t - f.start
      if (elapsed === 6 && !f.attempt) f.block = evaluate(stockRig, f.site).reason
      if (elapsed === 9) {
        f.attempt++
        Object.assign(f, invent(f, this.library))
      }
      if (elapsed === 18 && f.test.ok) this.actions.add(f.test.action.toLowerCase().split(' ').at(-1))
      if (elapsed === 18 && !f.test.ok) {
        f.block = f.test.reason
        f.start = t
        this.failed++
      }
      if (elapsed === 45) {
        f.published = t
        f.id = ++this.completed
        if (f.parent) this.copied++
        const kind = f.test.height ? 'flight' : f.site.depth ? 'swim' : 'grip'
        this.catalog[kind].push(f)
        this.catalog.reach.push(f)
        this.library.push({ id: f.id, author: f.author, rig: f.rig })
        if (this.library.length > 32) this.library.shift()
        this.pending.delete(city)
      }
    }
  }
}
