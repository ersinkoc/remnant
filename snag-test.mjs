import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { TowLine } from './tow-line.js'
import { tangle, snagThreshold } from './snag.js'
import { recoveryMotion } from './recovery-physics.js'
import { Frontier } from './frontier.js'

const actor = {
  bot: {
    head: { position: new V(0, 0.87, 0) },
    root: { position: new V(), rotation: { y: 0 } },
    streetVelocity: new V(0, 0, 1.35),
  },
  id: 51,
  mass: 75,
  unit: { route: { slow: 0 } },
}
const rope = new TowLine([])
let caught = 0,
  wrapped = 0
for (let n = 0; n < 100; n++) {
  const z = -0.8 + n * 0.015
  actor.bot.root.position.set(2, 0.04, z)
  const shin = { a: new V(2, 0.05, z), b: new V(2, 0.82, z), radius: 0.15, name: 'shin1', id: 51 }
  rope.update(new V(0, 0.58, 0), new V(4, 0.58, 0), 0.35, 1 / 90, [shin])
  if (rope.hits.size) caught++
  wrapped = Math.max(wrapped, ...rope.nodes.map((p) => p.z))
  tangle(
    [actor],
    { city: 1, water: true },
    { hits: [...rope.hits.values()], load: rope.load },
    n / 90,
    1 / 90,
    [],
  )
}
assert.ok(caught > 20 && wrapped > 0.75)
assert.ok(!snagThreshold(0.14, 75, 0.22, 300, 0.01))
assert.ok(actor.trip && actor.unit.route.tripped)
const fallen = recoveryMotion(actor.trip, actor.trip.start + 1)
assert.ok(fallen.tilt > 1)
console.log('Moving shin dragged cable', wrapped, 'm, trip angle', fallen.tilt)
for (const heading of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
  const m = { ...actor.trip, heading }
  const up = recoveryMotion(m, m.start + 5)
  assert.ok(up.control.press > 10 && up.control.peak > 60)
  assert.ok(up.control.stable > 0.24 && up.tilt < 0.22 && up.control.error < 0.22)
  assert.ok(up.joints.body.p.y > 0.9 && up.control.feet > 100)
  console.log(heading, 'hand impulse', up.control.press, 'N s, support error', up.control.error)
}
const f = new Frontier()
f.start(3666579449, '23')
f.advance(1335)
const m = f.cities[7].rescue
assert.ok(m.gust >= 20)
const free = recoveryMotion(m, 1335)
assert.equal(free.knotted, false)
assert.equal(free.contacts, 0)
const tight = recoveryMotion(m, 1358)
assert.ok(tight.load > 20)
console.log('Storm payout from straight line', tight.load)
