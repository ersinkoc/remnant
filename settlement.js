import * as T from 'three'
import {
  V,
  box,
  cyl,
  line,
  group,
  add,
  label,
  glow,
  iron,
  steel,
  black,
  copper,
  white,
  blue,
  rust,
  yellow,
  amber,
  cyan,
  mat,
  batch,
  pi,
  sides,
  rubber,
} from './parts.js'

// All coordinates are in the same world frame as the playable district.
// Each step consumes one recovered kit. The last step of a chassis uses a real spare forearm.
const project = (name, x, z, work, stages, benefit, camera, unit = null) => ({
  name,
  x,
  z,
  work,
  stages,
  benefit,
  camera,
  unit,
})
const chassis = (id) =>
  project(
    'Unit ' + id,
    0,
    11.65,
    [
      [0, 10.48],
      [-0.78, 10.55],
      [0.78, 10.55],
    ],
    ['Legs', 'Chassis', 'Optics', 'Spare arm'],
    'New autonomous worker',
    [3.31, 2.1, 8.94],
    id,
  )
export const projects = [
  project(
    'North gantry',
    0,
    -11.43,
    [
      [1.74, -12.52],
      [-1.74, -12.52],
    ],
    ['Footings', 'Trusses', 'Canopy', 'Hoist'],
    'Covered freight lane',
    [0.85, 2.52, -16.89],
  ),
  project(
    'Assembly hall',
    0,
    11.65,
    [
      [1.02, 5.51],
      [-1.02, 5.51],
    ],
    ['Floor', 'Ribs', 'Walls', 'Roof', 'Assembly jig'],
    'South entrance unlocked',
    [1.75, 2.37, 7.99],
  ),
  chassis(26),
  project(
    'Solar bank',
    -12.31,
    -15.86,
    [
      [-10.93, -15.86],
      [-12.31, -14.01],
    ],
    ['Pile caps', 'Tracking frame', 'Solar cells', 'Inverter'],
    'Faster fleet charging',
    [-6.74, 4.35, -12.02],
  ),
  project(
    'Water condenser',
    12.23,
    -22.65,
    [
      [10.59, -22.65],
      [12.23, -24.29],
    ],
    ['Sump', 'Pressure tank', 'Cooling fins', 'Pump'],
    'Lower motor wear',
    [7.81, 3.81, -26.44],
  ),
  chassis(27),
  project(
    'Radio spire',
    -3.72,
    -27.5,
    [
      [-3.72, -25.83],
      [-2.1, -27.5],
    ],
    ['Base', 'Tower', 'Antenna', 'Beacon'],
    'District signal online',
    [1.03, 4.58, -21.82],
  ),
  project(
    'Salvage depot',
    11.92,
    -9.6,
    [
      [10.12, -9.6],
      [11.92, -11.17],
    ],
    ['Slab', 'Frame', 'Racks', 'Grapple'],
    'Faster actuator recovery',
    [7.3, 3.44, -13.45],
  ),
  chassis(28),
  project(
    'Wind station',
    6.32,
    -27.32,
    [
      [4.62, -27.32],
      [6.32, -25.58],
    ],
    ['Anchors', 'Mast', 'Rotor', 'Grid tie'],
    'Reduced fleet power draw',
    [0.95, 4.71, -22.33],
  ),
]
export const racks = [
  [3.24, 3.93],
  [-0.32, -11.96],
  [6.97, -11.33],
  [-7.89, -15.72],
  [2.65, -19.06],
  [-11.47, -22.47],
  [4.9, -23.48],
  [-1.19, -24.65],
]
export const birthPoint = V(0, 0, 11.65)
export const totalSteps = projects.reduce((n, p) => n + p.stages.length, 0)
export function stageAt(done) {
  let offset = 0
  for (const [index, p] of projects.entries()) {
    if (done < offset + p.stages.length) return { p, index, step: done - offset, offset }
    offset += p.stages.length
  }
  return { index: projects.length, step: 0, offset }
}
export const completed = (done, i) => stageAt(done).index > i
export function newSite() {
  return { done: 0, stock: racks.map(() => 5), milestones: [], installed: 0 }
}
export function footprint(solids) {
  if (solids.some((o) => o.build)) return
  function rect(build, x, z, w, d, h, y = 0) {
    solids.push({ build, x, z, w: w / 2, d: d / 2, h, y, disabled: true })
  }
  // The unbuilt extension is fenced off at the old south opening.
  rect(-1, 0, 6.525, 5, 0.3, 4)
  for (const i of sides) {
    rect(1, i * 2.83, -12.56, 0.54, 0.54, 4.94)
    rect(5, i * 4.09, 11.18, 0.37, 7.65, 5.3)
  }
  rect(3, 0, -10.7, 6.66, 5.47, 0.45, 4.52)
  for (const i of sides) {
    rect(9, i * 1.77, 11.84, 0.32, 0.38, 3.8)
    rect(9, i * 2.7, 13.86, 1.31, 0.91, 2.7)
  }
  for (const [j, [x, z]] of racks.entries()) {
    rect(1, x, z, 0.59, 0.531, 0.78)
    solids.at(-1).rack = j
  }
  rect(5, 0, 14.95, 8.45, 0.36, 5.64)
  rect(8, 0, 11.4, 8.73, 7.35, 0.35, 5.6)
  for (const i of [3, 4, 6, 7, 9]) {
    const p = projects[i],
      order = projects.slice(0, i).reduce((a, b) => a + b.stages.length, 1)
    rect(
      order,
      p.x,
      p.z,
      i === 3 ? 1.31 : i === 7 ? 2.16 : 1.75,
      i === 3 ? 2.26 : 1.54,
      i === 6 || i === 9 ? 7.2 : 3.74,
    )
  }
}
export function syncFootprint(solids, done, stock) {
  for (const o of solids)
    if (o.build)
      o.disabled = o.rack !== undefined ? !stock[o.rack] : o.build === -1 ? done >= 9 : done < o.build
}
function kit(p) {
  const m = group(p)
  box(m, iron, 0, 0, 0, 0.49, 0.234, 0.31, 0.024)
  for (const s of sides) {
    box(m, yellow, s * 0.192, 0, 0, 0.052, 0.25, 0.329, 0.009)
    box(m, steel, 0, s * 0.118, 0, 0.5, 0.027, 0.325)
  }
  for (let j = 0; j < 4; j++) cyl(m, copper, -0.106 + 0.07 * j, 0, 0.147, 0.024, 0.193, 'y', 10)
  box(m, cyan, 0, 0.054, 0.181, 0.212, 0.012, 0.014)
  batch(m)
  return m
}
const beam = (parent, m, a, b, w) => {
  const diff = V(...b).sub(V(...a))
  box(
    parent,
    m,
    ...diff
      .clone()
      .multiplyScalar(0.5)
      .add(V(...a))
      .toArray(),
    w,
    diff.length(),
    w,
  ).quaternion.setFromUnitVectors(V(0, 1, 0), diff.normalize())
}
const enamel = mat(0x133846, 0.48, 0.28)
function buildDesign(scene, p, index, groups, movers) {
  const [a, b, c, d, e] = groups
  if (p.unit) return
  function sign(g, name, z, h, w) {
    box(g, black, 0, h, z, w, 0.54, 0.093)
    label(g, name, 0, h, z + 0.051, w * 0.88, 0.39, '#ffcb71')
  }
  if (index === 0) {
    for (const s of sides) {
      box(a, iron, s * 2.83, 0.24, -1.13, 0.54, 0.48, 0.54)
      for (const i of sides) cyl(a, steel, s * 2.83 + i * 0.18, 0.49, -1.13, 0.034, 0.064)
      box(b, yellow, s * 2.83, 2.44, -1.13, 0.293, 4.1, 0.356)
      for (let n = 0; n < 9; n++)
        box(b, black, s * 2.83, 0.63 + n * 0.17, -1.32, 0.292, 0.062, 0.032).rotation.z = s * 0.31
      for (const y of [4.27, 4.86]) box(b, iron, s * 2.83, y, 0.63, 0.18, 0.13, 4.37)
      beam(b, yellow, [s * 2.8, 3.06, -1.14], [s * 1.53, 4.32, -1.14], 0.13)
      for (let j = 0; j < 7; j++)
        beam(b, rust, [s * 2.83, 4.3, 0.58 * j - 1.42], [s * 2.83, 4.87, 0.58 * j - 1.08], 0.064)
      box(c, amber, s * 2.59, 4.21, 0.69, 0.067, 0.048, 4.31)
    }
    for (let j = 0; j < 6; j++) box(b, iron, 0, 4.46, -1.44 + j * 0.845, 6, 0.18, 0.18)
    for (let j = 0; j < 19; j++) box(c, j % 4 ? blue : iron, (j - 9) * 0.352, 4.92, 0.68, 0.347, 0.094, 4.81)
    box(d, yellow, 0, 4.24, -1.51, 6.52, 0.354, 0.24)
    const crane = group(scene, p.x, 4, p.z - 1.52)
    box(crane, black, 0, 0, 0, 0.86, 0.54, 0.46, 0.046)
    for (let s of sides) cyl(crane, steel, 0.17 * s, -0.477, 0, 0.019, 0.78)
    box(crane, yellow, 0, -0.933, 0, 0.64, 0.19, 0.276)
    box(crane, amber, 0, -1.04, 0, 0.47, 0.03, 0.17)
    movers.push({ o: crane, index, move: (t) => (crane.position.x = 1.86 * Math.sin(t * 0.29)) })
    sign(d, 'NORTH  /  04', 0, 4.14, 2.86)
    const reverse = group(d, 0, 0, -1.71)
    reverse.rotation.y = pi
    sign(reverse, 'FREIGHT  /  04', 0, 4.61, 2.78)
  } else if (index === 1) {
    box(a, iron, 0, 0.012, 0, 8.16, 0.024, 6.58)
    for (let j = 0; j < 8; j++)
      for (let k = 0; k < 6; k++) {
        box(a, blue, j - 3.5, 0.023, k - 2.5, 0.991, 0.009, 0.981)
        if (j % 2) box(a, steel, j - 3.014, 0.028, k - 2.5, 0.022, 0.005, 0.981)
      }
    for (let j = 0; j < 28; j++) {
      const rail = group(e)
      rail.rotation.y = (j * pi) / 14
      box(rail, j % 2 ? yellow : black, 0, 0.04, 1.22, 0.259, 0.017, 0.24)
    }
    for (let s of sides) {
      const cabinet = group(e, s * 2.7, 0, 2.21)
      box(cabinet, iron, 0, 1.29, 0, 1.3, 2.58, 0.81, 0.053)
      box(cabinet, blue, 0, 1.36, -0.389, 1.09, 2.3, 0.141, 0.04)
      box(cabinet, black, 0, 1.64, -0.469, 0.804, 0.671, 0.063, 0.029)
      for (let j = 0; j < 6; j++) {
        box(cabinet, iron, 0, 0.49 + j * 0.092, -0.467, 0.76, 0.045, 0.045)
        box(
          cabinet,
          j % 2 ? cyan : amber,
          -0.104,
          1.43 + j * 0.085,
          -0.506,
          0.43 - 0.12 * (j % 3),
          0.015,
          0.009,
        )
        cyl(cabinet, j < 4 ? steel : yellow, 0.39, 0.61 + j * 0.297, -0.482, 0.032, 0.066, 'z')
      }
      line(
        cabinet,
        rubber,
        0.062,
        [0, 2.49, 0.18],
        [0, 2.91, 0.37],
        [s * 0.86, 3.33, 0.24],
        [s * 1.1, 3.4, -1],
      )
      for (let k = 0; k < 7; k++) {
        cyl(e, k % 2 ? iron : steel, s * 1.77, 0.45 + k * 0.42, 0.19, 0.175, 0.057)
        box(e, k % 2 ? steel : yellow, s * 3.771, 1.02 + k * 0.22, -0.43, 0.123, 0.051, 3.87)
      }
      for (let k = 0; k < 4; k++)
        line(
          e,
          k === 1 ? copper : black,
          0.022,
          [s * 1.77, 3.07 + k * 0.078, 0.19],
          [s * 2.19, 3.65 + k * 0.08, 0.32],
          [s * 2.87, 2.78 + k * 0.085, 1.8],
          [s * 2.74, 2.53, 2.38],
        )
      if (s === 1) box(e, yellow, 0, 3.58, 0.19, 3.75, 0.261, 0.338)
      for (let k = 0; k < 5; k++)
        box(e, black, s * (0.71 + k * 0.19), 3.58, 0.015, 0.087, 0.245, 0.023).rotation.z = s * 0.51
      for (let k = 0; k < 7; k++) box(d, steel, s * (0.23 + 0.46 * k), 4.944, 0.03, 0.056, 0.073, 6.16)
    }
    for (let s of sides) {
      box(a, yellow, 1.73 * s, 0.027, 0, 0.086, 0.009, 6.52)
      for (let j = -1; j <= 1; j++) {
        box(b, iron, s * 3.94, 2.64, j * 2.99, 0.23, 5.27, 0.241)
        box(b, yellow, s * 3.94, 1.05, j * 2.99, 0.25, 2.1, 0.269)
        beam(b, rust, [s * 3.94, 3.59, j * 2.99], [s * 2.27, 5.36, j * 2.99], 0.18)
      }
      for (let j = 0; j < 20; j++)
        box(c, j % 4 ? blue : iron, 4.13 * s, 2.42, -3.22 + j * 0.342, 0.153, 4.84, 0.33)
      for (let j = 0; j < 4; j++)
        cyl(c, j === 1 ? copper : steel, s * 3.79, 2.66 + j * 0.278, 0, 0.099, 6.48, 'z')
      box(d, cyan, s * 2.36, 5.09, 0, 0.125, 0.043, 6.6)
      box(e, yellow, s * 1.77, 1.86, 0.19, 0.205, 3.67, 0.31)
      for (let j = 0; j < 5; j++) box(e, black, s * 1.77, 0.4 + j * 0.276, 0.02, 0.22, 0.094, 0.035)
      box(e, amber, s * 1.77, 2.67, 0, 0.043, 1.42, 0.09)
      const manip = group(scene, s * 1.69, 2.78, p.z)
      cyl(manip, iron, 0, 0, 0, 0.255, 0.37, 'z')
      beam(manip, yellow, [0, 0, 0], [-s * 0.75, -0.69, 0], 0.18)
      cyl(manip, steel, -s * 0.75, -0.69, 0, 0.148, 0.289, 'z')
      beam(manip, iron, [-s * 0.75, -0.69, 0], [-s * 1.14, -1.02, 0], 0.113)
      box(manip, cyan, -s * 1.14, -1.02, 0, 0.065, 0.09, 0.16)
      for (const [x, y, z, r] of [
        [0, 0, -0.196, 0.195],
        [-s * 0.75, -0.69, -0.153, 0.111],
      ]) {
        for (const [n, m] of [steel, black, copper, iron].entries())
          cyl(manip, m, x, y, z - n * 0.012, r * (1 - n * 0.18), 0.018, 'z')
        for (let j = 0; j < 8; j++)
          cyl(
            manip,
            steel,
            x + 0.78 * r * Math.sin((pi * j) / 4),
            y + 0.78 * r * Math.cos((pi * j) / 4),
            z - 0.031,
            0.014,
            0.026,
            'z',
            6,
          )
      }
      line(
        manip,
        black,
        0.026,
        [0, 0, 0.16],
        [-s * 0.42, -0.082, 0.18],
        [-s * 0.86, -0.61, 0.14],
        [-s * 0.77, -0.74, 0.081],
      )
      for (let k = 0; k < 4; k++)
        box(manip, black, -s * (0.22 + 0.1 * k), -0.195 - 0.094 * k, -0.098, 0.041, 0.117, 0.038).rotation.z =
          s * 0.802
      movers.push({
        o: manip,
        index,
        move: (t) => (manip.rotation.z = s * (0.24 + 0.29 * Math.sin(t * 1.54 + s))),
      })
    }
    for (let j = 0; j < 23; j++) box(c, blue, -3.9 + j * 0.355, 2.68, 3.29, 0.34, 5.36, 0.22)
    for (let j = 0; j < 5; j++) {
      box(b, iron, 0, 5.31, j * 1.54 - 3.12, 8.31, 0.24, 0.167)
      box(d, j % 2 ? rust : blue, 0, 5.66, j * 1.49 - 3.08, 8.51, 0.17, 1.46)
    }
    const back = group(e)
    back.rotation.y = pi
    sign(back, 'ASSEMBLY   //   02', -2.96, 4.29, 4.63)
    cyl(e, black, 0, 0.062, 0, 1.02, 0.087, 'y', 48)
    cyl(e, steel, 0, 0.109, 0, 0.813, 0.016, 'y', 48)
    for (let j = 0; j < 12; j++) {
      const h = group(e)
      h.rotation.y = (pi * j) / 6
      box(h, cyan, 0, 0.111, 0.912, 0.292, 0.025, 0.048)
    }
  } else if (index === 3) {
    for (let j = -1; j <= 1; j++) {
      cyl(a, iron, 0, 0.33, j * 0.81, 0.266, 0.66)
      cyl(b, steel, 0, 1.79, j * 0.81, 0.12, 3.45)
      box(b, yellow, 0, 2.43, j * 0.81, 0.33, 0.31, 0.52)
    }
    for (let i = 0; i < 3; i++) {
      const panel = group(c, 0, 1.86 + 1.02 * i, 0)
      panel.rotation.z = 0.64
      box(panel, steel, 0, 0, 0, 1.48, 0.078, 3.17)
      for (let x = -2; x <= 2; x++)
        for (let z = -5; z <= 5; z++) box(panel, enamel, x * 0.291, 0.05, z * 0.281, 0.275, 0.023, 0.264)
      box(panel, cyan, 0.72, 0.061, 0, 0.034, 0.021, 3.1)
    }
    box(d, yellow, 0.31, 0.71, 0, 0.606, 1.27, 1.5, 0.067)
    for (let j = 0; j < 7; j++) box(d, black, 0.62, 0.56 + 0.093 * j, 0, 0.02, 0.043, 1.21)
  } else if (index === 4) {
    cyl(a, iron, 0, 0.19, 0, 0.86, 0.38)
    cyl(b, white, 0, 1.68, 0, 0.706, 2.81)
    for (let j = 0; j < 16; j++) cyl(c, steel, 0, 0.54 + j * 0.146, 0, 0.73, 0.041)
    for (let i of sides)
      line(d, copper, 0.068, [i * 0.74, 0.17, 0], [i * 0.74, 3.23, 0], [i * 0.4, 3.56, 0], [0, 3.18, 0])
    cyl(d, cyan, 0, 3.1, 0, 0.658, 0.12)
  } else if (index === 6) {
    box(a, iron, 0, 0.27, 0, 1.71, 0.54, 1.49)
    for (let s of sides)
      for (let k of sides) {
        box(b, yellow, 0.536 * s, 3.69, 0.536 * k, 0.115, 6.7, 0.115)
        for (let j = 0; j < 6; j++)
          beam(b, iron, [s * 0.536, j + 0.46, k * 0.536], [-s * 0.536, j + 1.46, k * 0.536], 0.068)
      }
    for (let j = 0; j < 3; j++) cyl(c, blue, 0, 6.64 + 0.43 * j, 0, 0.84, 0.184)
    cyl(d, steel, 0, 8.25, 0, 0.084, 2.29)
    cyl(d, amber, 0, 9.42, 0, 0.119, 0.23)
    glow(d, 0, 9.61, 0, 2.61, 0xff7926, 0.77)
  } else if (index === 7) {
    box(a, iron, 0, 0.16, 0, 2.14, 0.32, 1.51)
    for (let s of sides) for (let k of sides) box(b, yellow, s * 0.96, 1.75, k * 0.653, 0.121, 3.51, 0.121)
    for (let j = 0; j < 3; j++) {
      box(c, iron, 0, 0.5 + j * 0.89, 0, 2.12, 0.11, 1.44)
      for (let k = -1; k <= 1; k++)
        box(c, k === 0 ? rust : blue, k * 0.59, 0.91 + 0.89 * j, 0, 0.54, 0.68, 1.14, 0.033)
    }
    box(d, yellow, 0, 3.61, 0, 2.23, 0.331, 1.62)
    box(d, cyan, 0, 3.39, -0.796, 1.86, 0.041, 0.046)
    sign(d, 'RECOVERY', 0.83, 3.6, 1.85)
  } else {
    cyl(a, iron, 0, 0.26, 0, 0.84, 0.52)
    cyl(b, white, 0, 3.68, 0, 0.231, 6.76)
    cyl(c, iron, 0, 6.79, 0, 0.409, 1.43, 'z')
    const blades = group(scene, p.x, 6.79, p.z + 0.76)
    for (let j = 0; j < 3; j++) {
      let blade = group(blades)
      blade.rotation.z = (2 * pi * j) / 3
      box(blade, white, 0, 1.46, 0, 0.228, 2.67, 0.093).rotation.y = 0.46
      box(blade, yellow, 0, 2.66, 0, 0.24, 0.33, 0.117)
    }
    cyl(blades, steel, 0, 0, 0, 0.276, 0.346, 'z')
    cyl(d, amber, 0, 7.21, 0, 0.1, 0.132)
    movers.push({ o: blades, index, move: (t) => (blades.rotation.z = t * 0.86) })
  }
  for (const g of groups) batch(g)
}

export function districtView(scene, workers) {
  const stages = [],
    movers = [],
    rigs = []
  for (const [index, p] of projects.entries()) {
    const groups = p.stages.map(() => group(scene, p.x, 0, p.z))
    stages.push(...groups)
    buildDesign(scene, p, index, groups, movers)
    if (p.unit) {
      const worker = workers[p.unit - 21].bot
      function section(node, phase) {
        const copy = node.clone()
        copy.position.copy(node.position)
        groups[phase].add(copy)
      }
      for (const l of worker.limbs) {
        section(l.thigh, 0)
        section(l.shin, 0)
        section(l.foot, 0)
        section(l.arm, 1)
        if (l.i < 0) {
          section(l.fore, 1)
          section(l.hand, 1)
        }
      }
      const torso = worker.body.clone()
      torso.getObjectByName('head').removeFromParent()
      groups[1].add(torso)
      const sensor = worker.head.clone()
      sensor.position.applyEuler(worker.body.rotation).add(worker.body.position)
      groups[2].add(sensor)
      for (const g of groups) {
        g.rotation.y = pi
        g.position.y = 0.117
      }
      rigs.push({ groups, index })
    }
  }
  const template = kit(scene)
  template.removeFromParent()
  const loads = workers.map((u) => {
    const o = template.clone()
    u.bot.root.add(o)
    return o
  })
  const piles = racks.map(([x, z]) => {
    const g = group(scene, x, 0.027, z)
    box(g, black, 0, 0.026, 0, 0.89, 0.053, 0.73)
    for (let s of sides) box(g, yellow, s * 0.377, 0.07, 0, 0.071, 0.104, 0.722)
    return Array.from({ length: 5 }, (_, i) =>
      add(g, template.clone(), 0, 0.159 + 0.255 * Math.floor(i / 2), i % 2 ? 0.17 : -0.17),
    )
  })
  const backdrop = group(scene)
  for (let j = -5; j <= 5; j++) {
    const h = 7 + Math.sin(j * 44) * 4
    box(backdrop, blue, j * 4, h * 0.5, 22 + Math.cos(j * 16), 3.92, h, 3.77)
    for (let k = 0; k < h - 1; k++)
      box(backdrop, iron, j * 4, k + 0.61, 20.1 + Math.cos(j * 16), 3.61, 0.426, 0.11)
  }
  for (let j = -3; j <= 3; j++) {
    box(backdrop, rust, j * 3, 1.21, 17, 2.98, 2.43, 0.26)
    cyl(backdrop, iron, j * 3, 2.69, 16.75, 0.096, 5.39)
  }
  batch(backdrop)
  const fence = group(scene, 0, 0, 6.99)
  for (let j = 0; j < 20; j++) box(fence, iron, 0, 0.14 + j * 0.245, 0, 4.24, 0.232, 0.13)
  box(fence, yellow, 0, 0.27, -0.079, 4.24, 0.438, 0.114)
  const stencil = group(fence)
  stencil.rotation.y = pi
  label(stencil, 'SOUTH  //  LOCKED', 0, 2.1, 0.084, 3.98, 0.59, '#ead2a2')
  batch(fence)
  let showing = -1,
    previous = null,
    progress,
    total = 0
  const ui = document.querySelector('#construction'),
    title = document.querySelector('#projectTitle'),
    text = document.querySelector('#projectDetail')
  const compare = document.querySelector('#compare'),
    tag = document.querySelector('#buildLabel')
  const orbit = new T.PerspectiveCamera()
  let rotation = 0,
    viewBefore = false
  function choose(index) {
    showing = (index + projects.length) % projects.length
    ui.hidden = false
    rotation = 0
    viewBefore = false
    document.exitPointerLock?.()
  }
  function exit() {
    showing = -1
    ui.hidden = true
    viewBefore = false
  }
  document.querySelector('#tour').onclick = () => choose(Math.min(stageAt(total).index, projects.length - 1))
  document.querySelector('#prevBuild').onclick = () => choose(showing - 1)
  document.querySelector('#nextBuild').onclick = () => choose(showing + 1)
  document.querySelector('#exitBuild').onclick = exit
  compare.onclick = () => (viewBefore = !viewBefore)
  const baseline = () => (previous && previous.done < total ? previous.done : 0)
  const marker = group(scene)
  for (const i of sides)
    for (const j of sides) {
      box(marker, yellow, i * 0.714, 0.042, j * 0.61, 0.095, 0.049, 0.309)
      box(marker, yellow, i * 0.61, 0.042, j * 0.714, 0.295, 0.049, 0.095)
    }
  function presentation(actual, dt, site, observe) {
    total = site.done
    if (showing < 0) return
    const p = projects[showing],
      old = baseline()
    const offset = projects.slice(0, showing).reduce((a, p) => a + p.stages.length, 0)
    const phase = Math.min(p.stages.length, Math.max(0, (viewBefore ? old : total) - offset))
    const finished = phase === p.stages.length
    title.textContent = String(showing + 1).padStart(2, '0') + '  /  ' + p.name
    text.textContent =
      (viewBefore ? 'Before  ·  ' : '') +
      (finished
        ? p.benefit
        : phase + ' of ' + p.stages.length + '  ·  ' + (offset > total ? 'Queued' : p.stages[phase]))
    compare.textContent = viewBefore ? 'Show now' : previous?.done < total ? 'Before' : 'Original'
    compare.disabled = p.unit != null || old === total
    if (p.unit && finished) {
      observe(actual, p.unit - 21)
      return
    }
    rotation += dt * 0.15
    const target = V(
      p.x,
      p.unit ? 1.08 : showing === 6 || showing === 9 ? 3.93 : showing === 0 ? 2.54 : 2,
      p.z,
    )
    const dest = V(...p.camera).sub(target)
    dest.applyAxisAngle(
      V(0, 1, 0),
      Math.sin(rotation) * (p.unit ? 0.1 : showing === 1 ? 0.08 : showing === 0 ? 0.104 : 0.21),
    )
    orbit.copy(actual)
    orbit.fov = p.unit ? 45 : showing === 1 ? 66 : showing === 0 ? 69 : showing === 6 ? 67 : 56
    orbit.near = 0.04
    orbit.position.copy(dest.add(target))
    orbit.lookAt(target)
    orbit.updateProjectionMatrix()
    orbit.updateMatrixWorld()
    actual.copy(orbit)
    actual.updateMatrixWorld()
  }
  function refresh(state, t) {
    total = state.done
    progress = stageAt(total)
    const n = viewBefore ? baseline() : total
    for (let i = 0; i < stages.length; i++) stages[i].visible = i < n
    for (const r of rigs) if (completed(n, r.index)) for (const g of r.groups) g.visible = false
    fence.visible = n < 9
    for (const m of movers) {
      m.o.visible = completed(n, m.index)
      if (m.o.visible) m.move(t)
    }
    for (let i = 0; i < piles.length; i++)
      for (let j = 0; j < 5; j++) piles[i][j].visible = j < state.stock[i]
    marker.visible = !!progress.p && !progress.p.unit && !viewBefore
    if (progress.p) marker.position.set(progress.p.x, 0, progress.p.z)
    tag.textContent =
      total === totalSteps
        ? 'Home district'
        : progress.p.name + ' · ' + progress.step + '/' + progress.p.stages.length
  }
  return {
    choose,
    exit,
    presentation,
    refresh,
    loads,
    compareFrom: (value) => {
      previous = value
    },
    get watching() {
      return showing >= 0
    },
    get selected() {
      return showing
    },
  }
}
