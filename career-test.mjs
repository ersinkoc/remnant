import assert from 'node:assert/strict'
import { completeJob, series, recruit, career, cityRun } from './careers.js'
import { Frontier } from './frontier.js'
import { carrierCareer, legAt } from './trade.js'
import { factory, model, production, yardLab } from './industry.js'
const builds = new Set()
for (let id = 21; id <= 50; id++) {
  let p = career(id, 0)
  assert.equal(p.wallet, 0)
  for (let n = 1; n < 40; n++) {
    const next = career(id, n)
    assert.equal(next.earned, p.earned + p.pay)
    if (next.spent !== p.spent) {
      assert.ok(p.wallet + p.pay >= p.cost)
      assert.equal(next.arms + next.battery + next.drive, p.arms + p.battery + p.drive + 1)
    }
    assert.equal(next.earned, next.spent + next.wallet)
    assert.ok(next.wallet >= 0)
    p = next
  }
  builds.add([p.arms, p.drive, p.battery].join('/'))
  const w = { id, born: 18 }
  let previous = 0
  for (let t = 18; t <= 1000; t += 0.25) {
    const run = cityRun(w, id % 8, t)
    assert.ok(run.jobs >= previous && run.jobs <= previous + 1)
    if (run.jobs > previous) assert.ok(run.edge % 2 && run.within >= run.leg + 2)
    previous = run.jobs
  }
}
const base = recruit(37)
base.earned = 100
base.wallet = 100
for (const [slot, work] of [
  ['arms', { load: 8, draw: 10, distance: 10 }],
  ['drive', { load: 1, draw: 5, distance: 190 }],
  ['battery', { load: 1, draw: 110, distance: 5 }],
]) {
  const p = completeJob(base, work, yardLab, 30)
  assert.equal(p[slot], 1)
  assert.equal(p.wallet, p.earned - p.spent)
}
const m = model(yardLab, 'arms', 3)
assert.equal(production(yardLab, 'arms', m.research).building, true)
assert.equal(production(yardLab, 'arms', m.ready - 0.001).tier, 2)
assert.equal(production(yardLab, 'arms', m.ready).tier, 3)
const fast = factory({ ore: 400, silicon: 60, sunlight: 3, seed: 1 }, 0)
assert.ok(production(fast, 'arms', 1000).tier > production(yardLab, 'arms', 1000).tier)
const work = { load: 6, draw: 80, distance: 60 }
let simulated = recruit(48)
for (let i = 1; i <= 2000; i++) simulated = completeJob(simulated, work, yardLab, i * 22)
assert.deepEqual(series(recruit(48), 2000, work, yardLab, 22, 22), simulated)
const veteran = career(48, 100000)
assert.ok(
  veteran.arms > simulated.arms && veteran.battery > simulated.battery && veteran.drive > simulated.drive,
)
console.log('After 100000 jobs', veteran.arms, veteran.battery, veteran.drive)
const world = new Frontier()
world.start(7328, '22')
world.advance(2100)
let checked = 0
for (const line of world.exchange.lines) {
  for (let i = 0; i < 8; i++) {
    const leg = legAt(line, i)
    const a = carrierCareer(line, leg.arrive - 0.01),
      b = carrierCareer(line, leg.arrive + 0.01)
    assert.equal(b.earned - a.earned, leg.qty ? a.pay : 0)
    checked++
  }
}
const payroll = (f) => f.cities.map((c) => f.exchange.payroll(c))
const before = payroll(world)
const staff = before.flatMap((c) => c.staff)
assert.equal(new Set(staff.map((p) => p.id)).size, staff.length)
assert.ok(staff.some((p) => p.line && p.spent))
assert.ok(staff.some((p) => !p.line && p.spent))
for (const row of before) assert.equal(row.net + row.staff.reduce((n, p) => n + p.wallet, 0), 0)
const copy = new Frontier()
copy.restore(JSON.parse(JSON.stringify(world.save())))
assert.deepEqual(payroll(copy), before)
world.advance(900)
for (let i = 0; i < 900; i++) copy.advance(1)
assert.deepEqual(payroll(copy), payroll(world))
assert.equal(copy.exchange.wallet, 0)
console.log(
  'Verified',
  builds.size,
  'builds,',
  checked,
  'scheduled arrivals and',
  staff.length,
  'independent wallets across reload',
)
