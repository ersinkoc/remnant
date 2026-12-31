import * as T from 'three'

// Split every triangle crossing the failed section. Interpolate the original
// texture coordinates and normals at both lips instead of stretching faces.
export function splitWeb(geometry, matrix, inv, mid, height) {
  const attributes = Object.entries(geometry.attributes)
  const buffers = attributes.map(() => [])
  const pos = geometry.attributes.position
  const local = new T.Vector3()
  const distance = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++)
    distance[i] = local.fromBufferAttribute(pos, i).applyMatrix4(matrix).y - mid
  function emit(i, j, side) {
    const u = i === j ? 0 : distance[i] / (distance[i] - distance[j])
    for (const [k, [name, a]] of attributes.entries()) {
      const out = buffers[k]
      if (name === 'position') {
        local.fromBufferAttribute(pos, i)
        if (i !== j) local.lerp(new T.Vector3().fromBufferAttribute(pos, j), u)
        local.applyMatrix4(matrix)
        const lip = Math.max(0, 1 - (2 * Math.abs(local.y - mid)) / height)
        local.y += side * lip * height * (0.009 + 0.004 * Math.sin(141 * local.x + 128 * local.z))
        local.applyMatrix4(inv)
        out.push(local.x, local.y, local.z)
      } else
        for (let c = 0; c < a.itemSize; c++) {
          const v = a.getComponent(i, c)
          out.push(v + u * (a.getComponent(j, c) - v))
        }
    }
  }
  const idx = geometry.index?.array
  for (let k = 0; k < (idx?.length ?? pos.count); k += 3) {
    const tri = idx ? [idx[k], idx[k + 1], idx[k + 2]] : [k, k + 1, k + 2]
    for (const side of [-1, 1]) {
      const polygon = []
      for (let q = 0; q < 3; q++) {
        const i = tri[q],
          j = tri[(q + 1) % 3]
        if (distance[i] * side >= 0) polygon.push([i, i])
        if (distance[i] * distance[j] < 0) polygon.push([i, j])
      }
      for (let t = 2; t < polygon.length; t++) {
        emit(...polygon[0], side)
        emit(...polygon[t - 1], side)
        emit(...polygon[t], side)
      }
    }
  }
  geometry.setIndex(null)
  attributes.forEach(([name, a], k) =>
    geometry.setAttribute(name, new T.Float32BufferAttribute(buffers[k], a.itemSize)),
  )
  geometry.computeBoundingBox()
}
