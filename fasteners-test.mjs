import assert from 'node:assert/strict'
import { driveThread, fullAngle, pitch, travel, fasteners } from './fasteners.js'
import { contacts, initialize, overload } from './thread-contact.js'
import { Group, Scene, Vector3, Quaternion } from 'three'
import R from '@dimforge/rapier3d-compat'
import { iron, steel, rubber } from './parts.js'

assert.ok(Math.abs((fullAngle / (2 * Math.PI)) * pitch - travel) < 1e-10)
const loaded = {}
initialize(loaded, 0.25 * Math.PI * 2)
assert.equal(contacts(loaded).count, 0)
loaded.advance -= 0.00015
assert.ok(contacts(loaded).force > 0)
loaded.advance += 0.0003
assert.ok(contacts(loaded).force < 0)
initialize(loaded, Math.PI / 2)
assert.equal(driveThread(loaded, 0.7, 1), 1)
assert.ok(loaded.preload > 1500 && loaded.contactCount > 50)
assert.ok(loaded.advance < travel && loaded.advance > travel - 0.0005)
for (const power of [false, true]) {
  const h = {}
  initialize(h, fullAngle)
  for (let n = 0; n < 30 && !h.failure; n++) overload(h, 1 / 60, power)
  assert.equal(h.failure, power ? 'broken' : 'stripped')
}
const skew = {}
initialize(skew, Math.PI / 2, 0.12)
assert.ok(contacts(skew).interference > 0)
assert.equal(driveThread(skew, 0.15, 1), 0)
assert.equal(skew.failure, 'crossed')
assert.equal(driveThread(skew, 0.2, -1), -1)
initialize(skew, Math.PI / 2, 0.12)
assert.equal(driveThread(skew, 0.5, 1), 2)
assert.equal(skew.failure, 'stripped')
const run = (fps, mu) => {
  const t = { angle: fullAngle, omega: 0 }
  for (let n = 0; n < fps * 0.25; n++) driveThread(t, 1 / fps, -1, mu)
  return t.angle
}
for (const fps of [12, 60, 120]) {
  assert.ok(Math.abs(run(fps, 0.155) - run(120, 0.155)) < 0.0001)
  assert.ok(run(fps, 0.155) > run(fps, 0.06))
  assert.equal(run(fps, 0.42), fullAngle)
}
console.log('Seated load and tightening torque', loaded)
await R.init()
function fixture() {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.createCollider(R.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(0, -0.1, 0))
  const scene = new Scene()
  const kit = fasteners({ world, R, scene, amber: iron, dark: rubber, loose: steel, fx: { tone() {} } })
  const mount = new Group()
  scene.add(mount)
  const holes = [0, 1, 2].map((x) => kit.hole(mount, [x, 1, 0]))
  return { kit, holes, world }
}
const { kit, holes, world } = fixture()
for (let i = 0; i < 3; i++) {
  const h = holes[i]
  assert.equal(driveThread(h, 0.8, -1), -1)
  kit.sync(h)
  assert.equal(kit.eject(h, i !== 0), i !== 0)
  if (i === 1) kit.pocket()
}
for (let n = 0; n < 10; n++) world.step()
const save = JSON.parse(JSON.stringify(kit.save()))
const after = fixture()
after.kit.restore(save)
const restored = after.kit.save()
// Compare orientations after Rapier normalizes at single precision.
const rotation = (q) => new Quaternion().fromArray(q).normalize()
assert.ok(rotation(restored.free[0].q).angleTo(rotation(save.free[0].q)) < 1e-6)
const { q: oldQ, ...beforePose } = save.free[0]
const { q: newQ, ...afterPose } = restored.free[0]
assert.deepEqual(afterPose, beforePose)
assert.deepEqual({ ...restored, free: [] }, { ...save, free: [] })
assert.equal(after.kit.held.id, 2)
assert.equal(after.kit.place(after.holes[0]), true)
assert.equal(after.kit.place(after.holes[1]), false)
assert.equal(after.kit.pocket(), true)
assert.equal(after.kit.place(after.holes[0]), false)
assert.equal(after.kit.place(after.holes[1]), true)
assert.equal(after.kit.count, 0)
for (let i = 0; i < 300; i++) after.world.step()
after.kit.update(new Group(), 1 / 60)
const landed = after.kit.status().loose[0]
assert.ok(landed.p[1] > 0 && landed.p[1] < 0.06)
assert.ok(new Vector3(...landed.v).length() < 0.01)
after.kit.take([...after.kit.free][0])
assert.ok(after.kit.place(after.holes[2]))
assert.deepEqual(
  after.holes.map((h) => h.bolt.id),
  [2, 1, 0],
)
const old = fixture()
old.kit.restore(null, [4, 0, 2])
assert.equal(old.kit.count, 1)
assert.equal(old.holes[2].angle, fullAngle / 2)
const failure = fixture()
const [broken, stripped] = failure.holes
broken.failure = 'broken'
broken.pilot = 0.45
failure.kit.damage(broken)
stripped.failure = 'stripped'
failure.kit.damage(stripped)
failure.kit.extract(stripped)
failure.kit.tap(stripped, 0.28)
const resume = fixture()
resume.kit.restore(JSON.parse(JSON.stringify(failure.kit.save())))
assert.equal(resume.holes[0].failure, 'broken')
assert.equal(resume.holes[0].pilot, 0.45)
assert.equal(resume.holes[1].repair, 0.72)
assert.equal(resume.kit.status().fragments, 3)
assert.ok(resume.kit.spare())
assert.ok(!resume.kit.place(resume.holes[1]))
resume.kit.tap(resume.holes[1], 1)
assert.ok(resume.kit.place(resume.holes[1]))
assert.equal(resume.kit.spare(), false)
assert.equal(resume.holes[1].bolt.id, 3)
const repaired = fixture()
repaired.kit.restore(JSON.parse(JSON.stringify(resume.kit.save())))
assert.equal(repaired.holes[1].bolt.id, 3)
for (const w of [world, after.world, old.world, failure.world, resume.world, repaired.world]) w.free()
console.log('Dropped, held and stored screw identities preserved')
