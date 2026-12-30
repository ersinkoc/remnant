// Work is recorded at settlement, including batches of offline deliveries.
// A refit samples it once. Accepting a new job never swaps a chassis mid-stride.
export function accumulate(p, work, n = 1) {
  const prior = p.duty
  return {
    lifts: (prior?.lifts || 0) + n * work.load,
    draw: (prior?.draw || 0) + n * work.draw,
    travel: (prior?.travel || 0) + n * work.distance,
    service: (prior?.service || 0) + n * (work.service || 0),
    runs: (prior?.runs || 0) + n,
  }
}
// Search the feasible running gear, load distribution and manipulator count
// independently. Only the winning bill of materials is sent to fabrication.
export function design(p, id = p.id) {
  const a = p.arms || 0,
    b = p.battery || 0,
    d = p.drive || 0,
    level = a + b + d
  if (level < 3) return null
  const serial = Number(String(id ?? 7).replace('R', '')) || 7
  const v = (Math.imul(serial, 2654435761) >>> 0) / 4294967296
  const w = p.refitWork,
    n = w?.runs || 1
  const load = Math.tanh((w ? w.lifts / n : a * 2) / 5),
    range = Math.tanh((w ? w.travel / n : d * 20) / 65)
  const work = w ? w.service / n : 0,
    drain = Math.tanh((w ? w.draw / n : b * 19) / 60)
  const options = [
    ['legs', 0.83 + work * 1.77 + drain * 0.39 + (1 - load) * 0.33],
    ['tracks', 2.45 * load + (0.22 * a) / level - 0.58 * range - 0.24 * drain],
    ['wheels', 2.21 * range + (0.42 * d) / level + 0.25 * drain - 0.36 * load],
  ]
  const base = options.sort((x, y) => y[1] - x[1])[0][0]
  const demand = load * 1.45 + work * 2.35 + (a / level) * 0.4
  let arms = 2,
    best = -Infinity
  for (let pairs = 1; pairs <= 3; pairs++) {
    if (pairs > 1 && a < pairs - 1) continue
    const utility = Math.min(demand, pairs * 0.94) - pairs * (0.18 + 0.13 * range + 0.08 * drain)
    if (utility > best) {
      best = utility
      arms = pairs * 2
    }
  }
  const span = 0.28 + 0.058 * load + 0.026 * v
  const gauge = 0.29 + 0.06 * load + 0.02 * v
  const axles = Math.round(2 + load * 1.4 + v * 0.45)
  const rollers = Math.round(3 + load + drain + v)
  const radius = base === 'tracks' ? 0.146 + 0.048 * load : Math.min(0.23, (span / (axles - 1)) * 0.92)
  const ribs = 2 + Math.round(3 * drain + 2 * load + v)
  const deck = 0.79 + 0.11 * drain + 0.07 * range + 0.025 * v
  const efficiency = base === 'tracks' ? 1.09 : base === 'wheels' ? 0.81 : 1
  const reason =
    base === 'tracks'
      ? 'Load stability'
      : base === 'wheels'
        ? 'Route distance'
        : work > 0.3
          ? 'Service access'
          : 'Ground clearance'
  const code =
    (base === 'tracks' ? 'T' + rollers : base === 'wheels' ? 'W' + axles * 2 : 'B2') +
    '-' +
    arms +
    'A-' +
    Math.round(gauge * 1000)
  return {
    base,
    arms,
    efficiency,
    span,
    gauge,
    axles,
    rollers,
    radius,
    ribs,
    deck,
    reason,
    code,
    load,
    range,
    work,
    drain,
  }
}
export function designText(p) {
  const l = p.layout || design(p)
  if (!l) return 'Stock walker'
  return (
    (l.base === 'tracks' ? 'Tracks' : l.base === 'wheels' ? l.axles * 2 + ' wheels' : 'Legs') +
    ' · ' +
    l.arms +
    ' arms'
  )
}
export function onFloor(p, time) {
  return p.previousFit && time < p.readyAt ? p.previousFit : p
}

export function frameSpec(p, id = p.id) {
  const a = p.arms || 0,
    b = p.battery || 0,
    d = p.drive || 0,
    level = a + b + d
  if (level < 3) return null
  const serial = Number(String(id ?? 7).replace('R', '')) || 7
  const variation = (Math.imul(serial, 2654435761) >>> 0) / 4294967296
  const w = p.refitWork,
    n = w?.runs || 1
  const scores = [
    (0.52 * a) / level + (w ? w.lifts / n / 5 : a / level),
    (0.52 * d) / level + (w ? w.travel / n / 60 : d / level),
    (0.52 * b) / level + (w ? w.draw / n / 50 : b / level),
    w ? (w.service / n) * 5 : 0,
  ]
  const kind = scores.indexOf(Math.max(...scores))
  const layout = p.layout || design(p, id)
  const maturity = level / (level + 7),
    v = variation - 0.5
  const shoulder = [0.514, 0.36, 0.435, 0.399][kind] + v * 0.034
  const hip = [0.218, 0.148, 0.192, 0.171][kind] + v * 0.018
  const thigh = [0.41, 0.551, 0.447, 0.47][kind] + v * 0.044
  const shin = [0.382, 0.586, 0.444, 0.496][kind] + v * 0.045
  const upper = [0.42, 0.47, 0.387, 0.392][kind] + v * 0.029
  const lower = [0.431, 0.462, 0.411, 0.489][kind] + v * 0.031
  return {
    name: layout.code,
    layout,
    kind,
    level,
    variation,
    maturity,
    shoulder,
    hip,
    thigh,
    shin,
    upper,
    lower,
    height: [0.736, 0.921, 0.84, 0.787][kind] + v * 0.045,
    axle: [0.526, 0.603, 0.58, 0.553][kind],
    torso: 0.8 + 0.32 * layout.load + 0.09 * layout.drain + v * 0.055,
    build: 0.84 + 0.19 * maturity + 0.12 * variation,
    stance: hip + [0.028, 0.021, 0.029, 0.016][kind],
    gait: [0.85, 1.19, 0.96, 1.03][kind],
    rake: [0.055, 0.128, 0.03, 0.095][kind],
    tool: kind === 3 ? 3 : a >= d + 2 ? 0 : d >= a + 3 ? 1 : kind,
    legs: kind === 3 ? 3 : a > d + 3 ? 0 : d > a + 3 ? 1 : kind,
    head:
      layout.work > 0.35
        ? 3
        : layout.drain > 0.82
          ? 2
          : layout.range > 0.71
            ? 1
            : layout.load > 0.72
              ? 0
              : kind,
    armGrade: a,
    legGrade: d,
    bankGrade: b,
  }
}
export function frameName(p) {
  return frameSpec(p)?.name || 'Standard'
}

// Keep the bottom of the kinematic capsule on the floor when a chassis
// changes height. Shoulder attachments are outside the central hull.
export function hull(bot, collider, stockCenter) {
  const f = bot.frame
  if (!f) return stockCenter
  const rolling = f.layout.base !== 'legs'
  const center =
    ((rolling ? f.layout.deck : 0.097 + f.thigh + f.shin) + f.height + [0.19, 0.206, 0.28, 0.216][f.head]) / 2
  if (bot.hullFrame !== f) {
    bot.hullFrame = f
    const radius = rolling ? 0.397 : [0.393, 0.305, 0.36, 0.33][f.kind]
    collider.setRadius(radius)
    collider.setHalfHeight(center - radius - 0.003)
  }
  return center
}
