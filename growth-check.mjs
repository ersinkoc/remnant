import { readFileSync } from 'node:fs'
import { unattended } from './crew.js'
import { totalSteps } from './settlement.js'
const db = JSON.parse(readFileSync(process.argv[2]))
let world = unattended(db.state)
for (let i = 1; i <= 36; i++) {
  for (let j = 0; j < 600; j++) world.step(0.1)
  const f = world.snapshot()
  console.log(
    i,
    f.growth.done,
    f.units.length,
    f.units.map((u) => u.task + (u.pack ? '+' : '')).join(' '),
    f.stats.repaired,
  )
  if (i % 3 === 0) {
    db.state.fleet = JSON.parse(JSON.stringify(f))
    world = unattended(db.state)
  }
  if (f.growth.done === totalSteps) break
}
