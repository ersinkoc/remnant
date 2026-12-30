import assert from 'node:assert/strict'
import { Frontier } from './frontier.js'
import { stockRig, evaluate, fieldState, FieldNetwork } from './field.js'

const world = new Frontier()
world.start(3666579449, '23')
world.advance(405)
const ongoing = world.cities[4].field
assert.equal(ongoing.published, undefined)
assert.ok(ongoing.test.height > ongoing.site.ridge)
const replay = new Frontier()
replay.restore(JSON.parse(JSON.stringify(world.save())))
assert.deepEqual(replay.cities[4].field, ongoing)
world.advance(18000)
replay.advance(18000)
const fields = world.cities.map((c) => c.field).filter((f) => f?.published)
assert.deepEqual(
  replay.cities.map((c) => c.field),
  world.cities.map((c) => c.field),
)
const actions = new Set()
for (const f of fields) {
  actions.add(f.test.action)
  assert.ok(!evaluate({ ...f.rig, tool: null }, f.site).ok)
  assert.ok(f.rig.tool.sleeves.length >= 3)
  assert.equal(fieldState(f, f.published + 22.5).extension, 1)
  assert.ok(!evaluate(stockRig, f.site).ok && evaluate(f.rig, f.site).ok)
  if (f.parent)
    assert.ok(fields.some((p) => p.id === f.parent && p.published < f.published && p.author !== f.author))
  const out = fieldState(f, f.published + 15)
  const back = fieldState(f, f.published + 30)
  assert.ok(Math.abs(out.x - f.site.width / 2) < 1e-6 && !out.load && back.load)
  if (out.wet) {
    const stillWater = (state, t) => state.y - 0.014 * Math.sin(t * 4)
    assert.ok(out.y < 0 && stillWater(back, f.published + 30) < stillWater(out, f.published + 15))
  }
  if (f.test.height) assert.ok(out.y > f.site.ridge)
  assert.equal(fieldState(f, f.published + 36).phase, 'Recharging')
  for (let t = 0; t <= 36; t += 0.25) {
    const state = fieldState(f, f.published + t)
    assert.ok(Number.isFinite(state.y) && state.charge >= 0 && state.charge <= 100)
  }
}
assert.ok(actions.has('Powered flight') && actions.has('Jet swimming') && actions.has('High-grip crawl'))
const lab = new FieldNetwork()
const city = { workers: [{ id: 1 }], seed: 13, id: 1 }
lab.deploy(city, 0)
for (let t = 0; t <= 9; t += 3) lab.step(t)
city.field.test.ok = false
lab.step(18)
assert.equal(lab.completed, 0)
assert.equal(lab.library.length, 0)
assert.equal(lab.failed, 1)
const network = world.evolution.field
assert.ok(network.derivatives > 0)
for (const type of ['flight', 'swim']) {
  const design = network.catalog[type].find((d) => typeof d.id === 'string')
  assert.ok(design?.test.ok)
  assert.ok(!network.equip(type, -99))
  assert.ok(network.equip(type, design.id))
  assert.equal(network.adapt(type, 7, 0, design.published - 1, design.id), null)
  assert.ok(
    network.adapt(type, 7, 25, Infinity, design.id).weight >
      network.adapt(type, 7, 0, Infinity, design.id).weight,
  )
}
network.loadout.charge = 61
const saved = new Frontier()
saved.restore(JSON.parse(JSON.stringify(world.save())))
assert.deepEqual(saved.evolution.field.loadout, network.loadout)
console.log(fields.length, 'routes', actions)
