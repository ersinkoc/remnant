import assert from 'node:assert/strict'
import { Volume } from './fluid.js'
import { integrate, localFlow, momentum } from './dynamics.js'
function solve(water, solids) {
  const grid = new Volume({
    x: 0,
    z: 0,
    width: 16,
    length: 30,
    bottom: 0,
    height: water ? 2 : 10,
    nx: 40,
    ny: 5,
    nz: 76,
    water,
    solids,
  })
  for (let i = 0; i < 120; i++) grid.step(0.05, 0, 2)
  const [u, v, w] = grid.velocity
  const { s, k, dx, dy, dz } = grid
  let sum = 0
  for (const i of grid.cells) {
    const div = (u[i + 1] - u[i]) / dx + (v[i + s] - v[i]) / dy + (w[i + k] - w[i]) / dz
    sum += Math.abs(div)
    if (grid.solid[i + 1]) assert.equal(u[i + 1], 0)
    if (grid.solid[i + s]) assert.equal(v[i + s], 0)
    if (grid.solid[i + k]) assert.equal(w[i + k], 0)
  }
  console.log(water ? 'River' : 'Wind', 'mean absolute divergence', sum / grid.cells.length)
  assert.ok(sum / grid.cells.length < 0.05)
  return grid
}
const wind = solve(
  false,
  [-1, 1].map((s) => ({ x: s * 4, z: 0, w: 2.5, d: 4, h: 8 })),
)
const alley = wind.sample(0, 1, 0)
assert.ok(alley.z > 2.1 && alley.z > wind.sample(0, 1, -10).z)
assert.equal(wind.sample(4, 1, 0).z, 0)
assert.ok(wind.sample(4, 9, 0).z > 0)
const river = solve(true, [{ x: 0.2, z: -4, radius: 1.55, h: 20 }])
const left = river.sample(-2, 1, -4),
  right = river.sample(2, 1, -4)
const wake = river.sample(0, 1, 0)
assert.ok(left.x < 0 && right.x > 0 && left.curl * right.curl < 0)
assert.ok(wake.z < 0)
assert.equal(river.sample(0.2, 1, -4).z, 0)
function drift(water) {
  const s = { ...momentum(), y: -0.7 }
  integrate(s, 0.1, {
    mass: 84,
    payload: 4,
    rig: { type: 'swim', jet: 120, litres: 140 },
    power: 0,
    env: localFlow({ wx: 0, wz: 0 }, { water }),
    floor: -2,
    surface: 0,
    x: 0,
    z: 0,
  })
  assert.equal(Math.sign(s.turnRate), Math.sign(water.curl))
  return s.vz
}
assert.ok(drift(left) > 0 && drift(wake) < 0)
console.log({ alley, left, right, wake, drift: [drift(left), drift(wake)] })
