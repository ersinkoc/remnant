import { Frontier, tileKey } from './frontier.js'
import assert from 'node:assert/strict'
const net = new Frontier()
net.start(7328, '22')
let prev = net.save()
for (const time of [180, 3600, 86400, 604800]) {
  net.advance(time - net.age)
  const s = net.save(),
    f = s.totals
  console.log(time, f)
  for (const key of ['regions', 'robots', 'buildings', 'ore', 'silicon']) assert.ok(f[key] > prev.totals[key])
  assert.equal(net.cities.length, f.regions)
  const ids = new Set()
  let ore = 0,
    silicon = 0,
    structures = 0
  for (const c of net.cities) {
    assert.equal(net.tiles.get(tileKey(c.x, c.z)), c)
    const source = net.cities[c.source - 1] || { x: 0, z: 0 }
    assert.equal(Math.abs(c.x - source.x) + Math.abs(c.z - source.z), 1)
    const costs = [
      [0, 0],
      [6, 2],
      [9, 2],
      [11, 5],
    ]
    const spent = [0, 0]
    for (const [j] of c.buildings.entries()) {
      const [a, b] = costs[j] || [9, 3]
      spent[0] += a
      spent[1] += b
    }
    for (const w of c.workers) {
      assert.ok(!ids.has(w.id))
      ids.add(w.id)
      spent[0] += 10
      spent[1] += 5
    }
    if (c.sent) {
      spent[0] += 10
      spent[1] += 4
    }
    for (const i of [0, 1]) spent[i] += (c.trade?.exports[i] || 0) - (c.trade?.imports[i] || 0)
    assert.equal(c.stock[0] + c.remaining[0] + spent[0], c.ore)
    assert.equal(c.stock[1] + c.remaining[1] + spent[1], c.silicon)
    assert.ok([...c.stock, ...c.remaining].every((n) => n >= 0))
    ore += c.ore - c.remaining[0]
    silicon += c.silicon - c.remaining[1]
    structures += c.buildings.length
  }
  assert.equal(ore, f.ore)
  assert.equal(silicon, f.silicon)
  assert.equal(structures, f.buildings)
  assert.equal(ids.size, f.robots)
  const resumed = new Frontier()
  resumed.restore(JSON.parse(JSON.stringify(s)))
  assert.deepEqual(resumed.save(), s)
  assert.deepEqual(resumed.cities, net.cities)
  assert.ok(JSON.stringify(s).length < 12000)
  prev = s
}
console.log('Resource conservation, connectivity and deterministic replay passed')
