import assert from 'node:assert/strict'
import { Cord, Rigger } from './cord.js'
import { TowLine } from './tow-line.js'
import { payout } from './rope-contact.js'
import { Vector3 as V } from 'three'
const c = new Cord()
assert.ok(c.nodes.every((n) => n.p.z === 0))
const move = (i, x, z, y = 0.014) => {
  c.move(i, new V(x, y, z))
  for (let j = 0; j < 20; j++) c.tick(0.04)
}
const grab = (h, j) => assert.ok(c.grab(h, j))
const letGo = () => {
  c.release(0)
  c.release(1)
  for (let n = 0; n < 15; n++) c.tick(0.04)
}
// Only the two grippers act on the initially straight line.
grab(0, 22)
move(0, 0, -0.29)
grab(1, 45)
move(1, 0.38, 0.24)
move(1, -0.2, 0.12, 0.08)
move(1, -0.26, -0.1, 0.08)
assert.equal(c.cross.length, 1)
assert.ok(!c.knotted)
move(1, -0.28, -0.255, 0.1)
move(1, -0.25, -0.32)
c.release(0)
grab(0, 16)
move(0, -0.12, -0.2, 0.145)
move(1, 0.01, -0.17)
move(1, 0.23, -0.19, 0.14)
letGo()
assert.ok(c.knotted)
const saved = new Cord(c.save())
saved.tick(0.02)
assert.ok(saved.knotted)
grab(0, 24)
move(0, 0.04, -0.21, 0.19)
grab(1, 45)
move(1, 0.115, -0.2, 0.04)
move(1, -0.09, -0.23, 0.04)
c.release(0)
move(1, -0.2, -0.25, 0.24)
move(1, 0.45, 0.16, 0.22)
c.release(1)
grab(0, 0)
move(0, -0.68, 0, 0.065)
grab(1, 45)
move(1, 0.68, 0, 0.065)
letGo()
assert.equal(c.cross.length, 0)
console.log('Manual tie, release, save and manual untie passed')
const loose = new Cord()
loose.air = true
for (let n = 0; n < 300 && !loose.knotted; n++) loose.tick(0.04)
loose.air = false
for (let n = 0; n < 15; n++) loose.tick(0.04)
assert.ok(loose.knotted && loose.hands.every((h) => !h))
console.log('Air only', loose.cross.length, 'crossings')
for (const line of [loose, saved]) {
  const helper = new Rigger(line)
  for (let n = 0; n < 1500 && !helper.done; n++) {
    helper.tick(1 / 60)
    line.tick(1 / 60)
  }
  console.log('Rigger', helper.label, helper.attempt)
  assert.equal(line.cross.length, 0)
}
const a = new V(0, 1.04, 0),
  b = new V(1.8, 0.73, 0.02),
  line = new TowLine([])
assert.ok(payout(a, b).every((p) => p.clone().sub(a).cross(b.clone().sub(a)).length() < 1e-6))
let picked = 0
for (let i = 0; i < 520; i++) {
  line.update(a, b, Math.max(0, i - 280) * 0.006, 1 / 90, [], 24)
  if (line.repair) picked++
}
assert.ok(picked > 0)
const live = new TowLine([])
for (let n = 0; n < 60; n++) live.update(a, b, 0, 1 / 90)
const from = live.nodes[4].clone(),
  grip = { from, to: from.clone().add(new V(0, 0.36, 0)) }
for (let n = 0; n < 90; n++) live.update(a, b, 0, 1 / 90, [], 0, grip)
assert.ok(live.guided.y > from.y + 0.1)
live.update(a, b, 0, 1 / 90)
assert.equal(live.guided, null)
console.log('Field claw and manual tow grip passed')
