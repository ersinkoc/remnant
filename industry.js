// Each assembly works runs three independent research and production lines.
// Tier dates are absolute world times, so closed tabs never skip a discovery.
export const slots = ['arms', 'battery', 'drive']
export const categories = { arms: 'Lifting', battery: 'Storage', drive: 'Mobility' }
const designs = {
  arms: [
    'Torque servos',
    'Hydraulic lift arms',
    'Composite winches',
    'Tandem pistons',
    'Magnetic grippers',
    'Load-balancing servos',
  ],
  battery: [
    'Twin cell pack',
    'Industrial cell bank',
    'Solid-state cells',
    'Graphene stacks',
    'Ceramic cells',
    'Thermal buffer bank',
  ],
  drive: [
    'Stride motors',
    'Sprint actuators',
    'Adaptive joints',
    'Regenerative drives',
    'Flywheel motors',
    'Traction servos',
  ],
}
const initial = { arms: [7, 22], battery: [8, 20], drive: [9, 18] }
export function factory(c, start) {
  const rates = {
    arms: Math.round(235 - c.ore * 0.32),
    battery: Math.round(251 - c.sunlight * 19),
    drive: Math.round(243 - c.silicon * 0.77),
  }
  return { start, rates, specialty: c.sunlight >= 6 ? 'battery' : 'arms', variant: c.seed % 4 }
}
export const yardLab = factory({ ore: 200, silicon: 85, sunlight: 4, seed: 0 }, 0)
export function rating(slot, tier) {
  if (slot === 'arms') return tier + 1
  if (slot === 'battery') return 100 + 50 * tier + 10 * tier * tier
  // Keep the chassis within its mechanical stride envelope.
  return 1 + (0.54 * tier) / (tier + 4)
}
export function spec(slot, tier) {
  const n = rating(slot, tier)
  return slot === 'arms'
    ? n + (n === 1 ? ' unit' : ' units')
    : slot === 'battery'
      ? n + ' Wh'
      : '+' + Math.round((n - 1) * 100) + '% speed'
}
export function model(lab, slot, tier) {
  const list = designs[slot]
  const n = Math.max(0, tier - 2)
  const local = slot === lab.specialty
  const research = lab.start + n * lab.rates[slot] + n * n * 5
  const ready = research + (n ? 18 + n * 2 + lab.variant : 0)
  const price =
    tier <= 2
      ? initial[slot][tier - 1] - (local ? tier : 0)
      : Math.ceil((10 + tier * tier * 3) * (local ? 0.85 : 1))
  const name = tier <= 2 ? list[tier - 1] : list[2 + ((n - 1 + lab.variant) % 4)] + ' Mk ' + tier
  return { slot, tier, name, price, local, research, ready }
}
export function production(lab, slot, now) {
  if (!lab || now < lab.start) return null
  const elapsed = now - lab.start,
    rate = lab.rates[slot]
  const n = Math.floor((Math.sqrt(rate * rate + 20 * elapsed) - rate) / 10)
  const prototype = model(lab, slot, 2 + n)
  const tier = prototype.ready <= now ? 2 + n : 1 + n
  const next = model(lab, slot, tier + 1)
  const building = now >= next.research
  const start = building ? next.research : model(lab, slot, tier).ready
  const end = building ? next.ready : next.research
  return {
    tier,
    next,
    building,
    seconds: Math.max(0, Math.ceil(end - now)),
    progress: Math.min(1, Math.max(0, (now - start) / (end - start))),
  }
}
