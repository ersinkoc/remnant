import { Frontier } from './frontier.js'
import { admit, location, advanceTraffic } from './traffic.js'
import assert from 'node:assert/strict'
const world = new Frontier()
world.start(3666579449, '23')
world.advance(1700)
let before = 0,
  after = 0,
  minGap = Infinity,
  maxSpeed = 0,
  maxTurn = 0
for (const c of world.cities.slice(0, 8)) {
  const fleet = []
  for (let n = 0; n < 2400; n++) {
    const t = world.age + n / 30
    const raw = []
    for (const [j, w] of c.workers.entries()) {
      const run = world.exchange.workerCareer(w, j, t)
      if (!run.r) continue
      const { r, leg, within, edge } = run
      const a = Math.min(1, within / leg) * 2 * r - r
      raw.push({ x: [a, r, -a, -r][edge], z: [-r, a, r, -a][edge] })
      let u = fleet.find((u) => u.id === w.id)
      if (!u) {
        u = admit(fleet, run)
        u.id = w.id
        fleet.push(u)
      }
      u.leg = leg
    }
    advanceTraffic(fleet, null, 1 / 30)
    const actual = fleet.map(location)
    for (const [i, p] of actual.entries()) {
      const prev = fleet[i].prev
      if (prev) {
        const angle = p.yaw - prev.yaw
        maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) * 30)
        maxSpeed = Math.max(maxSpeed, Math.hypot(p.x - prev.x, p.z - prev.z) * 30)
      }
      fleet[i].prev = p
      for (let j = 0; j < i; j++) {
        const distance = (list) => Math.hypot(list[i].x - list[j].x, list[i].z - list[j].z)
        if (distance(raw) < 1.25) before++
        if (distance(actual) < 1.25) after++
        minGap = Math.min(minGap, distance(actual))
      }
    }
  }
}
console.log({ before, after, minGap, maxTurn, maxSpeed })
assert.ok(before > 0 && after === 0 && minGap > 2.19 && maxTurn < 2.4 && maxSpeed < 5)
