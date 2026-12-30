import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import {
  V,
  group,
  add,
  mesh,
  box,
  cyl,
  line,
  mat,
  black,
  rubber,
  steel,
  iron,
  copper,
  sides,
  rust,
  yellow,
  white,
  blue,
  label,
  cyan,
  amber,
  glow,
  shade,
  batch,
  pi,
  rand,
  surface,
  tex,
} from './parts.js'
import { robot, pose, cell } from './robot.js'
export function yard(scene) {
  let hall = group(scene),
    plants = group(scene)
  let floor = surface('damaged_concrete_floor_02', 0x979e99, 8, 8, 0.16, 0.66)
  let ground = mesh(scene, new T.PlaneGeometry(48, 48), floor, 0, 0, -6)
  ground.rotation.x = -pi / 2
  ground.castShadow = false
  const shader = Reflector.ReflectorShader
  let water = new Reflector(new T.PlaneGeometry(30, 34), {
    textureWidth: 768,
    textureHeight: 448,
    multisample: 0,
    shader: {
      ...shader,
      uniforms: { ...shader.uniforms, noise: { value: null } },
      vertexShader: 'varying vec2 coord;\n' + shader.vertexShader.replace('vUv =', 'coord = uv; vUv ='),
      fragmentShader:
        'varying vec2 coord; uniform sampler2D noise;\n' +
        shader.fragmentShader
          .replace(
            'vec4 base = texture2DProj( tDiffuse, vUv );',
            `
 vec2 uv=coord*vec2(4.,6.);
 float n=texture2D(noise,uv).g;
 float a=texture2D(noise,uv*.45).g;
 vec2 jitter=texture2D(noise,uv*vec2(3.,16.)).rg-.5;
 vec4 base=texture2D(tDiffuse,vUv.xy/vUv.w+jitter*.025);
 `,
          )
          .replace(
            'vec4( blendOverlay( base.rgb, color ), 1.0 )',
            'vec4(base.rgb, .04+.57*smoothstep(.29,.48,n*.38+a*.62))',
          ),
    },
  })
  water.material.uniforms.noise.value = tex('rusty_metal_02-rough')
  water.material.transparent = true
  water.material.depthWrite = false
  water.renderOrder = -2
  water.rotation.x = -pi / 2
  add(scene, water, 0, 0.005, -4)
  const concrete = surface('cracked_concrete_wall', 0xb7bcb8, 2, 2),
    moss = surface('concrete_moss', 0x868e77),
    tin = surface('rusty_corrugated_iron', 0x909a98, 3, 2, 0.48),
    red = surface('rusty_painted_metal', 0xc38058, 2, 1, 0.6)
  const dark = mat(0x282e2e, 0.63),
    stripe = mat(0xd99436, 0.2, 0.83, { map: tex('cracked_concrete_wall-diff', 1, 5) })
  function beam(a, b, w, m = rust) {
    let dir = V(...b).sub(V(...a)),
      o = box(
        hall,
        m,
        ...dir
          .clone()
          .multiplyScalar(0.5)
          .add(V(...a))
          .toArray(),
        w,
        dir.length(),
        w,
      )
    o.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize())
  }
  for (let s of sides) {
    let x = s * 5.45
    for (let k = -2; k < 3; k++) {
      let z = 1 - k * 4.5
      box(hall, concrete, x, 1.32, z, 0.51, 2.64, 4.5)
      box(hall, tin, x, 7.2, z, 0.36, 2.6, 4.5)
      for (let j = 0; j < 7; j++) box(hall, dark, x, 4.3, z - 2.25 + j * 0.65, 0.098, 3.55, 0.059)
      for (let j = 0; j < 5; j++) box(hall, dark, x, 2.64 + j * 0.81, z, 0.11, 0.064, 4.5)
      for (let j = 0; j < 23; j++)
        if (rand() < 0.48)
          box(
            hall,
            matGlass,
            x,
            3.04 + Math.floor(j / 6) * 0.81,
            z - 1.925 + (j % 6) * 0.65,
            0.032,
            0.8,
            0.635,
          )
      box(hall, moss, x - s * 0.49, 0.57, z, 0.95, 1.14, 0.94)
      box(hall, rust, x - s * 0.49, 4.62, z, 0.33, 7.9, 0.38)
      for (let j of sides) box(hall, iron, x - s * 0.49 + j * 0.18, 4.62, z, 0.045, 7.9, 0.58)
      beam([x - s * 0.5, 5.1, z], [x - s * 2.7, 7.46, z], 0.17)
      for (let j = 0; j < 3; j++)
        cyl(hall, j === 0 ? red : iron, x - s * 0.78, 2.21 + j * 0.22, z, 0.112 - j * 0.018, 4.5, 'z')
      if (s === 1) {
        for (let h of [7.4, 8.35]) box(hall, dark, 0, h, z, 10.6, 0.18, 0.21)
        for (let j = -5; j < 5; j++) beam([j, 7.45, z], [j + 0.5, 8.34, z], 0.076)
        for (let j = -5; j < 5; j++) if (rand() < 0.56) box(hall, tin, j, 8.5, z, 1, 0.09, 4.48)
      }
    }
    for (let j = 0; j < 6; j++) {
      let z = 3 - j * 3
      box(hall, stripe, s * 1.72, 0.002, z, 0.082, 0.005, 2.81)
      box(hall, iron, s * 1.95, 0.009, z, 0.09, 0.019, 3)
      box(hall, steel, s * 1.95, 0.02, z, 0.035, 0.01, 3)
      for (let n = 0; n < 6; n++) box(hall, iron, s * 1.95, 0.013, z + n * 0.5 - 1.25, 0.2, 0.022, 0.063)
    }
    for (let j = 0; j < 4; j++)
      line(
        hall,
        j === 1 ? rust : rubber,
        0.019 + rand() * 0.026,
        [s * 4.6, 6.6 - j * 0.35, 4],
        [s * 4.23, 4 - rand() * 2, -3],
        [s * 4.6, 5, -8],
        [s * 3.1, 5.4 - j * 0.49, -12],
        [s * 3, 6.3, -17],
      )
  }
  for (let z of [-8, 7]) {
    for (let s of sides) {
      let x = s * 4
      box(hall, concrete, x, 3.9, z, 3.6, 7.8, 0.65)
      box(hall, moss, x, 0.55, z + 0.31, 3.6, 1.1, 0.19)
      box(hall, red, s * 2.23, 2.9, z, 0.23, 5.8, 1)
      for (let j = 0; j < 11; j++) box(hall, dark, x, 5 + j * 0.14, z + 0.37, 2, 0.08, 0.08)
      for (let j = 0; j < 3; j++) {
        cyl(hall, j === 1 ? red : iron, s * (4.59 + j * 0.22), 2.44, z + 0.54, 0.093, 4.88)
      }
      label(hall, s === 1 ? '04' : 'B', x - s * 0.54, 3.52, z + 0.332, 3.95, 2.17, '#e1ddc2')
      label(hall, 'SERVICE  /  BAY', x - s * 0.54, 2.44, z + 0.335, 1.93, 0.31, '#ebe6c9')
    }
    box(hall, tin, 0, 6.93, z, 4.5, 2.42, 0.51)
    box(hall, red, 0, 5.67, z, 10.2, 0.43, 0.87)
    for (let j = 0; j < 4; j++) box(hall, dark, 0, 5.41 - j * 0.158, z, 4.28, 0.149, 0.22)
  }
  for (let i = 0; i < 6; i++)
    line(
      hall,
      rubber,
      0.015 + rand() * 0.023,
      [-5, 6, -6.5],
      [rand() * 2 - 2, 3.2 + rand() * 2, -6.7],
      [3.3, 5.43, -7],
      [5, 4, -7],
    )

  box(hall, moss, 0, -0.55, -36, 80, 1, 55)
  // Derelict rail viaduct and elevated storage tank
  for (let x = -15; x <= 15; x += 5) {
    box(hall, concrete, x, 1.58, -21, 0.64, 3.21, 0.82)
    box(hall, rust, x, 3.42, -21, 5, 0.44, 1.21)
    for (let j = 0; j < 7; j++) box(hall, dark, x - 2.5 + j * 0.714, 4, -20.47, 0.045, 0.98, 0.045)
    box(hall, iron, x, 4.46, -20.47, 5, 0.053, 0.06)
  }
  const tx = -1.52
  for (let s of sides) {
    cyl(hall, rust, tx + s * 0.97, 3.28, -17, 0.093, 6.56)
    for (let j = 0; j < 4; j++)
      beam([tx + s * 0.97, j * 1.6, -17], [tx - s * 0.97, j * 1.6 + 1.6, -17], 0.067)
  }
  cyl(hall, red, tx, 7.53, -17, 1.37, 2.52)
  for (let j = 0; j < 5; j++) cyl(hall, iron, tx, 6.3 + j * 0.62, -17, 1.423, 0.081)
  mesh(hall, new T.ConeGeometry(1.61, 0.68, 24), rust, tx, 9.12, -17)
  cyl(hall, iron, tx, 9.68, -17, 0.044, 1.48)
  for (let k = 0; k < 4; k++) {
    let x = 2.6 + k * 2
    cyl(hall, red, x, 2.9, -14 - k, 0.104, 5.8)
    box(hall, dark, x, 5.55, -14 - k, 1.35, 0.105, 0.15)
    line(
      hall,
      black,
      0.024,
      [-6, 7 - k * 0.34, -14],
      [0, 4.3 - k * 0.33, -14],
      [x, 5.52, -14 - k],
      [6, 5, -11],
    )
  }
  for (let i = 0; i < 45; i++) {
    let x = rand() * 50 - 25,
      z = -35 - rand() * 19,
      h = rand() * 12 + 3
    if (Math.abs(x) < 1.9) continue
    box(hall, concrete, x, h / 2, z, 4, h, 4)
    for (let j = 1; j < h; j += 1.24) box(hall, dark, x, j, z + 2, 3.7, 0.64, 0.12)
    cyl(hall, rust, x, h, z, 0.066, rand() * 8)
  }
  for (let i = 0; i < 10; i++)
    box(hall, concrete, (i % 2 ? 1 : -1) * (18 + rand() * 5), 3, -16 + i * 3, 3, rand() * 11, 3)
  // workbench and dormant unit
  const donor = robot(scene, true)
  pose(donor, 0, 0, 0, 0.99)
  donor.root.position.set(0.56, 0, -2.62)
  donor.body.rotation.x = 0.105
  donor.head.rotation.set(0.34, -0.26, -0.32)
  box(hall, rust, 0.56, 0.241, -2.81, 0.97, 0.48, 0.61, 0.054)
  const spare = cell(donor.body, 0, 0.51, 0.394)
  scene.attach(spare)
  function crate(x, z, n) {
    for (let k = 0; k < n; k++) {
      let y = 0.36 + k * 0.72
      box(hall, blue, x, y, z, 1, 0.68, 0.79, 0.05)
      for (let s of sides) {
        box(hall, iron, x + s * 0.39, y, z, 0.073, 0.713, 0.826)
        box(hall, iron, x, y + s * 0.276, z, 1.025, 0.074, 0.824)
      }
      label(hall, '//  24', x, y, z + 0.402, 0.52, 0.217, '#ddd7be')
    }
    shade(scene, x, z, 2.2, 1.7)
  }
  for (let i = 0; i < 9; i++) crate(-3.76 + rand() * 0.6, 2 - i, 1 + Math.floor(rand() * 3))
  crate(3.2, -5.1, 2)
  crate(4.28, -5.23, 3)
  crate(4.32, 0.21, 1)
  let dock = group(hall, 2.78, 0, -3.39)
  dock.rotation.y = -0.23
  box(dock, iron, 0, 0.14, 0, 1.06, 0.28, 0.84, 0.065)
  box(dock, black, 0, 1.18, 0, 0.817, 2.08, 0.61, 0.08)
  box(dock, yellow, 0, 1.29, 0, 0.875, 1.93, 0.55, 0.078)
  box(dock, iron, 0, 1.41, 0.271, 0.676, 1.53, 0.1, 0.047)
  box(dock, black, 0, 1.68, 0.321, 0.564, 0.718, 0.046, 0.022)
  label(dock, '⚡', 0, 1.72, 0.352, 1.26, 0.55, '#ffb32e', 238)
  label(dock, 'POWER', 0, 2.071, 0.329, 0.41, 0.109, '#ffcd79')
  for (let j = 0; j < 8; j++) box(dock, black, 0, 0.734 + j * 0.048, 0.328, 0.47, 0.026, 0.032)
  for (let s of sides) {
    box(dock, amber, s * 0.378, 1.34, 0.283, 0.026, 1.47, 0.026)
    glow(dock, s * 0.38, 1.46, 0.31, 0.89, 0xff8215, 0.38)
    line(
      dock,
      rubber,
      0.043,
      [s * 0.45, 1.51, 0],
      [s * 0.69, 1.3, 0.04],
      [s * 0.642, 0.31, 0.22],
      [s * 0.48, 0.18, 0.2],
    )
  }
  box(dock, amber, 0, 2.253, 0, 0.53, 0.05, 0.22)
  glow(dock, 0, 2.31, 0.1, 1.32, 0xff8622, 0.61)
  add(scene, new T.PointLight(0xff8126, 4, 3.8), 2.65, 1.42, -2.72)
  shade(scene, 2.78, -3.39, 2.3, 1.67)
  for (let j = 0; j < 3; j++)
    line(
      hall,
      j === 0 ? red : rubber,
      0.034,
      [3, 0.22, -3.3],
      [3.56, 0.04, -2.64],
      [3.2 + j * 0.24, 0.039, -1.62],
      [2.5 + j * 0.22, 0.042, -0.44],
      [3.78, 0.04, 0.86 + j * 0.24],
      [5, 0.04, 0.6],
    )
  // scattered ballast, grass and trailing vines
  let leaves = [0x697731, 0x39491d, 0x9ba23e, 0x475825].map((c) => mat(c, 0, 0.73, { side: T.DoubleSide }))
  let arrays = leaves.map(() => [])
  function blade(x, y, z, h, r, w) {
    let dx = Math.sin(r),
      dz = Math.cos(r),
      a = arrays[Math.floor(rand() * 4)],
      l = Math.abs(h) * rand()
    a.push(x - w * dz, y, z + w * dx, x + w * dz, y, z - w * dx, x + l * dx, y + h, z + l * dz)
  }
  for (let j = 0; j < 650; j++) {
    let x = (rand() > 0.5 ? 1 : -1) * (2.06 + rand() * 3.05),
      z = 5 - rand() * 19
    if (j < 110) {
      x = rand() * 9 - 4.5
      z = -7 - rand() * 9
    }
    for (let k = 0; k < 32; k++)
      blade(
        x + rand() * 0.35,
        0,
        z + rand() * 0.42,
        0.056 + rand() ** 2 * 0.44,
        rand() * 6.28,
        rand() * 0.029,
      )
  }
  for (let j = 0; j < 64; j++) {
    let x = rand() * 10 - 5,
      h = rand() ** 2 * 2.27 + 0.11
    for (let k = 0; k < h; k += 0.044)
      blade(x + 0.07 * Math.sin(k * 5), 5.66 - k, -7.39 + rand() * 0.2, -0.18, rand() * 6, 0.081)
  }
  for (let j = 0; j < 420; j++) {
    const x = (j % 2 ? 1 : -1) * ([3.15, 12.7, 13.8, 5][j % 4] + rand() * 0.63 - 0.32)
    const z = -11 - rand() * 17
    for (let n = 0; n < 27; n++)
      blade(
        x + rand() * 0.23,
        0.013,
        z + rand() * 0.44,
        0.054 + rand() ** 3 * 0.49,
        rand() * 6.28,
        rand() * 0.021,
      )
    if (j % 3 === 0)
      mesh(plants, new T.DodecahedronGeometry(0.034 + 0.11 * rand()), moss, x, 0.027, z).scale.y = 0.61
  }
  for (let [i, pos] of arrays.entries()) {
    let g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    mesh(scene, g, leaves[i])
  }
  for (let i = 0; i < 960; i++) {
    let x = (rand() > 0.5 ? 1 : -1) * (0.4 + rand() * 4.6),
      z = 4 - rand() * 12,
      r = (0.018 + rand() ** 3 * 0.19) * (Math.abs(x) < 2 ? 0.31 : 1)
    let rock = mesh(plants, new T.DodecahedronGeometry(r), [moss, rust, concrete, iron][i % 4], x, 0.009, z)
    rock.scale.y = 0.18 + rand() * 0.49
    rock.rotation.y = rand() * 6
  }
  batch(plants)
  batch(hall)
  const dust = new T.BufferGeometry()
  dust.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 3900 }, (_, i) => rand() * 12 - (i % 3 === 0 ? 6 : i % 3 === 1 ? 0 : 8)),
      3,
    ),
  )
  let motes = add(
    scene,
    new T.Points(
      dust,
      new T.PointsMaterial({
        color: 0xffe6a1,
        size: 0.009,
        transparent: true,
        opacity: 0.59,
        depthWrite: false,
      }),
    ),
  )
  return { spare, water, motes, donor }
}
const matGlass = mat(0x697c7c, 0.37, 0.31)
