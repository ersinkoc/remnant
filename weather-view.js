import * as T from 'three'
import { group, box, cyl, iron, steel, black, amber, yellow, cyan } from './parts.js'
import { localWeather } from './weather.js'

export function weatherView(base, c, span, scene, sun, parcel) {
  const root = group(base)
  const sky = scene.background?.clone()
  const storm = new T.Color(0x536877)
  const g = new T.BufferGeometry(),
    a = new Float32Array(3600 * 6)
  g.setAttribute('position', new T.BufferAttribute(a, 3))
  const rain = new T.LineSegments(
    g,
    new T.LineBasicMaterial({ color: 0xc2e6f4, transparent: true, opacity: 0.32, depthWrite: false }),
  )
  rain.frustumCulled = false
  root.add(rain)
  const water = new T.Mesh(
    new T.PlaneGeometry(span * 2, span * 2, 64, 64).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({
      color: 0x326378,
      roughness: 0.2,
      metalness: 0.36,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  )
  root.add(water)
  const works = group(root)
  const alarm = new T.PointLight(0xff7626, 0, 6)
  works.add(alarm)
  box(works, black, 0, 0.7, 2.77, 3.8, 1.08, 0.12)
  for (const s of [-1, 1]) {
    cyl(works, steel, 1.88 * s, 1.33, 2.77, 0.066, 2.6)
    cyl(works, amber, 1.88 * s, 2.7, 2.77, 0.14, 0.24)
    box(works, iron, s * 1.72, 0.17, 2.81, 0.38, 0.28, 0.53)
  }
  for (let i = -4; i <= 4; i++) box(works, yellow, i * 0.38, 0.7, 2.85, 0.19, 0.91, 0.032).rotation.z = -0.42
  for (const height of [1.22, 2.52]) {
    box(works, iron, 0, height, 2.61, 3.8, 0.11, 0.14)
    box(works, steel, 0, height + 0.05, 2.76, 3.88, 0.045, 0.045)
  }
  const carriage = group(works)
  box(carriage, steel, 0, 1.9, 2.87, 0.072, 1.4, 0.09)
  for (const height of [1.26, 2.57]) box(carriage, yellow, 0, height, 2.8, 0.32, 0.15, 0.25, 0.016)
  const head = group(works)
  box(head, iron, 0, 0, 0, 0.43, 0.32, 0.27, 0.04)
  box(head, cyan, 0, 0, 0.143, 0.26, 0.071, 0.032)
  cyl(head, steel, 0, -0.17, -0.14, 0.051, 0.23, 'z')
  const sparks = []
  for (let i = 0; i < 20; i++) sparks.push(box(head, i % 3 ? amber : cyan, 0, 0, 0, 0.009, 0.057, 0.009))
  const torch = new T.PointLight(0x67c7ff, 0, 4)
  head.add(torch)
  const plates = []
  for (let i = 0; i < 5; i++) {
    const plate = box(works, black, -1.34 + 0.67 * i, 1.87, 2.55, 0.69, 1.15, 0.095, 0.014)
    plates.push(plate)
  }
  const spans = [group(root), group(root)]
  for (let i = 0; i < 8; i++) {
    const strut = group(spans[0])
    const gate = group(spans[1])
    for (const s of [-1, 1]) {
      const arm = box(strut, steel, s * 0.37, 0.91, 0, 0.094, 1.9, 0.096)
      arm.rotation.z = -s * 0.42
      box(strut, yellow, s * 0.73, 1.76, 0, 0.18, 0.18, 0.165)
    }
    box(gate, iron, 0, 0.55, 0, 1.5, 1.1, 0.18)
    box(gate, yellow, 0, 1.055, 0, 1.5, 0.075, 0.19)
    for (let k = 1; k <= 3; k++) box(gate, steel, 0, k * 0.27, 0, 1.5, 0.05, 0.22)
  }
  const w = c.weather
  const result = {
    tick(t) {
      const f = localWeather(c, t)
      const darkness = Math.min(1, (f.wind / 22) * f.intensity * 0.9 + f.rain / 140)
      if (sky && sun) {
        scene.background.copy(sky).lerp(storm, darkness)
        scene.fog.color.copy(scene.background)
        scene.fog.density = 0.0105 + darkness * 0.017
        sun.intensity = 4.7 - darkness * 3.35
      }
      rain.visible = f.rain > 1
      if (rain.visible) {
        const n = Math.min(3600, Math.floor(f.rain * 65))
        const size = span * 2
        for (let i = 0; i < n; i++) {
          const y = 25 - ((i * 7.451 + t * 13) % 25)
          const x = ((i * 17.178 + (25 - y) * f.wind * 0.048) % size) - span
          const z = ((i * 29.673 + y * 0.19) % size) - span
          const j = i * 6
          a[j] = x
          a[j + 1] = y
          a[j + 2] = z
          a[j + 3] = x - 0.016 * f.wind
          a[j + 4] = y + 0.36
          a[j + 5] = z + 0.068
        }
        g.setDrawRange(0, n * 2)
        g.attributes.position.needsUpdate = true
      }
      water.visible = f.depth > 0.055
      if (water.visible) {
        water.position.y = 0.045 + f.depth
        const v = water.geometry.attributes.position
        for (let i = 0; i < v.count; i++)
          v.setY(i, 0.024 * Math.sin(t * 4 + v.getX(i) * 1.6) + 0.026 * Math.cos(v.getZ(i) * 2 - t * 3))
        v.needsUpdate = true
        water.geometry.computeVertexNormals()
      }
      works.visible = w.damage > 0
      if (works.visible) {
        const [x, z] = parcel(w.target, c.seed)
        works.position.set(x, 0, z)
        const remaining = Math.min(1, (w.repair - t) / 100)
        head.position.set(1.43 * Math.sin(t * 0.86), 1.85 + 0.29 * Math.cos(3 * t), 2.92)
        carriage.position.x = head.position.x
        for (const [i, spark] of sparks.entries()) {
          const u = (t * 2.7 + i * 0.618) % 1
          spark.position.set(Math.sin(i * 37) * u * 0.32, -0.17 + 0.12 * u - 0.77 * u * u, -0.24 + 0.32 * u)
          spark.rotation.z = 0.51 * Math.sin(37 * i)
          spark.scale.setScalar(1 - u)
        }
        alarm.position.set(0, 1.7, 3.1)
        alarm.intensity = 5 + 5 * Math.sin(t * 7)
        torch.intensity = 3 + 3 * Math.sin(t * 51)
        plates.forEach((v, i) => {
          v.rotation.x = remaining * (0.16 + 0.065 * i)
          v.rotation.z = remaining * 0.14 * Math.cos(i * 7)
        })
      }
      for (const [kind, group] of spans.entries()) {
        const plan = w.plans[kind]
        group.visible = !!plan
        if (!plan) continue
        for (const [i, piece] of group.children.entries()) {
          piece.visible = i < plan.count
          const [x, z] = parcel(i % c.buildings.length, c.seed)
          piece.position.set(x, 0.065, z + (kind ? 2.84 : 2.68))
          piece.scale.y = kind
            ? plan.span * (w.ready && f.intensity > 0.02 ? 1 : 0.22)
            : 0.8 + plan.span * 0.44
        }
      }
      return f
    },
    dispose() {
      root.traverse((o) => o.geometry?.dispose())
      rain.material.dispose()
      water.material.dispose()
      root.removeFromParent()
    },
  }
  return result
}
