import {
  attachMobility,
  canal,
  pilot,
  telemetry,
  instruments,
  clearance,
  rotorClearance,
} from './mobility.js'
import { frameName, designText, design } from './anatomy.js'
import { categories, slots, spec, production, model } from './industry.js'
import { freightTrain } from './freight-view.js'
import { shipment, legAt, goods, STOP } from './trade.js'
import * as T from 'three'
import {
  V,
  box,
  cyl,
  group,
  steel,
  iron,
  black,
  blue,
  white,
  yellow,
  rust,
  cyan,
  amber,
  label,
  batch,
  pi,
  mat,
  sides,
  shade,
  surface,
} from './parts.js'
import { groundDrive } from './locomotion.js'
import { pivot, pose, robot, fitHardware, batteryLights } from './robot.js'
import { fieldLine } from './world-line.js'
import { cityView } from './city.js'
import { noise } from './frontier.js'

export const liftPoint = V(2, 0, -18.2)
const height = 22,
  radius = 18,
  pitch = 240 + 2 * radius
const axis = V(0, 1, 0)
const smooth = (x) => x * x * (3 - 2 * x)
const $ = (q) => document.querySelector(q)

function station(parent) {
  const body = group(parent)
  box(body, iron, 0, -0.17 + height, 0, 2.2, 0.34, 2.42)
  for (const s of sides) {
    box(body, iron, s * 4.06, height - 0.22, 0, 5.9, 0.44, 3.04)
    box(body, yellow, s * 4.07, height + 0.009, -1.38, 5.8, 0.02, 0.12)
    for (let x of [2, 6]) {
      box(body, iron, s * x, height / 2, 1.24, 0.23, height, 0.24)
      box(body, steel, s * x, height + 1.55, 1.24, 0.14, 3.12, 0.14)
    }
    box(body, black, s * 4, height + 2.86, 1.24, 4.1, 0.68, 0.14)
    box(body, amber, s * 4, height + 3.26, 1.24, 4, 0.065, 0.09)
  }
  box(body, iron, 0, height - 0.13, -1.445, 2.2, 0.26, 0.49)
  // Parcel counter faces the lift.
  box(body, blue, 1.59, height + 0.425, 1.21, 0.88, 0.85, 1.02)
  box(body, steel, 1.59, height + 0.862, 1.21, 0.9, 0.03, 1.04)
  box(body, cyan, 1.136, height + 0.73, 1.21, 0.02, 0.055, 0.86)
  const hooks = []
  for (const x of [-4.26, 4.26]) {
    box(body, steel, x, height + 5.25, -0.84, 0.26, 0.27, 5.25)
    box(body, iron, x, height + 2.55, 1.63, 0.32, 5.4, 0.28)
    const hook = group(body, x, height + 4, -2.8)
    box(hook, yellow, 0, 0, 0, 3.8, 0.18, 2)
    for (const d of sides) cyl(hook, iron, d * 1.35, 1.68, 0, 0.045, 3.36)
    hooks.push(hook)
  }
  return { body, hooks }
}

function viaduct(parent) {
  const gap = 264
  const section = group(parent)
  for (let x = -12; x < gap - 12; x += 12) {
    box(section, iron, x + 6, -1.46, 0, 12, 0.73, 3)
    if (x % 36 === 0) {
      box(section, iron, x, 1, -1.69, 0.13, 5.25, 0.13)
      box(section, black, x, 3, -1.69, 0.32, 1, 0.48)
      for (const d of sides) cyl(section, cyan, x + 0.16 * d, 3, -1.69, 0.132, 0.07, 'x')
    }
    for (let s of sides) {
      box(section, steel, x + 6, -1.02, s * 0.83, 12, 0.16, 0.12)
      box(section, rust, x + 6, -1.49, s * 1.51, 12, 0.46, 0.085)
      box(section, amber, x, -1.33, s * 1.57, 0.35, 0.065, 0.065)
    }
    for (let k = 0; k < 15; k++) box(section, black, x + 0.8 * k, -1.1, 0, 0.2, 0.11, 2.55)
    if (x >= 24 && x < gap - 24) {
      box(section, iron, x, -height / 2 - 1, 0, 1, height - 1, 1.5)
      box(section, steel, x, -2, 0, 1.21, 0.52, 3.22)
    }
  }
  batch(section)
  return section
}

const sand = surface('damaged_concrete_floor_02', 0xb49b77, 18, 24),
  stone = surface('cracked_concrete_wall', 0xb2a58c, 2, 2)
function wilderness(parent, seed) {
  const gap = 240
  const land = group(parent)
  box(land, sand, gap / 2, -1.33, 0, gap, 2.5, 340)
  const boulders = new T.InstancedMesh(new T.DodecahedronGeometry(1, 1), stone, 740)
  const o = new T.Object3D()
  for (let i = 0; i < 740; i++) {
    const r = (j) => noise(i, j, seed),
      z = (i % 2 ? 1 : -1) * (6 + 135 * r(2)),
      x = gap * r(7)
    const edge = Math.min(1, Math.max(0, (Math.min(x, gap - x) - 38) / 25))
    const scale = edge * (0.25 + r(3) ** 3 * Math.min(22, Math.abs(z) * 0.27))
    o.position.set(x, -0.3, z)
    o.scale.set(scale, scale * (0.44 + r(6)), scale * 0.81)
    o.rotation.set(r(1), r(4) * pi, r(8))
    o.updateMatrix()
    boulders.setMatrixAt(i, o.matrix)
  }
  land.add(boulders)
  for (let i = 0; i < 5; i++) {
    const x = 58 + i * 32,
      z = (i % 2 ? 1 : -1) * 12
    for (let s of sides) box(land, rust, x + s * 1.35, 7, z, 0.14, 14, 0.18)
    for (let y = 1; y < 14; y += 2)
      box(land, iron, x, y, z, 3.31, 0.12, 0.12).rotation.z = y % 4 === 1 ? 0.63 : -0.63
    box(land, steel, x, 14, z, 4.4, 0.23, 0.26)
    box(land, amber, x, 14.24, z, 0.19, 0.3, 0.19)
  }
  batchLandmarks()
  function batchLandmarks() {
    const structures = group(land)
    for (let j = 0; j < 6; j++) {
      const x = 33 + j * 34,
        z = -34 - noise(j, 5, seed) * 48
      cyl(structures, white, x, 12, z, 0.48, 24)
      box(structures, iron, x, 24, z, 1.8, 1.6, 2.4)
      cyl(structures, yellow, x, 24, z + 1.32, 0.82, 0.6, 'z')
      for (let k = 0; k < 3; k++) {
        const a = group(structures, x, 24, z + 1.58)
        a.rotation.z = j + (2 * pi * k) / 3
        box(a, white, 0, 5, 0, 0.61, 10, 0.21)
        box(a, yellow, 0, 9.3, 0, 0.65, 0.6, 0.23)
      }
    }
    batch(structures)
  }
  return land
}

export function express(scene, hero, net, cam, controls, fx, checkpoint, power) {
  let gap = 240
  const rail = group(scene),
    rig = group(rail),
    rider = robot(rig),
    p = rider.root.position
  const { train, sync } = freightTrain(rail, net)
  train.position.y = height - 0.89 + 0.05
  const track = viaduct(rail)
  const scenery = [wilderness(rail, 391), wilderness(rail, 527), wilderness(rail, 68)]
  const hubs = [0, 1].map(() => {
    const body = group(scene),
      lift = group(body)
    box(lift, iron, 0, -0.13, 0, 3.2, 0.26, 3.2)
    for (const s of sides) {
      box(body, iron, s * 2.35, height / 2, 1.9, 0.18, height, 0.18)
      box(body, cyan, s * 2.35, height / 2, 2, 0.055, height, 0.02)
      box(body, iron, 0, height - 0.15, s * 2.1, 5.2, 0.3, 1)
      box(body, iron, s * 2.1, height - 0.15, 0, 1, 0.3, 3.2)
      box(lift, yellow, 0, -0.01, s * 1.52, 3.2, 0.035, 0.09)
    }
    return { body, lift }
  })
  const concourse = group(rail)
  for (const d of sides) {
    const arm = group(concourse)
    box(arm, iron, -d * 12, height - 0.19, 2.8, 11.4, 0.36, 2.45)
    for (const side of sides) {
      box(arm, yellow, -d * 11, height + 0.006, 2.8 + side * 1.04, 9, 0.012, 0.08)
      box(arm, steel, -d * 11, height + 0.94, 2.8 + side * 1.17, 9, 0.072, 0.07)
      for (let j = 7; j < 16; j += 2)
        box(arm, steel, -d * j, height + 0.47, 2.8 + side * 1.17, 0.085, 0.94, 0.085)
    }
    batch(arm)
  }
  const bridge = group(rail, 0, height, 0)
  for (const z of [-2.4, 2.4]) {
    for (let i = 0; i < 8; i++) {
      const left = 72 + i * 12
      box(bridge, rust, left + 6, 3.8, z, 12, 0.25, 0.23)
      box(bridge, steel, left + 6, 1.25, z, 13.12, 0.16, 0.17).rotation.z = (i % 2 ? 1 : -1) * 0.39
      box(bridge, iron, left, 2 - height / 2, z, 0.33, height + 4, 0.33)
      box(bridge, amber, left, 4.04, z, 0.14, 0.21, 0.14)
    }
  }
  batch(bridge)
  bridge.visible = false
  const stops = [station(rail), station(rail)]
  const towns = [],
    keys = new Set(),
    empty = new Set()
  const pack = group(rider.root, 0, 1.126, 0.653)
  box(pack, yellow, 0, 0, 0, 0.62, 0.44, 0.47, 0.035)
  for (let s of sides) {
    box(pack, iron, s * 0.19, 0, 0, 0.055, 0.46, 0.49)
    box(pack, steel, s * 0.31, 0.05, 0, 0.05, 0.1, 0.25)
  }
  label(pack, '07', 0, 0, 0.24, 0.21, 0.115)
  shade(rider.root, 0, 0, 1.4, 1.3)
  // Multi-unit consignments use sealed trays on the same gripped carrier.
  const trays = []
  for (let n = 0; n < 2; n++) {
    const tray = group(pack, 0, 0.32 + n * 0.192, 0)
    box(tray, n ? blue : iron, 0, 0, 0, 0.605, 0.183, 0.45, 0.019)
    for (const side of sides) {
      box(tray, steel, side * 0.19, 0, 0, 0.052, 0.19, 0.477, 0.004)
      box(tray, yellow, 0, 0.059, side * 0.229, 0.295, 0.026, 0.008)
    }
    for (let i = 0; i < 5; i++) box(tray, black, (i - 2) * 0.049, 0, 0.229, 0.027, 0.049, 0.008)
    batch(tray)
    tray.visible = false
    trays.push(tray)
  }
  const parcel = pack.clone()
  const depotTrays = trays.map((o) => parcel.children[pack.children.indexOf(o)])
  const market = net.exchange
  const mount = () => {
    for (const unit of [hero, rider]) fitHardware(unit, market.fitted)
  }
  let shopOpen = false,
    shopMessage = '',
    charging = false,
    lastShop = '',
    oldSpin = 0
  const pad = group(rail)
  for (const s of sides) box(pad, cyan, s * 0.38, 0.015, 0, 0.053, 0.025, 0.75)
  pad.visible = false
  rail.add(parcel)
  const homeFog = scene.fog.density
  let state = { step: 'home', id: 0, dir: 1, time: 0, paid: 0, job: null, view: 0, phase: 0 },
    spin = 0,
    tilt = 0.25,
    range = 6,
    progress = 0,
    walk = 0,
    lastKeys = '',
    town,
    near = true
  let line,
    leg,
    boardable,
    service,
    checkAt = -1
  const rope = fieldLine(rig, rider, () => V(0, -0.04, (town?.span || 0) + 9))
  const board = $('#departures'),
    goal = $('#railGoal')
  const city = (i) => net.cities[(i ? line?.b : line?.a) - 1]
  const name = (i) => city(i)?.name
  const here = () => city(state.id)?.id ?? 1
  const other = (l, id) => (l.a === id ? l.b : l.a)
  const local = () => net.exchange.departures(here())
  const center = (c) => V(2 + (c.x - net.cities[0].x) * pitch, 0, -18.2 + (c.z - net.cities[0].z) * pitch)
  const point = (x, y, z) => V(x, y, z).applyAxisAngle(axis, rail.rotation.y).add(rail.position)
  const hubX = () => state.id * gap - state.dir * radius
  let route = [],
    neighbors = [],
    optionsKey = '',
    boardKey = '',
    nextRefresh = 0
  function layout(parent, l) {
    const start = center(net.cities[l.a - 1]),
      end = center(net.cities[l.b - 1])
    const yaw = Math.atan2(start.z - end.z, end.x - start.x)
    parent.rotation.y = yaw
    parent.position.copy(start).add(V(radius, 0, -2.8).applyAxisAngle(axis, yaw))
    return start.distanceTo(end) - 2 * radius
  }
  function rails(g, length, arms) {
    const scale = (length + 24) / 264
    g.scale.x = scale
    g.position.set(12 * (scale - 1), height, 0)
    arms.children[1].position.x = 0
    arms.children[0].position.x = length
  }
  function plan() {
    route = state.goal ? net.exchange.itinerary(here(), state.goal) : []
    boardKey = ''
    const names = []
    let i = here()
    for (const l of route) {
      i = other(l, i)
      names.push(net.cities[i - 1].name)
    }
    $('#itinerary').textContent = names.length
      ? names.length + (names.length === 1 ? ' stop · ' : ' stops · ') + names.join(' → ')
      : state.goal === here()
        ? 'Destination reached'
        : 'Choose a destination for directions'
  }
  goal.onchange = () => {
    state.goal = Number(goal.value)
    goal.blur()
    plan()
    checkpoint()
  }
  function select(l) {
    line = l
    rail.visible = true
    for (const h of hubs) h.body.visible = true
    state.line = l.id
    state.network = true
    gap = layout(rail, l)
    rails(track, gap, concourse)
    bridge.visible = !!line.bridge
    bridge.position.x = gap / 2 - 120
    train.visible = true
    align()
    plan()
    if (!active()) {
      hubs[0].lift.position.y = 0
      for (const land of scenery) land.visible = false
    }
  }
  function ready() {
    if (!line) {
      const first = net.exchange.departures(1)[0]
      if (first) select(first)
    }
    return !!line
  }
  function planLine(id) {
    const l = net.exchange.lines[id - 1]
    if (!l) return
    state.goal = l.b
    state.preferred = l.a === 1 ? l.id : null
    plan()
  }
  function neighborsAtStation() {
    const available = local().filter((l) => l !== line)
    while (neighbors.length < available.length) {
      const parent = group(scene),
        railway = track.clone(),
        arms = concourse.clone(),
        stock = freightTrain(parent, net)
      stock.train.position.y = train.position.y
      parent.add(railway, arms)
      const stop = station(parent)
      neighbors.push({ parent, railway, arms, stock, stop })
    }
    neighbors.forEach((v, i) => {
      const l = available[i]
      v.parent.visible = !!l
      v.line = l
      if (!l) return
      v.length = layout(v.parent, l)
      rails(v.railway, v.length, v.arms)
      v.stop.body.position.set(l.a === here() ? 0 : v.length, 0, 2.8)
      signs(v.stop, net.cities[other(l, here()) - 1].name, l.id)
    })
  }
  function signs(stop, title, id) {
    const caption = '#' + id + '  ' + title.toUpperCase()
    if (stop.label === caption) return
    stop.label = caption
    for (const sign of stop.labels || []) {
      sign.removeFromParent()
      sign.geometry.dispose()
      sign.material.map.dispose()
      sign.material.dispose()
    }
    stop.labels = [-4, 4].map((x) => label(stop.body, caption, x, height + 2.86, 1.156, 3.8, 0.46, '#ffdea2'))
    for (const sign of stop.labels) sign.rotation.y = pi
  }
  function departure(l, side) {
    const current = shipment(l, net.age)
    let index = current.index
    if (index % 2 !== side) index++
    else if (net.age > current.leave - 3.1) index += 2
    return legAt(l, index)
  }
  function traffic() {
    leg = shipment(line, net.age)
    sync(line, leg, net.age, leg.fraction * gap)
    const lift =
      smooth(Math.max(0, Math.min(1, (net.age - leg.arrive) / STOP))) +
      1 -
      smooth(Math.max(0, Math.min(1, (net.age - leg.start) / STOP)))
    for (const stop of stops) {
      const docked = Math.abs(stop.body.position.x - train.position.x) < 0.001
      for (const hook of stop.hooks) hook.position.y = height + (docked ? 2.06 + 1.75 * lift : 3.81)
    }
    for (const v of neighbors)
      if (v.line && v.parent.visible) {
        const current = shipment(v.line, net.age)
        v.stock.sync(v.line, current, net.age, current.fraction * v.length)
      }
    service = departure(line, state.id)
    boardable = net.age >= Math.max(line.railAt, service.start - STOP) && net.age <= service.leave - 3.1
  }
  function yard() {
    if (net.age >= checkAt) {
      checkAt = net.age + 0.5
      ready()
    }
    if (line) traffic()
  }
  const active = () => state.step !== 'home'
  const dest = () => state.id + state.dir
  const change = (step) => {
    state.step = step
    state.time = 0
    keys.clear()
    fx.latch()
    if (step === 'load' || step === 'board') state.receipt = ''
    if (step === 'exit' && state.view === 1) state.view = 0
    if (step === 'platform') boardKey = ''
    if (step === 'ride' || step === 'platform' || step === 'home') checkpoint()
  }
  function align() {
    if (!line) return
    for (const [j, stop] of stops.entries()) {
      stop.body.position.set(j * gap, 0, 2.8)
      hubs[j].body.position.copy(center(city(j)))
      hubs[j].lift.position.y = height
      signs(stop, name(1 - j), line.id)
    }
    for (const [j, land] of scenery.entries()) {
      land.position.x = (j - 1) * 240
      land.scale.x = j === 1 ? gap / 240 : 1
      if (j === 2) land.position.x = gap
    }
    if (active()) neighborsAtStation()
  }
  function occupy() {
    hero.root.visible = !active()
    rider.root.visible = active()
    controls.enabled = !active()
    rail.visible = !!line
    for (const h of hubs) h.body.visible = !!line
    document.body.classList.toggle('aboard', active())
    $('#express').hidden = !active()
    scene.fog.density = active() ? 0.012 : homeFog
    cam.far = active() ? 370 : 100
    cam.fov = active() ? 56 : 41
    cam.updateProjectionMatrix()
    rider.step = null
    align()
    for (const land of scenery) land.visible = active()
    if (!active()) {
      for (const t of towns) if (t) t.district.scene.visible = false
      for (const v of neighbors) v.parent.visible = false
      hubs[0].lift.position.y = 0
      train.visible = !!line
      if (line) traffic()
      parcel.visible = state.job == null
      parcel.position.set(1.59, height + 1.1, 4.01)
    }
  }
  occupy()
  function start() {
    document.exitPointerLock?.()
    const first = net.exchange.departures(1)
    state.id = 0
    select(
      first.find((l) => l.id === state.preferred) || net.exchange.itinerary(1, state.goal)[0] || first[0],
    )
    state.preferred = null
    traffic()
    rider.root.rotation.y = pi
    state.dir = 1
    change('up')
    occupy()
    spin = 0
    tilt = 0.24
    state.view = 0
  }
  let jobsOpen = false,
    offers = [],
    quoteCity = 0,
    quotedAt = -Infinity
  const destinationId = () => (state.job?.id ? state.job.to : city(state.job?.to)?.id)
  const atDestination = () => !!state.job && destinationId() === here()
  const legacy = () => state.job && !state.job.id
  function loadOrder(to, type) {
    if (state.step !== 'platform' || state.job) return
    const offer = net.exchange.offer(here(), to)
    const quote = offers.find((o) => o.to === to)
    if (
      !offer ||
      (type != null && offer.fee !== quote?.fee) ||
      !net.exchange.dispatch({ kind: 'accept', from: here(), to, type })
    ) {
      state.receipt = 'Request changed · choose another delivery'
      showJobs(true)
      return
    }
    jobsOpen = false
    state.pending = net.exchange.activeOrder.id
    state.goal = to
    plan()
    change('load')
    checkpoint()
  }
  function workshop(open) {
    if (open && (state.job || state.step !== 'platform')) return
    if (open && !shopOpen) {
      oldSpin = spin
      spin = -0.52
    }
    if (!open && shopOpen) spin = oldSpin
    shopOpen = open
    shopMessage = ''
    jobsOpen = false
    boardKey = ''
    if (open) renderShop()
  }
  function renderShop() {
    const html =
      '<div class="workshopHead"><small>' +
      name(state.id) +
      '</small><strong>' +
      market.wallet +
      ' cr</strong></div><div class="frameInfo">UNIT 07 · ' +
      frameName(market.fitted) +
      ' · ' +
      designText(market.fitted) +
      '</div>' +
      slots
        .map((slot) => {
          const lab = city(state.id).lab,
            progress = production(lab, slot, net.age),
            tier = market.fitted[slot],
            part = market.upgrade(here(), slot)
          const current = slot === 'arms' ? market.capacity + ' units' : spec(slot, tier)
          const planned = design({ ...market.fitted, [slot]: tier + 1, refitWork: market.duty }, 7)
          const forecast =
            slot === 'arms' ? tier + 1 + (planned?.arms ?? 2) / 2 + ' units' : spec(slot, tier + 1)
          return (
            '<article><small>' +
            categories[slot].toUpperCase() +
            ' / ' +
            (tier ? 'MK ' + tier : 'STOCK') +
            '</small><h3>' +
            current +
            '</h3>' +
            (part
              ? '<p>' +
                part.name +
                ' → ' +
                forecast +
                '</p>' +
                '<button data-fit="' +
                slot +
                '" data-tier="' +
                part.tier +
                '" ' +
                (market.wallet < part.price ? 'disabled' : '') +
                '>Buy & fit <b>' +
                part.price +
                ' cr</b></button>' +
                '<div>' +
                (market.wallet < part.price
                  ? 'Earn ' + (part.price - market.wallet) + ' more cr'
                  : part.local
                    ? 'Local production discount'
                    : 'Installation included') +
                '</div>' +
                (planned
                  ? '<div class="nextFrame">Refit · ' + designText({ layout: planned }) + '</div>'
                  : '')
              : '<p>Awaiting ' + model(lab, slot, tier + 1).name + '</p>') +
            '<div class="labStatus">Local Mk ' +
            progress.tier +
            ' · ' +
            (progress.building ? 'Assembly' : 'Research') +
            ' · ' +
            progress.seconds +
            's</div>' +
            '</article>'
          )
        })
        .join('') +
      ['flight', 'swim']
        .map((type) => {
          const field = net.evolution.field,
            f = field.catalog[type].at(-1)
          if (!f) return ''
          return (
            '<article><b>' +
            (type === 'flight' ? 'Lift rotors' : 'Pontoons & jets') +
            ' · F-' +
            f.id +
            '</b><br>Unit ' +
            f.author +
            ' · shared design <button data-mobility="' +
            type +
            '">' +
            (field.loadout[type] === f.id ? 'Remove' : 'Install free') +
            '</button></article>'
          )
        })
        .join('') +
      '<p class="shopNote">' +
      (shopMessage || 'Drag to inspect Unit 07. Parts stay fitted across cities.') +
      '</p>'
    if (html !== lastShop) {
      $('#shopPanel').innerHTML = html
      lastShop = html
    }
  }
  $('#shopTab').onclick = () => workshop(!shopOpen)
  $('#shopPanel').onclick = (e) => {
    const type = e.target.closest('[data-mobility]')?.dataset.mobility
    if (type && shopOpen && state.step === 'platform') {
      const field = net.evolution.field,
        f = field.catalog[type].at(-1)
      field.equip(type, field.loadout[type] === f.id ? 0 : f.id)
      shopMessage = field.loadout[type]
        ? 'F-' + f.id + ' installed · Deploy on city streets'
        : 'Module removed'
      fx.latch()
      renderShop()
      checkpoint()
      return
    }
    const button = e.target.closest('[data-fit]')
    if (!button || !shopOpen || state.job || state.step !== 'platform') return
    const slot = button.dataset.fit,
      part = market.upgrade(here(), slot)
    if (!market.dispatch({ kind: 'install', city: here(), slot, tier: +button.dataset.tier })) return
    if (slot === 'battery') power.adjust(market.battery)
    spin = slot === 'arms' ? -0.98 : slot === 'drive' ? 0.92 : -0.32
    mount()
    fx.latch()
    fx.tone(155, 675, 0.4, 0.06, 'triangle')
    shopMessage = part.name + ' installed · ' + part.price + ' cr paid'
    renderShop()
    checkpoint()
  }
  function showJobs(open) {
    if (shopOpen) workshop(false)
    jobsOpen = open && !state.job
    $('#jobSearch').blur()
    if (jobsOpen) {
      $('#jobSearch').value = ''
      refreshJobs()
    }
    boardKey = ''
  }
  function refreshJobs() {
    quoteCity = here()
    quotedAt = net.age
    offers = net.exchange.offers(quoteCity)
    renderOffers()
  }
  function renderOffers() {
    const filter = $('#jobSearch').value.trim().toLowerCase()
    const matches = offers.filter((o) => net.cities[o.to - 1].name.toLowerCase().includes(filter))
    matches.sort((a, b) => Number(b.to === state.goal) - Number(a.to === state.goal))
    $('#ordersTitle').textContent =
      matches.length +
      ' requests · Max ' +
      market.capacity +
      ' per load · ' +
      city(state.id).stock[2] +
      ' energy'
    $('#jobList').innerHTML =
      matches
        .map((o) => {
          const changes = o.hops - 1
          return (
            '<button data-job="' +
            o.to +
            '" data-type="' +
            o.type +
            '"><span>' +
            net.cities[o.to - 1].name +
            '<b>+' +
            o.fee +
            ' cr</b></span><strong>' +
            o.qty +
            ' × ' +
            goods[o.type] +
            ' · ' +
            o.need +
            ' short</strong><small>' +
            (changes ? changes + ' transfer' + (changes > 1 ? 's' : '') : 'Direct') +
            ' · ' +
            o.cost +
            ' energy · Accept →</small></button>'
          )
        })
        .join('') || '<p>No matching requests. Check again after the next supply cycle.</p>'
  }
  $('#jobsTab').onclick = () => showJobs(true)
  $('#trainsTab').onclick = () => showJobs(false)
  $('#jobSearch').oninput = renderOffers
  $('#jobList').onclick = (e) => {
    const row = e.target.closest('[data-job]')
    if (row) loadOrder(+row.dataset.job, +row.dataset.type)
  }
  function transfer(id) {
    if (
      state.step !== 'platform' ||
      legacy() ||
      atDestination() ||
      id === line.id ||
      !local().some((l) => l.id === id)
    )
      return
    state.transfer = id
    state.receipt = ''
    change('inbound')
    checkpoint()
  }
  function command(key) {
    if (key === 'KeyC' && !shopOpen) {
      state.view = (state.view + 1) % 3
      spin = 0
      tilt = 0.22
      return
    }
    if (state.step === 'street') {
      if (key === 'KeyY' && !state.job) {
        rope.toggle(!rope.active)
        return
      }
      if (rope.active && rope.key(key)) return
      if (key === 'KeyP' && near) {
        if (rope.active) rope.toggle(false)
        change('return')
      }
      return
    }
    if (state.step === 'wait' && key === 'KeyE') {
      change('platform')
      return
    }
    if (state.step !== 'platform') return
    if (key === 'KeyK' && !state.job) {
      workshop(!shopOpen)
      return
    }
    if (key === 'KeyU') {
      charging = !charging && power.percent < 100
      fx.latch()
      return
    }
    if (shopOpen && key === 'Escape') {
      workshop(false)
      return
    }
    if (key === 'KeyJ' && !state.job) {
      showJobs(!jobsOpen)
      return
    }
    if (shopOpen) return
    if (jobsOpen) {
      if (key === 'Escape') showJobs(false)
      return
    }
    if (key === 'KeyR' && route.length) transfer(route[0].id)
    if (key.startsWith('Digit')) transfer(local()[Number(key.slice(5)) - 1]?.id)
    if (key === 'KeyP' && (!state.job || here() !== 1)) {
      state.transfer = null
      change('inbound')
    }
    if (key === 'KeyF') {
      if (atDestination()) change('deliver')
      else if (state.job) {
        if (!state.job.rides) change('unpack')
      } else {
        const target = state.goal && state.goal !== here() ? state.goal : city(dest()).id
        if (net.exchange.offer(here(), target)) loadOrder(target)
        else showJobs(true)
      }
    }
    if (key === 'KeyE' && !atDestination()) change('wait')
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active() || document.querySelector('dialog[open]')) return
      e.stopImmediatePropagation()
      if (e.target === $('#jobSearch')) {
        if (e.code === 'Escape') showJobs(false)
        return
      }
      if (e.target === goal) return
      if (e.code === 'Space' || (rope.active && e.code === 'Tab')) e.preventDefault()
      keys.add(e.code)
      if (!e.repeat) command(e.code)
    },
    true,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => keys.clear())
  controls.domElement.addEventListener('pointermove', (e) => {
    if (!active() || !e.buttons) return
    spin -= e.movementX * 0.005
    tilt = T.MathUtils.clamp(tilt + e.movementY * 0.004, -0.18, 1.16)
  })
  controls.domElement.addEventListener('wheel', (e) => {
    if (active()) range = T.MathUtils.clamp(range + e.deltaY * 0.008, 3, 14)
  })
  function refreshCities(dt) {
    const { id, dir, step } = state
    for (const t of towns) if (t) t.district.scene.visible = false
    for (const i of [id, id + dir]) {
      if (city(i).id === 1 || !name(i) || Math.abs(i * gap - rig.position.x) > 208) continue
      const slot = i
      const v = (towns[slot] ??= cityView(scene, net, fx, true))
      v.enter(city(i))
      const block = v.district.scene
      block.visible = true
      v.setVisitor(
        step === 'street' ? rider.root.getWorldPosition(V()).sub(block.position) : V(-999, 0, 0),
        step === 'street' && i === id ? rider : null,
      )
      v.tick(net.age, dt, empty)
      block.position.copy(center(city(i))).z += v.district.span + 6.2
      if (i === id) town = v.district
    }
  }
  function street(dt) {
    const d = V(+keys.has('KeyD') - keys.has('KeyA'), 0, +keys.has('KeyS') - keys.has('KeyW'))
      .normalize()
      .applyAxisAngle(V(0, 1, 0), spin + pi)
    const network = net.evolution.field
    const rate = pilot(
      network,
      rider,
      p,
      town.span + 9,
      dt,
      net.age,
      keys,
      town.canals,
      0,
      state.job?.qty || 0,
      town.obstacles,
      d,
      city(state.id).field?.site,
      market.fitted,
    )
    const floor = (x, z) =>
      clearance(town.obstacles, x, z, p.y, rider.transport?.type === 'flight' ? rotorClearance : 0.74)
    const speed =
      rate ||
      Math.max(0.4, 1 - (town.conditions?.depth || 0) * 0.62) *
        (power.percent <= 0
          ? 0.85
          : market.pace * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.05 : 2.38))
    const valid = (x, z) => {
      if (z < 2.8 || (z < 10 && Math.abs(x) > 1) || Math.abs(x) > town.span - 2 || z > town.span * 2 + 7)
        return false
      z -= town.span + 9
      return (
        floor(x, z) <= Math.max(0, p.y) &&
        (network.loadout.swim || p.y > 0.4 || !canal(x, z, town.canals)) &&
        !town.staff.some(
          (u) =>
            u.bot.root.visible &&
            Math.abs(p.y - u.bot.root.position.y) < 2.2 &&
            Math.hypot(u.bot.root.position.x - x, u.bot.root.position.z - z) < 0.91,
        )
      )
    }
    const prev = p.clone()
    const travel = d.clone().multiplyScalar(speed)
    if (!rate) groundDrive(rider, travel, dt)
    if (valid(p.x + travel.x * dt, p.z)) p.x += travel.x * dt
    else if (rider.motion) rider.motion.vx = 0
    if (valid(p.x, p.z + travel.z * dt)) p.z += travel.z * dt
    else if (rider.motion) rider.motion.vz = 0
    near = p.y <= 0.01 && Math.hypot(p.x, p.z - 2.8) < 1.25
    if (d.lengthSq()) face(Math.atan2(d.x, d.z), dt)
    else pivot(rider, keys, dt, market.fitted, (state.job?.qty || 0) * 4)
    rope.constrain(p, prev)
    if (rope.active) town.freightTick(dt, keys, rope, rider, V(p.x, p.y + 0.04, p.z - town.span - 9))
    return prev.distanceTo(p) / dt
  }
  function face(y, dt) {
    const diff = y - rider.root.rotation.y
    rider.root.rotation.y += T.MathUtils.clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -dt * 4, dt * 4)
  }
  function tick(dt, t) {
    traffic()
    if (state.step === 'wait' && boardable) {
      if (state.job) {
        const accepted = legacy()
          ? net.exchange.courier(line.id, service.index, 'load')
          : net.exchange.dispatch({ kind: 'board', id: state.job.id, lineId: line.id, index: service.index })
        if (!accepted) {
          state.receipt = 'Boarding unavailable'
          change('platform')
          return
        }
        if (legacy()) state.job.index = service.index
        else state.job = { ...net.exchange.activeOrder }
      }
      state.index = service.index
      change('board')
      checkpoint()
    }
    const trip = state.index == null ? null : legAt(line, state.index)
    if (trip && state.step === 'board' && net.age >= trip.leave) change('ride')
    if (trip && (state.step === 'ride' || state.step === 'board') && net.age >= trip.arrive) {
      state.id = 1 - state.id
      state.dir = -state.dir
      state.index = null
      align()
      plan()
      change('exit')
      traffic()
    }
    const { step, id, dir, job } = state
    const elapsed = (state.time += dt)
    const ratio = (n) => smooth(Math.min(1, elapsed / n))
    const riding = step === 'ride'
    progress = riding && net.age >= trip.leave ? leg.progress : 0
    const x = riding ? train.position.x : id * gap
    const streetMode = step === 'street' || step === 'return'
    rig.position.set(streetMode ? hubX() : x, 0, streetMode ? 2.8 : 0)
    rig.rotation.y = streetMode ? -rail.rotation.y : 0
    if (streetMode) rig.position.add(V(0, 0, -2.8).applyAxisAngle(axis, -rail.rotation.y))
    refreshCities(dt)
    let moving = 0,
      grip = job ? 1 : 0
    rig.position.y = height
    const previous = p.clone()
    if (step === 'street') {
      if (elapsed <= dt) {
        p.set(0, 0, 2.8)
        rider.step = null
      }
      rig.position.y = 0.04
      if (!rider.fall) moving = street(dt)
    } else if (step === 'return') {
      const dist = Math.hypot(p.x, p.z - 2.8)
      rig.position.y = 0.04
      p.lerp(V(0, 0, 2.8), Math.min(1, (dt * 1.5) / Math.max(0.001, dist)))
      if (dist < 0.02) {
        rider.step = null
        change('up')
      }
    } else {
      p.set(0, 0, 2.8)
      if (step === 'inbound' || step === 'outbound') {
        const inward = step === 'inbound'
        p.x = -dir * radius * (inward ? ratio(6) : 1 - ratio(6))
        if (elapsed >= 6) {
          if (!inward) change('platform')
          else if (!state.transfer) change('down')
          else {
            const at = here(),
              newLine = net.exchange.lines[state.transfer - 1]
            state.id = Number(newLine.b === at)
            state.dir = state.id ? -1 : 1
            state.transfer = null
            const oldYaw = rail.rotation.y
            select(newLine)
            rider.root.rotation.y += oldYaw - rail.rotation.y
            traffic()
            rider.step = null
            p.set(-state.dir * radius, 0, 2.8)
            rig.position.x = state.id * gap
            change('outbound')
            checkpoint()
          }
        }
      } else if (step === 'up' || step === 'down') {
        p.x = -dir * radius
        const lift = step === 'up' ? ratio(4) : 1 - ratio(4)
        rig.position.y = (here() !== 1 ? 0.04 : 0) * (1 - lift) + height * lift
        if (elapsed >= 4) {
          if (step === 'up') change('outbound')
          else if (here() !== 1) {
            change('street')
            rider.step = null
          } else {
            change('home')
            occupy()
            return
          }
        }
      } else if (step === 'load' || step === 'deliver' || step === 'unpack') {
        const k = step === 'load' ? ratio(2) : 1 - ratio(2)
        p.x = 0.86 * Math.sin(pi * ratio(2))
        p.z += 1.21 * Math.sin(pi * ratio(2))
        grip = T.MathUtils.smoothstep(k, 0.43, 0.57)
        if (elapsed >= 2) {
          if (step === 'deliver') {
            const completed = legacy()
              ? net.exchange.courier(line.id, job.index, 'deliver')
              : net.exchange.dispatch({ kind: 'deliver', id: job.id, city: here() })
            if (completed) {
              state.paid++
              state.receipt = legacy()
                ? job.goods + ' received'
                : (job.qty ?? 1) +
                  ' × ' +
                  goods[job.type] +
                  ' delivered · +' +
                  job.fee +
                  ' cr · ' +
                  job.rides +
                  (job.rides === 1 ? ' train ride' : ' train rides')
              state.job = null
              state.goal = 0
              plan()
            }
          } else if (step === 'unpack') {
            if (legacy() || net.exchange.dispatch({ kind: 'return', id: job.id, city: here() })) {
              state.job = null
              state.receipt = 'Cargo returned to depot'
            }
          } else if (state.pending) {
            state.job = { ...net.exchange.activeOrder }
            state.pending = null
          }
          change('platform')
        }
      } else if (step === 'board' || step === 'exit') {
        p.z = 2.8 * (step === 'board' ? 1 - ratio(3) : ratio(3))
        if (elapsed >= 3) {
          if (step === 'board') {
            change('ride')
            fx.tone(195, 357, 0.85, 0.073, 'triangle')
          } else change('platform')
        }
      } else if (riding) {
        p.z = 0
        if (net.age >= leg.leave && Math.floor(x / 4) !== Math.floor((state.previousX ?? x) / 4))
          fx.tone(124, 48, 0.11, 0.08, 'noise')
        state.previousX = x
      }
    }
    hubs[id].lift.position.y = rig.position.y
    if (step !== 'street') {
      attachMobility(rider, null)
      rider.motion = null
      rider.root.rotation.x = rider.root.rotation.z = 0
      moving = Math.min(4, p.distanceTo(previous) / dt)
      face(
        step === 'inbound' || step === 'outbound'
          ? (dir * (step === 'inbound' ? -1 : 1) * pi) / 2
          : step === 'load' || step === 'deliver' || step === 'unpack'
            ? pi / 2
            : step === 'exit' || step === 'down'
              ? 0
              : riding
                ? (dir * pi) / 2
                : pi,
        dt,
      )
    }
    walk = T.MathUtils.damp(walk, Math.min(1, moving / 1.53), 14, dt)
    state.phase += moving * dt * 4.6
    const units = job?.qty ?? (state.pending ? market.activeOrder?.qty : 0) ?? 0
    const atPad = step === 'platform'
    if (!atPad || power.percent >= 100) charging = false
    if (charging) power.adjust(dt * 24)
    else if (!atPad && step !== 'wait')
      power.adjust(-dt * (walk * 0.105 * (rider.frame?.layout.efficiency ?? 1) + units * 0.012))
    batteryLights(rider, power.percent)
    pad.visible = charging
    if (charging) pad.position.set(id * gap, height, 2.8)
    for (let i = 0; i < 2; i++) {
      trays[i].visible = units >= i + 2
      depotTrays[i].visible = units >= i + 2
    }
    rider.crate = grip
      ? { center: pack.position, half: 0.22, top: 0.22 + 0.192 * Math.min(2, Math.max(0, units - 1)) }
      : null
    pose(
      rider,
      t,
      state.phase,
      rider.transport ? 0 : walk,
      0,
      rope.held ? (i) => V(0.37 * i, 1, 0.54) : grip ? (i) => V(i * 0.372, 1.189, 0.541) : null,
      rope.held ? 1 : grip,
      dt,
    )
    pack.visible = grip >= 0.5
    parcel.visible = !pack.visible
    parcel.position.set(id * gap + 1.59, height + 1.1, 4.01)
    parcel.rotation.y = pi / 2
    if (rider.contact) fx.foot(rider.contact, !!job)
    fx.update({
      walk,
      held: !!job,
      grip,
      mode: step,
      u: elapsed,
      out: true,
      rain: false,
      cut: false,
      spin: 0,
      dt,
    })
    camera(step, dir)
    hud()
  }

  function camera(step, dir) {
    const origin = rider.root.getWorldPosition(V())
    const along = step === 'ride',
      streetView = step === 'street' || step === 'return'
    const pan = along
      ? smooth(Math.max(0, Math.min(1, (net.age - leg.leave) / 1.6, (leg.arrive - net.age) / 1.6)))
      : 0
    const crossing = step === 'inbound' || step === 'outbound'
    const a =
      spin +
      (streetView
        ? pi
        : rail.rotation.y +
          (along
            ? -dir * 0.53 * (state.view === 1 ? 1 : pan)
            : crossing
              ? (step === 'inbound' ? 1 : -1) * dir * 1.35
              : 0))
    const offset = V(Math.sin(a) * Math.cos(tilt), Math.sin(tilt), Math.cos(a) * Math.cos(tilt))
    const target = origin.add(V(0, 1.34, 0))
    rider.head.visible = true
    if (shopOpen) {
      if (spin > 0.88) target.y -= 0.53
      cam.position.copy(target).addScaledVector(offset, 2.95)
      cam.lookAt(target)
      return
    }
    if (state.view === 1) {
      const eye = along
        ? point(train.position.x + dir * 10.77, height + 1.85, 0)
        : target.clone().add(V(0, 0.63, 0))
      rider.head.visible = along
      cam.position.copy(eye)
      cam.lookAt(
        eye
          .clone()
          .add(
            V(-Math.sin(a), -(along ? 0.92 : 0.4) * tilt, -Math.cos(a)).applyAxisAngle(
              V(0, 1, 0),
              along ? -dir * 1.04 : 0,
            ),
          ),
      )
    } else {
      const dist = state.view === 2 ? range * 2 : range
      if (along) target.add(V(dir * 1.3 * pan, 0, 0).applyAxisAngle(axis, rail.rotation.y))
      cam.position.copy(target).addScaledVector(offset, dist)
      cam.position.y += state.view === 2 ? 4 : 0.36
      if (streetView) {
        const delta = cam.position.clone().sub(target)
        for (let n = 0.3; n < delta.length(); n += 0.15) {
          const q = target
            .clone()
            .addScaledVector(delta, n / delta.length())
            .sub(town.scene.position)
          if (
            town.obstacles.some(
              (b) =>
                q.y < b.h &&
                q.y >= (b.bottom ?? 0) &&
                Math.abs(q.x - b.x) < b.w + 0.25 &&
                Math.abs(q.z - b.z) < (b.d ?? b.w) + 0.25,
            )
          ) {
            cam.position.copy(target).addScaledVector(delta, (n - 0.15) / delta.length())
            break
          }
        }
      }
      cam.lookAt(target)
    }
  }
  function refreshBoard() {
    nextRefresh = net.age + 0.4
    const routes = local()
    const key = here() + '/' + routes.map((l) => l.id).join('-') + '/' + net.exchange.lines.length
    if (optionsKey !== key) {
      optionsKey = key
      const reachable = new Set([here()])
      for (const id of reachable)
        for (const edge of net.exchange.departures(id)) reachable.add(other(edge, id))
      goal.replaceChildren(
        new Option('Plan a journey…', 0),
        ...net.cities.filter((c) => reachable.has(c.id)).map((c) => new Option(c.name, c.id)),
      )
      goal.value = state.goal || 0
      plan()
      neighborsAtStation()
    }
    const html = routes
      .map((l, i) => {
        const leg = departure(l, Number(l.b === here()))
        return (
          '<button data-line="' +
          l.id +
          '" class="' +
          (l === line ? 'current' : '') +
          '"><kbd>' +
          (i + 1) +
          '</kbd><span>' +
          net.cities[leg.to - 1].name +
          '<small>Line ' +
          l.id +
          ' · ' +
          (goods[leg.type] || 'Empty return') +
          (route[0] === l ? ' · NEXT' : '') +
          '</small></span><b>' +
          Math.ceil(leg.leave - net.age) +
          's</b></button>'
        )
      })
      .join('')
    if (boardKey !== html) {
      $('#connections').innerHTML = html
      boardKey = html
    }
  }
  $('#connections').onclick = (e) => transfer(Number(e.target.closest('button')?.dataset.line))
  function hud() {
    const { step, id, job, view } = state
    const at = step === 'platform',
      ride = step === 'ride',
      onFoot = step === 'street'
    const trip = state.index != null ? legAt(line, state.index) : service
    const seconds = (n) => Math.max(0, Math.ceil(n - net.age)) + 's'
    const waiting = step === 'wait'
    const closed = leg.status === 'Loading' && leg.index % 2 === id && !boardable
    const redirect = at && job && !legacy() && !atDestination() && route.length && route[0] !== line
    const title =
      at && atDestination()
        ? 'Delivery pending'
        : ride && net.age >= trip.leave
          ? 'Arrival in ' + seconds(trip.arrive) + ' · ' + Math.round(gap * (1 - progress)) + ' m'
          : at || waiting || step === 'board' || ride
            ? net.age < trip.start - STOP
              ? (closed ? 'Boarding closed · Next in ' : 'Train due in ') + seconds(trip.start - STOP)
              : 'Departs in ' + seconds(trip.leave)
            : {
                inbound: 'Walking to concourse',
                outbound: 'Walking to platform',
                up: 'Ascending',
                down: 'Descending',
                load: 'Collecting freight',
                unpack: 'Returning cargo',
                deliver: 'Handing over',
                exit: 'Arriving',
                street: 'On foot',
                return: 'Lift',
              }[step]
    $('#service').textContent =
      'LINE ' + line.id + '  /  UNIT ' + line.carrier + '  /  ' + title.toUpperCase()
    $('#destination').textContent = redirect
      ? name(id) + ' · Transfer to line ' + route[0].id
      : name(id) + (onFoot || step === 'exit' || atDestination() ? '' : ' → ' + name(dest()))
    $('#distance').value = progress
    $('#distance').hidden = !ride
    $('#manifestRail').textContent = redirect
      ? 'Next stop · ' +
        net.cities[other(route[0], here()) - 1].name +
        ' · Carrying ' +
        (job.qty ?? 1) +
        ' × ' +
        goods[job.type]
      : 'Freight ' +
        trip.number +
        ' · ' +
        trip.qty +
        ' × ' +
        (goods[trip.type] || 'Empty return') +
        (job ? ' · Carrying ' + (job.qty ?? 1) + ' × ' + (job.goods || goods[job.type]) : '')
    const destination = job ? net.cities[destinationId() - 1] : city(id)
    $('#tradeRail').textContent = job
      ? 'Deliver to ' + destination.name + (job.id ? ' · +' + job.fee + ' cr' : '')
      : (state.receipt || 'Local energy ' + city(id).stock[2]) +
        '  /  Earned ' +
        net.exchange.earnings +
        ' cr'
    $('#unitPower').textContent =
      (charging ? 'Charging · ' : '') +
      Math.ceil(power.percent) +
      '% · ' +
      market.battery +
      ' Wh   /   Payload ' +
      (job?.qty ?? (job ? 1 : 0)) +
      '/' +
      market.capacity +
      '   /   Wallet ' +
      market.wallet +
      ' cr'
    board.hidden = !at
    if (at) {
      $('#shopTab').hidden = !!job
      $('#shopTab').classList.toggle('chosen', shopOpen)
      $('#shopPanel').hidden = !shopOpen
      if (shopOpen) renderShop()
      $('#jobsTab').hidden = !!job
      $('#jobsPanel').hidden = !jobsOpen
      $('#trainsPanel').hidden = jobsOpen || shopOpen
      $('#trainsTab').classList.toggle('chosen', !jobsOpen && !shopOpen)
      $('#jobsTab').classList.toggle('chosen', jobsOpen)
      goal.hidden = !!job
      if (document.activeElement !== goal) goal.value = state.goal || 0
      $('#orderStatus').hidden = !job
      if (job)
        $('#orderStatus').textContent = atDestination()
          ? 'Delivery depot · Press F to hand over'
          : (redirect ? 'Press R for line ' + route[0].id : 'On route') +
            ' · ' +
            (job.rides || 0) +
            (job.rides === 1 ? ' ride' : ' rides') +
            ' · ' +
            destination.name
      $('#connections').hidden = atDestination()
      if (jobsOpen && (quoteCity !== here() || net.age - quotedAt >= 8)) refreshJobs()
      if (!jobsOpen && !shopOpen && (!boardKey || net.age > nextRefresh)) refreshBoard()
    }
    const buttons = []
    const button = (key, value) =>
      buttons.push('<button data-rail="' + key + '"><kbd>' + key + '</kbd>' + value + '</button>')
    if (waiting) button('E', 'Cancel boarding')
    if (at && jobsOpen) button('J', 'Departures')
    if (at && shopOpen) button('K', 'Close workshop')
    if (at && !jobsOpen && power.percent < 100) button('U', charging ? 'Unplug' : 'Charge')
    if (at && !jobsOpen && !shopOpen) {
      if (redirect) button('R', 'Transfer to line ' + route[0].id)
      if (!atDestination())
        button(
          'E',
          redirect ? 'Board to ' + name(dest()).split(' · ')[0] : boardable ? 'Board' : 'Wait & board',
        )
      if (atDestination()) button('F', 'Deliver')
      else if (job && !job.rides) button('F', 'Return cargo')
      else if (!job) button('F', 'Take freight')
      if (!job && route.length && route[0] !== line) button('R', 'Transfer')
      if (!job || here() !== 1) button('P', here() !== 1 ? 'Enter city' : 'Back to yard')
    }
    if (onFoot) {
      const kit = net.evolution.field.loadout
      if (rider.motion) buttons.push('<span>' + instruments(telemetry(rider)) + '</span>')
      if (kit.flight || kit.swim)
        buttons.push(
          '<span>' +
            Math.round(kit.charge) +
            '% · ' +
            (kit.flight ? 'Space ↑ Ctrl ↓ ' : '') +
            (kit.swim ? 'Auto-swim' : '') +
            '</span>',
        )
      if (near) button('P', 'Platform')
      else
        buttons.push(
          '<span>WASD · Lift ' +
            Math.round(Math.hypot(p.x, p.z - 2.8)) +
            ' m · ' +
            (p.x > 1 ? 'west' : p.x < -1 ? 'east' : '') +
            ' north</span>',
        )
    }
    if (!shopOpen) button('C', ['Chase', 'Forward', 'Wide'][view])
    buttons.push('<span>Drag to look</span>')
    const html = buttons.join('')
    if (html !== lastKeys) {
      $('.railkeys').innerHTML = html
      lastKeys = html
    }
  }
  $('.railkeys').onclick = (e) => {
    const b = e.target.closest('button')
    if (b) command('Key' + b.dataset.rail)
  }
  return {
    start,
    planLine,
    ready,
    yard,
    tick,
    get active() {
      return active()
    },
    focus: () => rider.root.getWorldPosition(V()),
    save: () => ({
      ...state,
      p: p.toArray(),
      motion: rider.motion,
      face: rider.root.rotation.y,
      spin,
      tilt,
      range,
      gear: {
        ...market.fitted,
        wallet: market.wallet,
        capacity: market.capacity,
        battery: market.battery,
        hero: hero.hardware,
        rider: rider.hardware,
      },
      station: here(),
      world: rider.root.getWorldPosition(V()).toArray(),
      length: gap,
      age: net.age,
      x: rig.position.x,
      trainX: train.position.x,
      service: service?.index,
      boardable,
      live: leg,
    }),
    restore(data) {
      mount()
      if (!data?.network || !net.exchange.lines[data.line - 1]) {
        ready()
        return
      }
      state = { ...data }
      select(net.exchange.lines[data.line - 1])
      ready()
      if (state.index != null) {
        const trip = legAt(line, state.index)
        if (net.age >= trip.arrive) {
          state.id = 1 - state.id
          state.dir = -state.dir
          state.index = null
          state.step = 'platform'
          state.view = 0
          state.time = 0
        } else if (net.age >= trip.leave) state.step = 'ride'
      }
      if (state.step === 'exit' && net.age - data.age >= 3) state.step = 'platform'
      spin = data.spin
      tilt = data.tilt
      range = data.range
      p.fromArray(data.p)
      if (state.step === 'platform') p.set(0, 0, 2.8)
      rider.motion = data.motion ?? null
      rider.root.rotation.y = data.face
      occupy()
      plan()
      if (active()) tick(0.00001, net.age)
    },
  }
}
