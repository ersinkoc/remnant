import { stressRobot } from './structure.js'
import { loseBalance, fallingPose } from './recovery-physics.js'
import { articulate, dynamics, servo, sole, stabilize } from './locomotion.js'
import { fitPrototype } from './evolved-part.js'
import { roll, operate } from './fabrication.js'
import { onFloor } from './anatomy.js'
import { stockMeshes, attachFrame } from './frames.js'
import * as T from 'three'
import {
  V,
  paint,
  mesh,
  group,
  box,
  cyl,
  line,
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
} from './parts.js'
const alloy = paint([95, 101, 95]),
  ceramic = paint([183, 177, 150]),
  oxide = paint([159, 58, 27])
const glass = mat(0x07121a, 0.58, 0.17)
function bolts(p, x, y, z, w, h, r = 0.012) {
  for (let i of sides)
    for (let j of sides) {
      cyl(p, black, x + i * w, y + j * h, z, r * 1.35, 0.007, 'z', 12)
      cyl(p, steel, x + i * w, y + j * h, z + 0.005, r, 0.008, 'z', 6)
    }
}
function hinge(p, x, y, z, r, w) {
  cyl(p, black, x, y, z, r, w, 'x')
  for (let i of sides) {
    for (let [f, d, m] of [
      [0.98, 0, iron],
      [0.84, 0.009, steel],
      [0.74, 0.016, black],
      [0.58, 0.023, iron],
      [0.34, 0.03, copper],
      [0.23, 0.036, black],
    ])
      cyl(p, m, x + i * (w / 2 + d), y, z, r * f, 0.012, 'x', f < 0.3 ? 6 : 24)
  }
}
function grille(p, x, y, z, w, h, n) {
  box(p, rubber, x, y, z, w, h, 0.014, 0.006)
  for (let j = 1; j <= n; j++)
    box(
      p,
      iron,
      x,
      y + h * (j / (n + 1) - 0.5),
      z + 0.009,
      w * 0.92,
      (h / (n + 1)) * 0.43,
      0.017,
    ).rotation.x = 0.34
}
export function cell(p, x, y, z) {
  let o = group(p, x, y, z)
  box(o, iron, 0, 0, 0, 0.24, 0.31, 0.16, 0.026)
  box(o, yellow, 0, 0, 0.06, 0.207, 0.28, 0.08, 0.019)
  box(o, black, 0, 0, 0.103, 0.15, 0.17, 0.016, 0.008)
  for (let i = -1; i <= 1; i++) box(o, cyan, 0, i * 0.045, 0.114, 0.095, 0.019, 0.008)
  bolts(o, 0, 0, 0.1, 0.078, 0.115, 0.009)
  batch(o)
  return o
}
export function robot(scene, dead = false) {
  const shell = dead ? blue : alloy,
    panel = dead ? rust : ceramic,
    light = dead ? iron : cyan
  let root = group(scene),
    body = group(root),
    head = group(body, 0, 0.87, 0)
  shade(root, 0, 0, 1.9, 1.16).name = 'contactShadow'
  // segmented spine, waist harness and backpack
  box(body, black, 0, 0, 0, 0.56, 0.235, 0.36, 0.078)
  for (let i = 0; i < 6; i++)
    cyl(body, i % 2 ? iron : rubber, 0, 0.1 + i * 0.034, 0, 0.185 + i * 0.009, 0.036)
  box(body, shell, 0, 0.016, 0.179, 0.35, 0.17, 0.083, 0.035)
  bolts(body, 0, 0.016, 0.222, 0.135, 0.05)
  box(body, iron, 0, 0.47, -0.222, 0.57, 0.65, 0.26, 0.055)
  box(body, shell, 0, 0.49, -0.35, 0.5, 0.5, 0.09, 0.04)
  for (let i of sides) {
    line(body, rubber, 0.037, [i * 0.16, 0.04, 0.05], [i * 0.26, 0.16, 0.09], [i * 0.29, 0.38, 0.04])
    line(body, copper, 0.016, [i * 0.14, 0.06, 0.12], [i * 0.21, 0.19, 0.16], [i * 0.22, 0.31, 0.16])
    cyl(body, steel, i * 0.29, 0.49, -0.29, 0.053, 0.51)
    for (let j = 0; j < 5; j++) cyl(body, black, i * 0.29, 0.31 + j * 0.09, -0.29, 0.06, 0.025)
  }

  // Sloped, split breastplate over the service cage
  box(body, iron, 0, 0.49, 0, 0.604, 0.438, 0.388, 0.052)
  box(body, black, 0, 0.506, 0.17, 0.573, 0.4, 0.094, 0.035)
  box(body, black, 0, 0.697, 0, 0.748, 0.073, 0.291, 0.021)
  for (const s of sides) {
    cyl(body, steel, s * 0.348, 0.586, 0, 0.092, 0.211, 'x')
    for (let k = 0; k < 6; k++)
      cyl(body, k % 2 ? rubber : iron, s * (0.314 + k * 0.018), 0.586, 0, 0.104, 0.016, 'x', 16)
    const plate = group(body, s * 0.151, 0.557, 0.215)
    plate.rotation.set(-0.19, s * 0.245, -s * 0.087)
    box(plate, s === 1 ? shell : panel, 0, 0, 0, 0.288, 0.269, 0.093, 0.027)
    bolts(plate, 0, 0, 0.048, 0.118, 0.105, 0.009)
    if (s < 0) {
      label(plate, dead ? '12' : '07', 0, 0.015, 0.048, 0.339, 0.146).name = 'serial'
      label(plate, 'R S C   //   HAUL', 0, -0.071, 0.048, 0.176, 0.031)
    } else {
      grille(plate, 0, -0.021, 0.053, 0.18, 0.108, 8)
      for (let j = 0; j < 4; j++)
        box(plate, j < 2 ? light : black, -0.067 + j * 0.043, 0.073, 0.049, 0.028, 0.009, 0.009)
    }
    for (let j = 0; j < 3; j++) {
      const rib = group(body, s * 0.147, 0.267 + j * 0.046, 0.187 + j * 0.009)
      rib.rotation.set(-0.28, s * 0.28, s * 0.16)
      box(rib, j === 2 ? shell : iron, 0, 0, 0, 0.236, 0.038, 0.074, 0.009)
      cyl(rib, steel, s * 0.084, 0, 0.04, 0.008, 0.009, 'z', 6)
    }
    for (let j = 0; j < 4; j++)
      line(
        body,
        j === 1 ? copper : rubber,
        0.009,
        [s * (0.12 + j * 0.026), 0.68, -0.207],
        [s * (0.18 + j * 0.03), 0.754, -0.097],
        [s * (0.27 + j * 0.018), 0.707, 0.09],
        [s * 0.31, 0.53, 0.136 + j * 0.012],
      )
    box(body, shell, s * 0.242, 0.009, 0.06, 0.105, 0.159, 0.26, 0.018).rotation.z = s * 0.21
    for (let j = 0; j < 3; j++)
      cyl(body, j === 1 ? copper : steel, s * (0.123 + j * 0.038), 0.178, 0.128, 0.015, 0.169)
    for (let j = 0; j < 7; j++)
      box(body, black, s * 0.128, 0.356 + j * 0.044, -0.401, 0.21, 0.023, 0.024, 0.004)
    line(
      body,
      steel,
      0.013,
      [s * 0.251, 0.26, -0.386],
      [s * 0.26, 0.298, -0.437],
      [s * 0.26, 0.694, -0.437],
      [s * 0.246, 0.724, -0.358],
    )
  }
  box(body, black, 0, 0.453, 0.259, 0.074, 0.263, 0.077, 0.014)
  for (let j = 0; j < 8; j++)
    box(body, j === 6 ? oxide : iron, 0, 0.352 + j * 0.029, 0.302, 0.058, 0.015, 0.022, 0.003)
  box(body, oxide, 0, 0.716, 0.144, 0.358, 0.048, 0.076, 0.009)
  label(body, 'DANGER   •   HIGH VOLTAGE', 0, 0.714, 0.183, 0.309, 0.035, '#e4cfaa')
  for (let j = 0; j < 8; j++) cyl(body, j % 2 ? iron : rubber, 0, 0.731 + j * 0.02, 0, 0.112, 0.019)
  for (const i of sides)
    line(
      body,
      rubber,
      0.018,
      [i * 0.124, 0.706, -0.067],
      [i * 0.131, 0.81, -0.096],
      [i * 0.086, 0.893, -0.11],
    )
  batch(body)
  // Armoured rangefinder and independently stacked optical elements
  box(head, black, 0, 0.102, -0.012, 0.312, 0.27, 0.325, 0.043)
  box(head, shell, 0, 0.188, -0.029, 0.338, 0.146, 0.351, 0.033).rotation.x = 0.12
  for (const i of sides) {
    const cheek = group(head, i * 0.134, 0.061, 0.084)
    cheek.rotation.z = -i * 0.29
    box(cheek, panel, 0, 0, 0, 0.053, 0.181, 0.17, 0.014)
    for (let j = 0; j < 4; j++) box(cheek, black, i * 0.027, 0.047 - j * 0.025, 0.001, 0.006, 0.011, 0.109)
    hinge(head, i * 0.169, 0.118, -0.048, 0.074, 0.025)
    cyl(head, iron, i * 0.213, 0.118, -0.048, 0.049, 0.018, 'x', 10)
    for (let j = 0; j < 8; j++)
      cyl(
        head,
        steel,
        i * 0.225,
        0.118 + 0.039 * Math.sin((j * pi) / 4),
        -0.048 + 0.039 * Math.cos((j * pi) / 4),
        0.004,
        0.012,
        'x',
        6,
      )
    line(
      head,
      rubber,
      0.012,
      [i * 0.136, 0.13, -0.11],
      [i * 0.134, 0.015, -0.176],
      [i * 0.083, -0.005, -0.065],
    )
    box(head, shell, i * 0.087, 0.257, -0.029, 0.107, 0.041, 0.308, 0.011).rotation.x = 0.12
    box(head, iron, i * 0.102, 0.277, -0.046, 0.044, 0.019, 0.214, 0.005).rotation.x = 0.12
  }
  const brow = group(head, 0, 0.208, 0.127)
  brow.rotation.x = 0.21
  box(brow, panel, 0, 0, 0, 0.371, 0.065, 0.185, 0.012)
  box(brow, oxide, -0.093, 0, 0.093, 0.054, 0.064, 0.005)
  bolts(brow, 0, 0, 0.093, 0.158, 0.016, 0.005)
  box(head, black, 0, 0.116, 0.153, 0.302, 0.125, 0.095, 0.013)
  box(head, glass, 0, 0.127, 0.201, 0.276, 0.091, 0.009, 0.004)
  for (let [r, z, m] of [
    [0.066, 0.201, iron],
    [0.058, 0.214, black],
    [0.052, 0.222, copper],
    [0.048, 0.226, iron],
    [0.042, 0.229, glass],
    [0.029, 0.231, light],
    [0.022, 0.234, glass],
    [0.011, 0.236, light],
  ])
    cyl(head, m, -0.049, 0.119, z, r, 0.006, 'z', 32)
  for (let j = 0; j < 3; j++) {
    cyl(head, iron, 0.041 + 0.031 * j, 0.108, 0.21, 0.014, 0.017, 'z', 12)
    cyl(head, j === 2 && !dead ? amber : glass, 0.041 + 0.031 * j, 0.108, 0.22, 0.009, 0.005, 'z', 12)
  }
  box(head, light, 0.077, 0.143, 0.208, 0.088, 0.007, 0.008)
  if (!dead) glow(head, -0.049, 0.12, 0.246, 0.21, 0x33dfff, 0.67)
  box(head, iron, 0, 0.016, 0.124, 0.144, 0.106, 0.113, 0.017)
  grille(head, 0, 0.02, 0.181, 0.106, 0.074, 5)
  for (let j = 0; j < 2; j++) {
    cyl(body, iron, -0.228 + j * 0.048, 0.828, -0.287, 0.017, 0.106)
    cyl(body, black, -0.228 + j * 0.048, 0.964 - j * 0.038, -0.287, 0.005, 0.24 - j * 0.076)
  }
  batch(head)
  let limbs = []
  for (let i of sides) {
    let thigh = group(root),
      shin = group(root),
      foot = group(root),
      arm = group(root),
      fore = group(root),
      hand = group(root)
    hinge(thigh, 0, 0, 0, 0.118, 0.185)
    box(thigh, iron, 0, -0.229, 0, 0.197, 0.311, 0.212, 0.045)
    box(thigh, panel, 0, -0.21, 0.047, 0.216, 0.255, 0.188, 0.021)
    bolts(thigh, 0, -0.21, 0.142, 0.077, 0.089, 0.009)
    for (let j of sides) {
      cyl(thigh, steel, j * 0.086, -0.338, -0.07, 0.024, 0.188)
      cyl(thigh, black, j * 0.086, -0.215, -0.07, 0.039, 0.174)
    }
    hinge(shin, 0, 0, 0, 0.111, 0.202)
    box(shin, shell, 0, -0.009, 0.098, 0.167, 0.145, 0.091, 0.018)
    box(shin, black, 0, -0.23, -0.025, 0.18, 0.371, 0.181, 0.033)
    box(shin, shell, 0, -0.238, 0.057, 0.211, 0.253, 0.164, 0.035)
    grille(shin, 0, -0.24, 0.139, 0.124, 0.091, 4)
    bolts(shin, 0, -0.24, 0.138, 0.076, 0.094, 0.009)
    for (let j of sides) {
      cyl(shin, steel, j * 0.099, -0.28, -0.056, 0.023, 0.278)
      cyl(shin, iron, j * 0.099, -0.178, -0.056, 0.037, 0.157)
    }
    line(shin, rubber, 0.019, [0, -0.02, -0.08], [0, -0.19, -0.16], [0, -0.38, -0.1])
    hinge(foot, 0, 0, 0, 0.081, 0.19)
    box(foot, rubber, 0, -0.112, 0.055, 0.284, 0.077, 0.443, 0.029)
    box(foot, iron, 0, -0.064, 0.046, 0.271, 0.093, 0.423, 0.034)
    box(foot, panel, 0, -0.037, 0.169, 0.269, 0.12, 0.214, 0.024)
    for (let j = -2; j <= 2; j++) box(foot, black, j * 0.047, -0.092, 0.274, 0.028, 0.046, 0.013)
    shade(foot, 0, 0.06, 0.63, 0.79, -0.14).name = 'contactShadow'
    hinge(arm, 0, 0, 0, 0.104, 0.213)

    // Shoulder bell sits outside the rotary actuator
    const cap = group(arm, i * 0.067, 0.028, 0)
    cap.name = i < 0 ? 'port' : 'starboard'
    cap.rotation.z = i * 0.234
    box(cap, shell, 0, 0.056, 0, 0.191, 0.119, 0.265, 0.022)
    box(cap, i < 0 ? oxide : panel, i * 0.072, -0.018, 0, 0.057, 0.168, 0.26, 0.017)
    for (let j = 0; j < 4; j++) box(cap, black, i * 0.101, -0.073 + j * 0.023, -0.026, 0.007, 0.01, 0.124)
    for (let j of sides) cyl(cap, steel, i * 0.104, 0.034, 0.099 * j, 0.011, 0.008, 'x', 6)
    bolts(cap, 0, 0.051, 0.133, 0.066, 0.028, 0.007)
    for (let j of sides) {
      cyl(arm, steel, j * 0.058, -0.226, 0.054, 0.015, 0.219)
      cyl(arm, iron, j * 0.058, -0.167, 0.054, 0.023, 0.117)
      line(
        arm,
        j < 0 ? copper : rubber,
        0.012,
        [j * 0.035, -0.083, -0.04],
        [j * 0.069, -0.188, -0.084],
        [j * 0.063, -0.302, -0.063],
      )
      cyl(fore, steel, j * 0.071, -0.214, -0.075, 0.012, 0.237)
      cyl(fore, black, j * 0.071, -0.148, -0.075, 0.019, 0.128)
      for (let n = 0; n < 3; n++)
        cyl(shin, n === 1 ? copper : steel, j * 0.084, -0.305 + n * 0.055, -0.074, 0.031, 0.013)
    }
    for (let j = 0; j < 4; j++) {
      box(fore, j === 0 ? oxide : iron, i * 0.093, -0.126 - j * 0.032, 0, 0.018, 0.019, 0.132, 0.004)
      box(foot, iron, 0, -0.117, 0.19 - j * 0.084, 0.287, 0.041, 0.036, 0.004)
      box(thigh, iron, i * 0.111, -0.164 - j * 0.037, 0.047, 0.015, 0.024, 0.107, 0.004)
    }
    for (let j = 0; j < 2; j++) {
      line(
        thigh,
        j ? rubber : copper,
        0.013,
        [i * 0.08, -0.06, -0.061],
        [i * (0.119 + j * 0.022), -0.227, -0.06],
        [i * 0.097, -0.393, -0.051],
      )
      line(
        shin,
        j ? iron : rubber,
        0.011,
        [i * 0.061, -0.036, -0.02],
        [i * (0.119 + j * 0.021), -0.17, -0.084],
        [i * 0.081, -0.384, -0.031],
      )
    }
    box(shin, oxide, 0, -0.149, 0.139, 0.151, 0.02, 0.008, 0.004)
    cyl(arm, iron, 0, -0.234, 0, 0.079, 0.208)
    for (let j = 0; j < 5; j++) cyl(arm, j % 2 ? black : steel, 0, -0.161 - j * 0.031, 0, 0.092, 0.019)
    line(
      arm,
      rubber,
      0.018,
      [i * 0.081, -0.08, -0.067],
      [i * 0.119, -0.248, -0.081],
      [i * 0.06, -0.359, -0.06],
    )
    hinge(fore, 0, 0, 0, 0.096, 0.159)
    cyl(fore, steel, 0, -0.215, 0, 0.063, 0.323)
    box(fore, shell, 0, -0.187, 0, 0.172, 0.221, 0.207, 0.021)
    box(fore, iron, 0, -0.289, 0, 0.184, 0.042, 0.199, 0.016)
    grille(fore, 0, -0.176, 0.108, 0.103, 0.081, 4)
    bolts(fore, 0, -0.177, 0.107, 0.068, 0.078, 0.008)
    for (let j = 0; j < 3; j++) cyl(fore, j % 2 ? steel : rubber, 0, -0.309 - j * 0.02, 0, 0.074, 0.019)
    box(hand, iron, 0, -0.056, 0, 0.111, 0.136, 0.171, 0.031)
    box(hand, panel, i * 0.051, -0.061, 0, 0.038, 0.105, 0.148, 0.014)
    const digitGroup = group(hand)
    digitGroup.name = 'digits'
    let fingers = []
    for (let j = -1.5; j <= 1.5; j++) {
      let f = group(digitGroup, 0, -0.117, j * 0.041)
      fingers.push(f)
      for (let k = 0; k < 3; k++) {
        cyl(f, steel, 0, 0, 0, 0.019, 0.038, 'z', 12)
        box(f, k === 2 ? rubber : iron, 0, -0.024, 0, 0.036, 0.045, 0.034, 0.007)
        f = group(f, 0, -0.044, 0)
        f.rotation.z = -i * 0.36
      }
    }
    box(hand, black, -i * 0.053, -0.067, 0.084, 0.053, 0.111, 0.058, 0.015).rotation.z = -i * 0.69
    if (dead) {
      arm.remove(cap)
      batch(cap)
    }
    hand.remove(digitGroup)
    for (let o of [thigh, shin, foot, arm, fore, hand, digitGroup]) batch(o)
    hand.add(digitGroup)
    if (dead) arm.add(cap)
    limbs.push({ i, thigh, shin, foot, arm, fore, hand, fingers })
  }
  head.name = 'head'
  body.name = 'body'
  const bot = { root, body, head, limbs }
  if (!dead) stockMeshes(bot)
  return bot
}

// Construct both bone frames from the same hinge axis. Keep the elbow
// short of full extension so the chain cannot snap through a straight pose.
function solve(a, b, base, end, pole, l1, l2, min, max) {
  const axis = end.clone().sub(base),
    d = T.MathUtils.clamp(axis.length(), min, max)
  if (axis.lengthSq() < 1e-12) axis.set(0, -1, 0)
  axis.normalize()
  pole.addScaledVector(axis, -pole.dot(axis))
  if (pole.lengthSq() < 1e-8) {
    pole.copy(b.position).sub(base)
    pole.addScaledVector(axis, -pole.dot(axis))
    if (pole.lengthSq() < 1e-8) {
      pole.set(0, Math.abs(axis.y) < 0.9 ? 1 : 0, Math.abs(axis.y) < 0.9 ? 0 : 1)
      pole.addScaledVector(axis, -pole.dot(axis))
    }
  }
  pole.normalize()
  const u = (d * d + l1 * l1 - l2 * l2) / (2 * d)
  a.position.copy(base)
  b.position
    .copy(base)
    .addScaledVector(axis, u)
    .addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - u * u)))
  end.copy(base).addScaledVector(axis, d)
  const hinge = V().crossVectors(axis, pole).normalize()
  if (a.userData.hinge) {
    if (hinge.dot(a.userData.hinge) < 0) hinge.negate()
  } else if (hinge.x < 0) hinge.negate()
  a.userData.hinge = hinge
  function align(bone, tip) {
    const up = bone.position.clone().sub(tip).normalize()
    bone.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(hinge, up, V().crossVectors(hinge, up)))
  }
  align(a, b.position)
  align(b, end)
}
const Y = V(0, 1, 0)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
function gait(bot, dt, moving) {
  if (bot.transport?.type === 'flight' || bot.transport?.type === 'swim') {
    bot.step = null
    const air = bot.transport.type === 'flight'
    for (const l of bot.limbs) {
      l.foot.position.set(l.i * (bot.frame?.stance ?? 0.206), air ? 0.32 : 0.27, air ? -0.22 : -0.32)
      l.foot.rotation.set(air ? 0.34 : 0.53, 0, 0)
    }
    return 0
  }
  const p = bot.root.position,
    rot = bot.root.rotation.y
  const stance = bot.frame?.stance ?? 0.206
  const offset = (i, yaw, width = stance) => V(i * width, 0, i * 0.048).applyAxisAngle(Y, yaw)
  if (!bot.step || p.distanceTo(bot.step.prev) > 0.85) {
    bot.step = { prev: p.clone(), yaw: rot, velocity: V(), load: 0, balance: 0, next: 0 }
    for (const l of bot.limbs) {
      l.plant = offset(l.i, rot).add(p)
      l.yaw = rot
      l.lift = 0
      l.sole = null
      l.lastTarget = null
    }
  }
  const s = bot.step
  s.pivotRate = bot.pivotRate || 0
  bot.pivotRate = 0
  const elapsed = Math.max(1e-6, dt)
  const spin = wrap(rot - s.yaw) / elapsed
  const motion = p
    .clone()
    .sub(s.prev)
    .multiplyScalar(1 / elapsed)
  motion.y = 0
  s.drive = motion
  const count = Math.max(1, Math.ceil(dt * 120))
  const h = elapsed / count
  const omega = Math.sqrt(9.81 / (1.017 + (bot.frame?.thigh ?? 0.46) + (bot.frame?.shin ?? 0.46) - 0.92))
  // Step toward the predicted loss of support. A free foot can widen
  // the base, but a planted foot must stay where contact occurred.
  const catchStep = s.physics ? s.physics.tilt.clone().addScaledVector(s.physics.rate, 1 / omega) : V()
  if (catchStep.length() < 0.095) catchStep.setScalar(0)
  else catchStep.clampLength(0, 0.22)
  for (let n = 1; n <= count; n++) {
    const center = s.prev.clone().lerp(p, n / count)
    const yaw = s.yaw + spin * h * n
    s.velocity.lerp(motion, 1 - Math.exp(-26 * h))
    const speed = s.velocity.length()
    const cadence = Math.min(
      bot.crate ? 0.48 : 0.42,
      0.54 / Math.abs(spin),
      (0.43 * (bot.frame?.gait ?? 1)) / speed,
    )
    const period = Math.max(0.096, catchStep.lengthSq() ? Math.min(0.24, cadence) : cadence)
    // Keep the old support until the swing sole has actually landed.
    if (!s.active && bot.limbs.every((l) => !l.sole || l.sole.p.y <= 1e-6)) {
      const error = (l) => {
        const target = offset(l.i, yaw).add(center)
        return Math.hypot(l.plant.x - target.x, l.plant.z - target.z) + 0.13 * Math.abs(wrap(yaw - l.yaw))
      }
      const [a, b] = bot.limbs
      const first = s.next || Math.sign(catchStep.x) || Math.sign(spin) || 1
      const foot = first === a.i ? a : b,
        other = foot === a ? b : a
      const l = error(other) > error(foot) + 0.12 ? other : foot
      if (
        catchStep.lengthSq() ||
        speed > 0.08 ||
        Math.abs(spin) > 0.12 ||
        Math.max(error(a), error(b)) > 0.012
      ) {
        s.active = error(l) < 0.012 && error(l === a ? b : a) > 0.012 ? (l === a ? b : a) : l
        s.startLoad = s.load
        s.phase = 0
        s.period = period
        s.next = -s.active.i
      }
    }
    let preview = 0
    if (s.active) {
      const l = s.active
      s.period = Math.min(s.period, period)
      const transfer = 0.3
      const old = s.phase
      s.phase = old + h / s.period
      if (s.phase > 1 - 1e-8) s.phase = 1
      const support = -l.i
      const fraction = Math.min(1, s.phase / transfer)
      s.load = T.MathUtils.lerp(s.startLoad, support, fraction)
      // Linear inverted pendulum: the divergent component x + v/omega
      // is the exponentially weighted future centre of pressure. Integrate
      // the current load ramp and the alternating ramp/hold cycles ahead.
      const k = omega * s.period
      const ramp = (x) => (x < 1e-7 ? 1 : -Math.expm1(-x) / x)
      preview =
        s.load +
        (support - s.load) * ramp(k * Math.max(0, transfer - s.phase)) -
        (2 * support * Math.exp(-k * (1 - s.phase)) * ramp(k * transfer)) / (1 + Math.exp(-k))
      if (fraction === 1) {
        const f = Math.max(0, (s.phase - transfer) / (1 - transfer))
        const smooth = (x) => x * x * (3 - 2 * x)
        const before = smooth(Math.max(0, (old - transfer) / (1 - transfer)))
        const q = (smooth(f) - before) / (1 - before)
        // Rotate the free leg around the pelvis instead of cutting through
        // the stance leg. Only the unloaded sole can change its anchor.
        const lead = (1 - s.phase + 0.58) * s.period
        const heading = yaw + spin * lead
        const target = center.addScaledVector(s.velocity.clone().applyAxisAngle(Y, spin * lead * 0.5), lead)
        if (catchStep.lengthSq())
          target.add(V(l.i * Math.max(0, catchStep.x * l.i), 0, catchStep.z).applyAxisAngle(Y, heading))
        const width = stance + 0.057 * Math.min(1, (Math.abs(spin) * s.period) / 0.53)
        l.plant
          .sub(offset(l.i, l.yaw))
          .lerp(target.add(V(l.i * (width - stance), 0, 0).applyAxisAngle(Y, heading)), q)
        l.yaw += wrap(heading - l.yaw) * q
        l.plant.add(offset(l.i, l.yaw))
        l.lift = 16 * f * f * (1 - f) * (1 - f) * (0.093 + 0.024 * moving)
        if (s.phase === 1) {
          bot.contact = l.i
          s.active = null
        }
      }
    } else {
      s.next = 0
      s.load = T.MathUtils.damp(s.load, 0, 12, h)
      preview = (s.load * omega) / (omega + 12)
    }
    s.balance = T.MathUtils.damp(s.balance, preview, omega, h)
    for (const l of bot.limbs) {
      l.load = (1 + l.i * s.load) / 2
      sole(l, p, rot, h)
    }
  }
  s.prev.copy(p)
  s.yaw = rot
  for (const l of bot.limbs) {
    l.foot.rotation.set(0, wrap(l.sole.yaw - rot), 0)
  }
  return -s.balance * stance
}

export function pivot(bot, keys, dt, fitted = {}, payload = bot.crate ? 16 : 0) {
  const direction = Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'))
  const rate = bot.step?.pivotRate || 0
  if ((!direction && !rate) || bot.transport?.type === 'flight' || bot.transport?.type === 'swim')
    return false
  // Approximate vertical-axis inertia with a 34 cm radius of gyration
  // and a payload held 65 cm forward. Floor traction limits motor torque.
  const mass = 64 + 2 * (fitted.arms || 0) + 2.5 * (fitted.battery || 0) + 1.5 * (fitted.drive || 0)
  const inertia = mass * 0.34 ** 2 + payload * 0.65 ** 2
  const radius = 0.11 + (bot.frame?.stance ?? 0.206) * (1 - Math.abs(bot.step?.load || 0))
  const torque = Math.min(85, 0.72 * (mass + payload) * 9.81 * radius)
  const change = (dt * torque) / inertia
  const target = direction * 1.55 * Math.sqrt((mass * 0.34 ** 2) / inertia)
  bot.pivotRate = rate + T.MathUtils.clamp(target - rate, -change, change)
  bot.root.rotation.y += (rate + bot.pivotRate) * 0.5 * dt
  return true
}
export function pose(bot, t, phase = 0, walk = 0, bend = 0, reach = null, grip = 0, dt = 1 / 60) {
  if (bot.fall) {
    bot.contact = 0
    recoveryHands(bot, fallingPose(bot, dt))
    stressRobot(bot, 0, 0)
    return
  }
  if (bot.recoveryMeshes) {
    for (const o of bot.recoveryMeshes.hidden) o.visible = true
    for (const o of bot.recoveryMeshes.digits) o.visible = false
  }
  bot.contact = 0
  const shock = bot.balanceImpulse?.length() || 0
  const { body, head, limbs } = bot,
    idle = Math.sin(t * 1.3),
    shift = bot.motor ? 0 : gait(bot, dt, walk)
  const sway = Math.sin(phase)
  const frame = bot.frame
  const hip = frame?.hip ?? 0.182,
    thighLength = frame?.thigh ?? 0.46,
    shinLength = frame?.shin ?? 0.46
  const legReach = thighLength + shinLength
  const upper = frame?.upper ?? 0.384,
    lower = frame?.lower ?? 0.371
  const lift = legReach - 0.92
  body.position.set(
    -shift,
    1.017 + lift * (1 - 0.38 * bend) + 0.003 * idle - 0.043 * walk + 0.16 * Math.abs(shift) - bend * 0.37,
    -0.115 * bend,
  )
  body.rotation.set(
    (frame?.rake ?? 0.052) + 0.099 * walk + 0.39 * bend,
    0.096 * sway * walk * (1 - grip),
    0.54 * shift + 0.005 * idle,
  )
  head.rotation.set(
    0.035 + 0.031 * Math.sin(t * 0.83) + bend * 0.17 - 0.05 * walk,
    (0.237 * Math.sin(t * 0.57) - 0.124) * (1 - grip) * (1 - walk) - body.rotation.y,
    -body.rotation.z * 0.83,
  )
  if (bot.motor) {
    if (bot.transport?.type === 'flight' || bot.transport?.type === 'swim')
      bot.motor.prev.copy(bot.root.position)
    else roll(bot)
    const jack = bot.motor.post
    body.position.set(0, Math.max(jack.position.y + 0.16, frame.layout.deck - bend * 0.246), 0.081 * bend)
    jack.scale.y = body.position.y - jack.position.y
    jack.rotation.x = Math.atan2(body.position.z, jack.scale.y)
    jack.scale.y = Math.hypot(jack.scale.y, body.position.z)
    body.rotation.y = 0
    body.rotation.z = idle * 0.003
  }
  const physics = !bot.motor && bot.step ? dynamics(bot, dt) : null
  if (physics) {
    recoveryHands(bot, null)
    servo(physics, body, 'y', body.rotation.y, 0.76, 380, 115)
    stabilize(bot, physics, body.position.clone())
    for (const axis of ['x', 'y', 'z']) servo(physics, head, axis, head.rotation[axis], 0.13, 94, 17)
  }
  // Lower the pelvis when a planted foot would exceed the leg's reach.
  if (!bot.motor)
    for (const { foot, i } of limbs) {
      const h = Math.hypot(foot.position.x - body.position.x - i * hip, foot.position.z - body.position.z)
      body.position.y = Math.min(
        body.position.y,
        foot.position.y + Math.sqrt(Math.max(0.02, (legReach - 0.004) ** 2 - h * h)),
      )
    }
  const chain = (...args) =>
    physics ? articulate(physics, ...args, false, !!reach && grip > 0) : solve(...args)
  const leg = physics ? (...args) => articulate(physics, ...args, true) : solve
  for (let { i, thigh, shin, foot, arm, fore, hand, fingers } of limbs) {
    if (!bot.motor)
      leg(
        thigh,
        shin,
        body.position.clone().add(V(i * hip, 0, 0)),
        foot.position,
        V(i * (0.09 + 0.23 * bend), 0, 1).applyAxisAngle(Y, foot.rotation.y * 0.54),
        thighLength,
        shinLength,
        0.17,
        legReach - 0.002,
      )
    const shoulder = V(i * (frame?.shoulder ?? 0.455), frame?.axle ?? 0.586, 0)
      .applyEuler(body.rotation)
      .add(body.position)
    const stride = bot.motor ? 0 : T.MathUtils.clamp(foot.position.z, -0.29, 0.29) * walk
    hand.position
      .copy(shoulder)
      .add(
        V(
          i * (0.042 + 0.007 * idle),
          -(upper + lower - (bot.motor ? 0.222 : 0.08)) + 0.043 * walk + 0.034 * Math.abs(stride),
          (bot.motor ? 0.348 : 0.134) - 0.86 * stride + 0.012 * idle,
        ),
      )
    if (reach) hand.position.lerp(reach(i), grip)
    const pole = V(i * (0.24 + 0.32 * grip), -0.45, -1)
    chain(arm, fore, shoulder, hand.position, pole, upper, lower, 0.305, upper + lower - 0.009)
    const foreDir = hand.position.clone().sub(fore.position).normalize()
    hand.quaternion.setFromUnitVectors(V(0, -1, 0), foreDir)
    if (grip)
      hand.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(-1.48, 0, -i * 0.071)), grip * 0.78)
    if (physics) {
      for (const axis of ['x', 'y', 'z']) servo(physics, hand, axis, hand.rotation[axis], 0.023, 36, 9)
    }
    const drive = bot.handDrive
    const closure = drive
      ? i === drive.side
        ? drive.tool || drive.grabbing
          ? 1
          : 0
        : drive.closed
          ? 1
          : 0
      : grip
    for (let f of fingers) {
      const angle = -i * (0.18 + 0.34 * closure + 0.036 * idle)
      if (!physics) f.rotation.z = angle
      else
        for (let j = 0; j < 3; j++, f = f.children[0])
          servo(physics, f, 'z', j ? -i * (0.36 + 0.16 * closure) : angle, 0.00015, 0.55, 0.12)
    }
  }
  if (bot.helpers?.length) operate(bot, t, reach, grip, chain)
  if (physics && bot.helpers)
    for (const aux of bot.helpers) {
      servo(physics, aux.wrist, 'x', aux.wrist.rotation.x, 0.023, 36, 9)
      for (const jaw of aux.jaws) servo(physics, jaw, 'x', jaw.position.x, 0.09, 420, 18, 'position')
    }
  stressRobot(bot, walk, grip, shock)
  if (physics?.falling) loseBalance(bot, physics)
}

// Bolt upgrades to the existing joint frames so both IK and locomotion keep
// their calibrated bone lengths. The worker equipment templates share these assemblies.
export function fitHardware(bot, fitted) {
  const built = (bot.hardware ??= { arms: 0, battery: 0 })
  if (bot.root && attachFrame(bot, fitted, '07')) {
    for (const piece of bot.boltOns || []) piece.visible = false
    Object.assign(built, fitted)
    return
  }
  const parents = bot.root ? [bot.body, ...bot.limbs.flatMap((l) => [l.arm, l.fore, l.shin])] : []
  const before = parents.map((o) => o.children.length)
  while (built.arms < Math.min(2, fitted.arms)) {
    const tier = ++built.arms
    for (const { arm, fore, i } of bot.limbs) {
      const drive = group(arm),
        sleeve = group(fore)
      drive.name = 'Shoulder drive ' + tier
      sleeve.name = 'Wrist actuator ' + tier
      if (tier === 1) {
        box(drive, yellow, i * 0.19, 0.017, 0, 0.072, 0.227, 0.303, 0.023)
        box(drive, iron, i * 0.18, 0.123, 0, 0.105, 0.041, 0.262, 0.011)
        cyl(drive, black, i * 0.229, 0.015, 0, 0.096, 0.027, 'x')
        cyl(drive, steel, i * 0.244, 0.015, 0, 0.074, 0.013, 'x')
        cyl(drive, oxide, i * 0.256, 0.015, 0, 0.046, 0.023, 'x', 8)
        for (let j = 0; j < 8; j++) {
          const a = (j * pi) / 4
          cyl(drive, black, i * 0.253, 0.015 + 0.061 * Math.cos(a), 0.061 * Math.sin(a), 0.009, 0.014, 'x', 6)
        }
        for (const d of sides) {
          box(drive, amber, i * 0.19, 0.046, d * 0.153, 0.037, 0.08, 0.008)
          cyl(sleeve, steel, i * 0.115, -0.188, d * 0.073, 0.018, 0.248)
          cyl(sleeve, copper, i * 0.115, -0.119, d * 0.073, 0.03, 0.112)
          cyl(sleeve, black, i * 0.115, -0.253, d * 0.073, 0.026, 0.023)
        }
        box(sleeve, yellow, i * 0.119, -0.177, 0, 0.051, 0.172, 0.12, 0.012)
        for (let k = 0; k < 4; k++) box(sleeve, black, i * 0.145, -0.113 - k * 0.031, 0, 0.009, 0.014, 0.078)
      } else {
        box(drive, blue, i * 0.068, 0.164, 0, 0.267, 0.065, 0.315, 0.019)
        for (let j = -2; j <= 2; j++) box(drive, steel, i * 0.077, 0.201, j * 0.052, 0.207, 0.016, 0.027)
        for (const d of sides) {
          cyl(drive, iron, i * 0.11, -0.179, d * 0.062, 0.035, 0.206)
          cyl(drive, steel, i * 0.11, -0.282, d * 0.062, 0.019, 0.136)
          box(sleeve, blue, i * 0.083, -0.16, d * 0.119, 0.153, 0.211, 0.039, 0.011)
          box(sleeve, cyan, i * 0.099, -0.092, d * 0.141, 0.095, 0.013, 0.008)
        }
        cyl(sleeve, iron, i * 0.121, 0, 0, 0.106, 0.085, 'x')
        cyl(sleeve, yellow, i * 0.171, 0, 0, 0.083, 0.031, 'x', 12)
        cyl(sleeve, steel, i * 0.19, 0, 0, 0.043, 0.018, 'x', 6)
        line(
          drive,
          rubber,
          0.014,
          [i * 0.147, 0.115, -0.124],
          [i * 0.168, -0.112, -0.136],
          [i * 0.089, -0.312, -0.079],
        )
      }
      batch(drive)
      batch(sleeve)
    }
  }
  while (built.battery < Math.min(2, fitted.battery)) {
    const tier = ++built.battery
    const bank = group(bot.body)
    bank.name = 'Battery bank ' + tier
    for (const s of sides) {
      const x = s * 0.218,
        z = tier === 1 ? -0.49 : -0.676
      box(bank, iron, x, 0.5, z + 0.053, 0.144, 0.58, 0.115, 0.016)
      cyl(bank, black, x, 0.5, z, 0.082, 0.555)
      cyl(bank, tier === 1 ? yellow : blue, x, 0.5, z, 0.086, 0.402)
      for (const d of sides) {
        cyl(bank, steel, x, 0.5 + d * 0.206, z, 0.092, 0.032)
        cyl(bank, iron, x, 0.5 + d * 0.253, z, 0.088, 0.048)
        cyl(bank, copper, x, 0.5 + d * 0.288, z, 0.04, 0.034)
      }
      for (let j = 0; j < 3; j++) cyl(bank, rubber, x, 0.35 + j * 0.055, z, 0.09, 0.013)
      box(bank, black, x, 0.575, z - 0.084, 0.063, 0.17, 0.018, 0.005)
      for (let j = 0; j < 5; j++) {
        const light = box(bank, cyan, x, 0.519 + j * 0.028, z - 0.094, 0.043, 0.012, 0.006)
        light.userData.dynamic = true
        ;(bot.chargeBars ??= []).push(light)
      }
      line(bank, rubber, 0.017, [x, 0.79, z], [x, 0.83, z + 0.037], [s * 0.17, 0.765, -0.317])
    }
    batch(bank)
  }
  if (bot.root) {
    built.drive ??= 0
    const drive = fitted.drive || 0
    while (built.drive < Math.min(drive, 2)) {
      const kit = equipmentTemplates()
      bot.limbs.forEach((limb, i) => limb.shin.add(kit.limbs[i].shin.children[built.drive].clone()))
      built.drive++
    }
    Object.assign(built, fitted)
    bot.boltOns ??= []
    parents.forEach((o, j) => bot.boltOns.push(...o.children.slice(before[j])))
  }
}

export function batteryLights(bot, percent) {
  const lights = bot.frame ? bot.frameLights : bot.chargeBars
  if (!lights) return
  const level = Math.ceil(percent / 20)
  for (const [j, lamp] of lights.entries()) {
    lamp.visible = j % 5 < level
    lamp.material = level < 2 ? amber : cyan
  }
}

// Reuse the player's bolted parts across the workforce. A vehicle can be
// reassigned or replayed backwards, so modules must also be removable.
let templates
function equipmentTemplates() {
  if (templates) return templates
  const joint = () => new T.Group()
  templates = { body: joint(), limbs: sides.map((i) => ({ i, arm: joint(), fore: joint(), shin: joint() })) }
  fitHardware(templates, { arms: 2, battery: 2 })
  for (const { i, shin } of templates.limbs) {
    for (let tier = 1; tier <= 2; tier++) {
      const motor = group(shin)
      const x = i * 0.126,
        z = tier === 1 ? -0.076 : 0.045
      cyl(motor, iron, x, -0.245, z, 0.056, 0.285)
      cyl(motor, tier === 1 ? yellow : blue, x, -0.196, z, 0.06, 0.163)
      cyl(motor, steel, x, -0.352, z, 0.035, 0.149)
      for (const d of sides) cyl(motor, black, x, -0.201 + d * 0.086, z, 0.062, 0.015)
      box(motor, cyan, x + i * 0.058, -0.196, z, 0.009, 0.071, 0.019)
      batch(motor)
    }
  }
  return templates
}
export function outfit(bot, id, p, power = 100, now = Infinity) {
  fitPrototype(bot, p.invention)
  p = onFloor(p, now)
  const key = [id, p.arms, p.battery, p.drive].join('/')
  if (bot.outfitKey !== key) {
    bot.outfitKey = key
    const evolved = attachFrame(bot, p, id)
    for (const o of bot.modules || []) o.removeFromParent()
    bot.modules = []
    bot.chargeBars = []
    if (evolved) {
      batteryLights(bot, power)
      return
    }
    const kit = equipmentTemplates()
    function install(dst, src, level) {
      for (const part of src.children.slice(0, level)) {
        const o = part.clone()
        dst.add(o)
        bot.modules.push(o)
        o.traverse((m) => {
          if (m.userData.dynamic) bot.chargeBars.push(m)
        })
      }
    }
    install(bot.body, kit.body, p.battery)
    for (const [j, l] of bot.limbs.entries()) {
      install(l.arm, kit.limbs[j].arm, p.arms)
      install(l.fore, kit.limbs[j].fore, p.arms)
      install(l.shin, kit.limbs[j].shin, p.drive)
    }
    if (!bot.stripe) {
      const tint = white.clone()
      bot.stripe = box(bot.head, tint, 0, 0.264, -0.024, 0.075, 0.016, 0.308, 0.005)
      bot.stripe.rotation.x = 0.12
      bot.stripes = [
        bot.stripe,
        ...bot.limbs.map(({ arm, i }) => box(arm, tint, i * 0.07, 0.137, 0, 0.076, 0.023, 0.24, 0.005)),
      ]
    }
    for (const stripe of bot.stripes) stripe.visible = true
    const serial = Number(String(id).replace('R', ''))
    bot.stripe.material.color.setHSL((serial * 0.618034) % 1, 0.74, 0.54)
  }
  batteryLights(bot, power)
}

let phalanges
// Use the original digit pivots for both the walking servos and ragdoll links.
export function recoveryHands(bot, s) {
  if (s?.raised >= 1) return
  if (!phalanges)
    phalanges = [iron, rubber].map((m) => {
      const segment = new T.Group()
      cyl(segment, steel, 0, 0, 0, 0.019, 0.038, 'z', 12)
      box(segment, m, 0, -0.024, 0, 0.036, 0.045, 0.034, 0.007)
      return segment
    })
  if (!bot.recoveryMeshes) {
    const digits = [],
      hidden = [],
      links = []
    for (const node of [bot.root, ...bot.limbs.map((l) => l.foot)]) {
      const o = node.children.find((c) => c.name === 'contactShadow')
      if (o) hidden.push(o)
    }
    for (const { hand, fingers, i } of bot.limbs) {
      const group = hand.getObjectByName('digits')
      if (!group) continue
      hidden.push(...group.children.filter((c) => c.isMesh))
      for (const [f, finger] of fingers.entries()) {
        let pivot = finger
        for (let j = 0; j < 3; j++) {
          const mesh = phalanges[Number(j === 2)].clone()
          pivot.add(mesh)
          digits.push(mesh)
          links.push({ key: 'digit' + i + ':' + f + ':' + j, pivot, i, j })
          pivot = pivot.children[0]
        }
      }
    }
    bot.recoveryMeshes = { digits, hidden, links }
  }
  for (const o of bot.recoveryMeshes.hidden) o.visible = !s && o.name === 'contactShadow'
  for (const o of bot.recoveryMeshes.digits) o.visible = true
  if (!s) return
  for (const { key, pivot } of bot.recoveryMeshes.links) {
    const node = s.joints[key]
    if (!node) continue
    pivot.quaternion.copy(s.joints[node.parent].q).invert().multiply(node.q)
  }
}
