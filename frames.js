import { undercarriage, manipulators, buildBody } from './fabrication.js'
import * as T from 'three'
import {
  V,
  group,
  box,
  cyl,
  mesh,
  line,
  mat,
  black,
  iron,
  steel,
  copper,
  rubber,
  rust,
  white,
  blue,
  yellow,
  amber,
  cyan,
  batch,
  pi,
  sides,
  label,
} from './parts.js'
import { frameSpec } from './anatomy.js'

// Shared assemblies are modelled in joint coordinates. Each bone is scaled
// around its own pivot to end exactly at the next bearing.
const enamel = [yellow, white, blue, rust],
  lens = mat(0x062128, 0.67, 0.15)
const inventory = new Map()
function prefab(key, create) {
  if (!inventory.has(key)) {
    const o = new T.Group()
    create(o)
    batch(o)
    inventory.set(key, o)
  }
  return inventory.get(key).clone()
}
function rod(o, m, r, a, b) {
  const axis = V(...b).sub(V(...a))
  const center = V(...a).addScaledVector(axis, 0.5)
  const part = cyl(o, m, ...center.toArray(), r, axis.length(), 'y', 12)
  part.quaternion.setFromUnitVectors(V(0, 1, 0), axis.normalize())
}
function bearing(o, x, y, z, r, side) {
  cyl(o, black, x, y, z, r, 0.165, 'x')
  for (const [k, m, depth] of [
    [0.93, steel, 0.088],
    [0.78, iron, 0.101],
    [0.54, copper, 0.111],
    [0.41, black, 0.12],
    [0.2, steel, 0.125],
  ]) {
    cyl(o, m, x + side * depth, y, z, r * k, 0.014, 'x', k === 0.2 ? 6 : 20)
  }
  for (let n = 0; n < 6; n++) {
    const a = (pi * n) / 3
    cyl(
      o,
      steel,
      x + side * 0.115,
      y + r * 0.665 * Math.cos(a),
      z + r * 0.665 * Math.sin(a),
      0.008,
      0.012,
      'x',
      6,
    )
  }
}
function grille(o, x, y, z, w, h, n) {
  box(o, black, x, y, z, w, h, 0.018)
  for (let k = 1; k <= n; k++)
    box(
      o,
      steel,
      x,
      y + h * (k / (n + 1) - 0.5),
      z + Math.sign(z) * 0.013,
      w * 0.91,
      h / (2 * n + 2),
      0.016,
    ).rotation.x = 0.32
}
function lensRing(o, x, y, z, r, color = cyan) {
  for (const [m, k, d] of [
    [black, 1, 0],
    [steel, 0.87, 0.014],
    [lens, 0.76, 0.024],
    [color, 0.44, 0.03],
    [black, 0.24, 0.036],
  ]) {
    cyl(o, m, x, y, z + d, r * k, 0.02, 'z', 24)
  }
}
function socketBolts(o, x, y, z, w, h) {
  for (const dx of sides)
    for (const dy of sides) {
      cyl(o, black, x + dx * w, y + dy * h, z, 0.014, 0.006, 'z', 12)
      cyl(o, steel, x + dx * w, y + dy * h, z + 0.005, 0.009, 0.009, 'z', 6)
    }
}
function shell(o, k) {
  const coat = enamel[k]
  box(o, iron, 0, 0.01, 0, 0.53, 0.19, 0.33, 0.045)
  for (let j = 0; j < 6; j++)
    cyl(o, j % 2 ? steel : rubber, 0, 0.131 + j * 0.033, 0, 0.142 + (j % 2) * 0.025, 0.028)
  for (const s of sides) {
    rod(o, steel, 0.033, [s * 0.18, 0.04, 0.11], [s * 0.27, 0.365, 0.096])
    rod(o, black, 0.046, [s * 0.18, 0.04, 0.11], [s * 0.22, 0.19, 0.104])
    line(o, copper, 0.014, [s * 0.17, 0.025, -0.127], [s * 0.276, 0.22, -0.167], [s * 0.242, 0.447, -0.12])
    box(o, coat, s * 0.207, 0.014, 0.163, 0.136, 0.112, 0.064, 0.017)
  }
  if (k === 0) {
    // Wide cast yoke, underslung cab and a deep counterweight.
    box(o, black, 0, 0.48, -0.035, 0.74, 0.385, 0.463, 0.052)
    box(o, coat, 0, 0.553, 0.052, 0.78, 0.225, 0.408, 0.043)
    box(o, iron, 0, 0.325, 0.043, 0.6, 0.135, 0.407, 0.026)
    grille(o, 0, 0.336, 0.25, 0.435, 0.086, 4)
    for (const s of sides) {
      box(o, iron, s * 0.302, 0.55, 0.262, 0.111, 0.227, 0.075, 0.015)
      box(o, amber, s * 0.302, 0.58, 0.303, 0.069, 0.056, 0.014)
      socketBolts(o, s * 0.302, 0.55, 0.301, 0.033, 0.088)
      for (let j = -1; j < 2; j++)
        box(o, black, s * (0.18 + j * 0.027), 0.57, 0.26, 0.013, 0.136, 0.013).rotation.z = -0.49
      rod(o, steel, 0.021, [s * 0.32, 0.24, -0.258], [s * 0.32, 0.694, -0.258])
    }
    box(o, rust, 0, 0.46, -0.32, 0.645, 0.36, 0.19, 0.045)
    grille(o, 0, 0.47, -0.42, 0.51, 0.22, 6)
  } else if (k === 1) {
    // Suspended V-shaped rib cage with a narrow waist.
    box(o, black, 0, 0.506, -0.011, 0.346, 0.54, 0.27, 0.078)
    for (const s of sides) {
      const spar = group(o, s * 0.211, 0.518, 0)
      spar.rotation.z = -s * 0.39
      box(spar, coat, 0, 0, 0, 0.169, 0.555, 0.33, 0.04)
      for (let j = 0; j < 5; j++) box(spar, iron, 0, -0.17 + j * 0.049, 0.155, 0.135, 0.021, 0.044)
      box(spar, cyan, 0, 0.157, 0.167, 0.077, 0.074, 0.018)
      socketBolts(spar, 0, 0.058, 0.17, 0.052, 0.161)
      rod(o, steel, 0.023, [s * 0.15, 0.148, -0.07], [s * 0.376, 0.68, -0.147])
      box(o, blue, s * 0.18, 0.58, -0.217, 0.126, 0.57, 0.157, 0.023).rotation.x = -0.24
      box(o, steel, s * 0.18, 0.805, -0.342, 0.116, 0.351, 0.033).rotation.x = -0.42
    }
    box(o, iron, 0, 0.624, 0.153, 0.245, 0.201, 0.068, 0.018)
    grille(o, 0, 0.439, 0.14, 0.133, 0.16, 6)
  } else if (k === 2) {
    // Pressure vessel and paired vertical accumulator stacks.
    cyl(o, iron, 0, 0.495, 0, 0.286, 0.493, 'y', 16)
    for (let j = 0; j < 5; j++) cyl(o, j === 2 ? copper : coat, 0, 0.311 + j * 0.094, 0, 0.31, 0.073, 'y', 16)
    for (const s of sides) {
      cyl(o, black, s * 0.237, 0.583, -0.295, 0.131, 0.766)
      cyl(o, coat, s * 0.237, 0.599, -0.295, 0.138, 0.562)
      for (let n = 0; n < 5; n++) cyl(o, steel, s * 0.237, 0.349 + n * 0.125, -0.295, 0.142, 0.019)
      cyl(o, copper, s * 0.237, 0.985, -0.295, 0.071, 0.059)
      line(
        o,
        rubber,
        0.025,
        [s * 0.237, 1, -0.295],
        [s * 0.19, 1.076, -0.286],
        [s * 0.105, 0.992, -0.221],
        [s * 0.086, 0.71, -0.197],
      )
      box(o, cyan, s * 0.237, 0.583, -0.435, 0.031, 0.298, 0.012)
    }
    box(o, black, 0, 0.5, 0.296, 0.26, 0.347, 0.067, 0.028)
    lensRing(o, 0, 0.414, 0.33, 0.064, amber)
    socketBolts(o, 0, 0.5, 0.333, 0.103, 0.15)
  } else {
    // Offset survey console and rack of removable instruments.
    box(o, iron, 0, 0.476, 0, 0.526, 0.427, 0.32, 0.022)
    box(o, white, -0.134, 0.563, 0, 0.31, 0.342, 0.417, 0.027)
    box(o, coat, 0.19, 0.437, 0, 0.244, 0.315, 0.394, 0.033)
    grille(o, 0.18, 0.43, 0.205, 0.157, 0.145, 5)
    socketBolts(o, -0.134, 0.563, 0.21, 0.122, 0.129)
    grille(o, -0.163, 0.665, 0.211, 0.174, 0.07, 4)
    box(o, black, 0, 0.48, -0.26, 0.545, 0.434, 0.182, 0.026)
    for (let j = -2; j <= 2; j++) {
      const h = 0.32 + (j + 2) * 0.063
      cyl(o, j % 2 ? copper : steel, j * 0.098, 0.294 + h / 2, -0.372, 0.038, h)
      cyl(o, black, j * 0.098, 0.294 + h, -0.372, 0.046, 0.048)
    }
    rod(o, steel, 0.031, [-0.28, 0.422, -0.2], [-0.32, 0.865, -0.212])
    box(o, yellow, -0.328, 0.872, -0.216, 0.201, 0.134, 0.152, 0.017)
    lensRing(o, -0.328, 0.872, -0.13, 0.052, amber)
  }
}
function optics(o, k) {
  if (k === 0) {
    box(o, iron, 0, 0.061, 0, 0.462, 0.17, 0.252, 0.038)
    box(o, yellow, 0, 0.159, -0.008, 0.505, 0.06, 0.317, 0.014)
    box(o, black, 0, 0.077, 0.134, 0.424, 0.093, 0.025)
    socketBolts(o, 0, 0.077, 0.149, 0.198, 0.033)
    for (let j = -3; j <= 3; j++) box(o, j % 2 ? amber : cyan, j * 0.053, 0.079, 0.153, 0.037, 0.036, 0.012)
  } else if (k === 1) {
    box(o, white, 0, 0.099, -0.037, 0.223, 0.201, 0.404, 0.055).rotation.x = 0.19
    box(o, black, 0, 0.075, 0.132, 0.289, 0.083, 0.176, 0.027)
    box(o, cyan, 0, 0.075, 0.221, 0.245, 0.016, 0.018)
    for (const s of sides) rod(o, steel, 0.013, [s * 0.098, 0.156, -0.091], [s * 0.153, 0.232, -0.324])
  } else if (k === 2) {
    cyl(o, blue, 0, 0.111, 0, 0.173, 0.25)
    cyl(o, steel, 0, 0.234, 0, 0.182, 0.038)
    cyl(o, black, 0, 0.264, 0, 0.145, 0.034)
    lensRing(o, 0, 0.119, 0.172, 0.12)
    for (const s of sides) cyl(o, copper, s * 0.174, 0.099, 0, 0.069, 0.054, 'x')
  } else {
    box(o, iron, 0, 0.106, 0, 0.278, 0.215, 0.225, 0.03)
    lensRing(o, -0.072, 0.125, 0.129, 0.091)
    lensRing(o, 0.087, 0.109, 0.131, 0.052, amber)
    rod(o, black, 0.011, [0.111, 0.176, -0.081], [0.177, 0.436, -0.139])
    cyl(o, amber, 0.177, 0.428, -0.139, 0.021, 0.041)
  }
}

function actuator(o, k, s, fore) {
  const coat = enamel[k]
  bearing(o, 0, 0, 0, k === 0 ? 0.139 : 0.095, s)
  if (k === 0) {
    box(o, iron, 0, -0.196, 0, 0.181, 0.321, 0.218, 0.039)
    if (!fore) {
      box(o, coat, s * 0.056, 0.071, 0, 0.221, 0.209, 0.366, 0.032)
      box(o, black, s * 0.057, 0.195, 0, 0.204, 0.044, 0.305)
      for (const d of sides) box(o, amber, s * 0.063, 0.095, d * 0.184, 0.131, 0.034, 0.016)
    } else {
      box(o, coat, s * 0.044, -0.185, 0, 0.217, 0.261, 0.257, 0.031)
      grille(o, s * 0.04, -0.185, 0.134, 0.137, 0.127, 5)
      socketBolts(o, s * 0.044, -0.185, 0.129, 0.082, 0.102)
    }
    for (const d of sides) {
      cyl(o, steel, s * 0.12, -0.219, d * 0.083, 0.029, 0.265)
      cyl(o, black, s * 0.12, -0.152, d * 0.083, 0.041, 0.161)
      cyl(o, copper, s * 0.12, -0.237, d * 0.083, 0.041, 0.023)
    }
  } else if (k === 1) {
    for (const d of sides) {
      rod(o, steel, 0.025, [d * 0.048, -0.032, -0.051], [d * 0.039, -0.361, 0.026])
      rod(o, iron, 0.037, [d * 0.048, -0.032, -0.051], [d * 0.046, -0.158, -0.026])
    }
    box(o, white, 0, -0.133, 0.063, 0.151, 0.222, 0.089, 0.021).rotation.x = 0.16
    box(o, blue, s * 0.082, -0.176, -0.016, 0.031, 0.298, 0.135, 0.014).rotation.x = -0.19
    box(o, cyan, 0, -0.111, 0.118, 0.049, 0.097, 0.012)
    line(
      o,
      black,
      0.012,
      [s * 0.035, -0.036, -0.074],
      [s * 0.06, -0.212, -0.116],
      [s * 0.026, -0.355, -0.031],
    )
  } else if (k === 2) {
    cyl(o, black, 0, -0.201, 0, 0.079, 0.337)
    cyl(o, coat, 0, -0.187, 0, fore ? 0.115 : 0.107, 0.209)
    for (let n = 0; n < 6; n++) cyl(o, n === 2 ? copper : steel, 0, -0.092 - n * 0.039, 0, 0.119, 0.012)
    if (!fore) cyl(o, blue, s * 0.115, 0.001, 0, 0.149, 0.112, 'x')
    for (const d of sides)
      line(
        o,
        rubber,
        0.018,
        [s * 0.071, -0.034, d * 0.061],
        [s * 0.131, -0.19, d * 0.066],
        [s * 0.064, -0.34, d * 0.022],
      )
  } else {
    box(o, steel, 0, -0.204, 0, 0.108, 0.342, 0.109, 0.013)
    box(o, s > 0 ? rust : yellow, s * 0.058, -0.184, 0, 0.123, 0.216, 0.188, 0.021)
    for (const d of sides) cyl(o, copper, -s * 0.066, -0.193, d * 0.065, 0.02, 0.322)
    if (fore && s > 0) {
      cyl(o, black, 0.126, -0.23, -0.01, 0.058, 0.277)
      cyl(o, steel, 0.126, -0.384, -0.01, 0.023, 0.103)
      cyl(o, amber, 0.126, -0.44, -0.01, 0.018, 0.02)
    } else if (!fore && s < 0) box(o, white, s * 0.131, -0.063, 0, 0.097, 0.212, 0.244, 0.017)
    line(
      o,
      rubber,
      0.022,
      [s * 0.096, -0.026, -0.07],
      [s * 0.154, -0.231, -0.124],
      [s * 0.041, -0.339, -0.024],
    )
  }
  cyl(o, iron, 0, -0.342, 0, 0.077, 0.068)
  if (fore) cyl(o, copper, 0, -0.354, 0, 0.082, 0.022)
}
function suspension(o, k, s, lower) {
  bearing(o, 0, 0, 0, k === 0 ? 0.139 : 0.105, s)
  const coat = enamel[k]
  if (k === 0) {
    box(o, iron, 0, -0.233, 0, 0.262, 0.376, 0.267, 0.045)
    box(o, coat, 0, -0.187, 0.096, 0.292, 0.283, 0.162, 0.024)
    for (let n = 0; n < 4; n++) box(o, black, 0, -0.108 - n * 0.04, 0.179, 0.214, 0.019, 0.018)
    box(o, steel, 0, -0.357, 0, 0.28, 0.05, 0.278, 0.011)
    socketBolts(o, 0, -0.187, 0.177, 0.123, 0.114)
    for (const d of sides) {
      cyl(o, iron, d * 0.09, -0.24, -0.144, 0.044, 0.18)
      cyl(o, copper, d * 0.09, -0.292, -0.144, 0.046, 0.017)
    }
    for (const d of sides) cyl(o, steel, d * 0.096, -0.265, -0.149, 0.033, 0.308)
  } else if (k === 1) {
    // Split wishbones and a long trailing spring instead of leg armour.
    for (const d of sides) {
      rod(o, iron, 0.033, [d * 0.07, -0.018, 0.027], [d * 0.033, -0.44, -0.02])
      rod(o, white, 0.048, [d * 0.07, -0.018, 0.027], [d * 0.058, -0.148, 0.012])
    }
    rod(o, steel, 0.029, [0, -0.019, -0.034], [0, -0.423, -0.073])
    line(o, blue, 0.024, [0, -0.07, -0.065], [0, -0.243, -0.179], [0, -0.402, -0.067], [0, -0.45, 0])
    if (lower) {
      box(o, white, 0, -0.137, 0.083, 0.167, 0.236, 0.071, 0.016).rotation.x = 0.13
      grille(o, 0, -0.097, 0.125, 0.118, 0.074, 3)
    }
    box(o, cyan, s * 0.079, -0.108, 0.044, 0.013, 0.081, 0.017)
  } else if (k === 2) {
    cyl(o, iron, 0, -0.226, 0, 0.102, 0.41)
    cyl(o, blue, 0, -0.171, 0, 0.125, 0.246)
    for (let j = 0; j < 4; j++) cyl(o, rubber, 0, -0.281 - 0.036 * j, 0, 0.116, 0.017)
    cyl(o, steel, 0, -0.271, 0, 0.132, 0.029)
    box(o, white, 0, -0.154, 0.12, 0.136, 0.208, 0.057, 0.018)
    socketBolts(o, 0, -0.154, 0.148, 0.049, 0.078)
    if (lower) box(o, black, 0, -0.219, -0.129, 0.136, 0.224, 0.091, 0.022)
  } else {
    box(o, black, 0, -0.222, 0, 0.136, 0.414, 0.166, 0.021)
    for (const d of sides) {
      cyl(o, steel, d * 0.083, -0.261, 0.045, 0.02, 0.342)
      cyl(o, copper, d * 0.083, -0.142, 0.045, 0.033, 0.16)
    }
    box(o, rust, s * 0.053, -0.163, -0.071, 0.177, 0.211, 0.106, 0.019)
    box(o, white, 0, -0.047, 0.098, 0.161, 0.161, 0.064, 0.019).rotation.x = -0.16
    for (let j = 0; j < 3; j++) box(o, yellow, 0, -0.265 - j * 0.029, 0.085, 0.133, 0.012, 0.02)
  }
  cyl(o, black, 0, -0.419, 0, 0.078, 0.073)
}
function shoe(o, k, s) {
  const width = [0.354, 0.208, 0.304, 0.25][k]
  bearing(o, 0, 0, 0, 0.076, s)
  box(o, iron, 0, -0.058, 0.026, width * 0.84, 0.098, 0.313, 0.019)
  for (const d of sides) {
    const z = d === 1 ? 0.172 : -0.121
    box(o, rubber, 0, -0.121, z, width, 0.06, d === 1 ? 0.221 : 0.151, 0.016)
    box(o, enamel[k], 0, -0.063, z, width * 0.95, 0.072, d === 1 ? 0.203 : 0.136, 0.018)
    for (let n = -2; n <= 2; n++)
      box(o, black, n * width * 0.18, -0.081, z + d * (d === 1 ? 0.102 : 0.068), 0.019, 0.051, 0.018)
  }
  if (k === 1) rod(o, steel, 0.023, [0, 0.037, -0.015], [0, -0.084, -0.191])
  if (k === 0) box(o, steel, 0, -0.026, 0.156, 0.284, 0.037, 0.143, 0.009)
}

export function stockMeshes(bot) {
  const nodes = [bot.body, bot.head]
  for (const l of bot.limbs) nodes.push(l.arm, l.fore, l.thigh, l.shin, l.foot)
  for (const node of nodes)
    for (const obj of node.children) {
      if (obj === bot.head) continue
      if (obj.isMesh && obj.material.transparent && node !== bot.head && node !== bot.body) continue
      obj.userData.originalFrame = true
    }
  return nodes
}
export function attachFrame(bot, p, id) {
  const f = frameSpec(p, id)
  const key = f ? [id, f.kind, f.tool, f.legs, f.head, p.arms, p.drive, p.battery].join('/') : null
  if ((bot.frameKey ?? null) === key) return !!f
  bot.frameKey = key
  bot.step = null
  for (const set of bot.motor?.sets || []) {
    set.belt?.pads.dispose()
    set.belt?.bars.dispose()
  }
  bot.motor = null
  bot.helpers = []
  const rolling = f && f.layout.base !== 'legs'
  for (const { thigh, shin, foot } of bot.limbs) thigh.visible = shin.visible = foot.visible = !rolling
  for (const g of bot.frameParts || []) g.removeFromParent()
  bot.frameParts = []
  bot.frame = f
  bot.frameLights = []
  const nodes = [bot.body, bot.head, ...bot.limbs.flatMap((l) => [l.arm, l.fore, l.thigh, l.shin, l.foot])]
  for (const node of nodes)
    for (const obj of node.children)
      if (obj.userData.originalFrame) {
        if (obj.userData.wasVisible === undefined) obj.userData.wasVisible = obj.visible
        obj.visible = !f && obj.userData.wasVisible
      }
  for (const stripe of bot.stripes || []) stripe.visible = !f
  if (bot.frameLabel) bot.frameLabel.visible = !!f
  if (!f) {
    bot.head.position.set(0, 0.87, 0)
    return false
  }
  const { kind: k, tool, legs, head, build } = f
  const mount = (node, o) => {
    bot.frameParts.push(o)
    node.add(o)
    return o
  }
  if (rolling) bot.motor = undercarriage(bot, f, mount, prefab)
  bot.helpers = manipulators(bot, f, mount, prefab)
  const custom = f.level >= 5
  if (custom) buildBody(bot, f, mount, prefab)
  else {
    const chest = mount(
      bot.body,
      prefab('body' + k, (o) => shell(o, k)),
    )
    chest.scale.set(f.torso, f.axle / [0.553, 0.615, 0.54, 0.52][k], build)
  }
  bot.head.position.set(0, f.height, k === 1 ? 0.061 : 0.015)
  const face = mount(
    bot.head,
    prefab('head' + head, (o) => optics(o, head)),
  )
  face.scale.setScalar(0.91 + 0.14 * f.variation)
  const spine = mount(
    bot.body,
    prefab('spine', (o) => {
      cyl(o, black, 0, 0.5, 0, 0.079, 1)
      for (let n = 0; n < 5; n++) cyl(o, steel, 0, 0.085 + n * 0.2, 0, 0.093, 0.088)
    }),
  )
  spine.position.y = f.axle
  spine.scale.y = f.height - f.axle + 0.045
  // The number plate stays readable when a pooled train changes operators.
  if (bot.frameId !== id) {
    if (bot.frameLabel) {
      const o = bot.frameLabel
      o.removeFromParent()
      o.geometry.dispose()
      o.material.map.dispose()
      o.material.dispose()
    }
    bot.frameLabel = label(bot.body, String(id), 0, 0, 0, 0.216, 0.085, '#ffdea4')
    bot.frameId = id
  }
  const badge = bot.frameLabel
  badge.position.set(0, f.axle, custom ? 0.278 : [0.268, 0.203, 0.349, 0.221][k] * build)
  const plate = mount(
    bot.body,
    prefab('badge', (o) => box(o, black, 0, 0, 0, 0.221, 0.095, 0.013, 0.005)),
  )
  plate.position.copy(badge.position)
  plate.position.z -= 0.01
  const rack = mount(
    bot.body,
    prefab('rack' + k, (o) => {
      box(o, iron, 0, 0, 0, 0.29, 0.208, 0.113, 0.024)
      for (let j = 0; j < 5; j++) box(o, black, 0, -0.076 + 0.038 * j, -0.06, 0.213, 0.03, 0.016)
      for (const s of sides) cyl(o, copper, s * 0.127, 0, -0.044, 0.013, 0.191)
    }),
  )
  rack.position.set(0, f.axle + 0.076, custom ? -0.433 : [-0.447, -0.293, -0.321, -0.396][k] * build)
  for (let n = 0; n < 5; n++) {
    const lamp = prefab('lamp', (o) => box(o, cyan, 0, 0, 0, 0.16, 0.014, 0.013))
    lamp.position.set(0, -0.076 + n * 0.038, -0.073)
    rack.add(lamp)
    bot.frameLights.push(lamp.children[0])
  }
  for (const limb of bot.limbs) {
    const { arm, fore, thigh, shin, foot, i } = limb
    const cross = mount(
      bot.body,
      prefab('axle' + i, (o) => {
        cyl(o, iron, i * 0.5, 0, 0, 0.071, 1, 'x')
        for (let j = 0; j < 5; j++)
          cyl(o, j % 2 ? steel : rubber, i * (0.71 + j * 0.052), 0, 0, 0.094, 0.035, 'x')
      }),
    )
    cross.position.y = f.axle
    cross.scale.x = f.shoulder
    const upper = mount(
      arm,
      prefab('arm' + tool + i, (o) => actuator(o, tool, i, false)),
    )
    const lower = mount(
      fore,
      prefab('fore' + tool + i, (o) => actuator(o, tool, i, true)),
    )
    if (!rolling) {
      const leg = mount(
        thigh,
        prefab('thigh' + legs + i, (o) => suspension(o, legs, i, false)),
      )
      const calf = mount(
        shin,
        prefab('shin' + legs + i, (o) => suspension(o, legs, i, true)),
      )
      mount(
        foot,
        prefab('foot' + legs + i, (o) => shoe(o, legs, i)),
      )
      leg.scale.set(build, f.thigh / 0.46, build)
      calf.scale.set(build, f.shin / 0.46, build)
    }
    const gauge = build * (1 + 0.07 * Math.tanh(f.armGrade / 6))
    upper.scale.set(gauge, f.upper / 0.384, gauge)
    lower.scale.set(gauge, f.lower / 0.371, gauge)

    limb.casing = lower
    if (f.level >= 6) {
      const brace = mount(
        arm,
        prefab('brace' + tool + i, (o) => {
          for (const z of [-1, 1]) {
            rod(o, steel, 0.016, [i * 0.115, -0.061, z * 0.111], [i * 0.117, -0.309, z * 0.058])
            rod(o, black, 0.026, [i * 0.115, -0.061, z * 0.111], [i * 0.116, -0.187, z * 0.084])
          }
        }),
      )
      brace.scale.copy(upper)
    }
    const tubes = Math.min(3, Math.floor(f.bankGrade / 2))
    for (let j = 0; j < tubes; j++) {
      const cell = mount(
        bot.body,
        prefab('vessel' + k, (o) => {
          cyl(o, iron, 0, 0, 0, 0.055, 0.448)
          cyl(o, enamel[k], 0, 0, 0, 0.062, 0.337)
          for (const d of sides) cyl(o, steel, 0, d * 0.171, 0, 0.067, 0.028)
          cyl(o, copper, 0, 0.241, 0, 0.031, 0.062)
        }),
      )
      cell.position.set(
        i * (0.181 + 0.074 * (j % 2)),
        0.405 + j * 0.045,
        -[0.504, 0.314, 0.479, 0.451][k] - 0.126 * j,
      )
      cell.scale.y = 0.8 + f.maturity * 0.35
    }
    if (!rolling && f.level >= 9) {
      const guards = mount(
        thigh,
        prefab('rail' + legs + i, (o) => {
          const w = [0.169, 0.119, 0.149, 0.126][legs]
          rod(o, iron, 0.021, [i * w, -0.127, 0.053], [i * w, -0.333, 0.053])
          for (const y of [-0.132, -0.326]) cyl(o, copper, i * (w - 0.036), y, 0.053, 0.032, 0.106, 'x')
        }),
      )
      guards.scale.set(build, f.thigh / 0.46, build)
    }
    if (f.level >= 8) {
      const mast = mount(
        bot.head,
        prefab('mast' + i, (o) => {
          rod(o, steel, 0.009, [0, 0, 0], [0.045 * i, 0.258, -0.069])
          cyl(o, amber, 0.045 * i, 0.26, -0.069, 0.013, 0.032)
        }),
      )
      mast.position.set(0.085 * i, 0.166, -0.08)
      mast.scale.y = (i === 1 ? 0.55 : 1) * (0.64 + f.variation)
    }
  }
  return true
}
