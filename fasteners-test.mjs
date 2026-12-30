import assert from 'node:assert/strict'
import { driveThread, threadLoad, fullAngle, pitch, travel, fasteners } from './fasteners.js'
import { Group, Scene, Vector3 } from 'three'
import R from '@dimforge/rapier3d-compat'
import { iron, steel, rubber } from './parts.js'

assert.ok(Math.abs((fullAngle / (2 * Math.PI)) * pitch - travel) < 1e-10)
const loaded = threadLoad(fullAngle, 1)
assert.ok(loaded.preload > 2000)
assert.ok(threadLoad(fullAngle, 1, true).torque > loaded.torque)
assert.ok(loaded.torque > threadLoad(fullAngle, -1).torque)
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
// Unit quaternions q and -q encode the same orientation.
if (restored.free[0].q[3] * save.free[0].q[3] < 0) restored.free[0].q = restored.free[0].q.map((x) => -x)
assert.deepEqual(restored, save)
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
for (const w of [world, after.world, old.world]) w.free()
console.log('Dropped, held and stored screw identities preserved')
