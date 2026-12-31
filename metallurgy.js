// Effective rectangular webs, not the outer shell dimensions. SI except stress (MPa).
export function section(width, depth) {
  return {
    width,
    depth,
    set: 0,
    crack: 0,
    fatigue: 0,
    peak: 0,
    direction: 0,
    stress: 0,
    broken: false,
    bead: Array(9).fill(0),
  }
}
export function loadSection(p, axial, moment) {
  if (p.broken) return
  const ligament = p.depth * (1 - p.crack)
  const stress = (axial / (p.width * ligament) + (6 * moment) / (p.width * ligament ** 2)) * 1e-6
  p.stress = stress
  const strength = p.strength ?? 1
  const magnitude = Math.abs(stress)
  if (strength < 1 && magnitude > strength * 510) {
    p.broken = true
    p.crack = 1
    return
  }
  const delta = stress - p.peak
  // Count half cycles at reversals with a dead band for contact jitter.
  if (Math.abs(delta) > 6) {
    const sign = Math.sign(delta)
    if (sign !== p.direction) {
      if (p.direction) {
        const range = Math.abs(p.peak - p.start) / strength
        if (range > 70) {
          p.fatigue = Math.min(1, p.fatigue + (range / 230) ** 4 / 900)
          if (p.fatigue >= 1) p.crack = Math.max(p.crack, 0.025)
          if (p.crack) {
            const dk = 1.12 * range * Math.sqrt(Math.PI * p.depth * p.crack)
            if (dk > 4) p.crack += (1.2e-8 * dk ** 3) / p.depth
          }
        }
      }
      p.start = p.peak
      p.direction = sign
    }
    p.peak = stress
  }
  // Irreversible set with isotropic hardening. Use gross stress for overload
  // tearing so a constant force cannot produce frame-rate dependent ratcheting.
  const gross = Math.abs(axial / (p.width * p.depth) + (6 * moment) / (p.width * p.depth ** 2)) * 1e-6
  const plastic = Math.min(1, Math.max(0, (gross / strength - 285) / 385))
  if (plastic > Math.abs(p.set)) p.set = Math.sign(stress) * plastic
  if (plastic > 0.12) p.crack = Math.max(p.crack, (plastic - 0.12) * 0.48)
  if (p.crack >= 0.76 || 1.12 * magnitude * Math.sqrt(Math.PI * p.depth * p.crack) > 56 || plastic >= 1) {
    p.broken = true
    p.crack = 1
  }
}
// Specific enthalpy in equivalent degrees. The phase interval consumes heat
// at constant temperature. These are accelerated game-alloy parameters.
export const temperature = (h) => (h < 1480 ? 20 + h : h < 1830 ? 1500 : h - 330)
export const melt = (h) => Math.max(0, Math.min(1, (h - 1480) / 350))
export function weld(p, index, dt) {
  if (!needsRepair(p) || index < 0 || index >= 9) return
  const h = (p.heat ??= Array(9).fill(0))
  const peak = (p.hottest ??= Array(9).fill(0))
  h[index] = Math.min(3700, h[index] + dt * 9600)
  peak[index] = Math.max(peak[index], h[index])
  p.bead[index] = Math.max(p.bead[index], melt(h[index]))
}
export function cool(p, dt) {
  if (!p.heat) return false
  while (dt > 0) {
    const h = p.heat,
      step = Math.min(1 / 60, dt)
    dt -= step
    const t = h.map(temperature)
    for (let i = 0; i < 9; i++) {
      const exchange = (t[i - 1] ?? 20) + (t[i + 1] ?? 20) - 2 * t[i]
      h[i] = Math.max(0, h[i] + step * (0.34 * exchange + 1.05 * (20 - t[i])))
    }
  }
  if (!p.bead.every((x) => x >= 1) || p.heat.some((h) => melt(h) > 0)) return false
  // The worst local burn-through governs subsequent failure.
  const strength = Math.max(0.15, 1 - Math.max(0, Math.max(...p.hottest) - 2490) / 1330)
  Object.assign(p, section(p.width, p.depth), { strength, repairs: (p.repairs || 0) + 1 })
  delete p.hottest
  delete p.heat
  return true
}
export const needsRepair = (p) => p.broken || p.crack > 0 || Math.abs(p.set) > 0.015 || p.fatigue > 0.1
export function efficiency(parts) {
  let penalty = 0
  for (const p of Object.values(parts || {}))
    penalty += p.broken ? 0.34 : 0.18 * p.crack + 0.09 * Math.abs(p.set)
  return Math.max(0.32, 1 - penalty)
}
