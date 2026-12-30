import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { robot, pose } from './robot.js'
import { groundDrive } from './locomotion.js'

const bot = robot(new Group())
const step = (n) => pose(bot, n / 60, n / 10, 0, 0, null, 0, 1 / 60)
for (let n = 0; n < 60; n++) step(n)
const state = bot.step.physics
assert.equal(state.chains.size, 4)
assert.ok(state.motors.size >= 27)
assert.ok(Math.abs(state.reaction - 64 * 9.81) < 2)
const knee = state.chains.get(bot.limbs[0].thigh)
const other = state.chains.get(bot.limbs[1].thigh)
knee.joint.v.x += 2
step(60)
assert.ok(Math.abs(knee.joint.v.x - other.joint.v.x) > 0.1)
bot.balanceImpulse = new Vector3(30, 0, 0)
for (let n = 61; n < 181; n++) {
  step(n)
  assert.ok(!bot.fall)
}
assert.ok(state.tilt.length() < 0.01)
bot.balanceImpulse = new Vector3(205, 0, 0)
let low = Infinity,
  down = false,
  pressure = 0
for (let n = 181; n <= 721; n++) {
  step(n)
  if (bot.fall) {
    down = true
    low = Math.min(low, bot.body.position.y)
    pressure = Math.max(pressure, bot.fall.s.control?.peak || 0)
  } else if (down) break
}
console.log({ low, pressure, recovered: down && !bot.fall })
assert.ok(down && low < 0.8 && pressure > 0 && !bot.fall)
step(722)
assert.ok(bot.step.physics.reaction > 0 && bot.body.position.y > 0.95)

// Worker AI updates at 12 Hz in the distance. Sudden load changes can
// unload the feet during a squat without breaking floor contact.
const worker = robot(new Group())
for (let n = 0; n < 96; n++) {
  pose(worker, n / 12, 0, 0, n % 24 < 12 ? 1.55 : 0, null, 0, 1 / 12)
  assert.ok(!worker.fall && worker.step.physics.unsupported === 0)
  assert.ok(worker.step.physics.pelvis.y < 1.09)
}

// Reversing the direction key is a braking request, not an impact.
for (const speed of [2.38, 4.05]) {
  const unit = robot(new Group())
  let previous = 0
  for (let i = 0; i < 360; i++) {
    const target = new Vector3(0, 0, i < 180 ? speed : -speed)
    const v = groundDrive(unit, target, 1 / 60)
    if (i > 1) assert.ok(Math.abs(v.z - previous) <= 7.6 / 60 + 1e-8)
    previous = v.z
    unit.root.position.addScaledVector(v, 1 / 60)
    if (i >= 180) unit.root.rotation.y = Math.min(Math.PI, unit.root.rotation.y + 4 / 60)
    pose(unit, i / 60, i / 5, 1)
    assert.ok(!unit.fall)
  }
  assert.equal(previous, -speed)
}
