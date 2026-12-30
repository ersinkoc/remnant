import { RescueNetwork } from './rescue.js'
import { Weather } from './weather.js'
import { Evolution } from './evolution.js'
import { factory } from './industry.js'
import { Exchange } from './trade.js'
// A deterministic, event-driven simulation. Home runs at the physics rate.
// Settlements transition on work completions. No render objects or per-frame loops per city.
export const biomes = [
  ['Copper Basin', 0xb26541, 0x726052, 0xf5ab51],
  ['Salt Flats', 0x879a99, 0x546666, 0x56e1d3],
  ['Basalt Ridge', 0x65697b, 0x373f4e, 0xff8151],
  ['Moss Valley', 0x718365, 0x424e40, 0xb5e774],
  ['Iron Sands', 0xbd8d54, 0x725244, 0xffcf70],
]
const prefixes =
  'Kestrel Orison Helix Vega Arden Cinder Echo Amber Flint Meridian Sable Atlas Delta North Cobalt Orion Vale Haven Ember Quartz Rook Nova Zenith Argent'.split(
    ' ',
  )
const suffixes =
  'Reach Port Crossing Works Vale Anchorage Falls Junction Mesa Hollow Heights Landing Point Gate'.split(' ')
export const structures = [
  'Extractor',
  'Solar array',
  'Smelter',
  'Assembly works',
  'Battery tower',
  'Freight hub',
  'Relay',
  'Habitat',
  'Condenser',
  'Wind turbine',
  'Service depot',
  'Arcology',
]
export function noise(x, z, seed = 1) {
  let n = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)) | 0
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export const tileKey = (x, z) => x + ',' + z
export function terrain(x, z, seed) {
  const sample = (n) => noise(x, z, seed + n)
  const type = Math.floor(sample(11) * biomes.length)
  const ore = 160 + Math.floor(sample(7) * 244)
  const silicon = 54 + Math.floor(sample(24) * 128)
  const sunlight = 3 + Math.floor(6 * sample(9))
  return {
    x,
    z,
    type,
    ore,
    silicon,
    sunlight,
    quality: ore + silicon * 1.7 + sunlight * 9,
    seed: Math.floor(sample(99) * 1000000),
  }
}
function label(t, id) {
  return (
    prefixes[t.seed % prefixes.length] +
    ' ' +
    suffixes[Math.floor(t.seed / 41) % suffixes.length] +
    ' · ' +
    String(id).padStart(3, '0')
  )
}
const cost = {
  mine: [0, 0, 0],
  solar: [6, 2, 2],
  smelt: [9, 2, 4],
  factory: [11, 5, 7],
  unit: [10, 5, 9],
  launch: [10, 4, 8],
  build: [9, 3, 7],
}
const dirs = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
function emptyTotals() {
  return { regions: 0, cities: 0, robots: 0, buildings: 0, ore: 0, silicon: 0, roads: 0 }
}
export class Frontier {
  constructor() {
    this.age = 0
    this.seed = 0
    this.launched = false
    this.founder = ''
    this.cities = []
    this.tiles = new Map()
    this.pending = []
    this.edges = new Map()
    this.events = []
    this.totals = emptyTotals()
    this.exchange = new Exchange(this)
    this.evolution = new Evolution(this)
    this.weather = new Weather(this)
    this.rescues = new RescueNetwork(this)
    this.tradeSince = 0
    this.stationSince = 0
    this.charterSince = 0
  }
  start(seed, founder) {
    if (this.launched) return
    this.launched = true
    this.seed = seed
    this.founder = founder
    this.tiles.set('0,0', { x: 0, z: 0, id: 0, name: 'Service Bay' })
    this.scan(this.tiles.get('0,0'))
    this.depart(0)
  }
  log(c, text) {
    this.events.unshift({ time: this.age, id: c.id, text: c.name + '  /  ' + text })
    if (this.events.length > 60) this.events.pop()
  }
  scan(c) {
    for (const [dx, dz] of dirs) {
      const x = c.x + dx,
        z = c.z + dz,
        key = tileKey(x, z)
      if (this.tiles.has(key) || this.edges.has(key)) continue
      const t = terrain(x, z, this.seed)
      t.source = c.id
      // Older surveys accumulate priority, so a rich strip cannot starve the whole map.
      t.rank = t.quality - this.age * 0.18 - 6 * (Math.abs(x) + Math.abs(z))
      this.edges.set(key, t)
    }
  }
  depart(sponsor) {
    let target
    for (const t of this.edges.values()) {
      if (!target || t.rank > target.rank) target = t
    }
    this.edges.delete(tileKey(target.x, target.z))
    const parent = this.cities[sponsor - 1] || { x: 0, z: 0 }
    const distance = Math.abs(parent.x - target.x) + Math.abs(parent.z - target.z)
    this.convoy = { ...target, sponsor, start: this.age, arrival: this.age + 14 + Math.sqrt(distance) * 4 }
  }
  found() {
    const t = this.convoy,
      id = this.cities.length + 1
    const c = {
      ...t,
      id,
      name: label(t, id),
      founded: this.age,
      stock: [0, 0, 16],
      remaining: [t.ore, t.silicon],
      buildings: [],
      workers: [],
      sent: false,
      turn: 0,
      job: 'mine',
      next: this.age + 5,
      phase: 'Outpost',
    }
    this.tiles.set(tileKey(c.x, c.z), c)
    this.cities.push(c)
    this.weather.add(c)
    this.pending.push(c)
    this.totals.regions++
    this.totals.roads++
    this.convoy = null
    this.log(c, 'Survey complete · ' + t.ore + ' ore, ' + t.silicon + ' silicon')
    this.scan(c)
  }
  produce(c) {
    const b = c.buildings.length,
      w = c.workers.length
    const owner =
      c.workers[c.turn % w]?.response != null
        ? c.workers.find((a) => a.response == null)
        : c.workers[c.turn % w]
    const mine = (index, amount) => {
      const n = Math.min(c.remaining[index], amount)
      c.remaining[index] -= n
      c.stock[index] += n
      this.totals[index ? 'silicon' : 'ore'] += n
      if (owner) owner.mined += n
    }
    const power = c.sunlight + (b >= 2 ? 6 : 0) + c.buildings.filter((i) => i === 9).length * 4
    const outage = c.sent && c.weather.damage ? Math.floor((power * c.weather.damage) / 100) : 0
    c.stock[2] += power - outage
    this.weather.totals.lost += outage
    if (outage) c.weather.loss += outage
    // Crews mine local deposits. Tooling, power generation and workforce affect throughput.
    mine(0, 4 + Math.floor(c.ore / 90) + (b >= 3 ? 2 : 0) + w)
    mine(1, 2 + Math.floor(c.silicon / 65) + Math.floor(w * 0.5))
    const enough = (task) => cost[task].every((n, i) => c.stock[i] >= n)
    const spend = (task) => cost[task].forEach((n, i) => (c.stock[i] -= n))
    const construct = (type) => {
      c.buildings.push(type)
      if (type === 3) c.lab = factory(c, this.age)
      this.totals.buildings++
      if (owner) owner.built++
      this.log(c, structures[type] + ' online')
    }
    const manufacture = () => {
      const id = ++this.totals.robots + 28
      c.workers.push({ id, lab: c.lab, born: this.age, mined: 0, built: 0, assembled: 0 })
      if (owner) owner.assembled++
      this.log(c, 'Unit ' + id + ' activated')
    }
    if (!b) construct(0)
    else if (b < 4) {
      const key = ['', 'solar', 'smelt', 'factory'][b]
      if (enough(key)) {
        spend(key)
        construct(b)
      }
    } else if (!w && enough('unit')) {
      spend('unit')
      manufacture()
    } else if (w && !c.sent && enough('launch')) {
      spend('launch')
      c.sent = true
      this.depart(c.id)
      this.log(c, 'Expedition dispatched by unit ' + owner.id)
    } else if (c.sent) {
      const wantsWorker = w * (1.15 + c.silicon / 170) < b
      if (wantsWorker && enough('unit')) {
        spend('unit')
        manufacture()
      } else if (enough('build')) {
        spend('build')
        const type = b < 7 ? b : 7 + Math.floor(noise(b, c.seed, 11) * 5)
        construct(type)
      }
    }
    if (c.phase === 'Outpost' && c.workers.length >= 2 && c.buildings.length >= 6) {
      c.phase = 'City'
      this.evolution.field.deploy(c, this.age)
      this.totals.cities++
      this.log(c, 'City charter established')
      if (this.age >= Math.max(this.charterSince, this.stationSince, this.tradeSince))
        this.exchange.station(c, true)
    }
    c.turn++
    if (c.sent && !c.remaining[0] && !c.remaining[1] && !enough('build') && !enough('unit')) {
      this.pending.splice(this.pending.indexOf(c), 1)
      c.job = 'Maintenance'
      c.next = null
      if (this.age >= this.tradeSince) this.exchange.connect(c)
    } else {
      c.job = !c.workers.length
        ? 'Fabrication'
        : !c.sent
          ? 'Survey'
          : c.stock[0] < 9 || c.stock[1] < 3
            ? 'Extraction'
            : 'Construction'
      c.next = this.age + Math.max(3, 10 - Math.floor(c.sunlight / 3) - Math.floor(c.workers.length * 0.45))
    }
  }
  advance(seconds) {
    if (!this.launched || !(seconds > 0)) return
    const end = this.age + seconds
    for (;;) {
      let next = this.convoy?.arrival ?? Infinity,
        city
      for (const c of this.pending)
        if (c.next < next) {
          next = c.next
          city = c
        }
      const delivery = this.exchange.arrivals.at(-1)
      if (
        this.evolution.next <= end &&
        this.evolution.next <= (this.rescues.replay.at(-1)?.start ?? Infinity) &&
        this.evolution.next < next &&
        this.evolution.next < (delivery?.at ?? Infinity)
      ) {
        this.age = this.evolution.next
        this.weather.step(this.age)
        this.rescues.step(this.age)
        this.evolution.step()
        continue
      }
      if (
        delivery &&
        delivery.at <= end &&
        delivery.at < next &&
        delivery.at <= (this.rescues.replay.at(-1)?.start ?? Infinity)
      ) {
        this.age = delivery.at
        this.exchange.deliver()
        continue
      }
      const call = this.rescues.replay.at(-1)
      if (call && call.start <= end && call.start < next) {
        this.age = call.start
        this.rescues.begin(this.rescues.replay.pop())
        continue
      }
      if (next > end) break
      this.age = next
      if (city) this.produce(city)
      else this.found()
    }
    this.age = end
  }
  // The colony is autonomous: replay the same discrete decisions from the launch seed.
  // This keeps saves small even with thousands of distinct territories and robot IDs.
  save() {
    return {
      version: 2,
      tradeSince: this.tradeSince,
      stationSince: this.stationSince,
      charterSince: this.charterSince,
      trade: this.exchange.summary(),
      fieldPay: this.exchange.fieldPay,
      evolution: this.evolution.summary(),
      weather: this.weather.save(),
      rescues: this.rescues.save(),
      mobility: { ...this.evolution.field.loadout },
      courier: this.exchange.actions.map((a) => ({ ...a })),
      launched: this.launched,
      seed: this.seed,
      founder: this.founder,
      age: this.age,
      totals: { ...this.totals },
      events: this.events.slice(0, 24),
    }
  }
  restore(data) {
    this.exchange.fieldPay = data?.fieldPay ?? 0
    if (data?.launched) {
      this.weather.since = data.weather?.since ?? Math.ceil(data.age / 3) * 3
      this.rescues.since = data.rescues?.since ?? data.age
      this.rescues.actions = (data.rescues?.actions || []).map((a) => ({ ...a }))
      this.rescues.replay = (data.rescues?.calls || []).slice().reverse()
      this.start(data.seed, data.founder)
      // Reconstruct version-one history exactly before enabling markets.
      this.tradeSince = data.tradeSince ?? data.age
      const migration = data.stationSince ?? data.age
      this.stationSince = migration > 0 ? Infinity : 0
      const charter = data.charterSince ?? data.age
      this.charterSince = charter > 0 ? Infinity : 0
      if (this.tradeSince > 0) {
        this.advance(this.tradeSince)
        for (const c of this.cities) this.exchange.connect(c)
      }
      const install = () => {
        this.advance(migration - this.age)
        this.stationSince = migration
        for (const c of this.cities) this.exchange.station(c)
      }
      const charters = () => {
        this.advance(charter - this.age)
        this.charterSince = charter
        for (const c of this.cities) if (c.phase === 'City') this.exchange.station(c, true)
      }
      for (const a of data.courier || []) {
        if (this.stationSince === Infinity && a.at > migration) install()
        if (this.charterSince === Infinity && a.at > charter) charters()
        this.advance(a.at - this.age)
        if (a.kind) this.exchange.dispatch(a, true)
        else this.exchange.courier(a.lineId, a.index, a.action)
      }
      if (this.stationSince === Infinity) install()
      if (this.charterSince === Infinity) charters()
      this.advance(data.age - this.age)
      const network = this.evolution.field
      if (data.mobility) {
        for (const slot of ['flight', 'swim']) network.equip(slot, data.mobility[slot])
        network.loadout.charge = Math.min(100, Math.max(0, data.mobility.charge ?? 100))
      }
    }
  }
}
