import { track } from './dynamics.js'
import * as T from 'three'
import { box, cyl, group, steel, black, iron, cyan, white, yellow, copper, mat, amber } from './parts.js'
import { fieldState } from './field.js'

function dispose(root) {
  root.traverse((o) => o.geometry?.dispose())
  root.removeFromParent()
}
export function expedition(base, city, soil, span, flow) {
  const field = city.field
  const site = field.site,
    w = site.width
  const bank = group(base, span + 8, 0, 31)
  const shore = mat(0x434b47, 0.18, 0.73)
  if (site.depth) {
    const river = flow.water(span + 8 + w / 2, 31, w, 52, 0.045)
    river.rocks = []
    const rock = (x, z, radius, h) => {
      const solid = { x: span + 8 + x, z: 31 + z, w: radius, radius, h, bottom: -site.depth }
      river.rocks.push(solid)
      flow.boxes.push(solid)
    }
    // The eroded bridge foundations occupy the full water column.
    for (const [x, z, r] of [
      [0.33, -18, 1.15],
      [0.65, -13, 0.92],
      [0.39, -6, 1.18],
      [0.68, 6, 1.12],
    ]) {
      if (site.ridge && Math.abs(z) < 12) continue
      rock(x * w, z, r, 1.02)
      cyl(bank, shore, x * w, (0.8 - site.depth) / 2, z, r, site.depth + 0.8, 'y', 10)
      cyl(bank, iron, x * w, 0.77, z, r + 0.035, 0.12, 'y', 10)
      for (const sign of [-1, 1]) cyl(bank, copper, x * w + sign * 0.36, 0.91, z, 0.045, 0.26)
    }
    if (site.ridge) for (let j = -8; j <= 8; j++) rock(w * 0.6, j * 1.35, 1.22, site.ridge)
    for (const x of [-0.35, w + 0.35]) {
      box(bank, shore, x, 0, 0, 0.7, 0.15, 52)
      for (let j = -15; j <= 15; j++) {
        if (Math.abs(j) < 2) continue
        const b = box(
          bank,
          j % 2 ? shore : soil,
          x,
          0.02,
          j * 1.6,
          0.9 + 0.2 * Math.cos(j),
          0.25 + 0.24 * Math.cos(j * 7),
          1.68,
          0.04,
        )
        b.rotation.y = 0.23 * Math.cos(j)
      }
    }
  } else {
    box(bank, shore, w / 2, -0.04, 0, w, 0.12, 5)
    for (let i = 0; i < 35; i++)
      box(bank, steel, (w * (i + 0.3)) / 35, 0.026, Math.sin(i) * 1.6, 0.035, 0.01, 1)
  }
  if (site.ridge) {
    for (let j = -8; j <= 8; j++) {
      const h = site.ridge * (1 - 0.18 * Math.abs(Math.sin(j)))
      const stone = cyl(bank, shore, w * 0.6, h / 2, j * 1.35, 1.22, h, 'y', 6)
      stone.rotation.y = j
    }
  }
  for (const x of [-2, w + 2]) {
    box(bank, iron, x, 0, 0, 3.3, 0.14, 4, 0.03)
    for (let i = -5; i <= 5; i++) box(bank, black, x + i * 0.28, 0.076, 0, 0.05, 0.01, 3.7)
    for (const k of [-1, 1]) {
      box(bank, yellow, x, 0.086, k * 1.72, 3, 0.025, 0.08)
      cyl(bank, steel, x, 0.8, k * 2, 0.055, 1.6)
      cyl(bank, cyan, x, 1.65, k * 2, 0.075, 0.19)
    }
  }
  const rover = group(bank)
  box(rover, black, 0, 0.38, 0, 1.32, 0.37, 0.79, 0.07)
  box(rover, yellow, 0, 0.62, 0, 1.23, 0.23, 0.84, 0.05)
  box(rover, iron, 0, 0.75, 0, 0.98, 0.08, 0.72, 0.03)
  const cargo = box(bank, copper, 0, 0, 0, 0.4, 0.36, 0.48, 0.035)
  for (const z of [-0.16, 0.16]) box(cargo, black, 0, 0, z, 0.41, 0.37, 0.036)
  const rack = w + 2 - 0.13
  box(bank, iron, rack, 0.463, -site.reach, 0.54, 0.926, 0.54, 0.028)
  box(bank, yellow, rack, 0.932, -site.reach, 0.56, 0.035, 0.56)
  let sleeves = [],
    magnet,
    stem
  cyl(rover, steel, 0.39, 0.87, 0, 0.095, 0.35)
  const head = group(rover, 0.39, 1.1, 0)
  box(head, white, 0, 0, 0, 0.37, 0.24, 0.52, 0.04)
  box(head, black, 0.18, 0, 0, 0.06, 0.2, 0.47, 0.02)
  for (const s of [-1, 1]) {
    cyl(head, cyan, 0.22, 0, 0.12 * s, 0.058, 0.04, 'x')
    for (let j = 0; j < 7; j++) box(rover, black, -0.48 + j * 0.1, 0.62, s * 0.422, 0.048, 0.125, 0.02)
    box(rover, amber, 0.51, 0.62, s * 0.43, 0.14, 0.08, 0.04)
  }
  const wheels = []
  for (const x of [-0.48, 0.48])
    for (const s of [-1, 1]) {
      const tire = cyl(rover, black, x, 0.23, s * 0.47, 0.226, 0.18, 'z')
      cyl(tire, steel, 0, -s * 0.098, 0, 0.147, 0.05)
      cyl(tire, copper, 0, -s * 0.125, 0, 0.078, 0.032, 'y', 6)
      wheels.push(tire)
    }
  let kit,
    rig,
    blades = []
  function refit(g) {
    if (kit) dispose(kit)
    rig = g
    kit = group(rover)
    cyl(kit, steel, -0.48, 1.08, 0, 0.07, 0.63)
    box(kit, iron, -0.29, 1.41, 0, 0.47, 0.12, 0.17, 0.02)
    sleeves = g.tool.sleeves.map(({ stroke, radius }, i) =>
      cyl(kit, i % 2 ? steel : yellow, -0.13, 1.41, 0, radius, stroke + 0.028, 'z'),
    )
    stem = cyl(kit, steel, -0.13, 1.34, 0, 0.048, 0.14)
    magnet = box(kit, black, -0.13, 1.27, 0, 0.26, 0.08, 0.28, 0.018)
    blades = []
    for (const s of [-1, 1]) {
      if (g.litres) {
        const radius = Math.sqrt(g.litres / 1000 / Math.PI / 3)
        box(kit, steel, 0, 0.43, s * 0.63, 0.86, 0.08, 0.61)
        cyl(kit, yellow, 0, 0.285, s * 0.82, radius, 1.5, 'x')
        for (const x of [-0.52, 0.52]) cyl(kit, black, x, 0.285, s * 0.82, radius + 0.009, 0.064, 'x')
        cyl(kit, iron, -0.8, 0.285, s * 0.82, 0.095, 0.2, 'x')
        cyl(kit, cyan, -0.91, 0.285, s * 0.82, 0.067, 0.024, 'x')
      }
      if (g.lift) {
        for (const x of [-1, 1]) {
          const arm = box(kit, steel, x * 0.54, 0.76, s * 0.56, 1.36, 0.09, 0.11)
          arm.rotation.y = -x * s * 0.85
          const motor = group(kit, x * 0.96, 0.82, s * 1.04)
          const r = 0.31 + (0.23 * g.lift) / 2100
          cyl(motor, iron, 0, 0, 0, 0.11, 0.26)
          cyl(motor, yellow, 0, 0.12, 0, 0.112, 0.05)
          const rim = new T.Mesh(new T.TorusGeometry(r, 0.024, 8, 36), iron)
          rim.rotation.x = Math.PI / 2
          rim.position.y = 0.19
          motor.add(rim)
          const blade = group(motor, 0, 0.19, 0)
          for (let k = 0; k < 2; k++)
            box(blade, black, 0, 0, 0, 1.88 * r, 0.035, 0.078, 0.012).rotation.y = (k * Math.PI) / 2
          blades.push(blade)
        }
      }
    }
    for (const wheel of wheels) {
      while (wheel.children.length > 2) dispose(wheel.children.at(-1))
      const n = Math.floor(g.grip * 12)
      for (let j = 0; j < n; j++) {
        const a = (j * 2 * Math.PI) / n
        box(wheel, iron, 0.224 * Math.cos(a), 0, 0.224 * Math.sin(a), 0.024, 0.19, 0.04).rotation.y = -a
      }
    }
  }
  return {
    tick(t) {
      const state = fieldState(field, t)
      if (field.rig && field.rig !== rig) refit(field.rig)
      if (kit) kit.scale.setScalar(Math.max(0.001, state.build))
      const water = state.wet && state.immersion > 0.001
      const active = field.test?.ok && (field.test.height ? state.y > 0 : water)
      const engine = active ? { ...field.rig, type: field.test.height ? 'flight' : 'swim' } : null
      const goal = { x: state.x, y: 0.074 + state.y, z: 0 }
      const path = track(
        rover,
        t,
        goal,
        engine,
        site,
        field.test?.mass - (state.load ? 0 : site.payload),
        state.load ? site.payload : 0,
        {
          ground: 0.074,
          bed: 0.074 - state.immersion * 0.55,
          center: 0.32,
          length: 3,
          assist: field.test?.assist,
        },
      )
      rover.position.copy(path)
      rover.rotation.y = path.yawSlip || 0
      rover.rotation.z = active ? -path.tx * 0.45 : 0
      rover.rotation.x = active ? path.tz * 0.45 : 0
      head.rotation.y = 0.35 * Math.sin(t)
      const reach = state.extension * site.reach
      if (magnet) {
        sleeves.forEach((v, i) => {
          v.position.z = (-reach * (i + 0.5)) / sleeves.length
          v.scale.z = Math.max(0.04, state.extension)
        })
        stem.position.z = magnet.position.z = -reach
      }
      cargo.position.set(
        state.load ? rover.position.x - 0.13 : rack,
        state.load ? rover.position.y + 1.05 : 1.124,
        state.load ? rover.position.z - reach : -site.reach,
      )
      for (const wheel of wheels) {
        wheel.rotation.order = 'ZYX'
        wheel.rotation.y = state.x / 0.23
      }
      blades.forEach(
        (v, i) => (v.rotation.y = (i % 2 ? 1 : -1) * t * (state.y || field.test?.assist ? 45 : 3)),
      )
      const position = { x: bank.position.x + path.x, y: path.y, z: bank.position.z + path.z }
      flow.source(rover, position, engine, path, Math.PI / 2, 1.01)
      rover.flow = flow.react(rover, position, field.test?.mass)
      return rover.getWorldPosition(new T.Vector3())
    },
    dispose() {
      dispose(bank)

      shore.dispose()
    },
  }
}
