// Staggered finite volumes. Velocity components live on negative cell faces.
// The one-cell halo supplies open boundaries. A closed face has zero flux.
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
function interpolate(a, i, s, k, x, y, z) {
  const dx = Math.floor(x),
    dy = Math.floor(y),
    dz = Math.floor(z)
  i += dx + s * dy + k * dz
  x -= dx
  y -= dy
  z -= dz
  const p = (a[i] * (1 - x) + a[i + 1] * x) * (1 - y) + (a[i + s] * (1 - x) + a[i + s + 1] * x) * y
  i += k
  return (
    p * (1 - z) +
    ((a[i] * (1 - x) + a[i + 1] * x) * (1 - y) + (a[i + s] * (1 - x) + a[i + s + 1] * x) * y) * z
  )
}
export class Volume {
  constructor({ x, z, width, length, bottom, height, nx, ny, nz, water = false, solids = [] }) {
    Object.assign(this, { x, z, width, length, bottom, height, nx, ny, nz, water })
    this.dx = width / nx
    this.dy = height / ny
    this.dz = length / nz
    this.x0 = x - width / 2
    this.z0 = z - length / 2
    const s = (this.s = nx + 2),
      k = (this.k = s * (ny + 2)),
      size = k * (nz + 2)
    const array = () => new Float32Array(size)
    this.velocity = [array(), array(), array()]
    this.next = [array(), array(), array()]
    this.pressure = array()
    this.curl = array()
    this.solid = new Uint8Array(size)
    this.open = [array(), array(), array()]
    this.inverse = array()
    this.cells = []
    this.boundary = []
    const offsets = [1, s, k]
    const inv = [1 / this.dx, 1 / this.dy, 1 / this.dz]
    for (let l = 0; l <= nz + 1; l++)
      for (let j = 0; j <= ny + 1; j++)
        for (let i = 0; i <= nx + 1; i++) {
          const n = i + s * j + k * l
          if (j === 0 || j === ny + 1 || (water && (i === 0 || i === nx + 1))) {
            this.solid[n] = 1
            continue
          }
          if (!i || i === nx + 1 || !l || l === nz + 1) continue
          const px = this.x0 + (i - 0.5) * this.dx,
            pz = this.z0 + (l - 0.5) * this.dz,
            py = bottom + (j - 0.5) * this.dy
          const blocked = solids.some((b) => {
            if (b.disabled || py < (b.bottom ?? b.y ?? -Infinity) || py > (b.top ?? (b.y || 0) + b.h))
              return false
            const a = px - b.x,
              c = pz - b.z
            return b.radius
              ? a * a + c * c <= b.radius * b.radius
              : Math.abs(a) <= b.w && Math.abs(c) <= (b.d ?? b.w)
          })
          if (blocked) this.solid[n] = 1
          else this.cells.push(n)
        }
    for (const n of this.cells) {
      const i = n % s,
        l = Math.floor(n / k)
      let total = 0
      for (let d = 0; d < 3; d++) {
        const step = offsets[d]
        for (const sign of [-1, 1]) {
          if (this.solid[n + sign * step]) continue
          const face = sign < 0 ? n : n + step
          const side = d === 0 ? i : d === 2 ? l : 0
          if (d !== 1 && side === (sign < 0 ? 1 : d === 0 ? nx : nz))
            this.boundary.push({ face, d, sign, step })
          this.open[d][face] = inv[d]
          total += inv[d] ** 2
        }
      }
      this.inverse[n] = total ? 1 / total : 0
    }
    this.cells = new Int32Array(this.cells)
    this.clock = 0
    this.ready = false
  }
  bounds(x, y, z) {
    return (
      x >= this.x0 &&
      x < this.x0 + this.width &&
      z >= this.z0 &&
      z < this.z0 + this.length &&
      y >= this.bottom &&
      y < this.bottom + this.height
    )
  }
  index(x, y, z) {
    return (
      1 +
      Math.floor((x - this.x0) / this.dx) +
      this.s * (1 + Math.floor((y - this.bottom) / this.dy)) +
      this.k * (1 + Math.floor((z - this.z0) / this.dz))
    )
  }
  sample(x, y, z) {
    if (!this.bounds(x, y, z)) return null
    if (this.solid[this.index(x, y, z)]) return { x: 0, y: 0, z: 0, curl: 0 }
    const a = clamp((x - this.x0) / this.dx + 0.5, 1, this.nx),
      b = clamp((y - this.bottom) / this.dy + 0.5, 1, this.ny),
      c = clamp((z - this.z0) / this.dz + 0.5, 1, this.nz)
    const { s, k } = this,
      [u, v, w] = this.velocity
    const i = Math.round(a) + s * Math.round(b) + k * Math.round(c)
    const curl = (u[i + k] - u[i - k]) / (2 * this.dz) - (w[i + 1] - w[i - 1]) / (2 * this.dx)
    return {
      x: interpolate(u, 0, s, k, a + 0.5, b, c),
      y: interpolate(v, 0, s, k, a, b + 0.5, c),
      z: interpolate(w, 0, s, k, a, b, c + 0.5),
      curl,
    }
  }
  // Weighted Gauss-Seidel pressure projection. Boundary inflow is prescribed,
  // outflow pressure is fixed. Internal faces receive equal and opposite flux.
  project(iterations) {
    const { s, k, cells, pressure: p, inverse } = this,
      [u, v, w] = this.velocity,
      [a, b, c] = this.open
    const dx = 1 / this.dx,
      dy = 1 / this.dy,
      dz = 1 / this.dz
    p.fill(0)
    for (let j = 0; j < iterations; j++) {
      for (let t = 0; t < cells.length; t++) {
        const i = cells[t]
        const d = (u[i + 1] - u[i]) * dx + (v[i + s] - v[i]) * dy + (w[i + k] - w[i]) * dz
        const q = d * inverse[i] * 1.68
        p[i] -= q
        u[i] += q * a[i]
        u[i + 1] -= q * a[i + 1]
        v[i] += q * b[i]
        v[i + s] -= q * b[i + s]
        w[i] += q * c[i]
        w[i + k] -= q * c[i + k]
      }
    }
  }
  step(dt, windX, windZ, sources = []) {
    const { s, k, nx, ny, nz, cells, open, water } = this
    const base = [windX, 0, windZ]
    if (!this.ready) {
      for (const i of cells) for (const d of [0, 2]) if (open[d][i]) this.velocity[d][i] = base[d]
    }
    if (this.ready) {
      const [u, v, w] = this.velocity
      this.confinement(dt * Math.min(1, Math.hypot(windX, windZ)))
      const [du, dv, dw] = this.next
      const ix = dt / this.dx,
        iy = dt / this.dy,
        iz = dt / this.dz
      const nu = water ? 0.003 : 0.028
      const xx = (nu * ix) / this.dx,
        yy = (nu * iy) / this.dy,
        zz = (nu * iz) / this.dz
      for (let t = 0; t < cells.length; t++) {
        const i = cells[t]
        const x = clamp(-0.5 * (u[i] + u[i + 1]) * ix, -0.92, 0.92)
        const y = clamp(-0.5 * (v[i] + v[i + s]) * iy, -0.92, 0.92)
        const z = clamp(-0.5 * (w[i] + w[i + k]) * iz, -0.92, 0.92)
        for (let d = 0; d < 3; d++) {
          if (!open[d][i]) continue
          const a = this.velocity[d],
            q = a[i]
          const diffusion =
            xx * (a[i - 1] + a[i + 1] - 2 * q) +
            yy * (a[i - s] + a[i + s] - 2 * q) +
            zz * (a[i - k] + a[i + k] - 2 * q)
          const value = interpolate(a, i, s, k, x, y, z) + diffusion
          this.next[d][i] = Number.isFinite(value) ? clamp(value, -18, 18) : 0
        }
      }
      this.next = this.velocity
      this.velocity = [du, dv, dw]
    }
    for (const a of sources) this.inject(a, dt)
    for (const { face, d, sign, step } of this.boundary) {
      const input = base[d] * sign < 0
      const a = this.velocity[d]
      open[d][face] = input ? 0 : 1 / (d === 0 ? this.dx : this.dz)
      a[face] = input ? base[d] : a[face - step * sign]
    }
    this.project(this.ready ? 12 : 85)
    this.extend()
    this.ready = true
  }
  extend() {
    // Fill the interpolation halo on vertical walls and open ends.
    const { nx, ny, nz, s, k } = this
    for (const a of this.velocity) {
      for (let j = 1; j <= ny; j++)
        for (let l = 1; l <= nz; l++) {
          const i = s * j + k * l
          a[i] = a[i + 1]
          if (a !== this.velocity[0]) a[i + nx + 1] = a[i + nx]
        }
      for (let i = 1; i <= nx; i++)
        for (let l = 1; l <= nz; l++) {
          const j = i + l * k
          a[j] = a[j + s]
          if (a !== this.velocity[1]) a[j + (ny + 1) * s] = a[j + ny * s]
        }
      for (let i = 1; i <= nx; i++)
        for (let j = 1; j <= ny; j++) {
          const l = i + j * s
          a[l] = a[l + k]
          if (a !== this.velocity[2]) a[l + (nz + 1) * k] = a[l + nz * k]
        }
    }
  }
  confinement(dt) {
    // Restore some of the horizontal circulation lost to interpolation.
    const { cells, k, curl, dx, dz, open } = this,
      [u, , w] = this.velocity
    const scale = dt * Math.min(dx, dz) * (this.water ? 0.94 : 0.43)
    for (let n = 0; n < cells.length; n++) {
      const i = cells[n]
      curl[i] = (u[i + k] - u[i - k]) / (2 * dz) - (w[i + 1] - w[i - 1]) / (2 * dx)
    }
    for (let n = 0; n < cells.length; n++) {
      const i = cells[n]
      const x = (Math.abs(curl[i + 1]) - Math.abs(curl[i - 1])) / dx
      const z = (Math.abs(curl[i + k]) - Math.abs(curl[i - k])) / dz
      const gain = (scale * clamp(curl[i], -4, 4)) / Math.sqrt(x * x + z * z + 0.0001)
      if (open[0][i]) u[i] -= gain * z
      if (open[2][i]) w[i] += gain * x
    }
  }
  inject(a, dt) {
    if (this.water !== (a.type === 'swim') || !a.force) return
    const y = this.water ? this.bottom + this.height - this.dy * 0.51 : a.y
    if (!this.bounds(a.x, y, a.z)) return
    const [u, v, w] = this.velocity
    const mid = this.index(a.x, y, a.z)
    const radius = this.water ? 0.6 : 2.5
    for (let j = -Math.ceil(radius / this.dx); j <= Math.ceil(radius / this.dx); j++)
      for (let l = -Math.ceil(radius / this.dz); l <= Math.ceil(radius / this.dz); l++) {
        const x = j * this.dx,
          z = l * this.dz,
          r = Math.hypot(x, z)
        if (r > radius || !this.bounds(a.x + x, y, a.z + z)) continue
        const i = mid + j + this.k * l
        if (this.solid[i]) continue
        const f = (dt * a.force * Math.exp(-2 * (r / radius) ** 2)) / (this.water ? 190 : 65)
        if (this.open[0][i]) u[i] -= f * (this.water ? a.ux : a.tx)
        if (this.open[2][i]) w[i] -= f * (this.water ? a.uz : a.tz)
        if (!this.water && this.open[1][i]) v[i] -= f
      }
  }
  advance(dt, x, z, sources) {
    this.clock += Math.min(0.1, dt)
    const interval = this.water ? 0.05 : 0.1
    if (!this.ready) this.step(interval, x, z, sources)
    while (this.clock + 1e-8 >= interval) {
      this.clock -= interval
      this.step(interval, x, z, sources)
    }
  }
}
