import assert from 'node:assert/strict'
import { Vector3 as V, Group } from 'three'
import { slide, fieldLine, makeTargets } from './world-line.js'
const wall = { x: -1.6, z: 0, w: 0.2, d: 4, h: 3 }
const tree = { x: 2, z: 0, w: 0.2, h: 4, tree: true }
const bot = { root: new Group() }
const unit = { id: 24, bot: { root: new Group() } }
unit.bot.root.position.set(0, 0, -1.7)
const items = makeTargets([wall, tree], [unit], bot.root.position)
assert.deepEqual(
  items.map((i) => i.name),
  ['Structure', 'Tree', 'Unit 24'],
)
const simulate = (mass) => {
  const load = { mass, p: new V(), v: new V() }
  for (let i = 0; i < 60; i++) slide(load, new V(50, 0, 0), 1 / 60, (p) => p.x < 0.9)
  return load.p.x
}
assert.ok(simulate(12) > simulate(23) && simulate(12) < 0.9)
globalThis.document = { getElementById: () => null }
const line = fieldLine(new Group(), bot)
line.toggle(true)
const step = () => line.tick(1 / 60, new Set(), items, [wall, tree])
step()
line.key('KeyE')
step()
assert.equal(line.state().ends.length, 1)
line.key('KeyE')
step()
assert.equal(line.state().ends.length, 2)
const saved = line.save()
line.key('KeyR')
step()
assert.equal(line.state().ends.length, 0)
line.restore(saved)
step()
assert.equal(line.state().ends.length, 2)
console.log('Two-ended attachment, saved anchors, sled inertia and obstacle contact passed')
