import assert from 'node:assert/strict'
import { Frontier } from './frontier.js'
import { mill } from './evolved-part.js'
import { effort } from './evolution.js'

function simulate(chunk) {
  const world = new Frontier()
  world.start(7328, '22')
  while (world.age < 19000) {
    world.advance(Math.min(chunk, 19000 - world.age))
    if (chunk < 19000 && world.cities.length) world.exchange.payroll(world.cities[0])
  }
  return world
}
const world = simulate(19000)
const e = world.evolution
const restored = new Frontier()
restored.restore(JSON.parse(JSON.stringify(world.save())))
for (const other of [restored, simulate(17)]) {
  assert.deepEqual(other.evolution.summary(), e.summary())
  assert.deepEqual(other.evolution.archive, e.archive)
  assert.deepEqual(other.evolution.trials, e.trials)
}
const released = [...e.archive.values()]
assert.ok(e.rejected > 0 && e.inherited > 0)
assert.ok(e.lines.every((line) => line.some((p) => p.generation > 4)))
assert.ok(released.some((p) => p.mate))
assert.ok(released.some((p) => p.parent && e.archive.get(p.parent).city !== p.city))
for (const part of released) {
  assert.ok(part.jobs > 0 && part.finished > part.start && part.start > part.created)
  assert.ok(part.gain > 0 && effort(part, part.work) < effort(null, part.work))
  for (const id of [part.parent, part.mate].filter(Boolean)) {
    const parent = e.archive.get(id)
    assert.ok(parent.released <= part.created && parent.author !== part.author)
    assert.notDeepEqual(parent.genes, part.genes)
    assert.ok(effort(parent, part.work) > effort(part, part.work))
  }
  const geo = mill(part.genes)
  for (const attr of ['position', 'normal']) assert.ok(geo.attributes[attr].array.every(Number.isFinite))
  geo.dispose()
}
assert.ok(!e.recent.some((p) => !p.released && e.archive.has(p.id)))
const users = world.cities
  .slice(0, 12)
  .flatMap((c) => world.exchange.payroll(c).staff)
  .filter((p) => p.invention && !p.testing)
assert.ok(users.some((p) => p.id !== p.invention.author && p.energyFactor < 1))
assert.ok(users.every((p) => p.capacity > 0 && p.wh > 0 && p.energyFactor > 0))
assert.equal(e.parents(0, e.lines[0][0].released - 1, users[0].invention.work).length, 0)
console.log(e.summary(), users.length, 'adopters in first 12 cities')
