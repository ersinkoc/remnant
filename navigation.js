import { V } from './parts.js'
import * as T from 'three'
export function navigation(solids) {
  const boxes = solids.map(({ x, z, w, d, y, h }) =>
    new T.Box3(V(x - w, y, z - d), V(x + w, y + h, z + d)).expandByScalar(0.13),
  )
  function allowed(x, z, r = 0.664) {
    if (x < -13.49 || x > 13.49 || z < -28 || z > 14.1 || (z > -9.3 && Math.abs(x) > 4)) return false
    for (const o of solids) {
      if (o.y > 2.42 || o.disabled) continue
      const dx = Math.max(0, Math.abs(x - o.x) - o.w),
        dz = Math.max(0, Math.abs(z - o.z) - o.d)
      if (dx * dx + dz * dz < (o.radius ?? (o.cargo ? 0.414 : r)) ** 2) return false
    }
    return true
  }
  function path(start, dest, r, limit = 14000) {
    const clear = (a, b) => {
      if (!allowed(b.x, b.z, r)) return false
      const vx = b.x - a.x,
        vz = b.z - a.z,
        len = vx * vx + vz * vz
      if (!len) return true
      for (const o of solids) {
        if (o.y > 2.42 || o.disabled) continue
        const radius = o.radius ?? (o.cargo ? 0.414 : r)
        if (
          Math.min(a.x, b.x) > o.x + o.w + radius ||
          Math.max(a.x, b.x) < o.x - o.w - radius ||
          Math.min(a.z, b.z) > o.z + o.d + radius ||
          Math.max(a.z, b.z) < o.z - o.d - radius
        )
          continue
        // Sweep against the four round corners and both expanded axial strips.
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) {
            const x = o.x + sx * o.w - a.x,
              z = o.z + sz * o.d - a.z
            const t = Math.max(0, Math.min(1, (x * vx + z * vz) / len))
            if ((x - t * vx) ** 2 + (z - t * vz) ** 2 < radius * radius) return false
            const tx = (x + sx * radius) / vx,
              tz = (z + sz * radius) / vz
            if (tx >= 0 && tx <= 1 && Math.abs(a.z + tx * vz - o.z) <= o.d) return false
            if (tz >= 0 && tz <= 1 && Math.abs(a.x + tz * vx - o.x) <= o.w) return false
          }
      }
      for (let j = 1; j < Math.ceil(Math.sqrt(len) * 3); j++) {
        let f = j / Math.ceil(Math.sqrt(len) * 3)
        if (a.z + f * vz > -9.3 && Math.abs(a.x + f * vx) > 4) return false
      }
      return true
    }
    if (!allowed(dest.x, dest.z, r)) return []
    const open = [{ point: start, cost: 0, value: 0 }],
      best = new Map()

    function push(node) {
      let j = open.length
      open.push(node)
      while (j > 0) {
        const parent = (j - 1) >> 1
        if (open[parent].value <= node.value) break
        open[j] = open[parent]
        j = parent
      }
      open[j] = node
    }
    function pop() {
      const top = open[0],
        last = open.pop()
      if (open.length) {
        let j = 0
        while (j * 2 + 1 < open.length) {
          let k = j * 2 + 1
          if (k + 1 < open.length && open[k + 1].value < open[k].value) k++
          if (open[k].value >= last.value) break
          open[j] = open[k]
          j = k
        }
        open[j] = last
      }
      return top
    }
    while (open.length && limit-- > 0) {
      const node = pop(),
        p = node.point
      if (node.cost > best.get(node.id) + 0.00001) continue
      if (clear(p, dest)) {
        const out = [dest]
        for (let q = node; q.parent; q = q.parent) if (!clear(q.parent.point, out[0])) out.unshift(q.point)
        return out
      }
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          if (!i && !j) continue
          const n = V(p.x + i * 0.25, 0, p.z + j * 0.25),
            id = Math.round(n.x * 4) * 1000 + Math.round(n.z * 4)
          const cost = node.cost + p.distanceTo(n)
          if ((best.get(id) ?? Infinity) <= cost + 0.00001 || !clear(p, n)) continue
          best.set(id, cost)
          push({ id, point: n, parent: node, cost, value: cost + n.distanceTo(dest) * 1.25 })
        }
    }
    return []
  }
  const ray = new T.Ray(),
    hit = V()
  function clip(camera, target, actual) {
    actual.copy(camera)
    ray.origin.copy(target)
    ray.direction.subVectors(camera.position, target).normalize()
    let d = camera.position.distanceTo(target)
    for (let [j, b] of boxes.entries()) {
      if (solids[j].cargo || solids[j].disabled || b.containsPoint(target)) continue
      if (ray.intersectBox(b, hit)) d = Math.min(d, target.distanceTo(hit) - 0.06)
    }
    actual.position.copy(target).addScaledVector(ray.direction, Math.max(0.32, d))
    actual.updateMatrixWorld()
  }
  return { allowed, path, clip }
}
