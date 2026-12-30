import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as T from 'three'
import { crew } from './crew.js'
import { createWorld } from './world-service.mjs'
import { Frontier } from './frontier.js'
import { localWeather } from './weather.js'
const f = new Frontier()
f.start(3666579449, '23')
f.advance(210)
assert.ok(localWeather(f.cities[0], 210).depth > 0.12)
assert.ok(f.cities[0].weather.damage > 0)
const copy = new Frontier()
copy.restore(JSON.parse(JSON.stringify(f.save())))
for (const time of [390, 3100, 23000]) {
  f.advance(time - f.age)
  while (copy.age < time) copy.advance(Math.min(time - copy.age, 17))
  assert.deepEqual(copy.weather.save(), f.weather.save())
  assert.deepEqual(
    copy.cities.map((c) => c.weather),
    f.cities.map((c) => c.weather),
  )
  const { damage, repaired } = f.weather.totals
  assert.equal(damage - repaired, f.cities.filter((c) => c.weather.damage > 0).length)
  assert.ok(f.cities.every((c) => c.weather.reserve >= 0 && c.stock[2] >= 0))
}
assert.ok(f.weather.totals.shared > 0 && f.weather.totals.prevented > 0)
assert.ok(f.cities.some((c) => c.weather.plans[1]))
assert.ok(f.cities.some((c) => c.weather.plans[0]))
console.log('All-region replay', f.weather.totals)
const legacy = f.save()
delete legacy.weather
const migrated = new Frontier()
migrated.restore(legacy)
assert.equal(migrated.weather.totals.damage, 0)
migrated.advance(800)
assert.ok(migrated.weather.totals.storms > 0)
const dir = mkdtempSync(join(tmpdir(), 'weather-restart-'))
const fleet = crew(new T.Scene(), { root: new T.Group() }, [], null, null, null)
fleet.frontier.start(3666579449, '23')
fleet.frontier.advance(135)
const state = { version: 1, levels: Array(13).fill(0), solids: [], pos: [0, 0, 0], fleet: fleet.save() }
let service = createWorld(dir)
const real = Date.now
let clock = real()
Date.now = () => clock
try {
  const open = () => service.handle({ type: 'open', client: 'weather-test' })
  await open()
  await service.handle({ type: 'leave', client: 'weather-test', seq: 1, state })
  service.close()
  clock += 75000
  service = createWorld(dir)
  const hit = await open()
  assert.ok(hit.show && hit.report.after.frontier.weather.damage > 0)
  assert.ok(hit.report.after.frontier.weather.floods > 0)
  assert.equal(hit.report.after.frontier.rescues.active, 1)
  await service.handle({ type: 'leave', client: 'weather-test', seq: 2, state: hit.state })
  clock += 210000
  const back = await open()
  assert.ok(back.report.after.frontier.rescues.saved >= 1)
  const summary = back.report.after.frontier.weather
  assert.ok(summary.repaired > 0 && summary.designs > 0)
  console.log('Offline recovery', summary)
} finally {
  service.close()
  Date.now = real
}
