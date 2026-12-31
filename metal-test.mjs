import assert from 'node:assert/strict'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three'
import { section, loadSection, weld, cool, efficiency, melt } from './metallurgy.js'
import { sections, stressRobot } from './structure.js'

const load = (p, mpa) => loadSection(p, 0, (mpa * 1e6 * p.width * p.depth ** 2) / 6)
const sample = section(0.02, 0.012)
for (let i = 0; i < 5000; i++) load(sample, 220)
assert.equal(sample.fatigue, 0)
assert.equal(sample.set, 0)
let initiation,
  cycles = 0
while (!sample.broken && cycles < 5000) {
  load(sample, 0)
  load(sample, 220)
  if (sample.crack && !initiation) initiation = cycles
  cycles++
}
assert.ok(initiation > 100 && cycles > initiation + 10 && sample.broken)
const p = section(0.02, 0.012)
load(p, 353)
load(p, 0)
assert.ok(p.set > 0 && p.crack > 0 && !p.broken)
assert.ok(efficiency([p]) < 1)
function pass(piece, frames) {
  for (let n = 0; n < 9; n++) {
    for (let i = 0; i < frames; i++) {
      cool(piece, 1 / 60)
      weld(piece, n, 1 / 60)
    }
  }
  assert.ok(melt(piece.heat[8]) === 1)
  assert.ok(piece.crack)
  cool(piece, 1)
}
weld(p, 0, 0.06)
assert.equal(p.bead[0], 0)
weld(p, 0, 0.14)
assert.ok(p.crack)
const saved = JSON.parse(JSON.stringify(p))
for (let n = 1; n < 9; n++) weld(saved, n, 0.2)
cool(saved, 1)
assert.equal(saved.crack, 0)
const bad = section(0.02, 0.012),
  good = section(0.02, 0.012)
for (const part of [bad, good]) load(part, 750)
pass(good, 15)
pass(bad, 30)
assert.equal(good.strength, 1)
assert.ok(bad.strength < 0.4)
for (const part of [bad, good]) load(part, 210)
assert.ok(!good.broken && bad.broken)
console.log({ sound: good.strength, burned: bad.strength })
assert.equal(saved.set, 0)
assert.equal(efficiency([saved]), 1)

const shared = new BoxGeometry(0.44, 0.8, 0.36, 2, 7, 2)
const bot = { body: new Group(), head: new Group(), limbs: [] }
const skin = new Mesh(shared, new MeshBasicMaterial())
bot.body.add(skin)
stressRobot(bot, 0, 0, 370)
assert.ok(bot.metal.body.broken)
assert.ok(sections(bot)[0].seam)
assert.notEqual(skin.geometry, shared)
assert.equal(skin.geometry.index, null)
const pos = skin.geometry.attributes.position
for (let i = 0; i < pos.count; i += 3) {
  const y = [0, 1, 2].map((j) => pos.getY(i + j))
  assert.ok(Math.max(...y) < 0 || Math.min(...y) > 0)
}
for (let n = 0; n < 9; n++) weld(bot.metal.body, n, 0.2)
cool(bot.metal.body, 1)
stressRobot(bot, 0, 0)
assert.equal(skin.geometry, shared)
assert.equal(sections(bot)[0].seam, null)
console.log({ initiation, cycles, restored: true })

// Apply the same rope load to two physically identical welded upper arms.
// Only the overheated arm should fall into the yard world.
const { default: R } = await import('@dimforge/rapier3d-compat')
const { armRecovery } = await import('./sever.js')
await R.init()
for (const frames of [15, 30]) {
  const scene = new Group(),
    root = new Group()
  scene.add(root)
  const limb = { i: -1, arm: new Group(), fore: new Group(), hand: new Group() }
  root.add(limb.arm, limb.fore, limb.hand)
  limb.arm.position.y = 1.6
  limb.fore.position.y = 1.2
  limb.hand.position.y = 0.85
  for (const node of [limb.arm, limb.fore, limb.hand]) {
    const mesh = new Mesh(new BoxGeometry(0.13, 0.36, 0.15), new MeshBasicMaterial())
    mesh.position.y = -0.18
    node.add(mesh)
  }
  const machine = { root, body: new Group(), limbs: [limb] }
  const yard = new R.World({ x: 0, y: -9.81, z: 0 })
  yard.createCollider(R.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(0, -0.1, 0))
  const recovery = armRecovery(machine, scene, yard, null, { impact() {} })
  stressRobot(machine, 0, 0)
  const arm = machine.metal['arm-1']
  load(arm, 750)
  pass(arm, frames)
  machine.lineForce = 340
  stressRobot(machine, 0, 0)
  recovery.update()
  assert.equal(arm.broken, frames === 30)
  assert.equal(limb.fore.visible, !arm.broken)
  if (arm.broken) {
    assert.ok(recovery.state().loose[0].pos[1] > 1)
    for (let i = 0; i < 240; i++) yard.step()
    recovery.update()
    assert.ok(recovery.state().loose[0].pos[1] < 0.5)
  }
  yard.free()
}
