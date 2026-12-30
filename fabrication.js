import * as T from 'three'
import {
  V,
  group,
  box,
  cyl,
  black,
  rubber,
  steel,
  iron,
  copper,
  white,
  blue,
  yellow,
  amber,
  cyan,
  sides,
  pi,
} from './parts.js'

const axis = V(0, 1, 0)
const shoeGeometry = new T.BoxGeometry(1, 1, 1)
const plate = new T.Object3D()
const paints = [yellow, white, blue, copper]

// A closed belt has two straight runs and two semicircular returns.
// Locations and tangent angles are in the local YZ plane.
export function beltPoint(distance, h, r) {
  const perimeter = 4 * h + 2 * pi * r
  let d = ((distance % perimeter) + perimeter) % perimeter
  if (d < 2 * h) return [r, d - h, 0]
  d -= 2 * h
  if (d < pi * r) return [r * Math.cos(d / r), h + r * Math.sin(d / r), d / r]
  d -= pi * r
  if (d < 2 * h) return [-r, h - d, pi]
  const angle = pi + (d - 2 * h) / r
  return [r * Math.cos(angle), -h + r * Math.sin(angle), angle]
}
function wheel(o, s, track) {
  cyl(o, rubber, 0, 0, 0, track ? 1 : 0.92, 0.175, 'x', 32)
  if (!track)
    for (let k = 0; k < 22; k++) {
      const a = (2 * pi * k) / 22
      box(o, black, 0, 0.948 * Math.cos(a), 0.948 * Math.sin(a), 0.19, 0.104, 0.21).rotation.x = a
    }
  for (const [m, x, r] of [
    [iron, 0.091, 0.77],
    [steel, 0.1, 0.69],
    [black, 0.106, 0.57],
    [yellow, 0.117, 0.354],
    [iron, 0.13, 0.21],
  ])
    cyl(o, m, s * x, 0, 0, r, 0.024, 'x', 18)
  for (let k = 0; k < 8; k++) {
    const a = (k * pi) / 4
    cyl(o, steel, s * 0.134, 0.464 * Math.cos(a), 0.464 * Math.sin(a), 0.058, 0.02, 'x', 6)
  }
}
function makeBelt(root, s, f) {
  const { span, gauge, radius } = f.layout
  const r = radius - 0.018
  const length = 4 * span + 2 * pi * r
  const count = Math.ceil(length / 0.084)
  const pads = new T.InstancedMesh(shoeGeometry, rubber, count)
  const bars = new T.InstancedMesh(shoeGeometry, iron, count)
  for (const o of [pads, bars]) {
    o.frustumCulled = false
    o.castShadow = o.receiveShadow = true
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(o)
  }
  pads.setColorAt(0, new T.Color(0xff9d46))
  for (let i = 1; i < count; i++) pads.setColorAt(i, new T.Color(0xffffff))
  return {
    pads,
    bars,
    update(travel) {
      for (let i = 0; i < count; i++) {
        const [y, z, a] = beltPoint((i * length) / count + travel, span, r)
        plate.rotation.x = a
        plate.position.set(s * gauge, radius + y, z)
        plate.scale.set(0.232, 0.036, (length / count) * 0.938)
        plate.updateMatrix()
        pads.setMatrixAt(i, plate.matrix)
        plate.position.y += 0.014 * Math.cos(a)
        plate.position.z += 0.014 * Math.sin(a)
        plate.scale.set(0.211, 0.008, 0.024)
        plate.updateMatrix()
        bars.setMatrixAt(i, plate.matrix)
      }
      bars.instanceMatrix.needsUpdate = pads.instanceMatrix.needsUpdate = true
    },
  }
}
export function undercarriage(bot, f, mount, prefab) {
  const spec = f.layout
  const tracked = spec.base === 'tracks'
  const { radius: r, span: h, gauge } = spec
  const base = mount(bot.root, new T.Group())
  const motor = { base, prev: bot.root.position.clone(), yaw: bot.root.rotation.y, sets: [] }
  const top = r * 2 + 0.047
  motor.jack = prefab('bed' + tracked, (o) => {
    box(o, black, 0, 0, 0, 0.582, 0.156, 0.736, 0.037)
    box(o, tracked ? yellow : blue, 0, 0.085, 0, 0.507, 0.064, 0.674, 0.017)
    cyl(o, iron, 0, 0.161, 0, 0.212, 0.118)
    cyl(o, copper, 0, 0.201, 0, 0.218, 0.019)
    for (const i of sides) {
      box(o, steel, 0, 0, i * 0.374, 0.544, 0.113, 0.048, 0.009)
      for (const s of sides) box(o, i === 1 ? cyan : amber, s * 0.178, 0.026, i * 0.401, 0.127, 0.031, 0.015)
    }
  })
  base.add(motor.jack)
  motor.jack.position.y = top - 0.114
  motor.post = prefab('slide', (o) => {
    cyl(o, steel, 0, 0.5, 0, 0.119, 1)
    for (const s of sides) {
      cyl(o, iron, s * 0.154, 0.5, 0, 0.034, 1)
      cyl(o, copper, s * 0.154, 0.25, 0, 0.046, 0.48)
    }
    for (let i = 0; i < 5; i++) cyl(o, black, 0, 0.16 + 0.15 * i, 0, 0.124, 0.038)
  })
  motor.post.position.y = top
  base.add(motor.post)
  for (const s of sides) {
    const wheels = [],
      count = tracked ? spec.rollers : spec.axles
    const rail = prefab('railbase' + tracked + s, (o) => {
      box(o, iron, 0, 0, 0, 0.092, 0.146, 0.792, 0.027)
      if (tracked) {
        box(o, yellow, 0, 0.078, 0, 0.102, 0.056, 0.66)
        for (let i = -3; i <= 3; i++)
          box(o, black, s * 0.054, 0.063, i * 0.073, 0.008, 0.033, 0.035).rotation.x = -0.44
      }
    })
    base.add(rail)
    rail.position.set(s * (gauge - 0.092), r, 0)
    for (let j = 0; j < count; j++) {
      const sprocket = r - 0.036
      const inner = tracked && j > 0 && j < count - 1
      const size = tracked ? (inner ? (h - sprocket - 0.008) / (count - 2) : sprocket) : r
      const z = inner ? (2 * j - count + 1) * size : h * ((2 * j) / (count - 1) - 1)
      const bearing = group(base, s * gauge, r, z)
      const disk = prefab('wheel' + s + tracked, (o) => wheel(o, s, tracked))

      bearing.add(disk)
      disk.scale.set(1, size, size)
      wheels.push({ bearing, disk, size, z })
      const axle = prefab('crossmember', (o) => cyl(o, steel, 0, 0, 0, 0.049, 0.366, 'x'))
      axle.position.set(s * 0.174, r, z)
      base.add(axle)
      if (inner) {
        bearing.position.y = size + 0.036
        axle.position.y = bearing.position.y
      }
    }
    const belt = tracked ? makeBelt(base, s, f) : null
    if (belt) belt.update(0)
    motor.sets.push({ s, wheels, belt, travel: 0 })
  }
  return motor
}
export function roll(bot) {
  const m = bot.motor,
    root = bot.root
  const yaw = root.rotation.y
  const turn = Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw))
  const delta = root.position
    .clone()
    .sub(m.prev)
    .applyAxisAngle(axis, -yaw + turn * 0.5)
  m.prev.copy(root.position)
  m.yaw = yaw
  if (delta.lengthSq() > 1.5 || delta.lengthSq() + turn * turn < 1e-12) return
  for (const set of m.sets) {
    const dz = delta.z - turn * set.s * bot.frame.layout.gauge
    set.travel += dz
    set.belt?.update(set.travel)
    for (const { bearing, disk, size, z } of set.wheels) {
      const dx = delta.x + turn * z
      const dir = dz < 0 ? -1 : 1
      if (!set.belt) bearing.rotation.y = T.MathUtils.clamp(Math.atan2(dx * dir, dz * dir), -0.42, 0.42)
      disk.rotation.x += (set.belt ? dz : dir * Math.hypot(dx, dz)) / size
    }
  }
}

function boom(o, paint) {
  cyl(o, iron, 0, -0.5, 0, 0.039, 1)
  box(o, paint, 0, -0.385, 0, 0.091, 0.61, 0.112, 0.011)
  for (const i of sides) cyl(o, steel, i * 0.049, -0.58, 0, 0.012, 0.74)
  cyl(o, black, 0, 0, 0, 0.079, 0.119, 'x')
  for (const s of sides) {
    cyl(o, copper, s * 0.065, 0, 0, 0.058, 0.021, 'x')
    cyl(o, steel, s * 0.078, 0, 0, 0.031, 0.017, 'x', 6)
  }
}
export function manipulators(bot, f, mount, prefab) {
  const helpers = []
  for (let pair = 1; pair < f.layout.arms / 2; pair++) {
    const high = pair === 2
    for (const s of sides) {
      const x = (high ? 0.305 : 0.257) * s
      const y = high ? f.axle + 0.213 : 0.147
      const base = V(x, y, high ? -0.175 : 0.05)
      const cross = mount(
        bot.body,
        prefab('boomAnchor' + s + pair, (o) => {
          cyl(o, steel, -s * 0.098, 0, 0, 0.044, 0.213, 'x')
          box(o, black, 0, 0, 0, 0.136, 0.132, 0.146, 0.025)
        }),
      )
      cross.position.copy(base)
      const upper = mount(
        bot.root,
        prefab('boom' + pair, (o) => boom(o, high ? blue : yellow)),
      )
      const lower = mount(
        bot.root,
        prefab('reachArm', (o) => boom(o, iron)),
      )
      const wrist = mount(
        bot.root,
        prefab('wrist', (o) => {
          cyl(o, steel, 0, 0, 0, 0.061, 0.071, 'z')
          box(o, black, 0, 0, 0.048, 0.11, 0.08, 0.063, 0.01)
          box(o, amber, 0, 0.042, 0.053, 0.064, 0.008, 0.026)
        }),
      )
      const jaws = sides.map((i) => {
        const finger = prefab('jaw' + i, (o) => {
          box(o, copper, 0, 0, 0.053, 0.026, 0.057, 0.118)
          box(o, black, -i * 0.013, 0, 0.113, 0.052, 0.059, 0.044, 0.005)
        })
        wrist.add(finger)
        return finger
      })
      const a = high ? 0.513 : 0.375,
        b = high ? 0.531 : 0.432
      upper.scale.y = a
      lower.scale.y = b
      helpers.push({ s, high, base, upper, lower, wrist, jaws, a, b })
    }
  }
  return helpers
}
export function operate(bot, t, reach, grip, solve) {
  for (const arm of bot.helpers) {
    const { upper, lower, base, wrist, jaws, s, high, a, b } = arm
    const start = base.clone().applyEuler(bot.body.rotation).add(bot.body.position)
    const phase = t * 1.35 + s * 0.89 + (high ? pi : 0)
    const task = bot.crate && reach ? bot.crate.center.clone() : null
    const end = wrist.position
      .copy(start)
      .add(V(s * (high ? 0.306 : 0.124), high ? 0.17 : -0.157, 0.421 + 0.041 * Math.cos(phase)))
    if (task) {
      task.x = s * 0.147
      task.y += high ? bot.crate.top + 0.135 : -bot.crate.half - 0.135
      task.y = Math.max(0.148, task.y)
      task.z -= 0.072
      end.lerp(task, grip)
    }
    const pole = high ? V(s * 0.77, 1, -0.38) : V(s * 0.36, -0.94, 0.08)
    solve(upper, lower, start, end, pole, a, b, Math.abs(a - b) + 0.02, a + b - 0.002)
    wrist.rotation.set(high ? pi * 0.5 : -pi * 0.5, 0, 0)
    for (const [j, finger] of jaws.entries()) finger.position.x = sides[j] * (0.071 - 0.039 * grip)
  }
}

// Cut the cross sections to fit the payload cradle and the required
// battery volume. Joint seats stay in the coordinate system of the rig.
export function buildBody(bot, f, mount, prefab) {
  const l = f.layout
  const w = f.torso
  const main = mount(
    bot.body,
    prefab('loadspine', (o) => {
      box(o, iron, 0, 0.039, 0, 0.49, 0.185, 0.326, 0.043)
      cyl(o, black, 0, 0.233, 0, 0.154, 0.304)
      for (let i = 0; i < 5; i++) cyl(o, steel, 0, 0.121 + i * 0.037, 0, 0.164, 0.018)
      box(o, black, 0, 0.468, 0, 0.348, 0.347, 0.267, 0.043)
      for (const s of sides) {
        cyl(o, steel, s * 0.191, 0.306, -0.052, 0.032, 0.458)
        cyl(o, copper, s * 0.191, 0.202, -0.052, 0.042, 0.193)
      }
    }),
  )
  main.scale.set(w, f.axle / 0.55, f.build)
  const coat = paints[f.kind]
  for (let j = 0; j < l.ribs; j++) {
    const u = j / (l.ribs - 1)
    const plane = mount(
      bot.body,
      prefab('section' + f.kind, (o) => {
        box(o, coat, 0, 0, 0, 0.65, 0.056, 0.415, 0.012)
        for (const s of sides) {
          box(o, iron, s * 0.257, 0, 0.204, 0.093, 0.041, 0.023)
          box(o, steel, s * 0.27, 0, -0.209, 0.067, 0.017, 0.024)
        }
      }),
    )
    plane.position.set(l.work * 0.09 * (u - 0.5), f.axle * (0.48 + 0.65 * u), -0.032 * (1 - u))
    const taper = 1 - l.range * (1 - u) * 0.36
    plane.scale.set(
      w * taper * (0.79 + 0.18 * Math.sin(pi * u) + 0.18 * l.load),
      (0.65 * f.axle) / (l.ribs * 0.058),
      0.8 + 0.41 * l.drain + 0.18 * u * l.load,
    )
  }
  for (const s of sides) {
    const cowl = mount(
      bot.body,
      prefab('manifold' + s + f.kind, (o) => {
        box(o, iron, 0, 0, 0, 0.098, 0.298, 0.092, 0.013)
        for (let j = 0; j < 6; j++) box(o, steel, 0, -0.096 + 0.039 * j, 0.049, 0.077, 0.015, 0.017)
        box(o, cyan, 0, 0.12, 0.048, 0.067, 0.018, 0.018)
        cyl(o, coat, 0, 0.059, -0.119, 0.061, 0.32)
      }),
    )
    cowl.position.set(s * 0.192 * w, f.axle * 0.83, 0.192 + 0.046 * l.drain)
    cowl.rotation.z = -s * l.range * 0.27
    const spine = mount(
      bot.body,
      prefab('tankshaft', (o) => {
        cyl(o, black, 0, 0, 0, 0.104, 0.52)
        cyl(o, steel, 0, 0.035, 0, 0.11, 0.343)
        for (const d of sides) cyl(o, copper, 0, d * 0.19, 0, 0.116, 0.032)
        box(o, iron, 0, 0, 0.087, 0.184, 0.198, 0.176)
      }),
    )
    spine.position.set(s * 0.144 * w, f.axle * 0.89, -0.257)
    spine.scale.y = 0.8 + 0.68 * l.drain
  }
  if (l.drain > 0.7) {
    // Accumulator mantles, with an access gap for the central optics.
    for (const s of sides) {
      const cover = mount(
        bot.body,
        prefab('casing' + s, (o) => {
          cyl(o, blue, 0, 0, 0, 0.104, 0.43)
          for (let j = -2; j <= 2; j++) cyl(o, steel, 0, j * 0.085, 0, 0.111, 0.023)
          box(o, black, 0, 0, 0.106, 0.064, 0.276, 0.021)
          for (let j = -2; j <= 2; j++) box(o, cyan, 0, 0.049 * j, 0.119, 0.052, 0.018, 0.009)
        }),
      )
      cover.position.set(s * 0.229 * w, 0.84 * f.axle, 0.193)
      cover.rotation.z = -s * l.range * 0.17
    }
  }
  if (l.range > 0.7) {
    for (const s of sides) {
      const fin = mount(
        bot.body,
        prefab('spoiler' + s, (o) => {
          box(o, white, 0, 0, 0, 0.102, 0.456, 0.16, 0.026)
          box(o, blue, s * 0.049, 0, 0, 0.03, 0.35, 0.138, 0.011)
          box(o, amber, 0, 0.233, 0, 0.068, 0.018, 0.095)
        }),
      )
      fin.position.set(s * 0.231 * w, 0.89 * f.axle, -0.291)
      fin.rotation.x = -0.64
      fin.rotation.z = -s * 0.275
      fin.scale.y = 1 + 0.8 * l.range
    }
  }
  if (l.load > 0.7) {
    for (const s of sides) {
      const guard = mount(
        bot.body,
        prefab('ram' + s, (o) => {
          box(o, yellow, 0, 0, 0, 0.105, 0.36, 0.078, 0.016)
          for (let j = 0; j < 4; j++)
            box(o, black, 0, -0.093 + j * 0.057, 0.039, 0.096, 0.022, 0.005).rotation.z = s * 0.34
          for (const y of [-0.148, 0.148]) cyl(o, steel, 0, y, 0.041, 0.016, 0.018, 'z', 6)
        }),
      )
      guard.position.set(s * 0.238 * w, f.axle * 0.825, 0.266)
      guard.rotation.z = -s * 0.12
    }
  }
  const front = mount(
    bot.body,
    prefab('serialMount', (o) => box(o, black, 0, 0, 0, 0.226, 0.143, 0.111, 0.02)),
  )
  front.position.set(0, f.axle, 0.21)
  const chain = mount(
    bot.body,
    prefab('rearMount', (o) => box(o, steel, 0, 0, 0, 0.249, 0.116, 0.31, 0.021)),
  )
  chain.position.set(0, f.axle, -0.268)
}
