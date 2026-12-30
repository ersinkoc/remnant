import assert from 'node:assert/strict'
import { integrate, momentum, gravity, rotorArea, shaftPower } from './dynamics.js'
const calm = { wx: 0, wz: 0, cx: 0, cz: 0 }
const rotor = { type: 'flight', lift: 1250 }
const jet = { type: 'swim', litres: 135, jet: 280 }
function simulate(rig, mass, seconds, changes = {}, rate = 60) {
  const s = { ...momentum(), y: 0 }
  const c = {
    mass,
    payload: mass - 80,
    env: calm,
    rig,
    x: 0,
    z: 0,
    vertical: 4,
    floor: rig.type === 'flight' ? 0 : -3,
    ceiling: 200,
    surface: 0,
    ...changes,
  }
  let x = 0,
    z = 0
  for (let i = 0; i < seconds * rate; i++) {
    const step = integrate(s, 1 / rate, c)
    x += step.dx
    z += step.dz
  }
  return { ...s, x, z }
}
const light = simulate(rotor, 80, 2)
const heavy = simulate(rotor, 116, 2)
const overloaded = simulate(rotor, 135, 2)
const lowPower = simulate({ ...rotor, motorW: shaftPower(850, rotorArea(1250)) }, 80, 2)
assert.ok(light.y > heavy.y && heavy.y > 0 && overloaded.y === 0 && lowPower.y < light.y)
const crosswind = simulate(rotor, 80, 4, { env: { ...calm, wx: 9 } })
assert.ok(crosswind.x > 0.1 && light.x === 0)
const freefall = simulate(rotor, 80, 1, { power: 0, floor: -100 })
assert.ok(freefall.y < -4.7 && freefall.y > -5)
const afloat = simulate(jet, 80, 6)
const loaded = simulate(jet, 116, 6)
const sunk = simulate(jet, 155, 6)
assert.ok(afloat.y > loaded.y && sunk.y === -3)
assert.ok(Math.abs(afloat.buoyancy - 80 * gravity) < 0.1)
const drift = simulate(jet, 80, 6, { power: 0, env: { ...calm, cz: 1.6 } })
const opposing = simulate(jet, 80, 6, { z: 3, env: { ...calm, cz: -1.6 } })
const cruising = simulate(jet, 80, 6, { z: 3 })
const weakJet = simulate({ ...jet, jet: 100 }, 80, 6, { z: 3 })
assert.ok(drift.z > 3 && opposing.z < cruising.z && weakJet.z < cruising.z)
assert.ok(cruising.wh > afloat.wh)
for (const fps of [30, 60, 120]) {
  const run = simulate(rotor, 80, 2, {}, fps)
  assert.ok(Math.abs(run.y - light.y) < 1e-8)
}
console.table(
  Object.fromEntries(
    Object.entries({
      light,
      heavy,
      overloaded,
      lowPower,
      crosswind,
      afloat,
      loaded,
      sunk,
      drift,
      opposing,
      cruising,
      weakJet,
    }).map(([k, s]) => [k, Object.fromEntries(['x', 'y', 'z', 'wh'].map((q) => [q, s[q].toFixed(3)]))]),
  ),
)
