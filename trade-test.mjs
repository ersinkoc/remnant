import { Frontier } from './frontier.js'
import { ledger, legAt, shipment } from './trade.js'
import assert from 'node:assert/strict'
const net = new Frontier()
net.start(7328, '22')
let deliveries = 0
for (let n = 0; n < 3600; n++) {
  net.advance(1)
  for (const line of net.exchange.lines) {
    const leg = shipment(line, net.age)
    assert.ok(leg.fraction >= 0 && leg.fraction <= 1)
    if (leg.train) assert.ok(line.volume >= 12 && net.age >= line.railAt)
    if (leg.status === 'In transit' && leg.qty > 0)
      assert.ok(net.exchange.balance(net.cities[leg.from - 1]).outbound[leg.type] >= leg.qty)
  }
  if (n % 31 === 0) {
    const incoming = [0, 0],
      outgoing = [0, 0]
    let credits = 0
    for (const c of net.cities) {
      const ledger = net.exchange.balance(c)
      credits += ledger.credits
      for (const i of [0, 1]) {
        assert.equal(ledger.received[i], c.trade?.imports[i] || 0)
        incoming[i] += ledger.received[i] + (c.trade?.due[i] || 0)
        outgoing[i] += c.trade?.exports[i] || 0
      }
      for (const i of [2, 3]) assert.equal(ledger.available[i] + ledger.consumed[i], ledger.received[i])
      assert.ok(c.stock.every((v) => v >= 0))
    }
    assert.deepEqual(incoming, outgoing)
    assert.equal(credits, 0)
    const saved = net.save()
    assert.ok(saved.trade.delivered >= deliveries)
    deliveries = saved.trade.delivered
    const other = new Frontier()
    other.restore(JSON.parse(JSON.stringify(saved)))
    assert.deepEqual(other.save(), saved)
  }
}
const totals = net.exchange.summary()
console.log(totals)
assert.ok(totals.bridges && totals.rails && totals.roadLoads && totals.trainLoads)
assert.ok(net.cities.some((c) => c.trade?.imports.some((v) => v > 0)))
for (const line of net.exchange.lines) {
  assert.ok(line.orders.some(Boolean) || line.volume > 0)
  assert.equal(ledger(line, line.open - 1).delivered, 0)
  const first = legAt(line, 0)
  if (first.qty) {
    assert.equal(ledger(line, first.arrive - 0.01).delivered, 0)
    assert.equal(ledger(line, first.arrive).delivered, 1)
  }
}
// An existing pre-trade save retains its people, cities and built assets.
const legacy = new Frontier()
legacy.start(7328, '22')
legacy.tradeSince = Infinity
legacy.advance(1200)
const oldSave = legacy.save()
oldSave.version = 1
delete oldSave.tradeSince
const migrated = new Frontier()
migrated.restore(oldSave)
assert.deepEqual(migrated.totals, legacy.totals)
assert.equal(migrated.exchange.summary().delivered, 0)
migrated.advance(1000)
const restored = new Frontier()
restored.restore(migrated.save())
assert.deepEqual(restored.cities, migrated.cities)
assert.deepEqual(restored.exchange.lines, migrated.exchange.lines)
console.log('Freight conservation, credit balances, timed deliveries and migration passed')

// A courier adds one service unit, with no second train or duplicate receipt.
const route = net.exchange.lines.find((l) => l.railAt <= net.age && l.service.every(Boolean))
const index = shipment(route, net.age).index + 1
const run = legAt(route, index)
net.advance(run.start - net.age)
const seller = net.cities[run.from - 1],
  buyer = net.cities[run.to - 1]
const energy = seller.stock[2]
assert.ok(net.exchange.courier(route.id, index, 'load'))
assert.equal(net.exchange.courier(route.id, index, 'load'), false)
assert.equal(seller.stock[2], energy - 1)
assert.equal(shipment(route, net.age).qty, run.qty + 1)
assert.equal(net.exchange.courier(route.id, index, 'deliver'), false)
net.advance(20)
const before = net.exchange.balance(buyer)
const credit = net.exchange.balance(seller).credits
const units = net.exchange.summary().volume
assert.ok(net.exchange.courier(route.id, index, 'deliver'))
assert.equal(net.exchange.courier(route.id, index, 'deliver'), false)
const price = route.service[index % 2].price
const after = net.exchange.balance(buyer)
assert.equal(after.available[run.type], before.available[run.type] + 1)
assert.equal(after.credits, before.credits - price)
assert.equal(net.exchange.balance(seller).credits, credit + price)
assert.equal(net.exchange.summary().volume, units + 1)
net.advance(48)
const reopened = new Frontier()
reopened.restore(JSON.parse(JSON.stringify(net.save())))
assert.deepEqual(reopened.save(), net.save())
assert.deepEqual(reopened.cities, net.cities)
assert.deepEqual(reopened.exchange.balance(reopened.cities[run.to - 1]), net.exchange.balance(buyer))
console.log('Courier energy, extra stock, bilateral receipts and replay passed')

const early = new Frontier()
early.start(1967756397, '23')
early.advance(403)
for (const town of early.cities) {
  if (town.phase !== 'City' || town.id === 1) continue
  const path = early.exchange.itinerary(1, town.id)
  assert.ok(path.length)
  let at = 1
  for (const train of path) {
    assert.ok(early.exchange.departures(at).includes(train))
    at = train.a === at ? train.b : train.a
  }
  assert.equal(at, town.id)
}
console.log('Early transfers through a developing outpost passed')

// A through consignment changes trains but is billed once, at its final depot.
const freightWorld = new Frontier()
freightWorld.start(7328, '22')
freightWorld.advance(2130)
const exchange = freightWorld.exchange
const offer = exchange.offers(1).find((o) => o.to === 8)
assert.ok(offer.hops >= 3 && offer.need > 0)
const source = freightWorld.cities[0],
  target = freightWorld.cities[7]
const initial = source.stock[2]
assert.ok(exchange.dispatch({ kind: 'accept', from: 1, to: 8 }))
assert.ok(exchange.dispatch({ kind: 'return', id: 1, city: 1 }))
assert.equal(source.stock[2], initial)
assert.ok(exchange.dispatch({ kind: 'accept', from: 1, to: 8 }))
const order = exchange.activeOrder
assert.equal(source.stock[2], initial - offer.cost)
assert.equal(exchange.dispatch({ kind: 'accept', from: 1, to: 8 }), false)
let station = 1
for (const edge of exchange.itinerary(1, 8)) {
  let i = shipment(edge, freightWorld.age).index + 1
  if (legAt(edge, i).from !== station) i++
  const scheduled = legAt(edge, i)
  freightWorld.advance(scheduled.start - freightWorld.age)
  const ticket = { kind: 'board', id: order.id, lineId: edge.id, index: i }
  assert.ok(exchange.dispatch(ticket))
  assert.equal(exchange.dispatch(ticket), false)
  assert.equal(shipment(edge, freightWorld.age).parcelType, order.type)
  assert.equal(exchange.dispatch({ kind: 'deliver', id: order.id, city: 8 }), false)
  freightWorld.advance(scheduled.arrive - freightWorld.age + 0.01)
  station = scheduled.to
  if (station !== 8) {
    assert.equal(exchange.dispatch({ kind: 'deliver', id: order.id, city: station }), false)
    assert.equal(exchange.earnings, 0)
    const resume = new Frontier()
    resume.restore(JSON.parse(JSON.stringify(freightWorld.save())))
    assert.deepEqual(resume.exchange.activeOrder, order)
  }
}
assert.equal(station, 8)
assert.equal(source.stock[2], initial - offer.cost)
const previous = freightWorld.cities.map((c) => exchange.balance(c))
const count = exchange.summary().volume
assert.ok(exchange.dispatch({ kind: 'deliver', city: 8, id: order.id }))
assert.equal(exchange.dispatch({ kind: 'deliver', city: 8, id: order.id }), false)
assert.equal(exchange.balance(target).available[order.type], previous[7].available[order.type] + 1)
assert.equal(exchange.balance(target).credits, previous[7].credits - order.price - order.fee)
assert.equal(exchange.balance(source).credits, previous[0].credits + order.price)
assert.equal(exchange.earnings, offer.fee)
assert.equal(exchange.summary().volume, count + 1)
for (const c of freightWorld.cities)
  if (![1, 8].includes(c.id)) assert.deepEqual(exchange.balance(c), previous[c.id - 1])
const reloaded = new Frontier()
reloaded.restore(JSON.parse(JSON.stringify(freightWorld.save())))
assert.deepEqual(reloaded.save(), freightWorld.save())
assert.equal(reloaded.exchange.earnings, offer.fee)
console.log('Through freight, reservation, depot inventory and one-time settlement passed')

// Upgrades spend courier income, pay a single depot and survive replay.
const depot = exchange.balance(target).credits
assert.equal(exchange.dispatch({ kind: 'install', city: 8, slot: 'arms', tier: 2 }), false)
for (const slot of ['arms', 'battery']) {
  const part = exchange.upgrade(8, slot)
  const purchase = { kind: 'install', city: 8, slot, tier: part.tier }
  assert.ok(exchange.dispatch(purchase))
  assert.equal(exchange.dispatch(purchase), false)
}
assert.equal(exchange.wallet, offer.fee - 14)
assert.equal(exchange.balance(target).credits, depot + 14)
assert.equal(exchange.capacity, 2)
assert.equal(exchange.battery, 160)
assert.equal(exchange.dispatch({ kind: 'install', city: 8, slot: 'arms', tier: 2 }), false)
function haul(from, to, qty) {
  const terms = exchange.offer(from, to)
  assert.equal(terms.qty, qty)
  const city = freightWorld.cities[to - 1]
  const supply = freightWorld.cities[from - 1]
  const energy = supply.stock[2]
  assert.ok(exchange.dispatch({ kind: 'accept', from, to }))
  assert.equal(supply.stock[2], energy - terms.cost)
  const id = exchange.activeOrder.id
  let at = from
  for (const l of exchange.itinerary(from, to)) {
    let i = shipment(l, freightWorld.age).index + 1
    if (legAt(l, i).from !== at) i++
    const leg = legAt(l, i)
    freightWorld.advance(leg.start - freightWorld.age)
    assert.ok(exchange.dispatch({ kind: 'board', id, lineId: l.id, index: i }))
    assert.equal(shipment(l, freightWorld.age).qty, leg.qty + qty)
    freightWorld.advance(leg.arrive - freightWorld.age + 0.1)
    at = leg.to
  }
  const stock = exchange.balance(city).available[terms.type]
  const volume = exchange.summary().volume
  assert.ok(exchange.dispatch({ kind: 'deliver', id, city: to }))
  assert.equal(exchange.balance(city).available[terms.type], stock + qty)
  assert.equal(exchange.summary().volume, volume + qty)
}
haul(8, 1, 2)
assert.ok(exchange.dispatch({ kind: 'install', city: 1, slot: 'arms', tier: 2 }))
haul(1, 8, 3)
assert.ok(exchange.dispatch({ kind: 'install', city: 8, slot: 'battery', tier: 2 }))
const fitted = new Frontier()
fitted.restore(JSON.parse(JSON.stringify(freightWorld.save())))
assert.equal(fitted.exchange.capacity, 3)
assert.equal(fitted.exchange.battery, 240)
assert.equal(fitted.exchange.wallet, exchange.wallet)
assert.deepEqual(fitted.save(), freightWorld.save())
console.log('Workshop purchases, capacity, payment and persistent hardware passed')
