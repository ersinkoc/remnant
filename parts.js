import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
export const V = (...a) => new T.Vector3(...a),
  pi = Math.PI
let seed = 772
export const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
export function add(p, o, x = 0, y = 0, z = 0) {
  p.add(o)
  o.position.set(x, y, z)
  return o
}
export const group = (p, ...v) => add(p, new T.Group(), ...v)
export function mesh(p, g, m, ...v) {
  let o = add(p, new T.Mesh(g, m), ...v)
  o.castShadow = o.receiveShadow = true
  return o
}
export const box = (p, m, x, y, z, w, h, d, r = 0) =>
  mesh(p, r ? new RoundedBoxGeometry(w, h, d, r > 0.04 ? 3 : 1, r) : new T.BoxGeometry(w, h, d), m, x, y, z)
export function cyl(p, m, x, y, z, r, h, axis = 'y', n = 24) {
  let o = mesh(p, new T.CylinderGeometry(r, r, h, n), m, x, y, z)
  if (axis === 'x') o.rotation.z = pi / 2
  if (axis === 'z') o.rotation.x = pi / 2
  return o
}
export function line(p, m, r, ...pts) {
  return mesh(p, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((a) => V(...a))), pts.length * 5, r, 8), m)
}
export const mat = (color, metalness = 0.1, roughness = 0.7, extra = {}) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, ...extra })
export const black = mat(0x161b1c, 0.36, 0.48),
  rubber = mat(0x111315, 0, 0.81),
  steel = mat(0x899093, 0.89, 0.31),
  iron = mat(0x41494b, 0.8, 0.42),
  copper = mat(0xb56330, 0.76, 0.35),
  sides = [-1, 1]
const loader = new T.TextureLoader()
export function tex(name, n = 1, m = n) {
  if (typeof document === 'undefined') return new T.Texture()
  const t = loader.load('/' + name + '.jpg')
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(n, m)
  t.anisotropy = 8
  if (name.endsWith('diff')) t.colorSpace = T.SRGBColorSpace
  return t
}
export function surface(name, color, n = 1, m = n, metal = 0.12, rough = 0.88) {
  return mat(color, metal, rough, {
    map: tex(name + '-diff', n, m),
    normalMap: tex(name + '-nor_gl', n, m),
    roughnessMap: tex(name + '-rough', n, m),
  })
}
export const rust = surface('rusty_metal_02', 0xbba18a, 1, 1, 0.65)
export function canvas(w, h, draw) {
  if (typeof document === 'undefined') return new T.Texture()
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
export function paint(rgb) {
  const map = canvas(768, 768, (c, w, h) => {
    for (let size = 4; size <= 1024; size *= 2) {
      let noise = document.createElement('canvas')
      noise.width = noise.height = size
      let a = noise.getContext('2d'),
        im = a.createImageData(size, size)
      for (let i = 0; i < im.data.length; i += 4) {
        let k = rand() * 255
        im.data.set([k, k, k, 255], i)
      }
      a.putImageData(im, 0, 0)
      c.globalAlpha = size === 4 ? 1 : 0.32
      c.drawImage(noise, 0, 0, w, h)
    }
    c.globalAlpha = 1
    let im = c.getImageData(0, 0, w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let i = (x + y * w) * 4,
          k = im.data[i],
          edge = Math.min(x, y, w - x, h - y)
        let v = k - 39 * Math.exp(-edge / 35) - 12 * Math.pow(y / h, 6)
        let col = v < 69 ? [53, 36, 26] : v < 85 ? [121, 63, 29] : v < 91 ? [194, 138, 76] : rgb
        for (let j = 0; j < 3; j++) im.data[i + j] = col[j] * (0.39 + k / 213) + rand() * 14
      }
    c.putImageData(im, 0, 0)
    for (let i = 0; i < 2300; i++) {
      let x = rand() * w,
        y = rand() * h,
        l = rand() ** 7 * 80
      c.strokeStyle = rand() < 0.6 ? '#1f130d99' : '#fffadf77'
      c.lineWidth = rand() * 2
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + l * (rand() - 0.5), y + l)
      c.stroke()
    }
  })
  return mat(0xffffff, 0.48, 0.54, {
    map,
    bumpMap: map,
    bumpScale: 0.0018,
    roughnessMap: tex('rusty_metal_02-rough'),
  })
}
export const yellow = paint([186, 100, 34]),
  white = paint([152, 151, 134]),
  blue = paint([66, 84, 83])
export function label(p, str, x, y, z, w, h, color = '#171917', size = 195) {
  let t = canvas(768, 256, (c) => {
    c.fillStyle = color
    c.font = '900 ' + size + 'px Arial'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(str, 384, 139, 748)
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 9000; i++) c.fillRect(rand() * 768, rand() * 256, rand() * 5, rand() * 6)
  })
  let o = mesh(
    p,
    new T.PlaneGeometry(w, h),
    mat(0xffffff, 0.15, 0.65, { map: t, transparent: true, depthWrite: false }),
    x,
    y,
    z,
  )
  o.castShadow = false
  return o
}
export const lit = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) })
export const cyan = lit(1.7, 6, 6),
  amber = lit(6, 2, 0.22)
const radial = canvas(128, 128, (c) => {
  let g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (let [k, a] of [
    [0, 1],
    [0.22, 0.55],
    [0.55, 0.14],
    [1, 0],
  ])
    g.addColorStop(k, 'rgba(255,255,255,' + a + ')')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
})
export function glow(p, x, y, z, s, color = 0x44ffff, opacity = 0.55) {
  let a = add(
    p,
    new T.Sprite(
      new T.SpriteMaterial({
        map: radial,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
    x,
    y,
    z,
  )
  a.scale.setScalar(s)
  return a
}
export function shade(p, x, z, w, d, y = 0.012) {
  let o = mesh(
    p,
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({
      map: radial,
      color: 0x010403,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    }),
    x,
    y,
    z,
  )
  o.rotation.x = -pi / 2
  o.castShadow = false
  return o
}
export function batch(root) {
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert(),
    sets = new Map(),
    old = []
  root.traverse((o) => {
    if (!o.isMesh || o.material.transparent || o.userData.dynamic) return
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld))
    if (!sets.has(o.material)) sets.set(o.material, [])
    sets.get(o.material).push(g)
    old.push(o)
  })
  for (let o of old) {
    o.removeFromParent()
    o.geometry.dispose()
  }
  for (let [m, gs] of sets) mesh(root, mergeGeometries(gs), m)
}
