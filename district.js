import * as T from 'three'
import {
  V,
  group,
  add,
  box,
  cyl,
  line,
  mesh,
  mat,
  black,
  rubber,
  steel,
  iron,
  copper,
  sides,
  rust,
  yellow,
  white,
  blue,
  label,
  cyan,
  amber,
  glow,
  shade,
  batch,
  pi,
  rand,
  surface,
} from './parts.js'
import { cell } from './robot.js'
export const pads = [V(1.11, 0, 2.1), V(-1.51, 0, -3.94)]
export const dock = V(2.78, 0, -3.39).add(V(0, 0, 1.31).applyAxisAngle(V(0, 1, 0), -0.23))
export function district(scene, donor, spare, bot) {
  const solids = [],
    sites = [],
    land = group(scene)
  const solid = (x, z, w, d, h = 4, y = 0) => solids.push({ x, z, w: w / 2, d: d / 2, h, y })
  for (const i of sides) {
    solid(i * 5.1, 0, 1.46, 20.52, 8)
    solid(i * 3.93, -8, 3.7, 1.05, 8)
    solid(i * 3.93, 7, 3.7, 1.05, 8)
  }
  solid(0, -8, 4.2, 1, 3.8, 4.78)
  solid(-3.55, -2, 1.82, 9, 2.15)
  solid(3.75, -5.17, 2.23, 1, 2.18)
  solid(4.32, 0.21, 1, 0.85, 0.77)
  solid(2.78, -3.39, 1.54, 1.1, 2.35)
  solid(9, -28, 0.24, 0.24, 6)
  solid(-1.52, -17, 2.21, 0.23, 7)
  for (let j = 0; j < 4; j++) solid(2.6 + j * 2, -14 - j, 0.23, 0.23, 6)
  for (let i = -15; i <= 15; i += 5) solid(i, -21, 0.64, 0.82, 3.23)
  solid(0, -21, 31, 1.22, 1.34, 3.2)
  const wall = surface('concrete_moss', 0x979e87, 3, 1)
  for (let i of sides) {
    for (let j = 0; j < 6; j++) {
      box(land, wall, i * 14.75, 1.11, -9 - j * 4, 1, 2.22, 4)
      box(land, iron, i * 14.23, 2.4, -9 - j * 4, 0.09, 0.08, 4)
      box(land, rust, i * 14.29, 1.38, -11 - j * 4, 0.22, 2.76, 0.18)
      if (i === 1) box(land, wall, -12.5 + j * 5, 1.03, -29.47, 5, 2.06, 1)
    }
    for (let k = 0; k < 8; k++) {
      let x = i * (15.9 + rand() * 2),
        z = -12 - rand() * 21,
        h = rand() * 11 + 5
      if (Math.abs(z + 21) < 3) z -= 6
      cyl(land, rust, x, h / 2, z, 1.26, h)
      for (let v = 1; v < h; v += 1.46) cyl(land, iron, x, v, z, 1.325, 0.104)
    }
  }
  for (let j = 0; j < 3; j++) {
    let x = -12.5 + j * 3
    cyl(land, iron, x, 2.81, -28.3, 0.73, 5.62)
    solid(x, -28.3, 1.56, 1.56, 5.62)
    for (let k = 0; k < 5; k++) cyl(land, rust, x, 1.2 * k + 0.4, -28.3, 0.75, 0.095)
    line(
      land,
      copper,
      0.084,
      [x, 5, -28],
      [x, 6.9, -28],
      [-1, 6.8 + j * 0.25, -28],
      [8, 5.5, -28],
      [9, 0, -28],
    )
  }
  for (let x of [-12.7, -3.15, 3.15, 12.7]) {
    for (let j = 0; j < 8; j++) {
      box(land, iron, x, 0.017, -11 - j * 2.35, 0.098, 0.034, 2.35)
      for (let k = 0; k < 5; k++) box(land, rust, x, 0.019, -10.04 - j * 2.35 - k * 0.47, 0.354, 0.04, 0.081)
    }
  }
  for (let j = 0; j < 320; j++) {
    const x = (j % 2 ? -1 : 1) * (13 + rand() * 1.14),
      z = -10 - rand() * 18
    let stone = mesh(land, new T.DodecahedronGeometry(0.05 + rand() * 0.32), j % 3 ? wall : rust, x, 0.03, z)
    stone.scale.y = 0.25 + rand()
    stone.rotation.y = j
  }
  const definitions = [
    [
      'Alternator',
      'Substation',
      'Isolate breaker',
      'Rebuild generator',
      'Energize grid',
      'Auxiliary power online. Dock rate doubled.',
    ],
    [
      'Impeller',
      'Pump house',
      'Bleed pressure',
      'Fit impeller',
      'Open sluice',
      'Runoff diverted. The yard is draining.',
    ],
    [
      'Gyroscope',
      'Radar',
      'Release yaw lock',
      'Align gimbal',
      'Sweep horizon',
      'Signal acquired. Salvage scanner extended.',
    ],
    [
      'Servo',
      'Foundry',
      'Vent furnace',
      'Rebuild press',
      'Forge leg braces',
      'Leg reinforcement fitted. Travel speed increased.',
    ],
    [
      'Optics',
      'Floodlights',
      'Open shutter',
      'Replace optics',
      'Illuminate yard',
      'Searchlights online. Night watch restored.',
    ],
    [
      'Decoder',
      'Uplink',
      'Unseal console',
      'Install decoder',
      'Broadcast beacon',
      'A distant machine answers your transmission.',
    ],
  ]
  const donors = [
    [-4.7, -12.29],
    [5.3, -12.32],
    [-10, -18.48],
    [10.78, -18.35],
    [-6.74, -24.97],
    [6.76, -25.1],
  ]
  const machines = [
    [-10.6, -12.6],
    [10.6, -12.6],
    [-5.7, -18.6],
    [4.72, -18.55],
    [-10.61, -26],
    [10.61, -26],
  ]
  function wreck(unit, x, z, id, core) {
    const body = unit.getObjectByName('body')
    const cover = group(body, 0, 0.51, 0.53)
    box(cover, blue, 0, 0, 0, 0.307, 0.33, 0.041, 0.013)
    for (let s of sides) {
      box(cover, yellow, s * 0.138, 0, 0, 0.023, 0.34, 0.057)
      for (let v of sides) cyl(cover, steel, s * 0.12, v * 0.134, 0.024, 0.012, 0.009, 'z', 6)
    }
    label(cover, 'R / ' + (id + 12), 0, 0.05, 0.024, 0.22, 0.077, '#e1decb')
    for (let j = 0; j < 5; j++) box(cover, black, 0, -0.012 - j * 0.021, 0.022, 0.171, 0.011, 0.013)
    batch(cover)
    const parts = [cover, unit.getObjectByName('port'), unit.getObjectByName('starboard'), core]
    solid(x, z, 1.31, 0.91, 1.88)
    sites.push({
      id,
      unit,
      parts,
      point: V(x, 0, z + 1.18),
      name: 'Wreck ' + (12 + id),
      part: id ? definitions[id - 1][0] : 'Power cell',
      level: 0,
    })
  }
  // Reuse mechanical geometry across the yard. Detachable meshes retain their own transforms.
  for (let [j, [x, z]] of donors.entries()) {
    const unit = add(scene, donor.root.clone(), x, 0, z)
    unit.traverse((o) => {
      if (o.isMesh && o.material === blue) o.material = [white, rust, yellow, blue, iron, rust][j]
    })
    unit.getObjectByName('head').rotation.set(0.38, j * 0.31 - 0.7, j % 2 ? 0.24 : -0.28)
    box(land, rust, x, 0.24, z - 0.185, 0.89, 0.48, 0.61)
    const core = cell(unit.getObjectByName('body'), 0, 0.51, 0.394)
    if (j % 2) cyl(core, copper, 0, 0, 0.13, 0.073, 0.069, 'z', 14)
    wreck(unit, x, z, j + 1, core)
  }
  wreck(donor.root, 0.56, -2.62, 0, spare)
  sites.unshift(sites.pop())
  // The seven chassis share the same buffers. Keep the four detachable assemblies independent.
  const copies = new Map()
  for (const wreck of sites) {
    wreck.unit.updateWorldMatrix(true, true)
    const loose = new Set()
    for (const p of wreck.parts) p.traverse((o) => loose.add(o))
    wreck.unit.traverse((o) => {
      if (!o.isMesh || loose.has(o) || o.material.transparent) return
      const key = o.geometry.uuid + o.material.uuid
      if (!copies.has(key)) copies.set(key, [])
      copies.get(key).push(o)
    })
  }
  for (const instances of copies.values()) {
    if (instances.length < 2) continue
    const first = instances[0],
      combined = new T.InstancedMesh(first.geometry, first.material, instances.length)
    combined.castShadow = combined.receiveShadow = true
    instances.forEach((o, j) => {
      combined.setMatrixAt(j, o.matrixWorld)
      o.removeFromParent()
    })
    scene.add(combined)
  }
  const lights = []
  for (let [j, [x, z]] of machines.entries()) {
    const [part, name, ...steps] = definitions[j],
      base = group(land, x, 0, z)
    solid(x, z, 2.15, 1.02, 2.63)
    shade(scene, x, z, 3.5, 2)
    box(base, rust, 0, 0.14, 0, 2.14, 0.28, 1.02, 0.024)
    box(base, blue, 0, 1, 0, 1.56, 1.6, 0.81, 0.032)
    for (let i of sides) {
      cyl(base, iron, i * 0.84, 1.1, 0, 0.141, 1.88)
      for (let k = 0; k < 8; k++) cyl(base, k % 2 ? steel : rust, i * 0.84, 0.39 + k * 0.21, 0, 0.159, 0.048)
      line(base, copper, 0.031, [i * 0.84, 1.7, 0.1], [i * 0.65, 1.96, 0.14], [i * 0.39, 1.57, 0.29])
    }
    label(base, name.toUpperCase(), 0, 1.584, 0.408, 1.32, 0.219, '#efddba')
    box(base, black, 0, 1.06, 0.412, 0.67, 0.67, 0.058)
    // A recessed connector and two rails key the removable core.
    for (const sign of sides) {
      box(base, steel, sign * 0.154, 1.06, 0.458, 0.035, 0.39, 0.038, 0.006)
      for (const row of sides) {
        cyl(base, copper, sign * 0.069, 1.06 + row * 0.089, 0.45, 0.025, 0.022, 'z')
        cyl(base, iron, sign * 0.235, 1.06 + row * 0.236, 0.45, 0.018, 0.019, 'z', 6)
      }
    }
    const cover = group(scene, x, 1.06, z + 0.51)
    box(cover, yellow, 0, 0, 0, 0.668, 0.672, 0.05, 0.025)
    for (let k = 0; k < 8; k++) box(cover, iron, 0, -0.211 + k * 0.061, 0.034, 0.455, 0.022, 0.029)
    const rotor = group(scene, x, 2.37, z)
    cyl(base, iron, 0, 1.974, 0, 0.23, 0.46)
    const status = box(scene, amber, x, 1.431, z + 0.415, 0.366, 0.022, 0.024)
    const lamp = glow(scene, x, 1.43, z + 0.49, 0.74, 0xff9838, 0.44)
    if (j === 0 || j === 1) {
      cyl(base, iron, 0, 2.37, -0.13, 0.683, 0.6, 'z')
      cyl(base, black, 0, 2.37, 0.185, 0.584, 0.038, 'z')
      cyl(rotor, copper, 0, 0, 0.32, 0.16, 0.29, 'z')
      for (let k = 0; k < (j ? 5 : 12); k++) {
        let blade = group(rotor, 0, 0, 0.274)
        blade.rotation.z = (k * 2 * pi) / (j ? 5 : 12)
        box(blade, j ? blue : yellow, 0, 0.323, 0, j ? 0.18 : 0.064, 0.421, 0.064).rotation.y = 0.34
      }
    } else if (j === 2 || j === 5) {
      cyl(rotor, steel, 0, 0.64, 0, 0.087, 1.92)
      for (let k = -4; k <= 4; k++)
        box(rotor, j === 2 ? white : rust, 0, 1.5 + k * 0.11, 0, 2.12 - 0.047 * k * k, 0.07, 0.111)
      cyl(rotor, amber, 0, 2.05, 0, 0.045, 0.157)
      line(rotor, iron, 0.019, [-0.8, 1.5, 0], [0, 1.51, 0.7], [0.8, 1.5, 0])
    } else if (j === 3) {
      for (let i of sides) cyl(base, steel, i * 0.62, 2.46, 0, 0.087, 1.51)
      box(base, iron, 0, 3.27, 0, 1.55, 0.28, 0.8)
      cyl(rotor, iron, 0, 0.377, 0, 0.274, 0.83)
      box(rotor, yellow, 0, 0, 0, 1, 0.24, 0.68)
      box(base, amber, 0, 1.83, 0, 0.794, 0.064, 0.454)
    } else {
      cyl(base, steel, 0, 3, 0, 0.093, 2.94)
      for (let i of sides) {
        box(rotor, iron, i * 0.461, 2, 0, 0.881, 0.69, 0.36)
        for (let k = 0; k < 3; k++)
          lights.push(box(rotor, black, i * 0.46, 1.78 + k * 0.22, 0.19, 0.791, 0.16, 0.035))
        lights.push(add(scene, new T.PointLight(0xffddb8, 0, 14), x + i, 4, z + 1.3))
      }
    }
    batch(rotor)
    if (j === 4) {
      // keep lamp faces switchable after batching
      for (const o of rotor.children) if (o.material === black) lights.push(o)
    }
    sites.push({
      id: j + 1,
      point: V(x, 0, z + 1.21),
      part,
      name,
      rotor,
      cover,
      lamp,
      status,
      steps,
      level: 0,
    })
  }
  batch(land)
  const drops = new T.BufferGeometry(),
    rainArray = []
  for (let i = 0; i < 1800; i++) {
    let x = rand() * 29 - 14.5,
      y = rand() * 16,
      z = -10 - rand() * 20
    rainArray.push(x, y, z, x + 0.018, y + 0.22, z)
  }
  drops.setAttribute('position', new T.Float32BufferAttribute(rainArray, 3))
  const rain = add(
    scene,
    new T.LineSegments(
      drops,
      new T.LineBasicMaterial({ color: 0xc2e3ed, transparent: true, opacity: 0.32, depthWrite: false }),
    ),
  )
  const connection = group(scene, 2.78, 0, -3.39)
  connection.rotation.y = -0.23
  cyl(connection, black, 0, 1.48, 0.382, 0.119, 0.099, 'z')
  const plug = group(connection, 0, 1.48, 0.431)
  cyl(plug, steel, 0, 0, 0, 0.082, 0.14, 'z')
  cyl(plug, yellow, 0, 0, 0.033, 0.093, 0.067, 'z')
  const shaft = cyl(connection, iron, 0, 1.48, 0.43, 0.048, 1, 'z')
  const rings = Array.from({ length: 8 }, () => cyl(connection, cyan, 0, 1.48, 0.43, 0.055, 0.021, 'z'))
  const socket = group(bot.body, 0, 0.473, -0.421)
  cyl(socket, black, 0, 0, 0, 0.119, 0.09, 'z')
  cyl(socket, steel, 0, 0, -0.045, 0.098, 0.019, 'z')
  cyl(socket, black, 0, 0, -0.057, 0.082, 0.012, 'z')
  const bars = Array.from({ length: 10 }, (_, i) =>
    box(connection, iron, -0.213 + i * 0.047, 1.217, 0.353, 0.03, 0.094, 0.02),
  )
  function connect(k, energy, t) {
    const extension = 0.413 * k
    plug.position.z = 0.42 + extension
    shaft.scale.y = Math.max(0.001, extension)
    shaft.position.z = 0.42 + extension * 0.5
    rings.forEach((o, i) => {
      o.visible = k > 0.98
      o.position.z = 0.414 + extension * ((i / 8 + t * 1.41) % 1)
    })
    bars.forEach((o, i) => (o.material = i < energy / 10 ? cyan : black))
  }
  function update(t, conditions) {
    rain.visible = conditions ? conditions.rain > 1 : t % 85 > 52 && !online(2)
    rain.material.opacity = conditions ? Math.min(0.6, 0.15 + conditions.rain * 0.007) : 0.32
    rain.position.y = -((t * 8) % 8)
    for (const s of sites)
      if (s.rotor && s.level === 3) {
        if (s.id < 3) s.rotor.rotation.z = t * (s.id === 1 ? 4 : -2)
        if (s.id === 3 || s.id === 6) s.rotor.rotation.y = t * 0.81
        if (s.id === 4) s.rotor.position.y = 2.41 + Math.sin(4 * t) * 0.264
      }
    if (online(5))
      for (const o of lights) {
        if (o.isLight) o.intensity = 48
        else o.material = cyan
      }
  }
  const online = (id) => sites[6 + id].level === 3
  return { solids, sites, online, update, connect }
}
