import * as T from 'three'
import assert from 'node:assert/strict'
import { attachMobility, clearance, pilot, rotorClearance } from './mobility.js'
const bot = { root: new T.Group() }
const part = { type: 'flight', lift: 2400, drain: 1 }
attachMobility(bot, part)
bot.root.updateMatrixWorld(true)
const box = new T.Box3().setFromObject(bot.root, true)
let radius = 0
bot.root.traverse((m) => {
  if (!m.isMesh) return
  const p = new T.Vector3(),
    v = m.geometry.attributes.position
  for (let i = 0; i < v.count; i++) {
    p.fromBufferAttribute(v, i).applyMatrix4(m.matrixWorld)
    radius = Math.max(radius, Math.hypot(p.x, p.z))
  }
})
assert.ok(radius <= rotorClearance && box.max.y < 2.55)
const wall = [{ x: 0, z: 0, w: 2.81, h: 14 }]
const network = { loadout: { flight: 3, charge: 100 }, adapt: () => part }
const position = bot.root.position
position.set(3.9, 0.039, 0)
const step = (key) => pilot(network, bot, position, 0, 1 / 60, 0, new Set([key]), false, 0.039, 0, wall)
step('Space')
assert.equal(position.y, 0.039)
position.set(4.5, 0.039, 0)
for (let i = 0; i < 9; i++) step('Space')
assert.ok(position.y > 0.039 && position.y < 0.14)
position.set(0, 14.01, 0)
for (let i = 0; i < 45; i++) step('ControlLeft')
assert.equal(position.y, 14)
const arch = [{ x: 0, z: 0, w: 2, d: 0.2, bottom: 3.34, h: 4.45 }]
assert.equal(clearance(arch, 0, 0, 0), 0)
assert.equal(clearance(arch, 0, 0, 1), 4.45)
console.log({ radius, rotorClearance, top: box.max.y })
