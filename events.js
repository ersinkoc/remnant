import * as T from 'three'
import {
  V,
  box,
  cyl,
  group,
  steel,
  rust,
  iron,
  black,
  blue,
  white,
  yellow,
  amber,
  cyan,
  glow,
  shade,
  label,
  batch,
  pi,
  rand,
} from './parts.js'

// Physical props share the simulation with released armour and cargo.
export function events(scene, R, world, debris) {
  const drums = []
  for (const [index, [x, z]] of [
    [-2.6, -10.97],
    [3.42, -12.2],
    [3.93, -12.32],
    [-7, -15],
    [-7.48, -14.72],
    [-2, -20],
    [7.38, -19],
    [1, -23],
    [0.55, -23.28],
    [-1.85, -25],
    [-1.35, -25],
    [9, -11],
  ].entries()) {
    const object = group(scene, x, 0.42, z)
    cyl(object, index % 3 === 0 ? rust : blue, 0, 0, 0, 0.219, 0.787)
    for (let j of [-0.385, -0.17, 0.17, 0.385]) cyl(object, iron, 0, j, 0, 0.227, 0.026)
    cyl(object, black, 0, 0.399, 0, 0.196, 0.012)
    cyl(object, steel, 0.119, 0.413, 0, 0.037, 0.021)
    cyl(object, index % 2 ? white : yellow, 0, 0.04, 0, 0.222, 0.145)
    label(object, 'OIL', 0, 0.044, 0.225, 0.21, 0.103)
    batch(object)
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, 0.412, z)
        .setAngularDamping(0.67)
        .setLinearDamping(0.39)
        .setCcdEnabled(true),
    )
    world.createCollider(
      R.ColliderDesc.cylinder(0.404, 0.226).setDensity(91).setFriction(0.72).setRestitution(0.18),
      body,
    )
    debris.push({ body, object })
    drums.push({ body, object, shadow: shade(scene, x, z, 1.08, 1.1) })
  }
  // District courier on the elevated service track
  const train = group(scene, 0, 3.8, -21)
  for (let i = 0; i < 3; i++) {
    let x = i * 3.27
    box(train, iron, x, 0.184, 0, 3.17, 0.257, 1.04, 0.057)
    box(train, i ? rust : yellow, x, 0.86, 0, 3.05, 1.23, 0.99, 0.088)
    for (let j = -5; j <= 5; j++) {
      box(train, iron, x + j * 0.255, 0.87, 0.497, 0.067, 1.12, 0.071)
      if (i === 0) box(train, black, x + j * 0.255, 1.03, 0.51, 0.227, 0.478, 0.04)
    }
    for (let s of [-1, 1]) {
      cyl(train, black, x + s * 1.04, 0.04, 0, 0.213, 0.97, 'z')
      box(train, amber, x + 1.546, 0.63, 0.36 * s, 0.043, 0.175, 0.125)
    }
  }
  batch(train)
  const beacon = glow(train, 1.59, 0.66, 0.36, 1.32, 0xffcb66, 0.63)
  const data = [
    [-3.3, 4.2, 'Transit key', 'The last train left empty. The dispatch clock is still running.'],
    [2.4, -6.49, 'Service bulletin', 'Nine hundred maintenance cycles since the last human sign-off.'],
    [-8, -11.2, 'Grid record', 'The power cut was deliberate. The reservoirs were almost dry.'],
    [8.14, -13.1, 'Water sample', 'The pumps still contain traces of salt water.'],
    [-2.32, -18.54, 'Signal log', 'A relay beyond the valley repeats the same six digits.'],
    [7.28, -22.16, 'Shift record', 'The foundry stamped its final chassis eighty-three years ago.'],
    [-3.25, -26.44, 'Optical record', 'Wild grass grows between the rails. No human tracks.'],
    [2.32, -27.58, 'Return address', 'A machine on the coast is listening for the beacon.'],
  ]
  const logs = data.map(([x, z, title, body]) => {
    const o = group(scene, x, 0.064, z)
    box(o, iron, 0, 0, 0, 0.234, 0.104, 0.168, 0.021)
    box(o, cyan, 0, 0.056, 0, 0.176, 0.015, 0.069)
    glow(o, 0, 0.099, 0, 0.73, 0x24d4f7, 0.73)
    return { o, title, body, taken: false }
  })
  const ring = new T.Mesh(
    new T.RingGeometry(0.984, 1, 100),
    new T.MeshBasicMaterial({
      color: 0x55e6f4,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  ring.rotation.x = -pi / 2
  ring.position.y = 0.043
  ring.visible = false
  scene.add(ring)
  let pulse = -10,
    clock = 0,
    passed = false,
    nextMessage = 0
  function scan(pos, boost, fx, say) {
    pulse = clock
    ring.position.x = pos.x
    ring.position.z = pos.z
    fx.latch()
    const r = boost ? 17 : 6
    ring.userData.r = r
    for (const { body, object } of drums) {
      const delta = object.position.clone().sub(pos)
      delta.y = 0
      const dist = delta.length()
      if (dist < r * 0.61)
        body.applyImpulseAtPoint(
          delta.normalize().multiplyScalar(15 / (dist + 0.42)),
          V(object.position.x, 0.74, object.position.z),
          true,
        )
    }
    const nearest = logs
      .filter((l) => !l.taken)
      .sort((a, b) => a.o.position.distanceTo(pos) - b.o.position.distanceTo(pos))[0]
    if (!nearest) return say('Pulse discharged  /  Archive complete')
    const v = nearest.o.position.clone().sub(pos)
    say(
      'Memory shard  /  ' +
        Math.ceil(v.length()) +
        ' m  ·  ' +
        (v.z < 0 ? 'N' : 'S') +
        (v.x < 0 ? 'W' : 'E') +
        '  ·  Move close to recover',
    )
  }
  function tick(t, pos, online, fx, say, free, power) {
    clock = t
    ring.visible = t - pulse < 1.4
    if (ring.visible) {
      const f = (t - pulse) / 1.4
      ring.scale.setScalar(ring.userData.r * f)
      ring.material.opacity = 0.66 * (1 - f)
    }
    for (let { object, shadow } of drums) shadow.position.set(object.position.x, 0.013, object.position.z)
    const x = ((t * 4.74) % 117) - 48
    train.visible = online(1) && x < 26
    train.position.x = x
    beacon.material.opacity = 0.5 + 0.3 * Math.sin(t * 7)
    if (train.visible && Math.abs(x - pos.x) < 2 && Math.abs(pos.z + 21) < 9) {
      if (!passed) {
        fx.tone(173, 66, 1.12, 0.137, 'triangle')
        fx.tone(842, 214, 1, 0.26, 'noise')
        passed = true
      }
    } else passed = false
    if (!free) return
    for (const l of logs)
      if (!l.taken && pos.distanceTo(l.o.position) < 0.86) {
        l.taken = true
        l.o.visible = false
        fx.latch()
        power.adjust(12)
        say(l.title + '  /  ' + l.body + '  ·  +12 Wh', 5.4)
        nextMessage = t + 6
      }
    if (t > nextMessage && t % 85 > 52 && pos.z < -9 && !online(2)) {
      fx.tone(120, 43, 1.1, 0.19, 'noise')
      say('Storm front  /  Pump house offline', 3.3)
      nextMessage = t + 47
    }
  }
  return { scan, tick, logs }
}
