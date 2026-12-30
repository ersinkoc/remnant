import { Volume } from './fluid.js'
import { atmosphere } from './dynamics.js'
import * as T from 'three'
import { rotorArea } from './dynamics.js'
const clamp = T.MathUtils.clamp
// Pressure on the ground is spread over a growing footprint. The reflected
// flow is radial, the free jet has a downward core. Units are m, s and Pa.
export function downwash(source, x, y, z) {
  const height = source.y - y
  if (height <= 0 || source.force <= 0) return null
  const dx = x - source.x + source.tx * height,
    dz = z - source.z + source.tz * height
  const width = source.radius + 0.22 * height
  const r = Math.hypot(dx, dz)
  if (r > width * 3.4) return null
  const u = r / width
  const q = source.force / (Math.PI * width * width)
  const out = (q * u * Math.exp(-0.65 * u * u)) / (r || 1)
  return { x: out * dx, z: out * dz, down: q * Math.exp(-u * u) }
}

// Damped finite-difference wave equation on a local water grid. Bound
// the timestep by cell spacing so long render frames cannot destabilize it.
export class Basin {
  constructor(x, z, w, d, level = 0.046) {
    Object.assign(this, { x, z, w, d, level })
    const spacing = w > 6 ? 0.31 : 0.115
    this.n = Math.ceil(w / spacing) + 1
    this.m = Math.ceil(d / spacing) + 1
    this.dx = w / (this.n - 1)
    this.dz = d / (this.m - 1)
    this.h = new Float32Array(this.n * this.m)
    this.v = new Float32Array(this.h.length)
    this.active = 0
  }
  contains(x, z) {
    return Math.abs(x - this.x) <= this.w / 2 && Math.abs(z - this.z) <= this.d / 2
  }
  index(x, z) {
    return (
      clamp(Math.round((x - this.x + this.w / 2) / this.dx), 0, this.n - 1) +
      this.n * clamp(Math.round((z - this.z + this.d / 2) / this.dz), 0, this.m - 1)
    )
  }
  disturb(x, z, velocity, width) {
    if (!this.contains(x, z) || Math.abs(velocity) < 1e-6) return
    this.active = 5
    const k = this.index(x, z),
      ix = k % this.n,
      iz = Math.floor(k / this.n)
    const b = Math.ceil((width * 2) / Math.min(this.dx, this.dz))
    for (let j = Math.max(0, iz - b); j <= Math.min(this.m - 1, iz + b); j++)
      for (let i = Math.max(0, ix - b); i <= Math.min(this.n - 1, ix + b); i++) {
        const q = (((i - ix) * this.dx) ** 2 + ((j - iz) * this.dz) ** 2) / (width * width)
        const idx = j * this.n + i
        if (this.mask?.[idx]) continue
        this.v[idx] = clamp(this.v[idx] + velocity * (1 - q) * Math.exp(-q), -2, 2)
      }
  }
  refreshFlow() {
    const a = this.mesh.geometry.attributes.current
    for (let j = 0; j < this.m; j++)
      for (let i = 0; i < this.n; i++) {
        const index = j * this.n + i
        const x = this.x - this.w * 0.5 + clamp(i * this.dx, 0.001, this.w - 0.001)
        const z = this.z - this.d * 0.5 + clamp(j * this.dz, 0.001, this.d - 0.001)
        const u = this.volume.sample(x, this.level - 0.08, z)
        const shear = Math.abs(u.curl)
        a.setXYZ(index, u.x, u.z, shear)
        if (shear > 0.5 && !this.mask[index]) {
          this.v[index] += clamp(u.curl, -4, 4) * 0.009
          this.active = Math.max(this.active, 0.2)
        }
      }
    a.needsUpdate = true
  }
  step(dt) {
    if (this.active <= 0) return
    const { n, m, h, v, dx, dz } = this
    const steps = Math.max(1, Math.ceil((dt * 2.35) / (0.6 * Math.min(dx, dz))))
    const s = dt / steps,
      kx = 2.35 ** 2 / dx ** 2,
      kz = 2.35 ** 2 / dz ** 2
    for (let k = 0; k < steps; k++) {
      for (let j = 0; j < m; j++)
        for (let i = 0; i < n; i++) {
          const a = j * n + i
          if (this.mask?.[a]) continue
          const lap =
            ((i && !this.mask?.[a - 1] ? h[a - 1] : h[a]) +
              (i + 1 < n && !this.mask?.[a + 1] ? h[a + 1] : h[a]) -
              2 * h[a]) *
              kx +
            ((j && !this.mask?.[a - n] ? h[a - n] : h[a]) +
              (j + 1 < m && !this.mask?.[a + n] ? h[a + n] : h[a]) -
              2 * h[a]) *
              kz
          v[a] += s * (lap - 3 * h[a] - (i && j && i < n - 1 && j < m - 1 ? 2.45 : 5) * v[a])
        }
      for (let a = 0; a < h.length; a++) h[a] = clamp(h[a] + s * v[a], -0.13, 0.13)
    }
    this.active -= dt
    if (this.active <= 0) {
      h.fill(0)
      v.fill(0)
    }
    if (!this.mesh) return
    const g = this.mesh.geometry,
      p = g.attributes.position,
      c = g.attributes.color
    for (let i = 0; i < h.length; i++) {
      p.setY(i, h[i])
      const f = clamp(Math.abs(v[i]) * 0.5 + Math.max(0, h[i] - 0.012) * 6, 0, 1)
      c.setXYZ(i, 0.011 + 0.55 * f, 0.14 + 0.64 * f, 0.18 + 0.66 * f)
    }
    p.needsUpdate = c.needsUpdate = true
    g.computeVertexNormals()
  }
}
function blocked(boxes, x, z, a, b) {
  for (const o of boxes) {
    if (o.disabled || o.bottom > 1 || o.y > 1) continue
    const d = o.d ?? o.w
    if (
      Math.max(x, a) < o.x - o.w ||
      Math.min(x, a) > o.x + o.w ||
      Math.max(z, b) < o.z - d ||
      Math.min(z, b) > o.z + d
    )
      continue
    const dx = a - x || 1e-9,
      dz = b - z || 1e-9
    const x0 = (o.x - o.w - x) / dx,
      x1 = (o.x + o.w - x) / dx,
      z0 = (o.z - d - z) / dz,
      z1 = (o.z + d - z) / dz
    if (Math.max(0, Math.min(x0, x1), Math.min(z0, z1)) <= Math.min(1, Math.max(x0, x1), Math.max(z0, z1)))
      return true
  }
  return false
}
export class Wash {
  constructor(boxes = [], ground = 0.04) {
    this.boxes = boxes
    this.ground = ground
    this.basins = []
    this.sources = []
    this.sequence = 971
    this.chips = []
    this.particles = []
    this.stats = { dust: 0, spray: 0, scattered: 0, robots: 0, wave: 0, peakBrake: 0 }
  }
  random() {
    this.sequence = (Math.imul(this.sequence, 1664525) + 1013904223) >>> 0
    return this.sequence / 4294967296
  }
  basin(x, z) {
    return this.basins.find((b) => b.contains(x, z))
  }
  sample(owner, x, y, z) {
    let fx = 0,
      fz = 0,
      down = 0
    const b = this.basin(x, z)
    for (const a of this.sources) {
      if (a.owner === owner) continue
      if (a.type === 'flight') {
        const q = downwash(a, x, y, z)
        if (!q || blocked(this.boxes, a.x, a.z, x, z)) continue
        fx += q.x
        fz += q.z
        down += q.down
      } else if (b && a.basin === b) {
        const dx = x - a.x,
          dz = z - a.z,
          r = Math.hypot(dx, dz)
        const behind = -(dx * a.ux + dz * a.uz)
        const factor = a.force * Math.exp(-r * 0.77) * clamp(behind / (r || 1), 0, 1) ** 3
        fx -= factor * a.ux
        fz -= factor * a.uz
      }
    }
    return { fx, fz, down, wave: b ? b.h[b.index(x, z)] : 0 }
  }
  source(owner, p, rig, motion, yaw = 0, hub = 2.34) {
    if (!motion || !rig || !['flight', 'swim'].includes(rig.type)) return
    const speed = Math.hypot(motion.vx, motion.vz)
    const ux = speed > 0.12 ? motion.vx / speed : Math.sin(yaw),
      uz = speed > 0.12 ? motion.vz / speed : Math.cos(yaw)
    const force = Math.max(0, motion.force || 0)
    if (rig.type === 'flight') {
      if (force < 1) return
      this.sources.push({
        owner,
        type: rig.type,
        x: p.x,
        y: p.y + hub,
        z: p.z,
        force,
        tx: motion.tx || 0,
        tz: motion.tz || 0,
        radius: Math.sqrt(rotorArea(rig.lift) / Math.PI),
        speed,
        ux,
        uz,
      })
    } else {
      const basin = this.basin(p.x, p.z)
      if (!basin) return
      this.sources.push({
        owner,
        type: rig.type,
        x: p.x,
        y: p.y,
        z: p.z,
        force,
        speed,
        ux,
        uz,
        vy: motion.vy,
        basin,
      })
    }
  }
  local(x, y, z) {
    const air = this.air?.sample(x, y, z)
    const b = this.basin(x, z)
    const water = b?.volume?.sample(
      x,
      Math.min(b.level - 0.05, Math.max(b.volume.bottom + 0.02, y - 0.92)),
      z,
    )
    return { air, water }
  }
  react(owner, p, mass = 80) {
    const q = this.sample(owner, p.x, p.y + 0.85, p.z)
    const { air, water } = this.local(p.x, p.y + 0.85, p.z)
    if (air) {
      const cross = 0.42 * Math.hypot(air.x, air.z)
      q.windX = air.x * cross
      q.windZ = air.z * cross
    }
    const strength = Math.hypot(q.fx + (q.windX || 0), q.fz + (q.windZ || 0)) + q.down * 0.35
    if (strength > 1) this.stats.robots++
    const slow = clamp((strength * 0.32) / mass, 0, 0.45)
    this.stats.peakBrake = Math.max(this.stats.peakBrake, slow)
    return { ...q, slow, air, water }
  }
  impulse(body, dt) {
    if (!body.isDynamic()) return
    const p = body.translation(),
      m = body.mass()
    if (!m || m > 25) return
    const q = this.sample(body, p.x, p.y, p.z)
    const area = Math.min(0.29, 0.048 * m ** 0.66)
    const push = Math.hypot(q.fx, q.fz)
    if (push * area < 0.15 * m) return
    const k = dt * area
    body.applyImpulseAtPoint(
      { x: q.fx * k, y: (push * 0.18 - q.down * 0.32) * k, z: q.fz * k },
      { x: p.x, y: p.y + 0.12, z: p.z },
      true,
    )
  }
}

const limit = 1200
export class FlowScene extends Wash {
  constructor(parent, boxes, ground) {
    super(boxes, ground)
    this.root = new T.Group()
    parent.add(this.root)
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(limit * 3), 3))
    geo.setAttribute('effect', new T.BufferAttribute(new Float32Array(limit * 3), 3))
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute vec3 effect;
      varying vec3 data;
      void main(){
        data=effect;
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(effect.x*680./max(.1,-v.z),1.,115.);
      }`,
      fragmentShader: `
      varying vec3 data;
      void main(){
        float r=length(gl_PointCoord*2.-1.);
        float a=1.-smoothstep(data.z>.5?.24:.0,1.,r);
        vec3 col=mix(vec3(.64,.42,.23),vec3(.75,.95,1.),data.z);
        gl_FragColor=vec4(col,a*a*data.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
    this.points = new T.Points(geo, material)
    geo.setDrawRange(0, 0)
    this.points.frustumCulled = false
    this.root.add(this.points)
    this.bits = new T.InstancedMesh(
      new T.CylinderGeometry(0.42, 0.54, 1, 6),
      new T.MeshStandardMaterial({ roughness: 0.48, metalness: 0.45 }),
      180,
    )
    this.bits.frustumCulled = false
    this.bits.count = 0
    this.root.add(this.bits)
    this.dummy = new T.Object3D()
  }
  configure(site, span, embedded = false, centerZ = 0) {
    this.site = site
    const width = span * 2 + 12
    const res = Math.min(64, Math.ceil(width / (embedded ? 1.8 : 1.35)))
    this.air = new Volume({
      x: 0,
      z: centerZ,
      width,
      length: width,
      bottom: 0,
      height: embedded ? 18 : 30,
      nx: res,
      ny: embedded ? 6 : 10,
      nz: res,
      solids: this.boxes,
    })
    for (const b of this.basins) {
      const river = b.w > 6
      const depth = river ? site?.depth || 2 : 1.22
      b.volume = new Volume({
        x: b.x,
        z: b.z,
        width: b.w,
        length: b.d,
        bottom: b.level - depth,
        height: depth,
        nx: river ? Math.ceil(b.w / 0.38) : 14,
        ny: river ? 4 : 3,
        nz: river ? 132 : 18,
        water: true,
        solids: b.rocks || [],
      })
      b.mask = new Uint8Array(b.h.length)
      for (let j = 0; j < b.m; j++)
        for (let i = 0; i < b.n; i++) {
          const x = b.x - b.w / 2 + i * b.dx,
            z = b.z - b.d / 2 + j * b.dz
          b.mask[j * b.n + i] = Number((b.rocks || []).some((o) => Math.hypot(x - o.x, z - o.z) < o.radius))
        }
    }
  }
  advanceVolumes(dt, t) {
    const wind = atmosphere(this.site, t)
    if (this.weather) {
      const gust = Math.min(13, this.weather.wind)
      const scale = gust / Math.max(0.01, Math.hypot(wind.wx, wind.wz))
      wind.wx *= scale
      wind.wz *= scale
      wind.cz = this.weather.current
    }
    this.air.advance(dt, wind.wx, wind.wz, this.sources)
    for (const b of this.basins) {
      b.volume.advance(dt, 0, wind.cz, this.sources)
      if (b.volume.clock < dt) b.refreshFlow()
    }
  }
  water(x, z, w, d, y = 0.046) {
    const b = new Basin(x, z, w, d, y)
    const g = new T.PlaneGeometry(w, d, b.n - 1, b.m - 1).rotateX(-Math.PI / 2)
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(b.h.length * 3), 3))
    g.setAttribute('current', new T.BufferAttribute(new Float32Array(b.h.length * 3), 3))
    const material = new T.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: `
      attribute vec3 color;
      attribute vec3 current;
      varying vec3 world,n;
      varying float froth;
      varying vec3 drift;
      void main(){
        vec4 v=modelMatrix*vec4(position,1.);
        world=v.xyz;
        n=mat3(modelMatrix)*normal;
        froth=color.r;drift=current;
        gl_Position=projectionMatrix*viewMatrix*v;
      }`,
      fragmentShader: `
      uniform float time;
      varying vec3 world,n;
      varying float froth;
      varying vec3 drift;
      float hash(vec2 p){return fract(sin(dot(mod(p,200.),vec2(127.1,311.7)))*43758.5453);}
      float noise2(vec2 p){
        vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
      }
      void main(){
        vec2 uv=world.xz;
        float f=fract(time*.67),g=fract(f+.5);
        vec2 st=uv-drift.xy*f,st2=uv-drift.xy*g;
        float w=abs(2.*f-1.);
        float a=mix(noise2(st*vec2(2.6,7.)),noise2(st2*vec2(2.6,7.)),w);
        float b=mix(noise2(st*vec2(6.,3.)),noise2(st2*vec2(6.,3.)),w);
        float foamline=mix(noise2(st*9.),noise2(st2*9.),w)*smoothstep(.2,2.4,drift.z);
        vec3 N=normalize(n+vec3((a-.5)*.24,0.,(b-.5)*.31));
        vec3 V=normalize(cameraPosition-world);
        vec3 R=reflect(-V,N);
        float fr=pow(1.-clamp(dot(N,V),0.,1.),4.);
        vec3 sky=mix(vec3(.20,.36,.38),vec3(.97,.84,.64),smoothstep(.1,.45,R.y));
        vec3 sea=mix(vec3(.007,.057,.085),vec3(.035,.24,.25),.5*(a+b));
        vec3 col=mix(sea,sky,.055+fr*.49);
        col+=vec3(.9,.84,.7)*.6*pow(max(0.,dot(R,normalize(vec3(-.25,.48,-.86)))),184.);
        float foam=smoothstep(.04,.44,froth+.33*length(n.xz))*(.15+.85*noise2(uv*39.+time));
        gl_FragColor=vec4(mix(col,vec3(.87,.98,1.),min(.96,foam+foamline*.6)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
    b.mesh = new T.Mesh(g, material)
    b.mesh.position.set(x, y, z)
    this.root.add(b.mesh)
    this.basins.push(b)
    b.active = 0.1
    b.step(0)
    return b
  }
  scatter(x, z, count, radius) {
    for (let i = 0; i < count && this.chips.length < 180; i++) {
      const a = this.random() * 6.283,
        r = radius * Math.sqrt(this.random())
      const px = x + r * Math.cos(a),
        pz = z + r * Math.sin(a)
      if (this.basin(px, pz) || blocked(this.boxes, px, pz, px, pz)) continue
      const mass = 0.014 + 0.09 * this.random()
      this.bits.setColorAt(this.chips.length, new T.Color([0xcb732e, 0x829499, 0x6a5245, 0xbfad84][i % 4]))
      this.chips.push({ x: px, y: this.ground + 0.009, z: pz, mass, vx: 0, vy: 0, vz: 0, angle: a, spin: 0 })
    }
    this.dirty = true
    this.bits.count = this.chips.length
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true
  }
  emit(x, z, dx, dz, energy, spray) {
    if (this.particles.length >= limit) return
    const level = this.basin(x, z)?.level ?? this.ground
    const s = (0.32 + this.random()) * Math.sqrt(energy)
    const life = spray ? 0.85 : 0.78 + this.random() * 0.92
    this.particles.push({
      x,
      z,
      y: level + 0.036,
      life,
      max: life,
      spray,
      vx: dx * s * (spray ? 1.55 : 3.6),
      vz: dz * s * (spray ? 1.55 : 3.6),
      vy: (spray ? 2.45 : 0.84) * s,
      size: spray ? 0.017 + this.random() * 0.052 : 0.36 + this.random() * 0.62,
    })
    this.stats[spray ? 'spray' : 'dust']++
  }
  excite(a, dt) {
    if (a.type === 'flight') {
      const h = a.y - this.ground
      const energy = clamp((a.force / 950) * (2.9 / Math.max(1.7, h)) ** 2, 0, 2)
      if (energy < 0.045) return
      const x = a.x - a.tx * h,
        z = a.z - a.tz * h
      const basin = this.basin(x, z)
      basin?.disturb(x, z, -dt * energy * 11, 0.66)
      const n = Math.floor(energy * dt * 235 + this.random())
      for (let j = 0; j < n; j++) {
        const angle = this.random() * 6.283,
          dx = Math.sin(angle),
          dz = Math.cos(angle)
        const r = 0.42 + this.random() * (0.65 + h * 0.18)
        const px = x + dx * r,
          pz = z + dz * r
        if (blocked(this.boxes, x, z, px, pz)) continue
        this.emit(px, pz, dx, dz, energy, !!this.basin(px, pz))
      }
    } else {
      const { x, z, ux, uz, basin: b } = a
      const energy = clamp(a.speed * 0.49 + a.force * 0.0021 + Math.abs(a.vy) * 0.38, 0, 2.4)
      if (energy < 0.04) return
      for (const side of [-1, 1]) {
        const px = x + uz * 0.65 * side,
          pz = z - ux * 0.65 * side
        b.disturb(px + ux * 0.42, pz + uz * 0.42, dt * energy * 16, 0.27)
        b.disturb(px - ux * 0.58, pz - uz * 0.58, -dt * energy * 14, 0.24)
        const n = Math.floor(dt * 155 * energy + this.random())
        for (let i = 0; i < n; i++) {
          const r = this.random() * 1.35 - 0.8
          const sx = px + ux * r,
            sz = pz + uz * r
          if (b.contains(sx, sz))
            this.emit(sx, sz, uz * side - ux * 0.52, -ux * side - uz * 0.52, energy, true)
        }
      }
    }
  }
  tick(dt, t = 0) {
    dt = Math.min(0.06, Math.max(0, dt))
    if (this.air) this.advanceVolumes(dt, t)
    for (const a of this.sources) this.excite(a, dt)
    const g = this.points.geometry
    let j = 0
    for (const p of this.particles) {
      p.life -= dt
      if (p.life <= 0) continue
      const drag = Math.exp(-dt * (p.spray ? 0.6 : 1.55))
      const wind = this.air?.sample(p.x, p.y, p.z)
      p.vx = p.vx * drag + (wind?.x || 0) * (1 - drag)
      p.vz = p.vz * drag + (wind?.z || 0) * (1 - drag)
      p.vy = p.spray ? p.vy - 9.81 * dt : p.vy * drag
      const x = p.x + p.vx * dt,
        z = p.z + p.vz * dt
      if (blocked(this.boxes, p.x, p.z, x, z)) continue
      p.x = x
      p.z = z
      p.y += p.vy * dt
      if (p.spray && p.y < this.ground + 0.006) {
        this.basin(x, z)?.disturb(x, z, 0.038, 0.16)
        continue
      }
      const f = p.life / p.max
      g.attributes.position.setXYZ(j, x, p.y, z)
      g.attributes.effect.setXYZ(
        j,
        p.size * (p.spray ? 1 : 1.65 - f),
        p.spray ? f : 0.41 * f * Math.min(1, 8 * (1 - f)),
        +p.spray,
      )
      this.particles[j++] = p
    }
    this.particles.length = j
    g.setDrawRange(0, j)
    g.attributes.position.needsUpdate = g.attributes.effect.needsUpdate = true
    for (const b of this.basins) {
      b.mesh.material.uniforms.time.value += dt
      if (b.active <= 0) continue
      b.step(dt)
      for (const h of b.h) this.stats.wave = Math.max(this.stats.wave, Math.abs(h))
    }
    if (!this.dirty && !this.sources.some((a) => a.type === 'flight')) return
    this.dirty = false
    for (const [i, p] of this.chips.entries()) {
      const q = this.sample(null, p.x, p.y, p.z)
      const mag = Math.hypot(q.fx, q.fz)
      const accel = clamp((mag * 0.012) / p.mass, 0, 68)
      const friction = p.y <= this.ground + 0.012 ? 4 : 0
      if (accel > friction) {
        p.vx += (q.fx / mag) * accel * dt
        p.vz += (q.fz / mag) * accel * dt
        p.vy += Math.max(0, accel * 0.37 - q.down * 0.02) * dt
        if (!p.moved) {
          p.moved = true
          this.stats.scattered++
        }
      }
      const drag = Math.exp(-dt * (1.55 + friction))
      p.vx *= drag
      p.vz *= drag
      p.vy -= 9.81 * dt
      const x = p.x + p.vx * dt,
        z = p.z + p.vz * dt
      if (blocked(this.boxes, p.x, p.z, x, z) || this.basin(x, z)) {
        p.vx *= -0.33
        p.vz *= -0.33
      } else {
        p.x = x
        p.z = z
      }
      p.y += p.vy * dt
      if (p.y < this.ground + 0.009) {
        p.y = this.ground + 0.009
        p.vy = Math.max(0, -p.vy * 0.23 - 0.07)
      }
      if (Math.abs(p.vx) + Math.abs(p.vz) + Math.abs(p.vy) > 0.006) this.dirty = true
      p.angle += dt * Math.hypot(p.vx, p.vz) * 4
      p.spin += dt * p.vy * 7
      const o = this.dummy
      o.position.set(p.x, p.y, p.z)
      o.scale.set(0.04 + p.mass, 0.015, 0.04 + p.mass * 0.36)
      o.rotation.set(p.y > this.ground + 0.025 ? p.spin : 0, p.angle, 0)
      o.updateMatrix()
      this.bits.setMatrixAt(i, o.matrix)
    }
    this.bits.instanceMatrix.needsUpdate = true
  }
  dispose() {
    this.root.removeFromParent()
    this.root.traverse((o) => {
      o.geometry?.dispose()
      o.material?.dispose()
    })
    this.bits.dispose()
  }
}
