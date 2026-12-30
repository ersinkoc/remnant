import { FlowScene } from './wash.js'
import { track } from './dynamics.js'
import { attachMobility } from './mobility.js'
import * as T from 'three'
import {
  V,
  group,
  add,
  label,
  mat,
  black,
  iron,
  steel,
  white,
  blue,
  rust,
  yellow,
  copper,
  amber,
  cyan,
  glow,
  pi,
  sides,
} from './parts.js'
import { robot, pose, outfit } from './robot.js'
import { noise, biomes } from './frontier.js'
import { shipment, STOP, carrierCareer } from './trade.js'

const smooth = (x) => T.MathUtils.smoothstep(x, 0, 1)
const clamp = T.MathUtils.clamp
const left = -22,
  right = 22
const railZ = -2.24,
  roadZ = 1.98

export function freightView(home, net, fx) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(48, 1, 0.05, 280)
  const wash = new FlowScene(scene, [], 0)
  for (let x = -15; x <= 15; x += 3) wash.scatter(x, roadZ, 6, 1.36)
  const sun = add(scene, new T.DirectionalLight(0xffe6c1, 3.9), 23, 39, 20)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -43, right: 43, top: 39, bottom: -39, near: 1, far: 136 })
  sun.shadow.normalBias = 0.018
  sun.shadow.bias = -0.00018
  add(scene, new T.HemisphereLight(0xcbe8fd, 0x92725c, 1.53))
  const {
    cube,
    cylinder,
    stone,
    teal,
    rustRed,
    concrete,
    glass,
    asphalt,
    rubber,
    water,
    hazard,
    grey,
    paint,
    dummy,
    part,
    b,
    cy,
    brace,
    batch,
    sign,
  } = freightParts()
  function dispose(o) {
    if (!o) return
    o.traverse((v) => {
      if (v.isInstancedMesh) v.dispose()
      if (v.userData.sign) {
        v.geometry.dispose()
        v.material.map.dispose()
        v.material.dispose()
      }
      if (v.isSprite) v.material.dispose()
    })
    o.removeFromParent()
  }
  const walker = robot(scene),
    porter = robot(scene)
  const badge = porter.root.getObjectByName('serial')
  const parcel = group(porter.root, 0, 1.18, 0.594)
  const roadTrays = trays(parcel, cube)
  const parcelFace = add(parcel, new T.Mesh(cube, hazard), 0, 0, 0)
  parcelFace.scale.set(0.55, 0.38, 0.39)
  parcelFace.castShadow = true
  for (const s of sides) b(parcel, iron, s * 0.18, 0, 0, 0.046, 0.414, 0.429)
  b(parcel, cyan, 0, 0.034, 0.204, 0.174, 0.025, 0.02)
  batch()
  const { train, sync, wagon } = freightTrain(scene, net)
  let terrainGroup,
    roadParts = [],
    railParts = [],
    barriers = [],
    line,
    cranes = [],
    rockMat,
    waterMesh
  function landscape(l) {
    dispose(terrainGroup)
    rockMat?.dispose()
    terrainGroup = group(scene)
    const p = terrainGroup
    cranes = []
    roadParts = []
    railParts = []
    barriers = []
    const a = net.cities[l.a - 1],
      dest = net.cities[l.b - 1],
      seed = a.seed + dest.seed
    const [, base, shade] = biomes[a.type]
    rockMat = mat(shade, 0.073, 0.87)
    const sky = new T.Color(base).lerp(new T.Color(0xffebce), 0.77)
    scene.background = sky
    scene.fog = new T.FogExp2(sky, 0.009)
    const floor = l.bridge ? -7.7 : -0.83
    b(p, rockMat, 0, floor - 0.34, 0, 350, 0.65, 350)
    waterMesh = null
    if (l.bridge) {
      waterMesh = add(p, new T.Mesh(cube, water), 0, -5.43, 0)
      waterMesh.scale.set(26, 0.14, 310)
      for (let j = 0; j < 244; j++)
        b(
          p,
          steel,
          noise(seed, j, 17) * 21 - 10.5,
          -5.315,
          noise(seed, j, 19) * 128 - 64,
          0.09,
          0.007,
          noise(seed, j, 8) * 2.7 + 0.26,
        )
    }
    for (let j = 0; j < 830; j++) {
      const x = noise(j, 1, seed) * 230 - 115,
        z = noise(j, 2, seed) * 208 - 104
      if ((Math.abs(x) < 12 && l.bridge) || (Math.abs(z) < 12 && Math.abs(x) < 48)) continue
      const m = Math.min(1, Math.max(0, (Math.abs(z) - 35) / 32))
      const h = 0.47 + noise(j, 4, seed) ** 2 * 25 * m
      part(p, stone, j % 3 ? rockMat : concrete, x, floor, z, h * 0.67, h, h * 0.91, 0, j, 0.18)
    }
    for (const [side, c] of [
      [-1, a],
      [1, dest],
    ]) {
      b(p, rockMat, side * 46, -4.58, 0, 68, 7.77, 128)
      for (let j = 0; j < 320; j++) {
        const z = noise(j, 1, c.seed) * 82 - 41
        const x = side * (11.7 + noise(j, 2, c.seed) ** 2 * 23)
        const h = 0.08 + noise(j, 3, c.seed) ** 3 * 1.25
        if (Math.abs(z) < 6 && Math.abs(x) > 14) continue
        part(p, stone, j % 3 ? concrete : iron, x, -0.65, z, h, h * 0.73, h * 0.88, 0.12, j, 0.05)
        if (j % 11 === 0 && Math.abs(z) > 6) {
          cy(p, iron, x, 1.26, z, 0.072, 4.2)
          b(p, steel, x, 3.3, z, 0.231, 0.17, 1.91)
        }
      }
      for (const z of [-11.4, 11.4]) {
        for (let j = 0; j < 4; j++) {
          const x = side * (15 + 6 * j)
          cy(p, iron, x, 2.1, z, 0.088, 5.71)
          b(p, iron, x, 4.85, z, 1.1, 0.146, 0.175)
          for (let k of sides) cy(p, copper, x + 0.43 * k, 4.99, z, 0.068, 0.25)
          if (j < 3)
            for (let k = 0; k < 8; k++) {
              const h = (v) => 5.09 - 1.11 * Math.sin((v * Math.PI) / 8)
              brace(p, black, [x + side * k * 0.75, h(k), z], [x + side * (k + 1) * 0.75, h(k + 1), z], 0.038)
            }
        }
      }
      b(p, concrete, side * 25, -0.54, -1, 22, 0.86, 13)
      b(p, asphalt, side * 31, -0.081, roadZ, 17, 0.159, 4.18)
      for (let j = 0; j < 76; j++) {
        const z = noise(j, c.seed, 6) * 80 - 40
        const x = side * (40 + noise(j, c.seed, 17) * 31)
        const h = 3 + noise(c.seed, j, 3) ** 2 * 20
        b(p, j % 4 ? metalColor(c) : iron, x, h / 2 - 0.6, z, 3.53, h, 3.9)
        for (let n = 1; n < h; n += 1.67)
          b(p, n % 3 < 1 ? amber : black, x - side * 1.785, n - 0.51, z, 0.04, 0.5, 3.27)
        cy(p, steel, x, h + 0.84, z, 0.06, 3.17)
      }
      const x = side * 22
      for (const px of [side * 36, side * 39]) {
        cy(p, rustRed, px, 5, -10, 1.66, 11.6)
        for (let q = 0; q < 7; q++) cy(p, iron, px, 1.54 * q, -10, 1.71, 0.16)
        cy(p, amber, px, 10.36, -10, 1.72, 0.19)
      }
      for (const k of sides) {
        b(p, yellow, x + k * 2.52, 2.99, -5.2, 0.25, 6.1, 0.29)
        b(p, iron, x + k * 2.54, 3.02, 4.13, 0.207, 6.04, 0.285)
        b(p, steel, x + k * 2.54, 5.95, -0.54, 0.21, 0.23, 9.73)
        b(p, iron, x + k * 2.54, 1.04, 4.13, 0.29, 2.05, 0.34)
        for (let j = 0; j < 7; j++) b(p, hazard, x + k * 2.54, 0.35 + j * 0.21, 4.31, 0.29, 0.089, 0.055)
      }
      b(p, black, x, 5.33, 4.12, 6, 0.83, 0.174)
      b(p, amber, x, 4.861, 4.14, 5.43, 0.052, 0.213)
      sign(p, c.name.toUpperCase(), x, 5.33, 4.225, 5.62, 0.56)
      sign(p, c.name.toUpperCase(), x, 5.33, 4.015, 5.62, 0.56, pi)
      b(p, tintColor(c), x, 6.11, -0.68, 6.02, 0.57, 9.88)
      for (let j of [0, 2]) {
        const lift = group(p, x + j * wagon - wagon, 4.8, railZ)
        b(lift, iron, 0, 0, 0, 3.64, 0.21, 1.92)
        for (const k of sides) cy(lift, steel, k * 1.43, 1.47, 0, 0.039, 2.97)
        cranes.push({ lift, side, j })
      }
      for (let j = 0; j < 7; j++)
        for (let k = 0; k < 1 + Math.floor(noise(j, 3, c.seed) * 3); k++) {
          const px = side * (14.7 + j * 3.35)
          b(p, paint[(j + k) % 4], px, k * 1.7 + 0.724, -8.12, 3.29, 1.61, 1.79)
          for (let n = 0; n < 11; n++)
            b(p, iron, px - 1.49 + n * 0.295, k * 1.7 + 0.723, -7.21, 0.055, 1.48, 0.054)
        }
      for (let j = 0; j < 6; j++) {
        const px = side * (15 + j * 3.65)
        cy(p, iron, px, 2.06, 5.26, 0.058, 4.26)
        b(p, iron, px, 4.12, 4.64, 0.128, 0.15, 1.42)
        b(p, amber, px, 4.01, 4.17, 0.142, 0.077, 0.59)
      }
    }
    // Each span has its own mesh group so construction follows the contract clock.
    for (let j = 0; j < 16; j++) {
      const x = j * 2.81 - 21.075,
        section = group(p, x, 0, 0),
        tracks = group(p, x, 0, 0)
      roadParts.push(section)
      railParts.push(tracks)
      b(section, asphalt, 0, -0.183, roadZ, 2.815, 0.362, 3.96)
      b(section, white, 0, 0.006, roadZ, 1.44, 0.012, 0.062)
      for (const side of sides) {
        const z = roadZ + side * 1.89
        b(section, tintColor(a), 0, 0.017, z, 2.8, 0.031, 0.083)
        b(section, iron, 0, -0.43, z, 2.806, 0.42, 0.224)
        b(section, steel, 0, 0.65, z, 2.81, 0.067, 0.067)
        b(section, iron, -1.35, 0.312, z, 0.083, 0.664, 0.082)
        b(section, amber, 0, 0.706, z, 0.19, 0.053, 0.08)
      }
      b(section, iron, 0, -0.11, 4.85, 2.818, 0.21, 1.73)
      b(section, iron, 0, 0.763, 5.62, 2.816, 0.066, 0.063)
      b(section, iron, 1.36, 0.34, 5.62, 0.066, 0.79, 0.073)
      if (l.bridge && j >= 3 && j <= 12) {
        for (let s of [5.82, -4.23]) {
          if (j === 12) b(section, rustRed, 1.38, 3.24, s, 0.19, 7.21, 0.22)
          b(section, rustRed, 0, 6.83, s, 2.83, 0.245, 0.238)
          b(section, rustRed, 0, -0.44, s, 2.83, 0.57, 0.359)
          b(section, rustRed, -1.38, 3.24, s, 0.19, 7.21, 0.22)
          brace(section, rustRed, [-1.38, j % 2 ? 6.8 : -0.36, s], [1.38, j % 2 ? -0.36 : 6.8, s], 0.23)
          for (let k = 0; k < 6; k++)
            cy(section, steel, -1.383, 0.11 * k + 0.16, s + 0.147, 0.034, 0.072, pi / 2)
        }
        b(section, rustRed, -1.36, 6.96, 0.795, 0.236, 0.214, 10.22)
        b(section, iron, -1.36, -0.63, 0.795, 0.226, 0.59, 10.22)
        if (j === 4 || j === 11) {
          b(section, concrete, 0, -4.63, 0.45, 1.23, 7.4, 9.81)
          b(section, iron, 0, -1.14, 0.45, 1.51, 0.59, 10.04)
        }
      }
      b(tracks, iron, 0, -0.182, railZ, 2.818, 0.34, 3.44)
      for (let k = 0; k < 5; k++) b(tracks, rust, -1.13 + k * 0.56, 0.019, railZ, 0.178, 0.098, 2.21)
      for (let k of sides) b(tracks, steel, 0, 0.116, railZ + k * 0.802, 2.813, 0.115, 0.115)
    }
    for (let j of sides) {
      const end = group(p, j * 28.5, 0, 0)
      for (let k = 0; k < 20; k++) b(end, rust, -5.71 + k * 0.574, 0.019, railZ, 0.184, 0.098, 2.21)
      for (let k of sides) b(end, steel, 0, 0.116, railZ + k * 0.802, 12.41, 0.115, 0.115)
      b(end, iron, 0, -0.22, railZ, 12.4, 0.42, 3.54)
      barriers.push(end)
    }
    batch()
  }
  function metalColor(c) {
    return c.type % 2 ? grey : teal
  }
  function tintColor(c) {
    return paint[c.type % paint.length]
  }

  let radius = 32,
    yaw = 0.44,
    tilt = 0.34,
    mode = 'overview',
    clock = 0,
    live = true,
    play = 1,
    exit = 0,
    foot = 0,
    serial = null,
    lastStatus = '',
    lastSound = 0
  const focus = V(),
    pilot = group(camera)
  scene.add(camera)
  b(pilot, iron, 0, -0.55, -0.77, 1.83, 0.23, 0.39, -0.18)
  b(pilot, black, 0, -0.407, -0.75, 1.72, 0.028, 0.245, -0.15)
  for (const s of sides) {
    b(pilot, iron, s * 0.687, 0, -0.82, 0.06, 1.43, 0.114)
    b(pilot, black, s * 0.68, 0, -0.813, 0.008, 1.39, 0.14)
    b(pilot, teal, s * 0.39, -0.338, -0.745, 0.314, 0.144, 0.059, -0.32)
    for (let i = 0; i < 5; i++)
      b(pilot, i % 3 === 0 ? amber : cyan, s * (0.259 + i * 0.045), -0.325, -0.708, 0.025, 0.023, 0.014)
  }
  b(pilot, iron, 0, 0.511, -0.81, 1.43, 0.132, 0.24)
  const welder = glow(scene, 0, 0, 0, 1.75, 0x63eaff)

  // Powered cargo trolley at the rail head
  const cart = group(scene)
  b(cart, hazard, 0, 0.29, 0, 1.31, 0.33, 1.55)
  for (let s of sides) for (let k of sides) cy(cart, black, s * 0.43, 0.173, k * 0.72, 0.154, 0.15, pi / 2)
  b(cart, black, 0, 0.79, 0, 1.07, 0.69, 1.34)
  for (let k = 0; k < 5; k++) b(cart, steel, 0, 0.55 + k * 0.117, 0.681, 0.83, 0.051, 0.035)
  b(cart, amber, 0.66, 0.42, 0, 0.065, 0.09, 1.03)
  batch()
  function choose(l) {
    if (line !== l) {
      landscape(l)
      line = l
      if (serial) {
        serial.removeFromParent()
        serial.geometry.dispose()
        serial.material.map.dispose()
        serial.material.dispose()
      }
      serial = label(badge.parent, String(l.carrier), 0, 0.015, 0.048, 0.29, 0.12)
      badge.visible = false
    }
    live = true
    clock = net.age
    play = 1
    setMode('overview')
  }
  function setMode(m, entry) {
    if (m === 'walk' && clock < line.open) return
    mode = m
    exit = 0
    if (m === 'walk') {
      const side = entry ?? (shipment(line, clock).fraction < 0.5 ? -1 : 1)
      walker.root.position.set(side * 17, 0, 4.76)
      walker.step = null
      radius = 4.96
      yaw = side * 1.3
      tilt = 0.19
    } else if (m === 'follow') {
      radius = 4.82
      yaw = 1.14
      tilt = 0.24
    } else if (m === 'cab') {
      radius = 2.2
      yaw = 0
      tilt = 0
    } else {
      radius = 37
      yaw = 0.54
      tilt = 0.425
    }
  }
  function replay(phase) {
    live = false
    play = 1
    clock =
      phase === 'works'
        ? line.started
        : phase === 'track'
          ? line.railAt - 24
          : phase === 'rail'
            ? line.railAt
            : line.open
    if (phase !== 'works' && phase !== 'track' && !shipment(line, clock).qty)
      clock = Math.min(net.age, shipment(line, clock).end)
    setMode(phase === 'works' || phase === 'track' ? 'overview' : 'follow')
  }
  function tick(dt, keys) {
    if (!line) return
    if (live) clock = net.age
    else clock = Math.min(net.age, clock + dt * play)
    if (!live && clock >= net.age) live = true
    const leg = shipment(line, clock),
      dir = leg.index % 2 ? -1 : 1
    const roadProgress = clamp((clock - line.started) / (line.open - line.started), 0, 1)
    const trackProgress = clamp((clock - line.railAt + 24) / 24, 0, 1)
    const railBuilding = trackProgress > 0 && trackProgress < 1
    if (waterMesh) waterMesh.position.y = -5.43 + Math.sin(clock * 0.51) * 0.041
    roadParts.forEach((s, j) => {
      s.visible = roadProgress * 16 > j
      s.position.y = -0.88 * (1 - smooth(roadProgress * 16 - j))
    })
    railParts.forEach((s, j) => {
      s.visible = trackProgress * 16 > j
      s.position.y = -0.74 * (1 - smooth(trackProgress * 16 - j))
    })
    barriers.forEach((o) => (o.visible = trackProgress > 0))
    pilot.visible = mode === 'cab' && leg.train
    cart.visible = roadProgress < 1 || railBuilding
    cart.position.set(
      -22 + (railBuilding ? trackProgress : roadProgress) * 42,
      0.012,
      railBuilding ? railZ : roadZ,
    )
    welder.visible = cart.visible
    welder.position.copy(cart.position).add(V(0.84, 0.24, 0))
    welder.material.opacity = 0.49 + 0.46 * Math.cos(53 * clock)
    const x = left + (right - left) * leg.fraction
    wash.sources.length = 0
    const working = leg.status === 'In transit'
    const load = smooth((clock - leg.start) / STOP),
      unload = smooth((clock - leg.arrive) / STOP)
    const hasLoad = leg.qty > 0 && !leg.idle
    const direction = (dir * pi) / 2
    train.position.z = railZ
    sync(line, leg, clock, x)
    for (const { lift, side, j } of cranes) {
      lift.visible = trackProgress > 0
      const contact = side === -dir ? load : 1 - unload
      lift.position.y = leg.train && Math.abs(side * 22 - x) < 0.25 ? 2.945 + 1.75 * (1 - contact) : 4.72
    }
    parcelFace.material = paint[leg.type] || yellow
    walker.root.visible = mode === 'walk'
    porter.root.visible = !leg.train && !leg.idle
    if (!leg.train) {
      const driver = net.evolution.fit(carrierCareer(line, clock), clock)
      outfit(
        porter,
        line.carrier,
        driver,
        100 - ((65 * 100 * (driver.energyFactor ?? 1)) / driver.wh) * leg.progress,
        clock,
      )
      roadTrays.forEach((v, i) => (v.visible = i + 1 < Math.min(driver.capacity, leg.qty - leg.parcelQty)))
      const building = clock < line.open
      const bend = building ? 0.34 : hasLoad ? 0.74 * (Math.sin(pi * load) + Math.sin(pi * unload)) : 0
      const grasp = building ? 0 : hasLoad ? clamp(load * 2, 0, 1) * clamp((1 - unload) * 2, 0, 1) : 0
      porter.root.position.set(building ? cart.position.x - 1.33 : x, 0, roadZ)
      const air =
        working && line.bridge && !building
          ? net.evolution.field.adapt('flight', line.carrier, leg.qty, clock)
          : null
      const liftBy = air ? 1.9 * smooth((19 - Math.abs(x)) / 7) : 0
      porter.root.position.y = liftBy
      const kg = hasLoad ? leg.qty * 4 : 0
      const trajectory = track(
        porter,
        clock,
        porter.root.position,
        liftBy > 0 ? air : null,
        net.cities[line.a - 1]?.field?.site,
        74 + kg,
        kg,
        { ground: 0 },
      )
      porter.root.position.copy(trajectory)
      if (liftBy > 0) wash.source(porter, trajectory, air, trajectory, direction)
      attachMobility(
        porter,
        liftBy > 0 ? air : hasLoad ? net.evolution.field.adapt('reach', line.carrier, leg.qty, clock) : null,
        clock,
      )
      porter.root.rotation.y = building ? pi / 2 : direction - dir * pi * (1 - smooth(load * 3))
      parcel.visible = grasp > 0.09
      parcel.position.y = 1.124 - bend * 0.533
      porter.crate = grasp
        ? {
            center: parcel.position,
            half: 0.19,
            top:
              0.19 + 0.16 * Math.min(2, Math.max(0, Math.min(driver.capacity, leg.qty - leg.parcelQty) - 1)),
          }
        : null
      pose(
        porter,
        clock,
        x * 5.2,
        liftBy > 0 ? 0 : working ? 1 : building ? 0.58 : 0,
        bend,
        grasp ? (i) => V(0.342 * i, parcel.position.y + 0.04, 0.484) : null,
        grasp,
        dt,
      )
      if (porter.contact && mode === 'follow') fx.foot(porter.contact, hasLoad)
    }
    wash.root.visible = !!line.bridge && clock >= line.open
    if (wash.root.visible) wash.tick(dt)
    if (live && clock - lastSound > 0.4 && working && leg.train) {
      lastSound = clock
      fx.tone(169, 61, 0.38, 0.096, 'triangle')
      fx.tone(669, 218, 0.22, 0.077, 'noise')
    }
    if (lastStatus !== leg.status) {
      if (leg.status === 'Unloading') fx.impact(0.84)
      if (working && leg.train) fx.tone(178, 133, 1.02, 0.089, 'triangle')
      lastStatus = leg.status
    }
    const v = V(Math.sin(yaw), 0, Math.cos(yaw))
    if (mode === 'walk') {
      const step = V(v.z, 0, -v.x)
        .multiplyScalar(+keys.has('KeyD') - keys.has('KeyA'))
        .addScaledVector(v, +keys.has('KeyS') - keys.has('KeyW'))
        .normalize()
      const p = walker.root.position
      const wake = wash.react(walker, p)
      step.multiplyScalar(dt * (1 - wake.slow) * (keys.has('ShiftLeft') ? 3.5 : 1.75))
      walker.root.rotation.z = T.MathUtils.clamp(-0.001 * wake.fx, -0.1, 0.1)
      p.add(step)
      p.z = clamp(p.z, 4.48, 5.14)
      if (Math.abs(p.x) > 21.94) exit = p.x < 0 ? line.a : line.b
      if (step.lengthSq()) walker.root.rotation.y = Math.atan2(step.x, step.z)
      foot += step.length() * 4.9
      pose(walker, clock, foot, step.lengthSq() ? 1 : 0, 0, null, 0, dt)
      if (walker.contact) fx.foot(walker.contact, false)
      focus.copy(p)
      focus.y = 1.16
    } else if (mode === 'follow') {
      focus.set(
        cart.visible && clock < line.open ? cart.position.x : x,
        leg.train ? 1.57 : 1.22,
        leg.train ? railZ : roadZ,
      )
    } else if (mode === 'cab') {
      const front = leg.train ? dir * 10.67 : dir * 0.37
      camera.position.set(x + front, leg.train ? 2.54 : 1.96, leg.train ? railZ : roadZ)
      camera.lookAt(x + front + dir * 11, 1.9, camera.position.z)
      camera.fov = 71
      return
    } else focus.set(railBuilding ? cart.position.x * 0.48 : 0, line.bridge ? 0.37 : 1.52, 0)
    const zoom = leg.train && mode === 'follow' ? radius * 3.84 : radius
    const orbit = mode === 'follow' && dir < 0 ? -yaw : yaw
    camera.position.copy(focus).addScaledVector(V(Math.sin(orbit), 0, Math.cos(orbit)), zoom * Math.cos(tilt))
    camera.position.y += Math.sin(tilt) * zoom
    if (mode === 'walk' && line.bridge) camera.position.z = clamp(camera.position.z, 2.4, 5.43)
    if (mode === 'follow' && line.bridge && !leg.train)
      camera.position.z = clamp(camera.position.z, -3.76, 5.31)
    camera.fov = mode === 'overview' ? 48 : 57
    camera.lookAt(focus)
  }
  return {
    choose,
    setMode,
    replay,
    tick,
    resume() {
      live = true
      clock = net.age
      if (mode === 'walk' && clock < line.open) setMode('overview')
    },
    rotate(dx, dy) {
      yaw -= dx * 0.006
      tilt = clamp(tilt + dy * 0.004, 0.068, 1.37)
    },
    zoom(n) {
      radius = clamp(radius * Math.exp(n * 0.001), mode === 'overview' ? 8 : 2, mode === 'walk' ? 8 : 78)
    },
    draw(renderer, source) {
      scene.environment = home.environment
      scene.environmentIntensity = 0.63
      camera.clearViewOffset()
      camera.aspect = source.aspect
      if (mode !== 'cab' && source.aspect > 1.3)
        camera.setViewOffset(source.aspect * 1000, 1000, source.aspect * 113, 0, source.aspect * 1000, 1000)
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
    },
    get line() {
      return line
    },
    get live() {
      return live
    },
    get mode() {
      return mode
    },
    get clock() {
      return clock
    },
    get exit() {
      return exit
    },
  }
}

function trays(parent, cube) {
  return [1, 2].map((j) => {
    const tray = group(parent, 0, 0.118 + j * 0.16, 0)
    add(tray, new T.Mesh(cube, j === 1 ? iron : yellow)).scale.set(0.53, 0.15, 0.375)
    for (const side of sides)
      add(tray, new T.Mesh(cube, steel), side * 0.17, 0, 0).scale.set(0.03, 0.16, 0.39)
    return tray
  })
}
export function freightTrain(scene, net) {
  const { cube, teal, rustRed, glass, hazard, paint, b, cy, batch, sign } = freightParts()
  const train = group(scene),
    crates = [],
    bogies = []
  const wagon = 4.26
  for (let j = -2; j <= 2; j++) {
    const x = j * wagon
    b(train, iron, x, 0.76, 0, 4.11, 0.26, 2.1)
    b(train, black, x, 0.58, 0, 4.24, 0.148, 1.49)
    for (const s of sides) {
      b(train, hazard, x, 0.855, s * 1.065, 4.03, 0.076, 0.031)
      b(train, steel, x + s * 1.26, 0.53, 0, 1.27, 0.14, 1.72)
      for (const n of sides) {
        const axle = x + s * 1.26 + n * 0.395
        cy(train, black, axle, 0.466, 0, 0.284, 1.69, pi / 2)
        for (const k of sides) {
          cy(train, iron, axle, 0.464, k * 0.846, 0.294, 0.083, pi / 2)
          cy(train, steel, axle, 0.464, k * 0.91, 0.15, 0.062, pi / 2)
          const wheel = group(train, axle, 0.464, k * 0.956)
          b(wheel, black, 0, 0, 0, 0.18, 0.063, 0.029)
          bogies.push(wheel)
        }
      }
    }
    if (Math.abs(j) === 2) {
      const dir = Math.sign(j)
      b(train, rustRed, x, 1.61, 0, 3.87, 1.57, 2.03)
      b(train, yellow, x - dir * 0.65, 2.16, 0, 2.34, 1.59, 1.99)
      b(train, hazard, x + dir * 1.15, 2.22, 0, 1.54, 1.99, 2.1)
      b(train, black, x + dir * 1.12, 3.25, 0, 1.76, 0.14, 2.24)
      b(train, glass, x + dir * 1.937, 2.61, 0, 0.057, 0.79, 1.92)
      b(train, iron, x + dir * 1.99, 2.61, 0, 0.09, 0.838, 0.081)
      b(train, iron, x + dir * 2.013, 1.05, 0, 0.18, 0.41, 2.23)
      for (const k of sides) {
        b(train, glass, x + dir * 1.14, 2.6, k * 1.063, 1.308, 0.728, 0.043)
        b(train, iron, x + dir * 1.12, 2.6, k * 1.1, 0.079, 0.76, 0.071)
        b(train, black, x - dir * 0.754, 2.15, k, 1.79, 1.02, 0.089)
        for (let v = 0; v < 11; v++)
          b(train, steel, x + dir * (v * 0.149 - 1.48), 2.16, k * 1.061, 0.066, 0.89, 0.049)
        for (let v = 0; v < 6; v++) b(train, black, x - dir * 0.74, 1.28, k * 1.04, 1.56, 0.043, 0.058)
        for (let v = 0; v < 5; v++)
          b(train, steel, x + dir * 0.25, 0.99 + v * 0.247, k * 1.109, 0.32, 0.052, 0.054)
        cy(train, amber, x + dir * 1.97, 1.81, k * 0.734, 0.144, 0.069, 0, pi / 2)
        glow(train, x + dir * 2.05, 1.81, k * 0.734, 1.5, 0xffcb71, 0.65)
        cy(train, iron, x - dir * 0.96, 3.01, k * 0.423, 0.19, 0.53)
      }
      sign(train, 'R   /   04', x + dir * 1.24, 1.8, 1.062, 1.31, 0.45)
    } else if (j === 0) {
      for (const side of sides) {
        for (const x of [-1.98, -0.89, 0.89, 1.98]) b(train, hazard, x, 1.48, side, 0.055, 1.18, 0.055)
        for (const y of [1.32, 2.05])
          for (const x of [-1.43, 1.43]) b(train, steel, x, y, side, 1.14, 0.057, 0.057)
        b(train, iron, side * 1.98, 1.46, 0, 0.065, 1.14, 2)
        b(train, amber, side * 1.98, 2.06, 0, 0.072, 0.036, 2)
      }
    } else {
      const o = group(train, x, 0, 0)
      const face = add(o, new T.Mesh(cube, teal), 0, 1.87, 0)
      face.scale.set(3.84, 1.88, 1.94)
      face.castShadow = true
      for (const s of sides) {
        for (let r = 0; r < 17; r++) b(o, iron, -1.774 + r * 0.222, 1.88, s * 0.981, 0.043, 1.764, 0.039)
        for (const y of [0.96, 2.8]) b(o, steel, 0, y, s * 0.994, 3.94, 0.104, 0.116)
        for (const k of sides) b(o, iron, k * 1.877, 1.89, s * 0.963, 0.108, 1.78, 0.116)
        b(o, black, -0.89, 2.17, s * 1.016, 1.42, 0.471, 0.039)
        sign(o, 'F R T   ' + (j + 21), -0.89, 2.17, s * 1.044, 1.31, 0.36, s < 0 ? pi : 0)
      }
      crates.push({ o, face })
    }
  }
  batch()

  const operator = robot(train)
  operator.root.position.set(-1.37, 0.89, -0.24)
  const load = group(operator.root, 0, 1.15, 0.59)
  const cargo = add(load, new T.Mesh(cube, yellow))
  cargo.scale.set(0.55, 0.38, 0.38)
  const stack = trays(load, cube)
  for (const s of sides) add(load, new T.Mesh(cube, black), s * 0.17, 0, 0).scale.set(0.048, 0.39, 0.39)
  const badge = operator.root.getObjectByName('serial')
  badge.visible = false
  let tag, last
  function sync(line, leg, clock, x) {
    train.visible = leg.train
    if (!leg.train) return
    train.position.x = x
    if (last !== line.carrier) {
      if (tag) {
        tag.removeFromParent()
        tag.geometry.dispose()
        tag.material.map.dispose()
        tag.material.dispose()
      }
      last = line.carrier
      tag = label(badge.parent, String(last), 0, 0.015, 0.048, 0.29, 0.12)
    }
    const lift = smooth((clock - leg.arrive) / STOP) + 1 - smooth((clock - leg.start) / STOP)
    for (const w of bogies) w.rotation.z = -x / 0.28
    for (const [j, { o, face }] of crates.entries()) {
      o.visible = !leg.idle && leg.qty > j
      face.material = paint[leg.type] || teal
      o.position.y = lift * 1.75
    }
    const profile = net.evolution.fit(carrierCareer(line, clock), clock)
    outfit(
      operator,
      line.carrier,
      profile,
      100 - ((48 * 100 * (profile.energyFactor ?? 1)) / profile.wh) * Math.sin(pi * leg.progress),
      clock,
    )
    const qty = Math.min(profile.capacity, leg.qty - leg.parcelQty)
    const grasp = qty ? 1 - smooth((lift - 0.45) / 0.42) : 0
    stack.forEach((o, i) => (o.visible = i + 1 < qty))
    load.visible = grasp > 0.1
    cargo.material = paint[leg.type] || yellow
    const bend = 0.43 * Math.sin(pi * lift)
    const grapple = qty ? net.evolution.field.adapt('reach', line.carrier, qty, clock) : null
    attachMobility(operator, grapple, clock)

    load.position.y = 1.15 - bend * 0.42
    operator.crate = grasp
      ? { center: load.position, half: 0.19, top: 0.198 + 0.16 * Math.min(2, qty - 1) }
      : null
    pose(operator, clock, 0, 0, bend, grasp ? (i) => V(0.333 * i, load.position.y + 0.04, 0.49) : null, grasp)
    operator.head.rotation.y = 0.6 * Math.sin(clock * 0.85)
  }
  return { train, sync, wagon }
}

function freightParts() {
  const cube = new T.BoxGeometry(),
    cylinder = new T.CylinderGeometry(1, 1, 1, 18),
    stone = new T.DodecahedronGeometry(1)
  const teal = mat(0x2d6872, 0.55, 0.42),
    rustRed = mat(0xad4f31, 0.68, 0.46),
    concrete = mat(0x85877e, 0.06, 0.94)
  const glass = mat(0x102c38, 0.64, 0.15),
    asphalt = mat(0x3a4242, 0.17, 0.81),
    rubber = mat(0x191c1e, 0.05, 0.89)
  const water = mat(0x286269, 0.38, 0.22),
    hazard = mat(0xffaf37, 0.47, 0.44),
    grey = mat(0xbab9a8, 0.68, 0.43)
  const paint = [rustRed, teal, hazard, blue]
  const dummy = new T.Object3D()
  let batches = new Map()
  function part(parent, g, m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    if (!batches.has(parent)) batches.set(parent, new Map())
    const sets = batches.get(parent),
      key = g.id + ',' + m.id
    if (!sets.has(key)) sets.set(key, { g, m, list: [] })
    dummy.position.set(x, y, z)
    dummy.scale.set(w, h, d)
    dummy.rotation.set(rx, ry, rz)
    dummy.updateMatrix()
    sets.get(key).list.push(dummy.matrix.clone())
  }
  function b(p, m, ...v) {
    part(p, cube, m, ...v)
  }
  function cy(p, m, x, y, z, r, h, rx = 0, rz = 0) {
    part(p, cylinder, m, x, y, z, r, h, r, rx, 0, rz)
  }
  function brace(p, m, a, z, w) {
    const from = V(...a),
      to = V(...z),
      delta = to.clone().sub(from)
    const center = from.lerp(to, 0.5)
    b(p, m, ...center.toArray(), w, delta.length(), w, 0, 0, -Math.atan2(delta.x, delta.y))
  }
  function batch() {
    for (const [parent, sets] of batches)
      for (const { g, m, list } of sets.values()) {
        const o = new T.InstancedMesh(g, m, list.length)
        list.forEach((v, i) => o.setMatrixAt(i, v))
        o.castShadow = o.receiveShadow = true
        parent.add(o)
      }
    batches.clear()
  }
  function sign(parent, caption, x, y, z, w, h, ry = 0) {
    const o = label(parent, caption, x, y, z, w, h, '#fff0cc')
    o.userData.sign = true
    o.rotation.y = ry
  }
  return {
    cube,
    cylinder,
    stone,
    teal,
    rustRed,
    concrete,
    glass,
    asphalt,
    rubber,
    water,
    hazard,
    grey,
    paint,
    dummy,
    part,
    b,
    cy,
    brace,
    batch,
    sign,
  }
}
