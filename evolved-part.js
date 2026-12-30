import * as T from 'three'
import { geometryOf } from './evolution.js'

const alloys = [0xf7a94c, 0x68dccc, 0xb7ccec].map(
  (color) => new T.MeshStandardMaterial({ color, metalness: 0.63, roughness: 0.34 }),
)
const steel = new T.MeshStandardMaterial({ color: 0xb8c4c6, metalness: 0.78, roughness: 0.3 })
const pin = new T.CylinderGeometry(0.044, 0.045, 0.36, 6).rotateX(Math.PI / 2)
const edge = new T.LineBasicMaterial({ color: 0xffe6b2, transparent: true, opacity: 0.46 })
export function mill(genes) {
  const { outline, holes } = geometryOf(genes)
  const loop = (points) => points.map(([x, y]) => new T.Vector2(x, y))
  const shape = new T.Shape(loop(outline))
  shape.holes = holes.map((h) => new T.Path(loop(h)))
  const mesh = new T.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false })
  const v = mesh.attributes.position
  const depth = [...genes.map((g) => g.depth), 0.1]
  for (let i = 0; i < v.count; i++) {
    const x = T.MathUtils.clamp((v.getX(i) - 0.092) / 0.816, 0, 1) * (depth.length - 1)
    const j = Math.min(depth.length - 2, Math.floor(x))
    v.setXYZ(
      i,
      v.getX(i) - 0.5,
      v.getY(i),
      (v.getZ(i) - 0.5) * T.MathUtils.lerp(depth[j], depth[j + 1], x - j),
    )
  }
  mesh.computeVertexNormals()
  return mesh
}
export function fitPrototype(bot, part) {
  if (bot.blueprint === part) return
  bot.blueprint = part
  const old = bot.prototypeMesh
  if (old) {
    old.removeFromParent()
    old.geometry.dispose()
    old.children[0].geometry.dispose()
    bot.prototypeMesh = null
  }
  if (!part) return
  const mesh = new T.Mesh(mill(part.genes), alloys[part.slot])
  mesh.name = 'E-' + part.id
  mesh.castShadow = mesh.receiveShadow = true
  mesh.add(new T.LineSegments(new T.EdgesGeometry(mesh.geometry, 24), edge))
  for (const side of [-1, 1]) {
    const bolt = new T.Mesh(pin, steel)
    bolt.position.set(0.451 * side, side < 0 ? part.genes[0].camber * 0.53 : 0, -0.099)
    mesh.add(bolt)
  }
  mesh.scale.setScalar(bot.factory ? 1.12 : 0.45)
  mesh.position.set(0, bot.factory ? 0 : 0.299, bot.factory ? 0 : 0.328)
  bot.body.add(mesh)
  bot.prototypeMesh = mesh
}
