import { Vector3 as V } from 'three'
const u = new V(),
  v = new V(),
  w = new V(),
  normal = new V()
const clamp = (x) => Math.min(1, Math.max(0, x))
// Barycentric closest points on two finite segments, including parallel links.
function separate(a, b, c, d, r) {
  if (
    Math.max(a.x, b.x) + r < Math.min(c.x, d.x) ||
    Math.max(c.x, d.x) + r < Math.min(a.x, b.x) ||
    Math.max(a.z, b.z) + r < Math.min(c.z, d.z) ||
    Math.max(c.z, d.z) + r < Math.min(a.z, b.z) ||
    Math.max(a.y, b.y) + r < Math.min(c.y, d.y) ||
    Math.max(c.y, d.y) + r < Math.min(a.y, b.y)
  )
    return
  u.subVectors(b, a)
  v.subVectors(d, c)
  w.subVectors(a, c)
  const aa = Math.max(1e-10, u.dot(u)),
    bb = u.dot(v),
    cc = Math.max(1e-10, v.dot(v)),
    dd = u.dot(w),
    ee = v.dot(w)
  const det = aa * cc - bb * bb
  let s = det < 1e-12 ? 0 : clamp((bb * ee - cc * dd) / det)
  const t = clamp((bb * s + ee) / cc)
  s = clamp((bb * t - dd) / aa)
  normal.copy(w).addScaledVector(u, s).addScaledVector(v, -t)
  const dist = normal.length()
  if (dist >= r) return
  if (dist < 1e-8) normal.crossVectors(u, v)
  if (normal.lengthSq() < 1e-14) normal.set(1, 0, 0)
  normal.normalize()
  return { s, t, depth: r - dist }
}
function move(node, amount) {
  if (node.fixed) return
  node.p.addScaledVector(normal, amount)
  node.old.lerp(node.p, 0.22)
}
export function resolveContacts(chain, movers, hits, diameter = 0.046) {
  let count = 0
  chain.pairs = []
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1],
      b = chain[i]
    for (const limb of movers) {
      const hit = separate(a.p, b.p, limb.a, limb.b, limb.radius + 0.023)
      if (!hit) continue
      const { s, depth } = hit
      const correction = depth / Math.max(0.15, (a.fixed ? 0 : (1 - s) ** 2) + (b.fixed ? 0 : s * s))
      move(a, correction * (1 - s))
      move(b, correction * s)
      if (!hits.has(limb.id) || hits.get(limb.id).depth < depth)
        hits.set(limb.id, { ...limb, depth, normal: normal.clone() })
    }
    for (let j = i + 3; j < chain.length; j++) {
      const c = chain[j - 1],
        d = chain[j]
      const hit = separate(a.p, b.p, c.p, d.p, diameter)
      if (!hit) continue
      const { s, t, depth } = hit
      const scale = depth / ((1 - s) ** 2 + s * s + (1 - t) ** 2 + t * t)
      move(a, scale * (1 - s))
      move(b, scale * s)
      move(c, -scale * (1 - t))
      move(d, -scale * t)
      if (j - i > 5) {
        count++
        chain.pairs.push({ i, j, s, t })
      }
    }
  }
  return count
}
// Material points are always paid out in a straight line.
export function payout(left, right, spacing = 0.145) {
  const n = Math.max(2, Math.ceil(left.distanceTo(right) / spacing))
  return Array.from({ length: n + 1 }, (_, i) => left.clone().lerp(right, i / n))
}
export function arcLength(points) {
  let d = 0
  for (let i = 1; i < points.length; i++) d += points[i].distanceTo(points[i - 1])
  return d
}

// Static friction between loaded strands holds the material coordinates of
// each contact until slack or slip releases it. Preserve separation in 3D.
export function friction(span, load, diameter = 0.046) {
  const locks = (span.locks ??= [])
  if (load < 3) locks.length = 0
  if (load > 12)
    for (const p of span.pairs) {
      if (locks.length === 10) break
      if (!locks.some((l) => Math.abs(p.i - l.i) + Math.abs(p.j - l.j) < 4)) locks.push(p)
    }
  for (let n = locks.length - 1; n >= 0; n--) {
    const { i, j, s, t } = locks[n]
    const a = span[i - 1],
      b = span[i],
      c = span[j - 1],
      d = span[j]
    normal.lerpVectors(a.p, b.p, s).sub(u.lerpVectors(c.p, d.p, t))
    const dist = normal.length()
    if (dist > 0.14) {
      locks.splice(n, 1)
      continue
    }
    if (dist <= diameter) continue
    normal.normalize()
    const cor = Math.min(0.012, (dist - diameter) * 0.5)
    move(a, -cor * (1 - s))
    move(b, -cor * s)
    move(c, cor * (1 - t))
    move(d, cor * t)
  }
  return locks.some((p) => locks.some((q) => p.i < q.i && q.i < p.j && p.j < q.j))
}
