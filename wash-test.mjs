import assert from 'node:assert/strict'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { FlowScene, Basin } from './wash.js'
import { integrate, momentum } from './dynamics.js'
await R.init()
const parent = new T.Group()
const flow = new FlowScene(parent)
const source = {},
  other = {}
const engine = { type: 'flight', lift: 1450 }
const thrust = { force: 990, vx: 0, vz: 0, vy: 0 }
const start = (y) => {
  flow.sources.length = 0
  flow.source(source, { x: 0, y, z: 0 }, engine, thrust)
}
start(0.6)
assert.equal(flow.react(source, { x: 1, y: 0, z: 0 }).slow, 0)
const q = flow.react(other, { x: 1.75, y: 0, z: 0 })
assert.ok(q.fx > 0 && q.down > 0 && q.slow > 0)
const far = flow.sample(other, 9, 0, 0)
assert.equal(far.fx, 0)
flow.boxes.push({ x: 0.9, z: 0, w: 0.2, d: 0.55 })
assert.equal(flow.sample(other, 1.75, 0, 0).fx, 0)
flow.boxes.length = 0
start(9)
assert.ok(flow.react(other, { x: 1.75, y: 0, z: 0 }).fx < q.fx)
start(0.6)
const env = { wx: 0, wz: 0, cx: 0, cz: 0 }
function acceleration(wash) {
  const s = { ...momentum(), y: 0, force: 80 * 9.81 }
  integrate(s, 0.1, { mass: 80, env, rig: engine, payload: 0, x: 0, z: 0, vertical: 0, wash })
  return s.vx
}
assert.ok(acceleration(q) > acceleration(null))
const world = new R.World({ x: 0, y: 0, z: 0 })
const bodies = [0.1, 10].map((m, i) => {
  const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(i ? -1.35 : 1.35, 0.2, 0))
  world.createCollider(R.ColliderDesc.ball(0.06).setMass(m), b)
  return b
})
world.step()
for (const b of bodies) flow.impulse(b, 1 / 60)
world.step()
const velocities = bodies.map((b) => Math.abs(b.linvel().x))
assert.ok(velocities[0] > velocities[1] && velocities[1] > 0)
world.free()
flow.scatter(0, 0, 20, 2)
for (let i = 0; i < 60; i++) flow.tick(1 / 60)
assert.ok(flow.stats.dust > 0 && flow.stats.scattered > 0)
const b = flow.water(0, 0, 4, 8)
flow.sources.length = 0
flow.source(source, { x: 0, y: -0.66, z: 0 }, { type: 'swim' }, { vx: 0, vz: 2, vy: 0, force: 220 })
for (let i = 0; i < 30; i++) flow.tick(1 / 60)
assert.ok(flow.stats.spray > 0 && flow.stats.wave > 0.005)
assert.ok(flow.sample(other, 0, 0, -1).fz < 0)
assert.equal(flow.sample(other, 0, 0, 1).fz, 0)
flow.sources.length = 0
for (let i = 0; i < 360; i++) flow.tick(1 / 60)
assert.ok(b.h.every((v) => v === 0) && flow.particles.length === 0)
const pool = new Basin(0, 0, 4, 4)
pool.disturb(0, 0, 1, 0.25)
for (let i = 0; i < 27; i++) pool.step(1 / 60)
assert.ok(Math.abs(pool.h[pool.index(1, 0)]) > 0.0001)
console.log({ velocities, ...flow.stats })
flow.dispose()
assert.equal(parent.children.length, 0)
