import { accumulate, design } from './anatomy.js'
import { model, rating, slots } from './industry.js'
import { recruit, cityRun, series, completeJob } from './careers.js'
// Mineral consignments reserve real stock. Repeat contracts exchange rechargeable
// cells and refurbished parts. Their periodic batches are evaluated analytically,
// so a week away does not require millions of per-truck timer callbacks.
export const goods = ['Ore', 'Silicon', 'Power cells', 'Service kits']
const dirs = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
export const ROAD = 38,
  RAIL = 22,
  STOP = 5
export const linkKey = (a, b) => (a < b ? a + ':' + b : b + ':' + a)
const zeros = () => [0, 0, 0, 0]
export function legAt(line, index) {
  const train = index >= line.switchAt
  const length = train ? RAIL : ROAD
  const start = line.open + (train ? line.switchAt * ROAD + (index - line.switchAt) * RAIL : index * ROAD)
  const direction = index % 2
  const order = line.orders[direction]
  const mineral = order && index < order.batches * 2
  const service = line.service[direction]
  const cargo = mineral ? order : service
  const qty = mineral
    ? Math.min(order.size, order.amount - Math.floor(index / 2) * order.size)
    : service?.amount || 0
  return {
    index,
    train,
    start,
    leave: start + STOP,
    arrive: start + length - STOP,
    end: start + length,
    from: direction ? line.b : line.a,
    to: direction ? line.a : line.b,
    type: cargo?.type ?? -1,
    qty,
    carrier: line.carrier,
    number: line.id + '-' + (index + 1),
  }
}
export function shipment(line, now) {
  const age = now - line.open
  const index =
    age < 0
      ? 0
      : age < line.switchAt * ROAD
        ? Math.floor(age / ROAD)
        : line.switchAt + Math.floor((age - line.switchAt * ROAD) / RAIL)
  const leg = legAt(line, index)
  const idle = !line.volume && index >= line.trips
  const q = Math.max(0, Math.min(1, (now - leg.leave) / (leg.arrive - leg.leave)))
  const f = q * q * (3 - 2 * q)
  const freight = line.loads?.find((p) => p.index === index && p.at <= now)
  const hand = line.parcels?.find((p) => p.index === index && p.at <= now)
  return {
    ...leg,
    courier: !!hand || !!freight,
    parcelType: freight?.type,
    parcelQty: freight?.qty ?? (freight ? 1 : 0),
    qty: leg.qty + (hand ? 1 : (freight?.qty ?? (freight ? 1 : 0))),
    idle,
    fraction: idle ? 0 : index % 2 ? 1 - f : f,
    progress: idle ? 1 : f,
    status: idle
      ? 'Awaiting demand'
      : age < 0
        ? 'Building'
        : now < leg.leave
          ? 'Loading'
          : now < leg.arrive
            ? 'In transit'
            : 'Unloading',
    eta: Math.max(0, Math.ceil((age < 0 ? line.open : now < leg.arrive ? leg.arrive : leg.end) - now)),
  }
}
export function ledger(line, now) {
  const leg = shipment(line, now),
    finished = Math.max(0, leg.index + (now >= leg.arrive ? 1 : 0))
  const result = {
    delivered: 0,
    volume: 0,
    trainLoads: 0,
    roadLoads: 0,
    out: [zeros(), zeros()],
    receipts: [0, 0],
  }
  for (let d = 0; d < 2; d++) {
    const n = Math.floor((finished + 1 - d) / 2)
    const purchase = line.orders[d],
      contract = line.service[d]
    const loads = purchase ? Math.min(n, purchase.batches) : 0
    if (loads) {
      const sent = Math.min(purchase.amount, loads * purchase.size)
      result.out[d][purchase.type] += sent
      result.receipts[d] += sent * purchase.price
    }
    if (contract) {
      result.out[d][contract.type] += (n - loads) * contract.amount
      result.receipts[d] += (n - loads) * contract.amount * contract.price
    }
    const complete = contract ? n : loads
    result.delivered += complete
    result.trainLoads += Math.max(0, complete - line.switchAt / 2)
    result.volume += result.out[d].reduce((a, b) => a + b, 0)
  }
  for (const p of line.parcels || []) {
    if (p.delivered == null || p.delivered > now) continue
    const d = p.index % 2
    result.out[d][p.type]++
    result.receipts[d] += p.price
    result.volume++
  }
  result.roadLoads = result.delivered - result.trainLoads
  return result
}
function assignCarrier(line, worker, a, b, now) {
  const home = worker && b.workers.includes(worker) ? b : a
  line.employer = home.id
  line.assigned = now
  line.lab = home.lab
  line.entry = worker
    ? cityRun(worker, home.workers.indexOf(worker), now - (worker.downtime || 0), null, home.lab).profile
    : recruit(line.carrier)
  if (worker) worker.route = line.id
}
const drivers = new WeakMap()
export function carrierCareer(line, now) {
  const n = ledger(line, now).delivered
  const cached = drivers.get(line)
  if (cached?.n === n) return cached.profile
  let profile = line.entry ?? recruit(line.carrier),
    paid = 0
  // Mineral legs can be empty in one direction. Only settle actual cargo.
  for (let i = 0; i < line.trips && paid < n; i++) {
    const run = legAt(line, i)
    if (run.arrive > now) break
    if (!run.qty) continue
    profile = completeJob(
      profile,
      { load: run.qty, draw: line.bridge ? 82 : 55, distance: 56 },
      line.lab,
      run.arrive,
    )
    paid++
  }
  if (n > paid) {
    const first = legAt(line, line.trips)
    const work = {
      service: line.service.filter((order) => order?.type === 3).length === 2 ? 0.55 : 0,
      load: line.volume / 2,
      draw: line.bridge ? 76 : 38,
      distance: first.train ? 14 : 52,
    }
    const road = Math.min(n - paid, line.switchAt - line.trips)
    if (road) profile = series(profile, road, work, line.lab, first.arrive, ROAD)
    if (n - paid > road)
      profile = series(
        profile,
        n - paid - road,
        { ...work, distance: 14 },
        line.lab,
        legAt(line, line.switchAt).arrive,
        RAIL,
      )
  }
  drivers.set(line, { n, profile })
  return profile
}
function init(c) {
  if (c.trade) return
  const power = c.sunlight >= 6
  // A solar surplus supports battery exchange; lower-insolation districts
  // dedicate their recovery plant to spare modules instead.
  c.trade = {
    imports: [0, 0],
    exports: [0, 0],
    due: [0, 0],
    energy: 0,
    links: [],
    makes: power ? 2 : 3,
    surplus: power ? c.sunlight + 2 : Math.floor(c.silicon / 22) + 5,
    deficit: power ? Math.ceil(c.ore / 54) + 1 : Math.ceil(c.ore / 60) + 2,
  }
}
function mineral(a, b) {
  for (let type = 0; type < 2; type++) {
    const keep = type ? 5 : 10
    const excess = a.stock[type] - keep
    const need = (type ? 9 : 18) - b.stock[type] - b.trade.due[type]
    if (excess < 2 || need <= 0 || b.stock[1 - type] < (type ? 9 : 3)) continue
    const amount = Math.min(excess, need),
      size = type ? 4 : 8
    return { type, size, amount, batches: Math.ceil(amount / size), price: type ? 5 : 2 }
  }
  return null
}
function contract(a, b) {
  if (a.trade.makes === b.trade.makes) return null
  const amount = Math.min(a.trade.surplus, b.trade.deficit)
  if (amount <= 0) return null
  return { type: a.trade.makes, amount, price: a.trade.makes === 2 ? 3 : 4 }
}
export class Exchange {
  constructor(world) {
    this.world = world
    this.lines = []
    this.links = new Map()
    this.arrivals = []
    this.actions = []
    this.orders = []
    this.earnings = 0
    this.fieldPay = 0
    this.purchases = []
    this.fitted = { arms: 0, battery: 0, drive: 0 }
    this.spent = 0
  }

  workerCareer(w, index, now = this.world.age) {
    const l = this.lines[w.route - 1]
    if (!l || now < l.assigned)
      return cityRun(w, index, Math.min(w.response ?? now, now) - (w.downtime || 0), null, w.lab)
    const driver = carrierCareer(l, now)
    if (!shipment(l, now).idle) return { jobs: driver.jobs, driver, profile: driver }
    const run = cityRun({ ...w, born: l.open + l.trips * ROAD }, index, now, driver, w.lab)
    return run
  }
  payroll(c, now = this.world.age) {
    const staff = c.workers.map((w, i) => {
      const run = this.workerCareer(w, i, now)
      return { ...this.world.evolution.fit(run.profile, now), line: run.driver ? w.route : null }
    })
    for (const id of c.trade?.links || []) {
      const l = this.lines[id - 1]
      if (l.employer === c.id && typeof l.carrier === 'string')
        staff.push({ ...this.world.evolution.fit(carrierCareer(l, now), now), line: l.id })
    }
    const wages = staff.reduce((n, p) => n + p.earned, 0)
    const sales = staff.reduce((n, p) => n + p.spent, 0)
    return { wages, sales, staff, net: sales - wages }
  }
  get wallet() {
    return this.earnings + this.fieldPay - this.spent
  }
  get capacity() {
    return this.fitted.arms + (this.fitted.layout?.arms ?? 2) / 2
  }
  get battery() {
    return rating('battery', this.fitted.battery)
  }
  get pace() {
    return (
      rating('drive', this.fitted.drive) *
      (this.fitted.layout?.base === 'wheels' ? 1.13 : this.fitted.layout?.base === 'tracks' ? 0.9 : 1)
    )
  }
  upgrade(city, slot) {
    const c = this.world.cities[city - 1]
    if (!c?.trade || !c.lab || !slots.includes(slot)) return null
    const part = model(c.lab, slot, this.fitted[slot] + 1)
    return part.ready <= this.world.age ? { city, ...part } : null
  }
  // Operating reserves cover the workforce and maintenance of the built district.
  offer(from, to, hops = this.itinerary(from, to).length) {
    const source = this.world.cities[from - 1],
      dest = this.world.cities[to - 1]
    if (!source?.trade || !dest?.trade || !hops || from === to) return null
    const inventory = this.balance(dest).available
    const target = [
      0,
      0,
      dest.workers.length + Math.ceil(dest.buildings.length / 4),
      Math.ceil(dest.buildings.length / 2) + Math.ceil(dest.workers.length / 3),
    ]
    const preferred = source.trade.makes
    const options = []
    for (const type of [preferred, 5 - preferred]) {
      const cost = type === preferred ? 1 : 2
      const need = target[type] - inventory[type]
      if (need <= 0 || source.stock[2] < cost) continue
      const urgency = need / target[type]
      const qty = Math.min(this.capacity, need, Math.floor(source.stock[2] / cost))
      const fee = 3 + 2 * hops + Math.ceil(urgency * 5) + (qty - 1) * (3 + hops)
      options.push({
        from,
        to,
        type,
        cost: cost * qty,
        qty,
        need,
        target: target[type],
        urgency,
        fee,
        price: type === 2 ? 3 : 4,
        hops,
      })
    }
    return options.sort((a, b) => b.urgency - a.urgency)[0] || null
  }
  offers(from) {
    const distance = new Map([[from, 0]]),
      list = []
    for (const [id, n] of distance) {
      if (n) {
        const offer = this.offer(from, id, n)
        if (offer) list.push(offer)
      }
      for (const line of this.departures(id)) {
        const other = line.a === id ? line.b : line.a
        if (!distance.has(other)) distance.set(other, n + 1)
      }
    }
    return list.sort((a, b) => b.urgency - a.urgency || b.need - a.need || a.hops - b.hops || a.to - b.to)
  }
  get activeOrder() {
    const job = this.orders.at(-1)
    return job && job.closed == null ? job : null
  }
  // Replay the accepted terms, never a new quote after a market change.
  dispatch(event, replay = false) {
    const now = this.world.age
    let job = this.activeOrder
    if (event.kind === 'install') {
      const part = this.upgrade(event.city, event.slot)
      if (job || !part || part.tier !== event.tier || part.price > this.wallet) return false
      this.spent += part.price
      this.fitted[part.slot] = part.tier
      this.fitted.refitWork = this.duty
      this.fitted.layout = design(this.fitted, 7)
      this.purchases.push({ ...part, at: now })
      this.world.log(
        this.world.cities[part.city - 1],
        'Unit 07 fitted ' + part.name + ' · ' + part.price + ' cr',
      )
    } else if (event.kind === 'accept') {
      if (job) return false
      const terms = replay ? event.terms : this.offer(event.from, event.to)
      if (!terms || (!replay && event.type != null && terms.type !== event.type)) return false
      const c = this.world.cities[terms.from - 1]
      if (c.stock[2] < terms.cost) return false
      c.stock[2] -= terms.cost
      c.trade.energy += terms.cost
      job = { ...terms, id: this.orders.length + 1, at: now, location: c.id, arrive: now, rides: 0 }
      this.orders.push(job)
      event = { kind: 'accept', terms }
      this.world.log(
        c,
        'Unit 07 collected ' +
          (job.qty ? job.qty + ' × ' : '') +
          goods[job.type] +
          ' for ' +
          this.world.cities[job.to - 1].name,
      )
    } else {
      if (!job || event.id !== job.id || now < job.arrive) return false
      if (event.kind === 'board') {
        const l = this.lines[event.lineId - 1]
        if (!l || l.railAt > now) return false
        const leg = legAt(l, event.index)
        if (
          !leg.train ||
          leg.from !== job.location ||
          leg.from === job.to ||
          now < leg.start - STOP ||
          now >= leg.leave
        )
          return false
        ;(l.loads ??= []).push({
          index: leg.index,
          type: job.type,
          qty: job.qty ?? 1,
          at: now,
          order: job.id,
        })
        job.location = leg.to
        job.arrive = leg.arrive
        job.rides++
      } else if (event.kind === 'deliver') {
        if (!job.rides || event.city !== job.to || job.location !== job.to) return false
        job.delivered = job.closed = now
        this.earnings += job.fee
        this.duty = accumulate(
          { duty: this.duty },
          { load: job.qty ?? 1, draw: job.rides * 14, distance: job.rides * 24 },
        )
        this.world.log(
          this.world.cities[job.to - 1],
          'Unit 07 delivered ' +
            (job.qty ? job.qty + ' × ' : '') +
            goods[job.type] +
            ' from ' +
            this.world.cities[job.from - 1].name +
            ' · ' +
            job.fee +
            ' cr haulage',
        )
      } else if (event.kind === 'return') {
        if (job.rides || event.city !== job.from) return false
        const c = this.world.cities[job.from - 1]
        c.stock[2] += job.cost
        c.trade.energy -= job.cost
        job.closed = now
      } else return false
    }
    this.actions.push({ ...event, at: now })
    return true
  }
  // A hand-carried unit is fabricated from local energy. It travels with the
  // scheduled load, but only settles when the receiving depot accepts it.
  courier(lineId, index, action) {
    const line = this.lines[lineId - 1]
    if (!line) return false
    const leg = legAt(line, index),
      source = this.world.cities[leg.from - 1],
      dest = this.world.cities[leg.to - 1]
    const now = this.world.age,
      sale = line.service[index % 2]
    if (!leg.train || !sale) return false
    let parcel = line.parcels?.find((p) => p.index === index)
    if (action === 'load') {
      if (parcel || now < leg.start - STOP || now >= leg.leave || source.stock[2] < 1) return false
      source.stock[2]--
      source.trade.energy++
      parcel = { index, at: now, type: sale.type, price: sale.price }
      ;(line.parcels ??= []).push(parcel)
      this.world.log(source, 'Unit 07 loaded ' + goods[sale.type] + ' · freight ' + leg.number)
    } else if (action === 'deliver') {
      if (!parcel || parcel.delivered != null || now < leg.arrive) return false
      parcel.delivered = now
      this.world.log(
        dest,
        'Unit 07 delivered ' + goods[sale.type] + ' · ' + sale.price + ' cr paid to ' + source.name,
      )
    } else return false
    this.actions.push({ at: now, lineId, index, action })
    return true
  }
  connect(c) {
    if (!c.sent || c.next !== null) return
    init(c)
    const neighbors = dirs
      .map(([x, z]) => this.world.tiles.get(c.x + x + ',' + (c.z + z)))
      .filter((o) => o?.sent && o.next === null)
    for (const n of neighbors) {
      init(n)
      const a = c.id < n.id ? c : n,
        b = c.id < n.id ? n : c,
        key = linkKey(a.id, b.id)
      if (this.links.has(key)) continue
      const orders = [mineral(a, b), mineral(b, a)],
        service = [contract(a, b), contract(b, a)]
      const volume = service.reduce((total, x) => total + (x?.amount || 0), 0)
      if (!volume && !orders.some(Boolean)) continue
      const carrier = [...a.workers, ...b.workers].find((w) => !w.route && w.response == null)
      if (!carrier) continue
      const bridge = a.type === 1 || b.type === 1 || Math.abs(a.type - b.type) >= 3
      const rail = volume >= 12
      const cost = (bridge ? 12 : 6) + (rail ? 14 : 0)
      if (a.stock[2] < cost || b.stock[2] < cost) continue
      const started = this.world.age,
        open = started + (bridge ? 22 : 14)
      const trips = Math.max(...orders.map((o) => o?.batches || 0)) * 2
      const switchAt = rail ? Math.max(2, trips) : Infinity
      const line = {
        id: this.lines.length + 1,
        a: a.id,
        b: b.id,
        bridge,
        orders,
        service,
        volume,
        trips,
        started,
        open,
        switchAt,
        railAt: rail ? open + switchAt * ROAD : Infinity,
        carrier: carrier.id,
      }
      assignCarrier(line, carrier, a, b, this.world.age)
      this.lines.push(line)
      this.links.set(key, line)
      for (const [d, source] of [a, b].entries()) {
        const dest = d ? a : b,
          order = orders[d],
          sale = service[d]
        source.trade.links.push(line.id)
        source.stock[2] -= cost
        source.trade.energy += cost
        if (sale) {
          source.trade.surplus -= sale.amount
          dest.trade.deficit -= sale.amount
        }
        if (!order) continue
        source.stock[order.type] -= order.amount
        source.trade.exports[order.type] += order.amount
        dest.trade.due[order.type] += order.amount
        for (let j = 0; j < order.batches; j++) {
          const leg = legAt(line, 2 * j + d)
          this.arrivals.push({ at: leg.arrive, to: leg.to, type: leg.type, qty: leg.qty, line: line.id })
        }
      }
      this.world.log(c, (bridge ? 'Bridge' : 'Road') + ' commissioned · ' + n.name)
    }
    this.arrivals.sort((a, b) => b.at - a.at)
    if (this.world.age >= this.world.stationSince) this.station(c)
  }
  // Fill missing rail edges between settled neighbors. Existing road
  // contracts keep their timetable, cargo, and identifiers.
  station(c, gateway = false) {
    if (!c.sent || (!gateway && c.next !== null)) return
    init(c)
    const neighbors = dirs.map(([x, z]) => this.world.tiles.get(c.x + x + ',' + (c.z + z)))
    // The survey starts at the yard, which is not a trade endpoint.
    // Neighbors founded directly from it also connect to the first city.
    if (!c.source && c.id !== 1) neighbors.push(this.world.cities[0])
    if (c.id === 1)
      for (const other of this.world.cities) if (!other.source && other.id !== 1) neighbors.push(other)
    // The survey parent provides the first train at charter time. More
    // platforms open as neighboring factories finish their build cycles.
    if (gateway) {
      if (c.id === 1 || this.departures(c.id).length) return
      const parent = this.world.cities[(c.source || 1) - 1]
      if (parent?.sent && parent.id !== 1 && !this.departures(parent.id).length) this.station(parent, true)
      neighbors.splice(0, neighbors.length, parent)
    }
    for (const n of neighbors) {
      if (!n?.sent || (!gateway && n.next !== null)) continue
      const [a, b] = c.id < n.id ? [c, n] : [n, c],
        key = linkKey(a.id, b.id)
      const existing = this.links.get(key)
      if (existing && Number.isFinite(existing.railAt)) continue
      init(n)
      const worker = [...b.workers, ...a.workers].find((w) => !w.route && w.response == null)
      const started = Math.max(a.founded, b.founded),
        id = this.lines.length + 1
      const service = [a, b].map((source) => ({
        type: source.trade.makes,
        amount: 6,
        price: source.trade.makes === 2 ? 3 : 4,
      }))
      const line = {
        id,
        a: a.id,
        b: b.id,
        bridge: existing?.bridge ?? (a.type === 1 || b.type === 1),
        regional: true,
        orders: [null, null],
        service,
        volume: 12,
        trips: 0,
        started,
        open: this.world.age,
        switchAt: 0,
        railAt: this.world.age,
        carrier: worker?.id ?? 'R' + id,
      }
      assignCarrier(line, worker, a, b, this.world.age)
      this.lines.push(line)
      this.links.set(key, line)
      for (const end of [a, b]) end.trade.links.push(id)
    }
  }
  departures(id) {
    const c = this.world.cities[id - 1]
    return (c?.trade?.links || []).map((k) => this.lines[k - 1]).filter((l) => l.railAt <= this.world.age)
  }
  itinerary(from, to) {
    const via = new Map([[from, null]]),
      queue = [from]
    for (const id of queue) {
      if (id === to) {
        const path = []
        for (let i = to; i !== from;) {
          const l = via.get(i)
          path.push(l)
          i = l.a === i ? l.b : l.a
        }
        return path.reverse()
      }
      for (const l of this.departures(id)) {
        const n = l.a === id ? l.b : l.a
        if (via.has(n)) continue
        queue.push(n)
        via.set(n, l)
      }
    }
    return []
  }
  deliver() {
    const event = this.arrivals.pop(),
      dest = this.world.cities[event.to - 1]
    dest.trade.imports[event.type] += event.qty
    dest.trade.due[event.type] -= event.qty
    dest.stock[event.type] += event.qty
    this.world.log(
      dest,
      'Received ' + event.qty + ' ' + goods[event.type].toLowerCase() + ' · line ' + event.line,
    )
    if (dest.next === null && dest.stock[0] >= 9 && dest.stock[1] >= 3) {
      dest.next = this.world.age + 4
      dest.job = 'Construction'
      this.world.pending.push(dest)
    }
  }

  // Service stock is a periodic flow: the same batteries are recharged, and
  // spent actuators are reconditioned. Batches enter storage on arrival, then
  // supply maintenance until the next arrival. All credit entries are bilateral.
  balance(c, now = this.world.age) {
    const account = {
      credits: 0,
      received: zeros(),
      sent: zeros(),
      available: zeros(),
      consumed: zeros(),
      outbound: zeros(),
    }
    for (const id of c.trade?.links || []) {
      const line = this.lines[id - 1],
        d = line.a === c.id ? 0 : 1,
        reverse = 1 - d
      const totals = ledger(line, now),
        leg = shipment(line, now)
      account.credits += totals.receipts[d] - totals.receipts[reverse]
      for (let k = 0; k < 4; k++) {
        account.sent[k] += totals.out[d][k]
        account.received[k] += totals.out[reverse][k]
      }
      if (!leg.idle && leg.from === c.id && leg.qty && now >= leg.leave && now < leg.arrive)
        account.outbound[leg.type] += leg.qty - leg.parcelQty
      // Separate one-off supply from the regular production cadence.
      let extras = 0
      for (const p of line.parcels || []) {
        if (p.index % 2 !== reverse || p.at > now) continue
        if (p.delivered == null || p.delivered > now) continue
        extras++
        if (now < p.delivered + 2 * RAIL) account.available[p.type]++
        else account.consumed[p.type]++
      }
      const incoming = line.service[reverse]
      if (!incoming) continue
      const received = totals.out[reverse][incoming.type] - extras
      if (!received) continue
      const j = (received / incoming.amount - 1 + (line.orders[reverse]?.batches || 0)) * 2 + reverse
      const start = legAt(line, j).arrive,
        end = legAt(line, j + 2).arrive
      const remaining = Math.ceil(incoming.amount * Math.max(0, (end - now) / (end - start)))
      account.available[incoming.type] += remaining
      account.consumed[incoming.type] += received - remaining
    }
    for (const purchase of this.purchases)
      if (purchase.city === c.id && purchase.at <= now) account.credits += purchase.price
    for (const job of this.orders) {
      const qty = job.qty ?? 1
      if (job.at > now || (job.closed <= now && job.delivered == null)) continue
      if (job.delivered == null || job.delivered > now) {
        if (job.from === c.id) account.outbound[job.type] += qty
        continue
      }
      if (job.from === c.id) {
        account.sent[job.type] += qty
        account.credits += job.price * qty
      } else if (job.to === c.id) {
        account.received[job.type] += qty
        account.credits -= job.price * qty + job.fee
        if (now < job.delivered + 2 * RAIL) account.available[job.type] += qty
        else account.consumed[job.type] += qty
      }
    }
    return account
  }
  summary() {
    const now = this.world.age
    const info = {
      routes: this.lines.length,
      roads: 0,
      bridges: 0,
      rails: 0,
      delivered: 0,
      volume: 0,
      trainLoads: 0,
      roadLoads: 0,
    }
    for (const line of this.lines) {
      if (now < line.open) continue
      info.roads++
      if (line.bridge) info.bridges++
      if (now >= line.railAt) info.rails++
      const l = ledger(line, now)
      for (const k of ['delivered', 'volume', 'trainLoads', 'roadLoads']) info[k] += l[k]
    }
    for (const job of this.orders)
      if (job.delivered != null) {
        info.volume += job.qty ?? 1
        info.delivered++
        info.trainLoads++
      }
    return info
  }
}
