import assert from 'node:assert/strict'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three'
import { section, loadSection, weld, efficiency } from './metallurgy.js'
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
for (let n = 0; n < 20; n++) weld(p, 0, 0.2)
assert.ok(p.crack)
const saved = JSON.parse(JSON.stringify(p))
for (let n = 1; n < 9; n++) weld(saved, n, 0.2)
assert.equal(saved.crack, 0)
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
stressRobot(bot, 0, 0)
assert.equal(skin.geometry, shared)
assert.equal(sections(bot)[0].seam, null)
console.log({ initiation, cycles, restored: true })
