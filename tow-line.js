import { Vector3 as V } from 'three'
import { friction, payout, arcLength, resolveContacts } from './rope-contact.js'
const axes = ['x', 'y', 'z']
export function bounds(o, pad = 0.035) {
  const d = o.d ?? o.w
  return {
    lo: new V(o.x - o.w - pad, (o.bottom ?? 0) - pad, o.z - d - pad),
    hi: new V(o.x + o.w + pad, o.h + pad, o.z + d + pad),
  }
}
// Slab test across the entire segment, including thin posts between cable particles.
export function crosses(a, b, box) {
  let near = 0,
    far = 1
  for (const k of axes) {
    const v = b[k] - a[k],
      min = box.lo[k] + 1e-6,
      max = box.hi[k] - 1e-6
    if (Math.abs(v) < 1e-8) {
      if (a[k] <= min || a[k] >= max) return false
    } else {
      const u = (min - a[k]) / v,
        w = (max - a[k]) / v
      near = Math.max(near, Math.min(u, w))
      far = Math.min(far, Math.max(u, w))
      if (near >= far) return false
    }
  }
  return true
}
// Search both sides, the top, and the underside of an elevated object.
// The free coordinate slides along the contact edge rather than snapping to a vertex.
function detour(a, b, box) {
  let best = Infinity,
    route
  for (const k of axes) {
    const [u, v] = axes.filter((h) => h !== k)
    const points = []
    for (const i of [box.lo, box.hi])
      for (const j of [box.lo, box.hi]) {
        const p = new V()
        p[u] = i[u]
        p[v] = j[v]
        const da = Math.hypot(p[u] - a[u], p[v] - a[v]),
          db = Math.hypot(p[u] - b[u], p[v] - b[v])
        p[k] = Math.max(box.lo[k], Math.min(box.hi[k], a[k] + ((b[k] - a[k]) * da) / Math.max(1e-6, da + db)))
        if (p.y >= 0.057) {
          p.edge = k
          p.box = box
          points.push(p)
        }
      }
    for (const p of points)
      for (const q of points) {
        const d = a.distanceTo(p) + p.distanceTo(q) + q.distanceTo(b)
        if (d < best && !crosses(a, p, box) && !crosses(p, q, box) && !crosses(q, b, box)) {
          route = p === q ? [p] : [p, q]
          best = d
        }
      }
  }
  return route
}
export function cableLoad(length, rest, speed) {
  return length > rest ? Math.max(0, 1450 * (length - rest) + 75 * speed) : 0
}
export class TowLine {
  constructor(boxes) {
    this.boxes = boxes.map((o) => bounds(o))
    this.pins = []
    this.load = 0
    this.nodes = []
  }
  path(a, b) {
    const path = [a, ...this.pins, b]
    // Slide contacts along their supporting edges to balance tangential tension.
    for (let n = 0; n < 3; n++)
      for (let i = 1; i < path.length - 1; i++) {
        const p = path[i],
          k = p.edge,
          prev = path[i - 1],
          next = path[i + 1]
        const radial = (q) => Math.sqrt(Math.max(0, p.distanceToSquared(q) - (p[k] - q[k]) ** 2))
        const da = radial(prev),
          db = radial(next)
        if (da + db > 1e-6)
          p[k] = Math.max(
            k === 'y' ? 0.065 : -Infinity,
            p.box.lo[k],
            Math.min(p.box.hi[k], (db * prev[k] + da * next[k]) / (da + db)),
          )
      }
    const blocked = (p, q) => this.boxes.find((box) => crosses(p, q, box))
    for (let i = 1; i < path.length - 1;) {
      if (!blocked(path[i - 1], path[i + 1])) path.splice(i, 1)
      else i++
    }
    for (let i = 1; i < path.length; i++) {
      const box = blocked(path[i - 1], path[i])
      if (!box) continue
      const via = detour(path[i - 1], path[i], box)
      if (!via || path.length > 32) {
        this.jammed = true
        return []
      }
      path.splice(i, 0, ...via)
      i--
    }
    this.jammed = false
    this.pins = path.slice(1, -1)
    return path
  }
  update(a, b, reel, dt, movers = [], gust = 0, grip = null) {
    this.guided = null
    this.hits = new Map()
    const lastLoad = this.load
    this.contacts = 0
    this.knotted = false
    const path = this.path(a, b)
    this.nodes = []
    if (!path.length) {
      this.load = 0
      return new V()
    }
    let length = 0
    for (let i = 1; i < path.length; i++) length += path[i].distanceTo(path[i - 1])
    this.initial ??= length + 0.19
    const wind = typeof gust === 'number' ? Math.max(0, gust - 16) : 0
    const reserve = Math.min(2.4, wind * 0.33) * Math.max(0, 1 - reel / 1.5) + (this.release ?? 0)
    const rest = Math.max(1.38, this.initial - reel + reserve)
    const speed = (length - (this.last ?? length)) / dt
    this.last = length
    const tension = cableLoad(length, rest, speed)
    this.load = Math.min(580, tension) * Math.exp(-0.075 * this.pins.length)
    // Each pinned span carries a chain of freely moving 3D particles.
    // Re-seed only when a contact changes the topology of the cable.
    if (this.spans?.length !== path.length - 1) this.spans = Array.from({ length: path.length - 1 }, () => [])
    this.elapsed = (this.elapsed || 0) + dt
    if (this.repair) {
      const age = this.elapsed - this.repair.start
      this.release = Math.max(0, Math.min(0.48, age * 0.7, (3.4 - age) * 0.6))
      if (age >= 3.4) {
        this.repair = null
        this.retry = this.elapsed + 1
      }
    }
    this.nodes.push(a)
    for (let i = 1; i < path.length; i++) {
      const left = path[i - 1],
        right = path[i],
        d = left.distanceTo(right)
      const span = this.spans[i - 1]
      if ((movers.length || wind) && !span.dense) {
        const points = payout(left, right, wind ? 0.085 : 0.145)
        // Subdivide the current sag in place when a passer-by comes near.
        const old = span.slice()
        span.length = 0
        for (const [j, p] of points.entries()) {
          if (old.length) {
            const f = (j * (old.length - 1)) / (points.length - 1),
              k = Math.floor(f)
            p.lerpVectors(old[k].p, old[Math.min(old.length - 1, k + 1)].p, f - k)
          }
          span.push({ p, old: p.clone(), fixed: j === 0 || j === points.length - 1 })
        }
        span.dense = true
      }
      if (!span.length) {
        const count = path.length === 2 ? 8 : Math.max(2, Math.ceil((8 * d) / length))
        for (let j = 0; j <= count; j++) {
          const p = left.clone().lerp(right, j / count)
          span.push({ p, old: p.clone() })
        }
      }
      const n = span.length - 1,
        limit = Math.max(d, (d * rest) / Math.max(0.001, length)) / n
      span[0].p.copy(left)
      span[n].p.copy(right)
      const delta = new V()
      for (let j = 1; j < n; j++) {
        const { p, old } = span[j]
        delta.subVectors(p, old).multiplyScalar(0.982)
        old.copy(p)
        if (wind) {
          const x = p.x * 3.1 + p.z * 1.6,
            phase = this.elapsed * 4.8
          delta.x += wind * 2.9 * Math.cos(x - phase) * dt * dt
          delta.z += wind * 3.1 * Math.sin(x + phase) * dt * dt
          delta.y += wind * 2.9 * Math.cos(p.z * 4 - p.x * 2 + phase) * dt * dt
        }
        p.add(delta)
        p.y = Math.max(0.066, p.y - 9.81 * dt * dt)
      }
      if (grip && !grip.piece) {
        for (let j = 1; j < n; j++) {
          if (span[j].p.distanceTo(grip.from) < 0.14) {
            grip.piece = { i, at: j / n }
            break
          }
        }
      }
      const guide =
        grip?.piece?.i === i ? span[Math.max(1, Math.min(n - 1, Math.round(grip.piece.at * n)))] : null
      if (guide) {
        delta.subVectors(grip.to, guide.p).clampLength(0, dt * 1.35)
        guide.p.add(delta)
        guide.old.copy(guide.p)
      }
      // The service claw lifts the higher strand and draws it away from
      // the crossing while the operator backs the winch off.
      const job = this.repair?.span === i ? this.repair : null
      if (job && span[job.index]) {
        const age = this.elapsed - job.start
        const rise = Math.max(0, Math.min(1, age, 3.2 - age))
        const hand = job.base.clone().addScaledVector(job.away, rise * 0.23)
        hand.y += rise * 0.31
        if (age < 2.8) span[job.index].p.lerp(hand, 0.42)
        job.point = span[job.index].p.clone()
      }
      for (let step = 0; step < 12; step++) {
        for (let j = 0; j < n; j++) {
          const p = span[j].p,
            q = span[j + 1].p
          delta.subVectors(q, p)
          const dist = delta.length()
          if (dist <= limit && (!wind || dist > limit * 0.84 || dist < 1e-8)) continue
          delta.multiplyScalar((1 - limit / dist) * (j === 0 || j === n - 1 ? 1 : 0.5))
          if (j) p.add(delta)
          if (j < n - 1) q.sub(delta)
        }
        if (span.dense && step % 3 === 2) {
          const contacts = resolveContacts(span, movers, this.hits)
          if (friction(span, lastLoad)) this.knotted = true
          if (step === 11) {
            this.contacts += contacts
            if (contacts && !this.repair && this.elapsed > (this.retry ?? 0)) {
              span.hold = (span.hold || 0) + dt
              if (span.hold > 0.14 || this.knotted) {
                const pair = span.pairs[0]
                const high = span[pair.i].p.y > span[pair.j].p.y ? pair.i : pair.j
                const index = Math.max(1, Math.min(n - 1, high))
                const away = span[index + 1].p
                  .clone()
                  .sub(span[index - 1].p)
                  .cross(new V(0, 1, 0))
                  .normalize()
                const base = span[index].p.clone()
                this.repair = { span: i, index, away, base, point: base.clone(), start: this.elapsed }
                span.hold = 0
              }
            } else if (!contacts) span.hold = 0
          }
        }
      }
      // Sweep every link against the inflated solids. Clip displacement back toward
      // the verified contact path instead of letting the line tunnel through a corner.
      for (let k = 0; k < 8; k++) {
        if (!span.some(({ p }, j) => j && this.boxes.some((box) => crosses(span[j - 1].p, p, box)))) break
        for (let j = 1; j < n; j++) {
          const { p, old } = span[j]
          p.lerp(delta.lerpVectors(left, right, j / n), k === 7 ? 1 : 0.54)
          old.copy(p)
        }
      }
      if (guide) this.guided = guide.p.clone()
      for (let j = 1; j <= n; j++) this.nodes.push(span[j].p.clone())
    }
    if (this.spans.some((span) => span.dense)) {
      const extension = arcLength(this.nodes) - rest
      this.load = Math.min(580, Math.max(this.load, extension * 720))
    }
    return this.nodes.at(-2).clone().sub(b).normalize().multiplyScalar(this.load)
  }
}
