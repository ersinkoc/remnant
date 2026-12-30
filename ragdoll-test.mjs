import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { recoveryMotion, recoverySite } from './recovery-physics.js'
import { TowLine, crosses, bounds } from './tow-line.js'
const event = {
  mass: 77,
  force: 280,
  water: true,
  origin: 0,
  anchor: -2,
  hook: 8,
  start: 0,
  victim: 7,
  deadlines: [10, 17],
}
const peaks = {}
let gap = 0,
  asymmetry = 0
for (let n = 0; n < 270; n++) {
  const { joints } = recoveryMotion(event, n / 90)
  assert.equal(Object.keys(joints).length, 38)
  for (const [key, link] of Object.entries(joints)) {
    assert.ok(link.p.y > -0.025 && Number.isFinite(link.p.z))
    if (!link.parent) continue
    const parent = joints[link.parent],
      angle = parent.q.angleTo(link.q)
    const error = link.anchor.clone().applyQuaternion(parent.q).add(parent.p).distanceTo(link.p)
    gap = Math.max(error, gap)
    peaks[key] = Math.max(peaks[key] || 0, angle)
  }
  asymmetry = Math.max(asymmetry, Math.abs(joints.fore1.p.y - joints['fore-1'].p.y))
}
assert.ok(peaks.head < 0.85 && peaks.shin1 < 2.45 && peaks.fore1 < 2.56 && peaks['digit1:1:0'] < 1.46)
assert.ok(asymmetry > 0.04 && gap < 0.035)
assert.ok(recoveryMotion(event, 5).z > 0.1)
assert.ok(recoveryMotion({ ...event, cross: -0.22 }, 5).z < -0.1)
console.log('38 bodies, peak joint separation', gap, 'm, left/right split', asymmetry, 'm')
const building = { x: 0, z: 0, w: 1, d: 1, h: 6 }
function check(line) {
  assert.ok(line.nodes.length > 1 && !line.jammed)
  for (let i = 1; i < line.nodes.length; i++)
    for (const box of line.boxes) assert.ok(!crosses(line.nodes[i - 1], line.nodes[i], box))
}
for (const o of [building, { ...building, w: 0.04, d: 0.04, h: 4 }, { ...building, h: 1.04 }]) {
  const line = new TowLine([o])
  const a = new V(-3, 1, 0.01),
    b = new V(3, 1, 0.013)
  for (let i = 0; i < 60; i++) {
    const pull = line.update(a, b, i / 120, 1 / 90)
    check(line)
    assert.ok(line.pins.length >= 1)
    if (i === 59) {
      assert.ok(pull.x < 0)
      if (o.h < 2) assert.ok(line.pins.some((p) => p.y > o.h))
      else assert.ok(Math.abs(pull.z) > 0.1)
    }
  }
  line.update(new V(-3, 1, 3), new V(3, 1, 3), 0.2, 1 / 90)
  check(line)
  assert.equal(line.pins.length, 0)
}
const m = { ...event, anchor: -8.24, anchorZ: 3.08, origin: -5.4 }
const block = { x: -4.5, z: 4.5, w: 2.81, h: 6 }
recoverySite(m, [block])
const before = recoveryMotion(m, 9)
const during = recoveryMotion(m, 14)
assert.ok(during.bends === 1 && during.load > 0 && during.z > before.z)
for (let i = 1; i < during.rope.length; i++)
  assert.ok(!crosses(during.rope[i - 1], during.rope[i], bounds(block)))
console.log('Loaded corner, thin post, raised contact and release passed')
const rig = { ...event }
const bot = {
  head: { position: new V(0, 0.87, 0) },
  frame: { layout: { base: 'wheels', deck: 0.7, radius: 0.2 } },
  helpers: [{ base: new V(0.25, 0.16, 0.05), s: 1, a: 0.375, b: 0.432 }],
  motor: { sets: [{ wheels: [{ bearing: { position: new V(0.35, 0.2, 0.3) }, size: 0.2 }] }] },
}
recoverySite(rig, [], bot)
const { joints } = recoveryMotion(rig, 2)
assert.ok(joints.wheel0 && joints.armh0 && joints['jawh0-1'] && !joints.thigh1)
assert.ok(Object.values(joints).every((l) => Number.isFinite(l.p.y)))
console.log('Wheel bearing and auxiliary gripper passed')
