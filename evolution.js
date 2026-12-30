import { FieldNetwork } from './field.js'
// The same cross sections drive the mesh, the factory drawing and the
// performance model. All lengths are fractions of the mounting span.
export const families = ['Load link', 'Heat exchanger', 'Drive spring']
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
function randomSequence(seed) {
  let x = seed >>> 0
  return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296
}
function cell(r) {
  return {
    width: 0.14 + r() * 0.21,
    camber: (r() - 0.5) * 0.17,
    opening: r() * 0.77,
    depth: 0.045 + r() * 0.09,
    channels: 1 + Math.floor(r() * 3),
  }
}
function mutate(r, parent, mate) {
  if (!parent) return Array.from({ length: 3 + Math.floor(r() * 5) }, () => cell(r))
  const genes = parent.genes.map((v) => ({ ...v }))
  if (mate) {
    const split = 0.22 + r() * 0.56
    genes.splice(
      Math.floor(split * genes.length),
      genes.length,
      ...mate.genes.slice(Math.floor(split * mate.genes.length)).map((v) => ({ ...v })),
    )
  }
  if (r() < 0.28) {
    if (genes.length > 3 && r() < 0.48) genes.splice(Math.floor(r() * genes.length), 1)
    else if (genes.length < 16) genes.splice(Math.floor(r() * (genes.length + 1)), 0, cell(r))
  }
  const limits = {
    width: [0.118, 0.38],
    camber: [-0.098, 0.098],
    opening: [0, 0.8],
    depth: [0.036, 0.15],
    channels: [1, 4],
  }
  for (let n = 0; n < 1 + Math.floor(r() * 4); n++) {
    const c = genes[Math.floor(r() * genes.length)]
    const field = Object.keys(limits)[Math.floor(r() * 5)]
    const [min, max] = limits[field]
    c[field] = clamp(c[field] + (r() - 0.5) * 0.78 * (max - min), min, max)
    if (field === 'channels') c.channels = Math.round(c.channels)
  }
  return genes
}
export function geometryOf(genes) {
  const stations = [{ x: 0, y: 0, w: 0.092 }]
  genes.forEach((g, i) =>
    stations.push({ x: 0.092 + (0.816 * i) / genes.length, y: g.camber, w: g.width / 2 }),
  )
  stations.push({ x: 0.908, y: 0, w: 0.092 })
  stations.push({ x: 1, y: 0, w: 0.092 })
  const outline = stations
    .map((p) => [p.x, p.y + p.w])
    .concat(
      stations
        .slice()
        .reverse()
        .map((p) => [p.x, p.y - p.w]),
    )
  const holes = []
  for (let i = 0; i < genes.length; i++) {
    const g = genes[i],
      a = stations[i + 1],
      b = stations[i + 2]
    if (g.opening < 0.13) continue
    const count = vents(g)
    for (let k = 0; k < count; k++) {
      const points = []
      for (const [t, side] of [
        [0.11, 0],
        [0.28, 1],
        [0.72, 1],
        [0.89, 0],
        [0.72, -1],
        [0.28, -1],
      ]) {
        const y = a.y + (b.y - a.y) * t,
          w = a.w + (b.w - a.w) * t
        points.push([
          a.x + (b.x - a.x) * t,
          y + w * g.opening * ((2 * k + 1 + side * (count === 1 ? 1 : 0.8)) / count - 1),
        ])
      }
      holes.push(points)
    }
  }
  return { outline, holes, stations }
}
function vents(g) {
  return Math.min(g.channels, Math.max(1, Math.floor((g.width * g.opening) / 0.04)))
}
// Reduced-order comparison, not a finite-element solver. Cutouts trade
// material for cooling area and change the bending section along the span.
function measure(genes) {
  let mass = 0,
    flex = 0,
    heat = 0,
    kink = 0,
    prior = 0
  for (const g of genes) {
    const d = g.depth / 0.1,
      w = g.width / 0.26,
      h = g.opening < 0.13 ? 0 : g.opening
    const ribs = vents(g) - 1
    mass += w * d * (1 - 0.59 * h * (ribs ? 0.8 : 1))
    flex += 1 / (d * w ** 3 * (1 - 0.59 * h ** 3))
    heat += w * (1 - 0.59 * h) + 0.38 * d + h * (0.6 + genes.length * 0.12 + ribs * 0.49) * d
    kink += 0.028 * ribs + Math.abs(g.camber - prior)
    prior = g.camber
  }
  const n = genes.length
  return { mass: mass / n + 0.012 * n, flex: flex / n + kink * 0.32, heat: heat / n, drag: kink + 0.035 * n }
}
const stock = { mass: 1.28, flex: 1.42, heat: 1.05, drag: 0.58 }
export function effort(part, work) {
  const { mass, flex, heat, drag } = part?.metrics || stock
  const load = work.load / 5,
    range = work.distance / 55,
    draw = work.draw / 55
  const cost =
    mass * (0.26 + 0.54 * range) +
    flex * (0.19 + 0.64 * load * load) +
    (0.24 + 0.87 * draw) / heat +
    drag * (0.13 + 0.24 * range)
  return cost
}
function need(work) {
  const scores = [work.load / 5, work.draw / 53, work.distance / 64]
  return scores.indexOf(Math.max(...scores))
}
function demand(duty, prev) {
  const n = Math.max(1, (duty?.runs || 0) - (prev?.runs || 0))
  return {
    load: ((duty?.lifts || 0) - (prev?.lifts || 0)) / n,
    draw: ((duty?.draw || 0) - (prev?.draw || 0)) / n,
    distance: ((duty?.travel || 0) - (prev?.travel || 0)) / n,
  }
}
export function efficiency(part, work) {
  return clamp(1 - effort(part, work) / effort(null, work), -0.4, 0.65)
}
export class Evolution {
  constructor(world) {
    this.world = world
    this.field = new FieldNetwork()
    this.next = 75
    this.round = 0
    this.trials = new Map()
    this.archive = new Map()
    this.lines = families.map(() => [])
    this.rejected = 0
    this.recent = []
    this.inherited = 0
  }
  // Selection uses released designs only. Replays before a discovery cannot see it.
  parents(slot, at, work) {
    const pool = this.lines[slot]
    let end = pool.length
    while (end && pool[end - 1].released > at) end--
    return pool.slice(Math.max(0, end - 10), end).sort((a, b) => effort(a, work) - effort(b, work))
  }
  fit(p, at) {
    if (!p?.duty || !p.layout) return p
    const work = demand(p.duty)
    const trial = this.trials.get(p.id)
    const testing = trial && trial.start <= at
    // Replication and machining time vary between workshops.
    const lag = 6 + ((parseInt(String(p.id).replace('R', '')) || 0) % 19)
    const part = testing ? trial : this.parents(need(work), at - lag, work)[0]
    if (!part) return p
    const gain = efficiency(part, work)
    if (!testing && gain <= 0) return p
    return {
      ...p,
      invention: part,
      testing: !!testing,
      gain,
      capacity: Math.max(
        1,
        p.capacity + Math.trunc((gain * (part.slot === 0 ? 6 : 2)) / part.metrics.flex ** 0.25),
      ),
      wh: Math.round(
        p.wh * (1 + gain * (part.slot === 1 ? 0.7 : 0.15) * Math.min(1.5, part.metrics.heat / 2)),
      ),
      energyFactor: 1 - (gain * (part.slot === 2 ? 0.8 : 0.26)) / (0.6 + part.metrics.mass * 0.4),
    }
  }
  sample(city, index) {
    const worker = city.workers[index]
    return this.world.exchange.workerCareer(worker, index, this.world.age).profile
  }
  begin(t) {
    const cities = this.world.cities
    const r = randomSequence(this.world.seed ^ Math.imul(this.round, 2654435761))
    if (!cities.length) return
    for (let i = 0; i < 8; i++) {
      const count = r() < 0.8 ? Math.min(32, cities.length) : cities.length
      const city = cities[cities.length - 1 - Math.floor(r() * count)]
      if (!city.lab || !city.workers.length) continue
      const index = Math.floor(r() * city.workers.length),
        worker = city.workers[index]
      if (worker.response != null || this.trials.has(worker.id) || worker.born + 35 > t) continue
      const profile = this.sample(city, index)
      if (!profile.layout || !profile.duty) continue
      const work = demand(profile.duty),
        slot = need(work)
      const ranked = this.parents(slot, t, work)
      const parents = ranked.filter((x) => x.author !== worker.id)
      const parent = parents.length && r() > 0.09 ? parents[0] : null
      const mate =
        parent && parents.length > 1 && r() < 0.38
          ? parents[1 + Math.floor(r() * (parents.length - 1))]
          : null
      // Compare virtual candidates against this worker’s history before machining one.
      const candidates = Array.from({ length: city.field?.published ? 4 : 3 }, () => {
        const genes = mutate(r, parent, mate)
        return { genes, metrics: measure(genes) }
      })
      const { genes, metrics } = candidates.sort((a, b) => effort(a, work) - effort(b, work))[0]
      const part = {
        id: this.round,
        slot,
        author: worker.id,
        city: city.id,
        index,
        parent: parent?.id || 0,
        mate: mate?.id || 0,
        generation: 1 + Math.max(parent?.generation || 0, mate?.generation || 0),
        genes,
        metrics,
        created: t,
        start: t + 6,
        original: ranked[0]?.id || 0,
      }
      this.trials.set(worker.id, part)
      return
    }
  }
  step() {
    const t = this.next
    this.field.step(t)
    for (const [unit, part] of this.trials) {
      if (t < part.start) continue
      const city = this.world.cities[part.city - 1],
        p = this.sample(city, part.index)
      if (!part.before) {
        part.before = { ...p.duty }
        part.started = t
        continue
      }
      if (p.duty.runs <= part.before.runs) continue
      const work = demand(p.duty, part.before)
      part.work = work
      part.finished = t
      part.jobs = p.duty.runs - part.before.runs
      delete part.before
      const rival = this.parents(part.slot, t, work)[0]
      const benchmark = Math.min(
        effort(rival, work),
        effort(null, work),
        effort(this.archive.get(part.parent), work),
        effort(this.archive.get(part.mate), work),
      )
      part.gain = 1 - effort(part, work) / benchmark
      part.benefit = efficiency(part, work)
      const accepted = part.gain > 0.0001
      if (accepted) {
        part.released = t
        this.lines[part.slot].push(part)
        this.archive.set(part.id, part)
        this.field.refine(part)
        if (part.parent) this.inherited++
      } else this.rejected++
      this.recent.unshift(part)
      if (this.recent.length > 16) this.recent.pop()
      this.trials.delete(unit)
    }
    if (t % 15 === 0) {
      this.round++
      this.begin(t)
    }
    this.next += 3
  }
  summary() {
    return {
      mobilityDesigns: this.field.derivatives,
      crossings: this.field.completed,
      adaptations: this.field.copied,
      accepted: this.archive.size,
      rejected: this.rejected,
      inherited: this.inherited,
    }
  }
}
