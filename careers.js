import { accumulate, frameName, design } from './anatomy.js'
import { model, rating, slots, yardLab } from './industry.js'

const reasons = { arms: 'Heavy loads', battery: 'Charge demand', drive: 'Travel time' }
const roles = { arms: 'Heavy lifter', battery: 'Long haul', drive: 'Runner' }
const balanced = { load: 2, draw: 30, distance: 36 }
const serial = (id) => Number(String(id).replace('R', '')) + (String(id).startsWith('R') ? 271 : 0)
function equipment(p) {
  p.capacity = rating('arms', p.arms) + ((p.layout?.arms ?? 2) / 2 - 1)
  p.wh = rating('battery', p.battery)
  p.pace =
    rating('drive', p.drive) * (p.layout?.base === 'wheels' ? 1.13 : p.layout?.base === 'tracks' ? 0.9 : 1)
  p.pay = 3 + (serial(p.id) % 3) + Math.floor(Math.sqrt(p.arms))
  p.wallet = p.earned - p.spent
  return p
}
export function recruit(id) {
  return equipment({
    id,
    jobs: 0,
    earned: 0,
    spent: 0,
    arms: 0,
    battery: 0,
    drive: 0,
    role: 'Apprentice',
    reason: 'Awaiting work',
  })
}
// Compare the job to this chassis. An unavailable design cannot block
// a useful purchase in another branch of the local factory.
export function choice(p, work, lab, at) {
  const pressure = {
    arms: 0.32 + work.load / p.capacity,
    battery: 0.3 + (work.draw * 3) / p.wh,
    drive: 0.32 + work.distance / (24 * p.pace),
  }
  let best,
    waiting,
    unlock = Infinity
  for (const slot of slots) {
    const part = model(lab, slot, p[slot] + 1)
    if (part.ready > at) {
      unlock = Math.min(unlock, part.ready)
      if (!waiting || part.ready < waiting.ready) waiting = part
      continue
    }
    const score = pressure[slot] / ((1 + p[slot] * 0.32) * Math.pow(part.price, 0.32))
    if (!best || score > best.score) best = { ...part, score }
  }
  return { part: best || waiting, unlock, waiting: !best }
}
function settle(p, n, decision, work, at) {
  const { part, waiting } = decision
  const next = { ...p, duty: accumulate(p, work, n), jobs: p.jobs + n, earned: p.earned + n * p.pay }
  if (!waiting && next.earned - p.spent >= part.price) {
    next[part.slot]++
    next.refitWork = next.duty
    next.layout = design(next)
    if (next.layout) {
      next.previousFit = {
        id: p.id,
        arms: p.arms,
        battery: p.battery,
        drive: p.drive,
        refitWork: p.refitWork,
        layout: p.layout,
      }
      next.readyAt = Math.round((at + 1.6) * 10000) / 10000
    }
    next.spent += part.price
    next.last = part.name
    next.lastReason = reasons[part.slot]
  }
  return equipment(next)
}
function describe(p, work, lab, at) {
  const { part, waiting } = choice(p, work, lab, at)
  return {
    ...p,
    role: roles[part.slot],
    part: part.name,
    cost: part.price,
    waiting,
    reason: reasons[part.slot],
  }
}
export function completeJob(p, work, lab, at) {
  return describe(settle(p, 1, choice(p, work, lab, at), work, at), work, lab, at)
}
export function intention(p) {
  if (!p.part) return 'Awaiting dispatch'
  return (p.waiting ? 'Research pending · ' : 'Saving for ') + p.part + ' · ' + p.cost + ' cr · ' + p.reason
}
// Identical jobs can be grouped up to the first affordable upgrade or
// technology release. No callback per job is required for offline catch-up.
function batch(p, work, lab, first, interval, count) {
  const decision = choice(p, work, lab, first)
  const afford = decision.waiting ? Infinity : Math.ceil((decision.part.price - p.wallet) / p.pay)
  const unlock = Math.ceil((decision.unlock - first) / interval)
  const n = Math.max(1, Math.min(count, afford, unlock))
  return { n, next: settle(p, n, decision, work, first + (n - 1) * interval) }
}
export function series(p, count, work, lab, first, interval) {
  while (count > 0) {
    const { n, next } = batch(p, work, lab, first, interval, count)
    p = next
    first += n * interval
    count -= n
  }
  return describe(p, work, lab, first - interval)
}
export function career(id, jobs) {
  return series(recruit(id), jobs, balanced, yardLab, 30, 30)
}
export function profileText(p) {
  return (
    frameName(p) +
    ' / ' +
    p.role +
    ' · ' +
    p.jobs +
    (p.jobs === 1 ? ' delivery' : ' deliveries') +
    ' · ' +
    p.wallet +
    ' cr · ' +
    p.capacity +
    ' load · ' +
    p.wh +
    ' Wh · Drive ' +
    p.drive
  )
}

const cached = new WeakMap()
export function cityRun(w, index, t, base = null, lab = yardLab) {
  const k = 1 + Math.floor(index / 4),
    r = 9 * k
  let run = cached.get(w)
  if (!run || t < run.start || run.lab !== lab || run.base !== base) {
    run = { lab, start: w.born, base, p: base || recruit(w.id), completed: 0 }
    cached.set(w, run)
  }
  const work = {
    load: 1 + ((serial(w.id) + index * 3) % 6),
    draw: 20 + 14 * k + 2 * (serial(w.id) % 7),
    distance: r * 4,
  }
  for (;;) {
    const leg = (2 * r) / ((1.31 + 0.084 * (k % 3)) * run.p.pace),
      period = leg + 4
    const elapsed = Math.max(0, t - run.start)
    if (elapsed >= period * 2) {
      const { n, next } = batch(
        run.p,
        work,
        lab,
        run.start + period * 2 - 2,
        period * 2,
        Math.floor(elapsed / (2 * period)),
      )
      run.start += n * 2 * period
      run.p = next
      run.completed += n
      continue
    }
    const edge = (run.completed % 2) * 2 + Number(elapsed >= period)
    const within = elapsed % period,
      cycle = elapsed + (run.completed % 2) * 2 * period
    const profile =
      elapsed >= period * 2 - 2
        ? completeJob(run.p, work, lab, run.start + period * 2 - 2)
        : describe(run.p, work, lab, t)
    return { r, leg, period, cycle, edge, within, jobs: profile.jobs, profile }
  }
}
