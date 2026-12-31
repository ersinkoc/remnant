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
  const magnitude = Math.abs(stress)
  const delta = stress - p.peak
  // Count half cycles at reversals with a dead band for contact jitter.
  if (Math.abs(delta) > 6) {
    const sign = Math.sign(delta)
    if (sign !== p.direction) {
      if (p.direction) {
        const range = Math.abs(p.peak - p.start)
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
  const plastic = Math.min(1, Math.max(0, (gross - 285) / 385))
  if (plastic > Math.abs(p.set)) p.set = Math.sign(stress) * plastic
  if (plastic > 0.12) p.crack = Math.max(p.crack, (plastic - 0.12) * 0.48)
  if (p.crack >= 0.76 || 1.12 * magnitude * Math.sqrt(Math.PI * p.depth * p.crack) > 56 || plastic >= 1) {
    p.broken = true
    p.crack = 1
  }
}
export function weld(p, index, dt) {
  if (!needsRepair(p) || index < 0 || index >= p.bead.length) return false
  p.bead[index] = Math.min(1, p.bead[index] + dt * 5)
  if (p.bead.every((x) => x >= 1)) {
    Object.assign(p, section(p.width, p.depth), { repairs: (p.repairs || 0) + 1 })
    return true
  }
  return false
}
export const needsRepair = (p) => p.broken || p.crack > 0 || Math.abs(p.set) > 0.015 || p.fatigue > 0.1
export function efficiency(parts) {
  let penalty = 0
  for (const p of Object.values(parts || {}))
    penalty += p.broken ? 0.34 : 0.18 * p.crack + 0.09 * Math.abs(p.set)
  return Math.max(0.32, 1 - penalty)
}
