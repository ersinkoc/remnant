import assert from 'node:assert/strict'
import { Frontier } from './frontier.js'
import { rescueState } from './rescue.js'
function restore(world) {
  const copy = new Frontier()
  copy.restore(JSON.parse(JSON.stringify(world.save())))
  assert.deepEqual(copy.save(), world.save())
  assert.deepEqual(copy.cities, world.cities)
  return copy
}
const world = new Frontier()
world.start(3666579449, '23')
world.advance(210)
const auto = restore(world)
const city = world.cities[0],
  call = city.rescue
const team = city.workers.filter((w) => w.response != null)
assert.equal(team.length, 3)
assert.equal(new Set([call.victim, ...call.crew]).size, 3)
assert.equal(team.find((w) => w.id === call.victim).failedPart, call.part)
assert.ok(rescueState(call, call.start + 6).x > call.origin + 1)
assert.ok(rescueState(call, call.start + 2).tilt > 1)
const jobs = team.map((w) => world.exchange.workerCareer(w, city.workers.indexOf(w)).profile.jobs)
const far = { x: 3, z: 2, y: 0 },
  near = { x: 0, z: 0, y: 0.04 }
assert.ok(!world.rescues.assist(city, 0, far))
assert.ok(!world.rescues.assist(city, 2, near))
assert.ok(world.rescues.assist(city, 0, near))
assert.ok(!world.rescues.assist(city, 0, near))
restore(world)
world.advance(24)
assert.ok(!world.rescues.assist(city, 1, near))
near.x = -2.3
assert.ok(world.rescues.assist(city, 1, near))
world.advance(4)
assert.ok(world.rescues.assist(city, 2, near))
const copy = restore(world)
world.advance(20)
copy.advance(20)
assert.deepEqual(world.cities, copy.cities)
assert.ok(!city.rescue && team.every((w) => w.response == null && !w.failedPart))
assert.equal(world.rescues.counts.assisted, 1)
auto.advance(48)
assert.ok(auto.cities[0].rescue)
assert.deepEqual(
  jobs,
  auto.cities[0].workers
    .filter((w) => w.response != null)
    .map((w) => auto.exchange.workerCareer(w, auto.cities[0].workers.indexOf(w)).profile.jobs),
)
auto.advance(70)
assert.ok(!auto.cities[0].rescue)
assert.equal(auto.rescues.counts.saved, 1)
assert.equal(auto.rescues.counts.assisted, 0)
world.advance(4100)
const stats = world.rescues.counts
assert.ok(stats.swept > 0 && stats.falls > 0 && stats.saved > 0)
assert.equal(stats.saved + world.rescues.current.size, stats.swept + stats.falls)
restore(world)
console.log(stats, 'replay, range, intervention order, downtime and unassisted recovery passed')
