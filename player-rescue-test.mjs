import assert from 'node:assert/strict'
import { Frontier } from './frontier.js'
import { recoveryMotion, cableLoad } from './recovery-physics.js'
import { rescueState } from './rescue.js'
import { exposure } from './player-rescue.js'
const flood = { depth: 0.42, current: 1.16, intensity: 0.95, wind: 19 }
const wind = { depth: 0, current: 0, intensity: 1, wind: 21 }
assert.equal(exposure({ ...wind, wind: 10 }, 64), null)
assert.equal(exposure(wind, 145), null)
assert.equal(cableLoad(0.6, 0.9, 2), 0)
assert.ok(cableLoad(0.65, 0.6, 0) > 0)
for (const weather of [wind, flood]) {
  const world = new Frontier()
  world.start(3666579449, '23')
  world.advance(210.215)
  const city = world.cities[0],
    input = { px: 0, pz: 0, dx: 0, dz: 1, side: -1.19, ...exposure(weather, 64) }
  const m = world.rescues.distress(city, input)
  assert.equal(world.rescues.distress(city, input), undefined)
  assert.ok(m.crew.every((id) => !city.rescue.crew.includes(id) && id !== city.rescue.victim))
  const at = (t) => rescueState(m, m.start + t)
  assert.ok(at(0).broken && at(4).tilt > 1)
  const drift = at(8).x
  if (m.water) assert.ok(drift > recoveryMotion({ ...m, mass: 90 }, m.start + 8).x)
  assert.equal(at(12).rope.length, 0)
  assert.equal(at(15).rope.length, 9)
  const tow = at(21)
  assert.ok(tow.load > 0 && tow.impact > m.mass * 9.81)
  assert.ok(at(28).x < drift - 0.25)
  assert.ok(!at(34).broken)
  for (const delta of [0, 20, 45, 380]) {
    world.advance(delta)
    const other = new Frontier()
    other.restore(JSON.parse(JSON.stringify(world.save())))
    assert.deepEqual(world.cities, other.cities)
    assert.deepEqual(world.save(), other.save())
    if (other.rescues.player)
      assert.deepEqual(rescueState(m, world.age), rescueState(other.rescues.player, other.age))
  }
  assert.equal(world.rescues.player, null)
  assert.ok(m.crew.every((id) => city.workers.find((a) => a.id === id).rescues > 0))
  console.log(
    m.water ? 'Flood' : 'Storm',
    drift,
    'm, towing at',
    tow.load,
    'N, restart and offline replay passed',
  )
}

async function offlineRecovery() {
  const { createWorld } = await import('./world-service.mjs')
  const { crew } = await import('./crew.js')
  const T = await import('three')
  const fs = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const dir = fs.mkdtempSync(join(tmpdir(), 'rescue-07-'))
  const fleet = crew(new T.Scene(), { root: new T.Group() }, [], null, null, null)
  const f = fleet.frontier
  f.start(3666579449, '23')
  f.advance(210.215)
  const m = f.rescues.distress(f.cities[0], {
    px: 0,
    pz: 0,
    dx: 0,
    dz: 1,
    side: -1.19,
    ...exposure(flood, 64),
  })
  const state = { version: 1, levels: Array(13).fill(0), solids: [], pos: [0, 0, 0], fleet: fleet.save() }
  const real = Date.now,
    now = real()
  let service = createWorld(dir)
  try {
    await service.handle({ type: 'open', client: 'unit07' })
    await service.handle({ type: 'leave', client: 'unit07', seq: 1, state })
    service.close()
    Date.now = () => now + 65000
    service = createWorld(dir)
    const result = await service.handle({ type: 'open', client: 'unit07' })
    const restored = new Frontier()
    restored.restore(result.state.fleet.frontier)
    assert.equal(restored.rescues.player, null)
    assert.equal(result.report.after.frontier.rescues.calls.at(-1).start, m.start)
    assert.ok(m.crew.every((id) => restored.cities[0].workers.find((w) => w.id === id).rescues > 0))
    console.log('Offline recovery after server restart passed')
  } finally {
    Date.now = real
    service.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
await offlineRecovery()
