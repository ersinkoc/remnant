import * as T from 'three'

// Follow the horizontal slice of the solved field. Arrow length is
// normalized for readability. Pulse transit time follows local speed.
export function streamlines(parent, volume, water) {
  const count = water ? 220 : 590,
    steps = 23
  const geometry = new T.BufferGeometry()
  const points = new T.BufferAttribute(new Float32Array(count * steps * 18), 3)
  const colors = new T.BufferAttribute(new Float32Array(count * steps * 18), 3)
  geometry.setAttribute('position', points)
  geometry.setAttribute('color', colors)
  const lines = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  lines.frustumCulled = false
  lines.material.forceSinglePass = true
  parent.add(lines)
  let last = -Infinity
  return {
    lines,
    update(t) {
      if (t >= last && t - last < 0.065) return
      last = t
      let j = 0
      const unit = water ? Math.min(1, volume.width / 8) : 1
      const level = water ? volume.bottom + volume.height - 0.14 : 1.55
      const h = water ? 0.19 : level
      const width = (water ? 0.019 : 0.036) * unit
      for (let i = 0; i < count; i++) {
        let x = volume.x0 + volume.width * ((i * 0.754877666 + 0.23) % 1)
        let z = volume.z0 + volume.length * ((i * 0.56984029 + 0.5) % 1)
        let px = 0,
          pz = 0,
          elapsed = 0
        for (let k = 0; k < steps; k++) {
          const u = volume.sample(x, level, z)
          if (!u) break
          const speed = Math.hypot(u.x, u.z)
          if (speed < 0.035) break
          const step = unit * (water ? 0.089 : 0.181)
          const a = x + (step * u.x) / speed,
            c = z + (step * u.z) / speed
          if (!volume.bounds(a, level, c) || volume.solid[volume.index(a, level, c)]) break
          const phase = (t + 17 + i * 1.71 - elapsed) % 2
          elapsed += step / speed
          const glow = (0.74 + 0.9 * Math.exp(-10 * (phase - 1) ** 2)) * Math.min(1, 0.12 + k * 0.16)
          const shear = Math.min(1, Math.abs(u.curl) * (water ? 1.8 : 1.2))
          const fast = Math.min(1, speed / (water ? 1.7 : 4))
          const arrow = k === steps - 3
          const thick = k >= steps - 3 ? (steps - 1 - k) * 1.95 : 1
          const dx = (-width * thick * u.z) / speed,
            dz = (width * thick * u.x) / speed
          if (arrow) {
            px = dx
            pz = dz
          }
          points.setXYZ(j, x + px, h, z + pz)
          points.setXYZ(j + 1, a + dx, h, c + dz)
          points.setXYZ(j + 2, x - px, h, z - pz)
          points.setXYZ(j + 3, x - px, h, z - pz)
          points.setXYZ(j + 4, a + dx, h, c + dz)
          points.setXYZ(j + 5, a - dx, h, c - dz)
          for (let l = 0; l < 6; l++)
            colors.setXYZ(
              j + l,
              glow * (0.018 + fast * 0.63 + shear),
              glow * (0.97 - 0.55 * shear),
              glow * (1 - 0.82 * shear - 0.18 * fast),
            )
          j += 6
          x = a
          z = c
          px = dx
          pz = dz
        }
      }
      geometry.setDrawRange(0, j)
      points.needsUpdate = colors.needsUpdate = true
    },
  }
}
