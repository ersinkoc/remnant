import { Vector3 as V } from 'three'
import { payout, resolveContacts, friction } from './rope-contact.js'

// Read the over/under order from the actual centreline, never from a mission flag.
export function crossings(nodes) {
  const out = []
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1].p,
      b = nodes[i].p
    const x = b.x - a.x,
      z = b.z - a.z
    for (let j = i + 4; j < nodes.length; j++) {
      const c = nodes[j - 1].p,
        d = nodes[j].p
      const u = d.x - c.x,
        v = d.z - c.z,
        den = x * v - z * u
      if (Math.abs(den) < 1e-8) continue
      const t = ((c.x - a.x) * v - (c.z - a.z) * u) / den
      const s = ((c.x - a.x) * z - (c.z - a.z) * x) / den
      if (t < 0 || t >= 1 || s < 0 || s >= 1) continue
      const h = a.y + (b.y - a.y) * t - c.y - (d.y - c.y) * s
      if (Math.abs(h) > 0.009) out.push({ a: i - 1 + t, b: j - 1 + s, over: h > 0 })
    }
  }
  return out.sort((a, b) => a.a - b.a)
}
export function threaded(c) {
  for (const a of c)
    for (const b of c) {
      if (!(a.a < b.a && b.a < a.b && a.b < b.b && a.over !== b.over)) continue
      for (const d of c) if (b.a < d.a && d.a < a.b && b.b < d.b && d.over === a.over) return true
    }
  return false
}
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
export const floor = 0.014
export class Cord {
  constructor(saved) {
    const points = saved
      ? saved.map((a) => new V(...a))
      : payout(new V(-0.72, floor, 0), new V(0.72, floor, 0), 0.032)
    this.nodes = points.map((p) => ({ p, old: p.clone() }))
    this.rest = 1.44 / (points.length - 1)
    this.hands = [null, null]
    this.tension = 0
    this.cross = []
    this.accum = 0
    this.time = 0
    this.air = false
  }
  grab(hand, index) {
    const vertex = this.nodes[index]
    if (!vertex || this.hands[1 - hand]?.index === index) return false
    this.hands[hand] = { index, target: vertex.p.clone() }
    return true
  }
  move(hand, point) {
    const g = this.hands[hand]
    if (g) g.target.copy(point).clamp(new V(-0.755, floor, -0.392), new V(0.755, 0.39, 0.392))
  }
  release(hand) {
    this.hands[hand] = null
  }
  save() {
    return this.nodes.map(({ p }) => p.toArray().map((a) => +a.toFixed(5)))
  }
  tick(dt) {
    const h = 1 / 150,
      chain = this.nodes
    this.accum += Math.min(0.08, dt)
    while (this.accum >= h) {
      this.accum -= h
      this.time += h
      const d = new V()
      for (const node of chain) {
        node.fixed = false
        const { old, p } = node
        d.subVectors(p, old).multiplyScalar(p.y <= floor + 0.0002 ? 0.24 : 0.977)
        old.copy(p)
        d.y -= 9.81 * h * h
        if (this.air) {
          // Counter-flowing fan jets from the two rails. Accelerate free rope
          // segments according to their position, exposure and relative airspeed.
          const t = this.time,
            u = Math.sin(t * 5 + p.x * 9 - p.z * 7),
            v = Math.cos(6 * t + p.z * 10 + p.x * 6)
          const strength = Math.max(0, 1 - p.y / 0.32)
          d.x += (-p.x * 68 + 32 * v) * strength * h * h
          d.z += (-p.z * 60 + 38 * u) * strength * h * h
          d.y += strength * h * h * (14 + 23 * Math.sin(p.x * 17 + p.z * 5 + t * 9))
        }
        p.add(d.clampLength(0, 0.009))
      }
      const [l, r] = this.hands
      const held = this.hands.filter(Boolean)
      let stretch = 0
      if (l && r)
        stretch = Math.max(0, l.target.distanceTo(r.target) - Math.abs(l.index - r.index) * this.rest)
      this.tension += (stretch * 1200 - this.tension) * 0.12
      for (const g of held) {
        const n = chain[g.index]
        const target = g.target.clone()
        if (stretch)
          target.lerp(
            (g === l ? r : l).target,
            (stretch * 0.5) / Math.max(0.001, l.target.distanceTo(r.target)),
          )
        n.p.copy(n.old).add(d.subVectors(target, n.old).clampLength(0, 0.008))
        n.old.copy(n.p)
        n.fixed = true
      }
      for (let it = 0; it < 18; it++) {
        for (let j = 1; j < chain.length; j++) {
          const i = it % 2 ? j : chain.length - j
          const a = chain[i - 1],
            b = chain[i]
          d.subVectors(b.p, a.p)
          const len = d.length()
          if (len < 1e-7) continue
          d.multiplyScalar((1 - this.rest / len) * (a.fixed || b.fixed ? 1 : 0.5))
          if (!a.fixed) a.p.add(d)
          if (!b.fixed) b.p.sub(d)
        }
        // Resist a hard kink on a compressed strand.
        for (let j = 1; j < chain.length - 1; j++) {
          const a = chain[j - 1],
            b = chain[j + 1]
          d.subVectors(b.p, a.p)
          const len = d.length()
          if (len < 1.6 * this.rest && len > 0) {
            d.multiplyScalar(((1.6 * this.rest) / len - 1) * 0.38)
            if (!a.fixed) a.p.sub(d)
            if (!b.fixed) b.p.add(d)
          }
        }
        if (it % 3 === 2) {
          this.contacts = resolveContacts(chain, [], null, 0.025)
          friction(chain, this.tension, 0.025)
        }
        for (const { p } of chain) {
          p.y = Math.max(floor, p.y)
          p.x = clamp(p.x, -0.759, 0.759)
          p.z = clamp(p.z, -0.403, 0.403)
        }
      }
    }
    this.cross = crossings(chain)
    this.knotted = threaded(this.cross)
  }
}

// A helper works from the shorter tail. Each attempt measures the current
// crossing order and pulls material through the gap using the same two grips.
export function unpick(c, attempt = 0) {
  if (!c.cross.length) return []
  const n = c.nodes.length - 1
  const p = (i) => c.nodes[Math.max(0, Math.min(n, Math.round(i)))].p.clone()
  const back = c.cross[0].a > n - Math.max(...c.cross.map((k) => k.b))
  const end = back ? n : 0
  const k = c.cross.slice().sort((a, b) => (back ? b.b - a.b : a.a - b.a))
  const crossing = k.find((x) => (back ? x.over : !x.over)) ?? k[0]
  const top = Math.round(crossing.over ? crossing.a : crossing.b)
  const pin = top === end ? (back ? 0 : n) : top
  const under = Math.round(crossing.over ? crossing.b : crossing.a)
  const dir = p(under + (back ? -1 : 1)).sub(p(under + (back ? 2 : -2)))
  dir.y = 0
  if (dir.length() < 0.001) dir.set(back ? -1 : 1, 0, 0)
  dir.normalize().applyAxisAngle(new V(0, 1, 0), attempt % 2 ? 0.39 : 0)
  const base = p(pin)
  const gap = base.clone().add(new V(0, 0.15, 0))
  const entry = base.clone().addScaledVector(dir, -0.08)
  const exit = base.clone().addScaledVector(dir, 0.13)
  const high = base
    .clone()
    .addScaledVector(dir, 0.24)
    .add(new V(0, 0.2, 0))
  return [
    ['Lift crossing', pin, end, gap, p(end)],
    ['Feed slack', pin, end, gap, entry],
    ['Pass end through', pin, end, gap, exit],
    ['Draw tail out', null, end, null, high],
    ['Clear loop', null, end, null, new V(back ? 0.45 : -0.45, 0.22, attempt % 2 ? -0.15 : 0.16)],
    ['Check strands', null, null],
    ['Spread ends', 0, n, new V(-0.68, 0.065, 0), new V(0.68, 0.065, 0)],
    ['Check strands', null, null],
  ]
}
export class Rigger {
  constructor(c) {
    this.c = c
    this.attempt = 0
    this.steps = []
    this.time = 0
    this.done = false
    this.label = 'Inspecting'
  }
  tick(dt) {
    if (this.done) return
    this.time -= dt
    if (this.time > 1e-6) return
    if (!this.steps.length) {
      if (this.attempt >= 3 || !this.c.cross.length) {
        this.label = this.c.cross.length ? 'Still tangled · Try another grip' : 'Line clear'
        this.done = true
        return
      }
      this.steps = unpick(this.c, this.attempt++)
    }
    const [label, a, b, l, r] = this.steps.shift()
    this.label = label
    this.time = 0.72
    for (const i of [0, 1]) {
      const index = i ? b : a
      if (index == null) this.c.release(i)
      else {
        if (this.c.hands[i]?.index !== index) this.c.grab(i, index)
        this.c.move(i, i ? r : l)
      }
    }
  }
}
