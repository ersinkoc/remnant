import { armRecovery } from './sever.js'
import { fieldWelder } from './welding.js'
import { handwork } from './handwork.js'
import { fieldLine, tree, makeTargets } from './world-line.js'
import { localWeather } from './weather.js'
import { FlowScene } from './wash.js'
import { pilot, attachMobility } from './mobility.js'
import { hull } from './anatomy.js'
import { express, liftPoint } from './express.js'
import { atlas } from './atlas.js'
import { footprint } from './settlement.js'
import { crew } from './crew.js'
import { events } from './events.js'
import { machinery } from './audio.js'
import { navigation } from './navigation.js'
import { pads, dock } from './district.js'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { V, group, box, black, yellow, iron, steel, label, shade, batch, sides, pi, cyan } from './parts.js'
import { groundDrive } from './locomotion.js'
import { pivot, pose, batteryLights } from './robot.js'
const $ = (q) => document.querySelector(q),
  clamp = (x) => Math.min(1, Math.max(0, x)),
  ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export async function game(scene, bot, field, actual, controls) {
  const { sites, solids, online } = field,
    camera = controls.object
  const cargo = { x: pads[0].x, z: pads[0].z, w: 0.32, d: 0.243, h: 0.48, y: 0, cargo: true }
  for (const [x, z] of [
    [-12.7, -15.5],
    [12.35, -23.05],
    [8, -10.65],
  ])
    solids.push(tree(scene, x, z))
  solids.push(cargo)
  footprint(solids)
  const nav = navigation(solids)
  bot.floorObstacles = solids
  const wash = new FlowScene(scene, solids, 0)
  for (const z of [-11.4, -15.5, -21, -25]) for (const x of [-7, 0, 7]) wash.scatter(x, z, 13, 3.8)
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.createCollider(R.ColliderDesc.cuboid(19, 0.1, 34).setTranslation(0, -0.1, 0))

  for (const o of solids)
    if (!o.cargo && !o.build) {
      const wall = R.ColliderDesc.cuboid(o.w, o.h / 2, o.d).setTranslation(o.x, o.y + o.h / 2, o.z)
      // The wreck's navigation box encloses the shoulders. Use a narrower
      // casing for small hardware so an emerging screw doesn't start embedded.
      if (sites.some((s) => s.parts && s.point.x === o.x && Math.abs(s.point.z - o.z - 1.18) < 0.001)) {
        wall.setCollisionGroups(0x0001fffb)
        world.createCollider(
          R.ColliderDesc.cuboid(o.w, o.h / 2, 0.28)
            .setTranslation(o.x, o.y + o.h / 2, o.z - 0.09)
            .setCollisionGroups(0x00080004),
        )
      }
      world.createCollider(wall)
    }
  const debris = []
  function drop(object, side) {
    scene.attach(object)
    const { x, y, z } = object.position
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation(object.quaternion)
        .setLinvel(side * 1.6, 0.33, 0.32)
        .setAngvel(V(1, 2, -side * 3))
        .setCcdEnabled(true),
    )
    world.createCollider(
      R.ColliderDesc.cuboid(0.14, 0.125, 0.043).setDensity(22).setRestitution(0.22).setFriction(0.81),
      body,
    )
    debris.push({ body, object })
  }
  const incident = events(scene, R, world, debris)
  const player = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(-1.04, 1, 0))
  const shell = world.createCollider(R.ColliderDesc.capsule(0.63, 0.368), player)
  shell.setCollisionGroups(0x0002ffff)
  const crate = group(scene)
  box(crate, iron, 0, 0, 0, 0.57, 0.45, 0.46, 0.042)
  box(crate, yellow, 0, 0, 0, 0.59, 0.35, 0.47, 0.03)
  for (let s of sides) {
    box(crate, black, s * 0.182, 0, 0, 0.05, 0.465, 0.485, 0.008)
    box(crate, steel, s * 0.307, 0.057, 0, 0.046, 0.09, 0.26, 0.013)
    label(crate, 'T-06', 0, 0, s * 0.237, 0.29, 0.12).rotation.y = s < 0 ? pi : 0
  }
  batch(crate)
  const shadow = shade(scene, 0, 0, 1.31, 1.1)
  const rigid = world.createRigidBody(
    R.RigidBodyDesc.dynamic().setTranslation(pads[0].x, 0.25, pads[0].z).setCanSleep(true),
  )
  world.createCollider(
    R.ColliderDesc.cuboid(0.316, 0.233, 0.242).setMass(16).setFriction(0.8).setRestitution(0.075),
    rigid,
  )
  for (let pad of pads)
    for (let i of sides)
      for (let j of sides) {
        box(scene, yellow, pad.x + i * 0.43, 0.01, pad.z + j * 0.35, 0.05, 0.01, 0.23)
        box(scene, yellow, pad.x + i * 0.34, 0.01, pad.z + j * 0.44, 0.23, 0.01, 0.05)
      }
  let energy = 100,
    boost = false,
    holding = false,
    pad = 0,
    deliveryPay = 0,
    mode = '',
    stage = '',
    time = 0,
    walk = 0,
    phase = 0,
    acc = 0,
    cam = 0,
    notice = 0,
    route = [],
    yaw = 0
  const fx = machinery(),
    tone = fx.tone
  let root = bot.root,
    pos = root.position,
    keys = new Set(),
    focus = V()
  const fleet = crew(scene, bot, solids, R, world, fx)
  const tether = fieldLine(scene, bot)
  function ropeTool() {
    if (!unlocked() || holding || work.screw || work.load || work.pending || mode || fleet.watching)
      return say('Finish current action before rigging')
    tether.toggle(!tether.active)
  }
  $('#equipLine').onclick = ropeTool
  function rigHome(dt) {
    if (!tether.active) return
    if (mode || holding || rail.active || regions.active || fleet.watching) {
      tether.toggle(false)
      return
    }
    const items = makeTargets(solids, fleet.roster, pos)
    for (const [i, body] of [rigid, ...debris.slice(0, 12).map((d) => d.body)].entries()) {
      if (!body.isDynamic()) continue
      const p = V().copy(body.translation())
      p.y += i ? 0.32 : 0.235
      items.push({
        id: 'load' + i,
        name: i ? 'Drum ' + i : 'T-06 crate',
        p,
        pull: (force, h) => body.applyImpulse(force.clone().multiplyScalar(h), true),
      })
    }
    tether.tick(dt, keys, items, solids)
  }
  const power = {
    get percent() {
      return energy
    },
    get scale() {
      return 100 / fleet.frontier.exchange.battery
    },
    adjust(units) {
      energy = T.MathUtils.clamp(energy + units * this.scale, 0, 100)
    },
  }
  const rail = express(
    scene,
    bot,
    fleet.frontier,
    actual,
    controls,
    fx,
    () => queueMicrotask(() => update.checkpoint?.()),
    power,
  )
  $('#platform').onclick = () => action('rail')
  const regions = atlas(
    scene,
    controls.domElement,
    controls,
    fleet,
    fx,
    () => keys.clear(),
    () => queueMicrotask(() => update.checkpoint?.()),
  )
  tether.useCord(regions.cord)
  $('#joinLine').onclick = () => {
    const watched = regions.state().freight
    if (!watched?.live || !watched.leg.train || !rail.ready()) return
    regions.hide()
    rail.planLine(watched.id)
    action('rail')
  }
  let blocked = 0
  function say(str, d = 2.5) {
    $('#msg').textContent = str
    notice = d
  }

  const canvas = controls.domElement,
    book = $('#book'),
    info = $('#help')
  let trackYaw = 0,
    trackPitch = 0,
    cargoYaw = pi,
    stock = new Map(),
    plates = 0,
    view = 0,
    transition = 0,
    az = 0,
    pitch = 0.09,
    manualLoad = false,
    autoCam = false,
    velocity = V(),
    turnRate = 0
  let home = true,
    pin = null,
    scanTime = 0,
    placed = null
  const recovery = armRecovery(bot, scene, world, actual, fx)
  const welder = fieldWelder(bot, scene, actual, canvas, controls, fx, power, recovery)
  const armor = [null, null, null]
  const work = handwork({
    bot,
    scene,
    camera: actual,
    fx,
    commit: completeDrag,
    canvas,
    sites,
    world,
    R,
    save: saveWork,
    say,
    placed: () => placed,
    pickup() {
      work.carry(placed.source, placed.index)
      placed = null
    },
  })
  const inReach = (s) => s && pos.y < 0.01 && s.point.distanceTo(pos) <= 1.05 && pos.z >= s.point.z - 0.18
  function saveWork() {
    queueMicrotask(() => update.checkpoint?.())
  }
  function nextStored() {
    const source = stock.values().next().value
    if (source && !work.load && !work.pending && !placed && !holding) work.carry(source, 3)
  }
  function completeDrag(s, piece, type, index, recycle) {
    let pay = 1
    pin = null
    if (type === 'remove') {
      plates++
      if (recycle) drop(piece, index === 2 ? 1 : -1)
      else say('Armor held  /  Click the cyan bracket to fit or F to discard')
    } else if (type === 'extract') {
      if (s.id) {
        stock.set(s.id, s)
        say(s.part + ' in hand  /  Walk to ' + sites[6 + s.id].name)
      }
    } else if (type === 'fit') {
      if (index === 3) {
        boost = true
        power.adjust(18)
        say('Power cell secured  /  Energy use reduced 39%')
      } else {
        const previous = armor[index]
        if (previous != null) drop(sites[previous].parts[index], index === 1 ? -1 : 1)
        armor[index] = s.id
        say('Armor fitted  /  ' + armor.filter((id) => id != null).length + ' of 3 mounts equipped')
      }
    } else if (type === 'install') {
      stock.delete(s.id)
    } else if (type === 'close') {
      s.status.material = cyan
      s.lamp.material.color.set(0x33e8ff)
      pay = 3
      say(s.steps[3] + '  +3 cr')
      nextStored()
    }
    fleet.frontier.exchange.fieldPay += pay
    saveWork()
  }
  function setDown() {
    const landing = work.hand.clone().applyQuaternion(root.quaternion).add(pos)
    if (!nav.allowed(landing.x, landing.z, 0.2)) landing.lerp(pos, 0.34)
    if (!nav.allowed(landing.x, landing.z, 0.2)) return say('Turn toward clear ground first')
    const part = work.release()
    if (part.index < 3) {
      drop(part.object, 0)
      nextStored()
    } else {
      placed = part
      part.object.position.copy(landing)
      part.object.position.y = 0.155
      part.object.rotation.set(0, root.rotation.y, 0)
      say(part.name + ' set down  /  H to look down, click to grip')
    }
    saveWork()
  }
  function inspect() {
    if (welder.active) welder.toggle(false)
    if (bot.missing.size) return say('Repair arm first  /  Press 6')
    if (mode || holding || bot.fall || tether.active || fleet.watching || tour.watching) return
    document.exitPointerLock?.()
    if (view === 2) {
      cycle()
      return
    }
    const d = camera.getWorldDirection(V())
    view = 2
    controls.enabled = false
    az = Math.atan2(d.x, d.z)
    pitch = 0.76
    transition = 0
    bot.head.visible = false
    scanTime = 0
  }
  const title = (s) =>
    s.parts
      ? s.level === 3
        ? 'Recover ' + s.part
        : 'Remove armor · ' + (3 - s.level) + ' left'
      : s.steps[s.level]
  const complete = (s) => s.level === (s.parts ? 4 : 3)
  const ready = (s) => !complete(s) && (s.parts || s.level === 2 || stock.has(s.id))
  function objective() {
    const source = work.load?.source || work.pending?.source || placed?.source
    if (source) return source.id && source.level === 4 ? sites[6 + source.id] : source
    const nearby = sites.find((s) => ready(s) && inReach(s))
    if (nearby) return nearby
    if (pin && ready(pin)) return pin
    if (!complete(sites[0])) return sites[0]
    const machines = sites.slice(7).filter((s) => !complete(s))
    const next = machines.find(ready) || machines[0]
    return next && (ready(next) ? next : sites[next.id])
  }
  $('#startTask').onclick = () => {
    if (work.load || work.pending || placed) return inspect()
    if (!holding && energy >= 10 && !objective() && !rail.ready()) return $('#openAtlas').click()
    action(holding ? 'deliver' : energy < 10 ? 'charge' : objective() ? 'work' : 'rail')
  }
  const ui = Object.fromEntries(
    [
      'guide',
      'missionID',
      'missionDistance',
      'missionName',
      'missionDetail',
      'missionProgress',
      'startTask',
      'moveHint',
      'waypoint',
    ].map((id) => [id, $('#' + id)]),
  )
  const rewards = [
    '39% less battery drain',
    'Double charging speed',
    'Drain the flooded yard',
    'Extend scanner range',
    '16% faster travel',
    'Restore night lighting',
    'Contact the distant machine',
  ]
  function textOf(node, value) {
    if (node.textContent !== value) node.textContent = value
  }
  function updateGuide(site) {
    const hidden =
      rail.active || regions.active || tour.watching || fleet.watching || tether.active || !!bot.fall
    ui.guide.hidden = hidden || work.active || welder.active
    ui.waypoint.hidden = true
    if (hidden || work.active || welder.active) return
    const low = !work.pending && !work.load && !placed && energy < 10 && !holding && !mode && scanTime <= 0
    const shard =
      scanTime > 0 && !work.load && !placed && !mode && !holding && !low
        ? incident.logs
            .filter((l) => !l.taken)
            .sort((a, b) => a.o.position.distanceToSquared(pos) - b.o.position.distanceToSquared(pos))[0]
        : null
    let goal = site?.point
    let label = site?.name
    let id = site ? 'FIELD TASK   /   0' + (site.id + 1) + ' of 07' : 'DISTRICT ONLINE'
    let name = site ? (site.parts ? 'Salvage ' + site.name : 'Restore ' + site.name) : 'Explore the network'
    let detail = site
      ? site.parts
        ? site.id
          ? 'Recover the ' +
            site.part.toLowerCase() +
            ' for the ' +
            sites[6 + site.id].name.toLowerCase() +
            '.'
          : 'Fit the power cell to cut energy use by 39%.'
        : rewards[site.id] + '.'
      : 'Visit the station to take freight jobs.'
    let key = 'E',
      cta = 'Inspect nearby'
    if (site && !mode && !holding) {
      cta = 'Use optical feed'
      if (work.pending) {
        goal = null
        name = 'Secure ' + work.pending.name
        detail = 'Use Z to take one screw. Click an empty bore, then hold left and scroll down.'
      } else if (placed) {
        goal = placed.object.position
        label = placed.name
        name = 'Recover ' + label
        detail = 'Look down and click the loose module in optical feed.'
      } else if (work.load?.index < 3 || work.load?.source.id === 0) {
        goal = null
        name = 'Fit ' + work.load.name
        detail =
          'Look down at your chassis. Click the metal socket to seat the part, then tighten each screw.'
      } else if (inReach(site)) {
        detail = site.parts
          ? 'Pick up the orange driver. Hold a screw and scroll up.'
          : 'Remove panel screws, open the housing and fit the module.'
      } else if (work.load) {
        name = 'Carry ' + work.load.name
        detail = 'Walk to ' + site.name + '. F sets the module down.'
      } else detail = 'Walk to the front with WASD. ' + detail
    }
    if (mode === 'charge' || low) {
      id = low ? 'LOW POWER' : 'POWER BAY'
      name = stage === 'power' ? 'Charging ' + Math.ceil(energy) + '%' : 'Recharge at the dock'
      detail = low ? 'Return now or collect a blue memory shard.' : 'The dock disconnects at full charge.'
      goal = dock
      label = 'Dock'
      key = 'R'
      cta = 'Return to dock'
    } else if (mode === 'carry' || mode === 'deliver' || holding) {
      id = 'FREIGHT   /   T-06'
      name = holding ? 'Deliver the crate' : 'Collect the crate'
      detail = holding
        ? 'Set down on the marked pad with F for 5 cr, or auto-deliver for 3 cr.'
        : 'Carry it to the other pad to earn station credits.'
      goal = holding ? pads[1 - pad] : V(cargo.x, 0, cargo.z)
      label = holding ? 'Drop zone' : 'Crate'
      key = 'G'
      cta = 'Deliver to pad'
    } else if (mode === 'rail' || mode === 'walk') {
      id = 'TRANSIT'
      name = mode === 'rail' ? 'Reach the station' : home ? 'Leave the hangar' : 'Return to the hangar'
      detail = 'Follow the route through the service bay.'
      goal = route.at(-1)
      label = 'Destination'
    } else if (shard) {
      id = 'ARCHIVE   /   ' + incident.logs.filter((l) => l.taken).length + ' of 08'
      name = 'Find the blue shard'
      detail = 'Walk over it to recover a memory and 12 Wh.'
      label = 'Shard'
      goal = shard.o.position
    } else if (!site) {
      key = 'P'
      cta = 'Go to station'
      if (!rail.ready()) {
        key = 'N'
        cta = 'Open atlas'
        detail = 'Inspect settlements and follow the crew.'
      }
    }
    const distance = goal ? Math.hypot(goal.x - pos.x, goal.z - pos.z) : 0
    textOf(ui.missionID, id + '   ·   ' + fleet.frontier.exchange.wallet + ' cr')
    textOf(ui.missionDistance, goal ? Math.ceil(distance) + ' m' : '')
    textOf(ui.missionName, name)
    textOf(ui.missionDetail, detail)
    ui.missionProgress.hidden = !mode
    if (mode)
      ui.missionProgress.firstElementChild.style.width =
        (mode === 'charge' && stage === 'power' ? energy : 100 / (1 + distance * 0.25)) + '%'
    ui.startTask.hidden = !!mode || !!shard
    textOf(ui.startTask.firstElementChild, key)
    textOf(ui.startTask.lastElementChild, cta)
    textOf(
      ui.moveHint,
      stage === 'go' || stage === 'turn'
        ? 'Auto travel   ·   WASD to take over'
        : mode
          ? 'Operation in progress'
          : energy < 20
            ? 'R recharge   ·   Q locate power'
            : 'WASD move   ·   Shift run   ·   Q scan',
    )
    if (!goal || (holding && distance < 0.48) || stage === 'lift' || stage === 'lower') return
    const point = V(goal.x, placed || shard || holding ? 0.65 : 2.05, goal.z).project(actual)
    const behind = point.z > 1 || point.z < -1
    const x = behind ? (point.x > 0 ? 5 : 95) : T.MathUtils.clamp(50 + point.x * 50, 6, 94)
    const offscreen = behind || Math.abs(point.x) > 0.88
    const y = offscreen ? 60 : T.MathUtils.clamp(50 - point.y * 50, 17, 75)
    ui.waypoint.hidden = false
    ui.waypoint.classList.toggle(
      'near',
      !mode && !shard && !low && (placed ? distance < 1.43 : inReach(site)),
    )
    ui.waypoint.style.left = x + '%'
    ui.waypoint.style.top = y + '%'
    ui.waypoint.dataset.shard = !!shard
    textOf(ui.waypoint.lastElementChild, offscreen ? (x < 50 ? '← ' + label : label + ' →') : label)
  }
  ui.waypoint.onclick = () => {
    if (ui.waypoint.classList.contains('near')) inspect()
  }
  // A click on nearby hardware can also select the optical camera.
  const pickRay = new T.Raycaster()
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (
        e.button !== 0 ||
        !unlocked() ||
        work.active ||
        mode ||
        bot.fall ||
        holding ||
        tether.active ||
        fleet.watching ||
        tour.watching
      )
        return
      const site = objective()
      if (!placed && (!inReach(site) || work.load?.index < 3)) return
      const meshes = placed
        ? [placed.object]
        : site.parts
          ? site.parts.filter((o) => !o.userData.removed)
          : [site.cover]
      const rect = canvas.getBoundingClientRect()
      const pointer = document.pointerLockElement
        ? { x: 0, y: 0 }
        : {
            x: ((e.clientX - rect.left) * 2) / rect.width - 1,
            y: 1 - ((e.clientY - rect.top) * 2) / rect.height,
          }
      pickRay.setFromCamera(pointer, actual)
      for (const node of meshes) node.updateWorldMatrix(true, true)
      if (!pickRay.intersectObjects(meshes, true).length) return
      e.stopImmediatePropagation()
      inspect()
    },
    true,
  )
  function manifest() {
    $('#inventory').textContent =
      fleet.frontier.exchange.wallet +
      ' cr  /  ' +
      plates +
      ' plates  /  ' +
      ([...stock.values()].map((s) => s.part).join(' · ') || 'No loose modules')
    $('#archive').textContent =
      'Memory shards  /  ' +
      incident.logs.filter((l) => l.taken).length +
      ' of 8.  Pulse with Q, then walk over the blue markers.'
    for (const l of incident.logs)
      if (l.taken) {
        let p = document.createElement('p')
        p.textContent = l.title + ' — ' + l.body
        $('#archive').append(p)
      }
    $('#sites').replaceChildren()
    for (let s of sites) {
      let b = document.createElement('button')
      b.disabled = !ready(s)
      let distance = Math.round(pos.distanceTo(s.point))
      let desc = complete(s) ? (s.parts ? 'Stripped' : 'Online') : ready(s) ? title(s) : 'Requires ' + s.part
      b.innerHTML =
        '<span>' +
        s.name +
        ' <small>' +
        distance +
        ' m</small><br><em>' +
        desc +
        '</em></span><b>' +
        s.level +
        ' / ' +
        (s.parts ? 4 : 3) +
        '</b>'
      b.onclick = () => {
        book.close()
        pin = s
        scanTime = 0
        say(s.name + ' marked  /  Walk there with WASD')
      }
      $('#sites').append(b)
    }
  }
  function openBook() {
    document.exitPointerLock?.()
    keys.clear()
    manifest()
    book.showModal()
  }
  $('#log').onclick = openBook
  $('#info').onclick = () => {
    keys.clear()
    document.exitPointerLock?.()
    info.showModal()
  }
  document.querySelectorAll('dialog .close').forEach((b) => (b.onclick = () => b.closest('dialog').close()))
  function next(s) {
    stage = s
    time = 0
    tone(170, 58, 0.28, 0.035, 'triangle')
    if (['lower', 'lift', 'power'].includes(s) && !view) {
      autoCam = true
      transition = 1
    }
    if (s === 'go' && !view) {
      autoCam = false
      transition = 1
    }
  }
  function end(message) {
    queueMicrotask(() => update.checkpoint?.())
    if (autoCam) {
      autoCam = false
      transition = 1
    }
    mode = ''
    turnRate = 0
    velocity.setScalar(0)
    next('')
    say(message)
    route = []
    document.querySelectorAll('nav button').forEach((b) => b.classList.remove('active'))
  }
  function go(dest, rot) {
    yaw = rot
    const radius = holding ? 1.005 : 0.664
    route = fleet.yieldRoute(holding).path(pos, dest, radius)
    if (!route.length) route = nav.path(pos, dest, radius)
    if (!route.length) {
      if (holding) {
        manualLoad = true
        mode = ''
        next('')
        say('Route blocked. Carry manually.')
      } else end('Route blocked')
      return
    }
    next('go')
  }
  function action(a) {
    if (rail.active || bot.fall) return
    if (a === 'work') return inspect()
    if (work.screw) {
      if (a === 'carry') work.dropScrew()
      else say('Z to store the screw before another job')
      return
    }
    if (work.pending) return say('Finish tightening the mounting screws first')
    if (work.load) {
      if (a === 'carry') return setDown()
      return say('Set down the part with F first')
    }
    if (
      !holding &&
      (a === 'carry' || a === 'deliver') &&
      Object.entries(bot.metal || {}).some(([k, p]) => /^(arm|fore|hand|digits)-?1$/.test(k) && p.broken)
    )
      return say('Gripper load path fractured  /  Press 6 to weld')
    if (placed && (a === 'carry' || a === 'deliver')) return say('Retrieve the marked module first')
    if (tether.active) tether.toggle(false)
    if (pos.y > 0.01) return say('Land before interacting · Ctrl')
    if (a === 'rail' && !rail.ready()) return say('No active railway yet · waiting for a trade route')
    if (a !== 'charge' || energy >= 19) fleet.leave()
    if (mode) {
      if (a === 'charge' && stage === 'power' && energy > 18 && time > 1.26) {
        next('release')
        return
      }
      if (stage === 'go' && !holding) end('')
      else return say('Finish current operation first')
    }
    if (holding) {
      if (a !== 'carry' && a !== 'deliver') return say('Set down cargo with F')
      if (a === 'carry') {
        let landing = V(0, 0, 0.75).applyQuaternion(root.quaternion).add(pos)
        if (
          [dock, ...sites.map((s) => s.point)].some((p) => p.distanceTo(landing) < 0.9) ||
          !nav.allowed(landing.x, landing.z, 0.47) ||
          !nav.allowed(pos.x, pos.z, 1.005) ||
          debris.some((d) => d.object.position.distanceTo(landing) < 0.66)
        )
          return say('Clear the landing area')
        cargoYaw = root.rotation.y
        velocity.setScalar(0)
        mode = 'carry'
        manualLoad = true
        next('lower')
        return
      }
    }
    if (a === 'charge' && energy >= 99.96) return say('Battery full')
    if (a === 'walk') home = pos.z > -8
    cam = 1
    mode = a
    keys.clear()
    velocity.setScalar(0)
    document.querySelector('[data-action=' + a + ']')?.classList.add('active')
    if (a === 'charge') {
      go(dock, -0.23)
      say('Backing into charging bay')
    }
    if (a === 'rail') {
      go(liftPoint, pi)
      if (mode) say('Walking to the intercity lift', 20)
    }
    if (a === 'walk') {
      go(home ? V(0, 0, -10.9) : V(-1, 0, -0.1), home ? pi : 0)
      say(home ? 'Leaving hangar' : 'Returning to hangar')
    }
    if (a === 'carry' || a === 'deliver') {
      manualLoad = a === 'carry'
      const point = holding ? pads[1 - pad] : V(cargo.x, 0, cargo.z)
      if (holding) go(point.clone().add(V(0, 0, 0.75)), pi)
      else {
        let approach
        for (let ang of [cargoYaw, cargoYaw + pi]) {
          const test = point.clone().sub(V(0, 0, 0.75).applyAxisAngle(V(0, 1, 0), ang))
          if (nav.allowed(test.x, test.z, 1.005)) {
            approach = test
            yaw = ang
            break
          }
        }
        if (!approach) return end('No clear approach')
        go(approach, yaw)
      }
    }
  }
  document.querySelectorAll('[data-action]').forEach((b) => (b.onclick = () => action(b.dataset.action)))
  const Y = V(0, 1, 0)
  const tour = fleet.construction
  document.querySelector('#tour').addEventListener('click', () => keys.clear())
  const showSite = (index) => {
    fleet.leave()
    keys.clear()
    tour.choose(index)
  }
  function cycle() {
    if (welder.active) welder.toggle(false)
    fleet.leave()
    view = (view + 1) % 3
    autoCam = false
    transition = 1
    if (!view) {
      controls.target.copy(pos)
      controls.target.y = 1.18
      camera.position.copy(controls.target).add(V(0, 1.19, 4.35))
    }
    az = root.rotation.y
    pitch = view === 2 ? 0.76 : 0.1
    if (view === 2) document.exitPointerLock?.()
    controls.enabled = view === 0
    bot.head.visible = view !== 2
    say(['External camera', 'Over shoulder', 'Optical feed'][view], 1.3)
  }
  $('#cam').onclick = cycle
  function unlocked() {
    return !rail.active && !regions.active && !document.querySelector('dialog[open]')
  }
  const movement = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight']
  function cancel() {
    if (stage === 'go' || stage === 'turn') {
      manualLoad = holding
      end('Navigation cancelled')
    } else if (stage === 'power' && energy > 18 && time > 1.26) next('release')
  }
  document.addEventListener('keydown', (e) => {
    if (!unlocked() || e.repeat || bot.fall) return
    if (e.code === 'Digit6') {
      if (
        mode ||
        holding ||
        work.load ||
        (work.pending && !bot.missing.size) ||
        work.screw ||
        tether.active ||
        fleet.watching ||
        tour.watching
      )
        return say('Free your hands and return to your unit')
      if (view) {
        view = 2
        cycle()
      }
      work.close()
      transition = 0
      cam = 1
      welder.toggle(!welder.active)
      return
    }
    if (recovery.held && e.code === 'KeyF') {
      recovery.release()
      return
    }
    if (welder.active && e.code === 'Tab') {
      e.preventDefault()
      welder.next()
      return
    }
    if (welder.active && ['Escape', 'KeyC', 'KeyE', 'KeyL'].includes(e.code)) welder.toggle(false)
    if (work.active && e.code === 'KeyZ') {
      e.preventDefault()
      work.pocket()
      return
    }
    if (work.active && e.code === 'KeyH') {
      pitch = pitch > 1.3 ? 0.76 : 1.55
      return
    }
    if (work.active && e.code === 'Tab') {
      e.preventDefault()
      work.swap()
      return
    }
    if (e.code === 'KeyY') {
      ropeTool()
      return
    }
    if (tether.active && e.code === 'KeyG') {
      if (tether.state().ends.length) return say('Untie with R before handling the loose end')
      if (pos.y > 0.06) return say('Land to work the loose end')
      tether.toggle(false)
      velocity.setScalar(0)
      regions.groundHands(bot, () => tether.toggle(true))
      return
    }
    if (tether.active && tether.key(e.code)) {
      keys.add(e.code)
      e.preventDefault()
      return
    }
    if (e.code === 'KeyB') {
      if (tour.watching) tour.exit()
      else document.querySelector('#tour').click()
      return
    }
    if (tour.watching) {
      if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
        tour.choose(tour.selected + (e.code === 'ArrowRight' ? 1 : -1))
        return
      }
      if (e.code === 'Escape') {
        tour.exit()
        return
      }
      tour.exit()
    }
    if (e.code === 'KeyV') {
      document.exitPointerLock?.()
      keys.clear()
      fleet.cycle()
      return
    }
    if (e.code === 'Escape' && fleet.watching) {
      fleet.leave()
      return
    }
    if (e.code === 'Space' && fleet.frontier.evolution.field.loadout.flight) {
      e.preventDefault()
      if (pos.z >= -10) say('Flight available outside the hangar')
    }
    if (movement.includes(e.code)) {
      fleet.leave()
      cancel()
    }
    keys.add(e.code)
    if (e.code === 'Escape') cancel()
    if (e.code === 'KeyC') cycle()
    if (e.code === 'KeyM') openBook()
    if (e.code === 'KeyQ') {
      scanTime = 12
      incident.scan(pos, online(3), fx, say)
      work.pulse(pos)
    }
    if (e.code === 'KeyL' && view !== 2) canvas.requestPointerLock?.()
    const task = { KeyP: 'rail', KeyE: 'work', KeyF: 'carry', KeyG: 'deliver', KeyR: 'charge', KeyX: 'walk' }[
      e.code
    ]
    if (task) action(task)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => keys.clear())
  controls.addEventListener('start', () => {
    transition = 0
    autoCam = false
  })
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('pointerdown', (e) => {
    if (!rail.active && view === 1 && e.button === 0 && !document.pointerLockElement)
      canvas.requestPointerLock?.()
  })
  document.addEventListener('mousemove', (e) => {
    if (!unlocked() || (!document.pointerLockElement && (view === 2 ? !(e.buttons & 2) : !e.buttons))) return
    if (!view && !document.pointerLockElement) return
    az -= e.movementX * 0.0032
    pitch = T.MathUtils.clamp(pitch + e.movementY * 0.003, -0.94, view === 2 ? 1.84 : 1.08)
    if (!view) {
      let delta = camera.position
        .clone()
        .sub(controls.target)
        .applyAxisAngle(Y, -e.movementX * 0.004)
      delta.y = T.MathUtils.clamp(delta.y + e.movementY * 0.008, -0.79, 4)
      camera.position.copy(controls.target).add(delta)
    }
  })
  function frame(dt) {
    const fwd = V(Math.sin(az), 0, Math.cos(az)),
      right = V(-fwd.z, 0, fwd.x)
    const tight = ['power', 'lift', 'lower', 'release'].includes(stage)
    if (view) {
      if (mode) az += angle(root.rotation.y - az) * (1 - Math.exp(-dt * 5))
      const dir = fwd.clone().multiplyScalar(Math.cos(pitch))
      dir.y = -Math.sin(pitch)
      const head = bot.head.localToWorld(V(0, 0.19, 0.246))
      camera.up.copy(Y)
      if (view === 2) {
        if (tight || bot.fall)
          dir.copy(V(0, 0, 1).applyQuaternion(bot.head.getWorldQuaternion(new T.Quaternion())))
        camera.position.copy(head).addScaledVector(dir, 0.038)
        camera.lookAt(camera.position.clone().add(dir))
        actual.copy(camera)
        actual.fov = 92
        actual.near = 0.023
        actual.updateProjectionMatrix()
        actual.updateMatrixWorld()
      } else {
        focus.copy(pos)
        focus.y = pos.y + 1.69
        if (bot.fall) bot.body.getWorldPosition(focus)
        camera.position.copy(focus).addScaledVector(right, 0.63).addScaledVector(dir, -2.1)
        camera.position.y = Math.max(0.31, camera.position.y)
        camera.lookAt(focus.clone().addScaledVector(dir, 3.8))
        nav.clip(camera, focus, actual)
        actual.fov = 59
        actual.updateProjectionMatrix()
      }
    } else {
      camera.fov = 41
      camera.updateProjectionMatrix()
      focus.copy(pos)
      focus.y = pos.y + 1.16
      if (bot.fall) bot.body.getWorldPosition(focus)
      else if (cam === 0 && !mode && camera.aspect > 0.94) focus.x += 1.04
      if (tight) {
        focus.addScaledVector(V(0, 0, 1).applyQuaternion(root.quaternion), mode === 'charge' ? -0.56 : 0.38)
        focus.y = stage === 'power' ? 1.36 : 1.04
      }
      const seam = welder.focus()
      if (seam) focus.copy(seam)
      let change = focus.sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 9))
      controls.target.add(change)
      camera.position.add(change)
      if (transition > 0) {
        let offset = autoCam
          ? mode === 'charge'
            ? V(-3.21, 1.15, 1.77)
            : V(2.81, 0.69, 1.26)
          : V(0.24, 1.14, 4.35)
        if (stage === 'lower' || stage === 'lift')
          offset = V(-3.55, 0.66, -1.16).applyQuaternion(root.quaternion)
        camera.position.lerp(offset.add(controls.target), 1 - Math.exp(-dt * 5))
        transition -= dt
      }
      camera.position.y = Math.max(0.25, camera.position.y)
      controls.update()
      nav.clip(camera, controls.target, actual)
      // When a wall is directly behind the player, raise the clipped view
      // along the same bearing instead of looking through the backpack.
      const clearance = actual.position.distanceTo(controls.target)
      if (clearance < 2.6 && camera.position.distanceTo(controls.target) > clearance + 0.01) {
        actual.position.y += Math.sqrt(2.6 ** 2 - clearance ** 2)
        actual.lookAt(controls.target)
        actual.updateMatrixWorld()
      }
      if (tight || holding || bot.fall) {
        const distance = Math.max(0.4, actual.position.distanceTo(controls.target))
        actual.fov = T.MathUtils.clamp((2 * Math.atan(1.47 / distance) * 180) / Math.PI, 41, 76)
        actual.updateProjectionMatrix()
      }
    }
  }
  function turn(a, dt) {
    const delta = angle(a - root.rotation.y)
    const limit = holding ? 2.95 : 4.25
    turnRate = T.MathUtils.damp(turnRate, T.MathUtils.clamp(delta * 10, -limit, limit), 19, dt)
    if (Math.sign(turnRate) !== Math.sign(delta)) turnRate = 0
    root.rotation.y += Math.sign(delta) * Math.min(Math.abs(delta), Math.abs(turnRate) * dt)
    if (Math.abs(delta) < 0.012) {
      root.rotation.y = a
      turnRate = 0
      return true
    }
    return false
  }
  let pedestrianGoal = null
  function move(dt) {
    pedestrianGoal = null
    let before = pos.clone(),
      rot = root.rotation.y
    if (!mode && !keys.size && velocity.lengthSq() < 0.0001) velocity.setScalar(0)
    if (stage === 'go') {
      const diff = route[0].clone().sub(pos),
        dist = diff.length()
      if (dist < 0.012) {
        pos.copy(route.shift())
        if (!route.length) next('turn')
      } else {
        const a = Math.atan2(diff.x, diff.z)
        turn(a, dt)
        let speed =
          (holding
            ? 1.65 + Math.log2(1 + fleet.frontier.exchange.fitted.arms) * 0.15
            : online(4)
              ? 3.35
              : 2.85) * clamp(1 - Math.abs(angle(a - root.rotation.y)) * 2.6)
        speed = Math.min(speed * fleet.frontier.exchange.pace, Math.sqrt(dist * 14))
        velocity.z = T.MathUtils.damp(velocity.z, speed, 10, dt)
        const dest = pos
          .clone()
          .addScaledVector(diff.normalize(), Math.min(dist, Math.max(0, velocity.z) * dt))
        if (!nav.allowed(dest.x, dest.z, holding ? 1.005 : 0.664)) {
          const path = nav.path(pos, route.at(-1), holding ? 1.005 : 0.664)
          if (path.length) route = path
          else end('Route changed · construction in progress')
        } else if (fleet.canMove(dest, holding)) {
          pos.copy(dest)
          blocked = 0
        } else if ((blocked += dt) > 0.65) {
          blocked = 0
          const detour = fleet.yieldRoute(holding).path(pos, route.at(-1), holding ? 1.005 : 0.664)
          if (detour.length) route = detour
          else {
            // Back out of a narrow lane when another unit needs room to yield.
            const retreat = pos.clone().addScaledVector(diff, -1.45)
            const away = fleet.yieldRoute(holding).path(pos, retreat, holding ? 1.005 : 0.664, 120)
            const resume = away.length
              ? fleet.yieldRoute(holding).path(retreat, route.at(-1), holding ? 1.005 : 0.664)
              : []
            if (resume.length) route = [...away, ...resume]
          }
        }
      }
    } else if (stage === 'turn') {
      velocity.setScalar(0)
      if (turn(yaw, dt)) {
        if (mode === 'rail') {
          end('')
          if (regions.active) regions.hide()
          fleet.leave()
          rail.start()
        } else if (mode === 'walk') end(pos.z < -8 ? 'Rail yard' : 'Service bay')
        else if (mode === 'charge') next('power')
        else next(holding ? 'lower' : 'lift')
      }
    } else if (!mode) {
      let forward = view ? V(Math.sin(az), 0, Math.cos(az)) : camera.getWorldDirection(V())
      forward.y = 0
      forward.normalize()
      const desired = V(-forward.z, 0, forward.x)
        .multiplyScalar(+keys.has('KeyD') - keys.has('KeyA'))
        .addScaledVector(forward, +keys.has('KeyW') - keys.has('KeyS'))
        .normalize()
      if (desired.lengthSq()) pedestrianGoal = pos.clone().addScaledVector(desired, 2.4)
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight')
      const speed =
        (bot.structuralPace ?? 1) *
        fleet.frontier.exchange.pace *
        (energy > 0 ? 1 : 0.55) *
        (holding
          ? 1.48 + Math.log2(1 + fleet.frontier.exchange.fitted.arms) * 0.15
          : (run ? 4.05 : 2.38) * (online(4) ? 1.16 : 1))
      if (!desired.lengthSq() && pivot(bot, keys, dt, fleet.frontier.exchange.fitted, holding ? 16 : 0)) {
        turnRate = (root.rotation.y - rot) / dt
        if (view) az = root.rotation.y
      } else if (view) turn(az, dt)
      else if (!desired.lengthSq()) turnRate = 0
      if (desired.lengthSq()) {
        cam = 1
        if (!view) {
          const a = Math.atan2(desired.x, desired.z)
          turn(a, dt)
          desired.multiplyScalar(clamp(1 - Math.abs(angle(a - root.rotation.y)) * 0.98))
        }
      }
      const fieldNet = fleet.frontier.evolution.field
      const flying =
        !regions.active &&
        fieldNet.loadout.flight &&
        (pos.z < -10 || pos.y > 0.001) &&
        pilot(
          fieldNet,
          bot,
          pos,
          0,
          dt,
          fleet.frontier.age,
          keys,
          false,
          0,
          holding ? 4 : 0,
          [],
          desired,
          fleet.frontier.cities[0]?.field?.site,
          fleet.frontier.exchange.fitted,
        )
      if (flying) {
        velocity.copy(desired)
        if (pos.y > 9) {
          pos.y = 9
          bot.motion.vy = Math.min(0, bot.motion.vy)
        }
      } else velocity.copy(groundDrive(bot, desired.multiplyScalar(speed), dt))
      const r = holding ? 1.005 : 0.664
      for (const axis of ['x', 'z']) {
        const q = pos.clone()
        q[axis] += velocity[axis] * dt
        tether.constrain(q, pos)
        if ((pos.y <= 0.01 || q.z < -10) && nav.allowed(q.x, q.z, r) && fleet.canMove(q, holding)) pos.copy(q)
        else {
          if (!bot.motor && !bot.motion && Math.abs(velocity[axis]) > 0.6) {
            const impulse = (bot.balanceImpulse ??= V())
            impulse[axis] -= velocity[axis] * (bot.mass || 64) * (run ? 0.84 : 0.48)
          }
          velocity[axis] = 0
          if (bot.motion) bot.motion['v' + axis] = 0
        }
      }
    }
    const dist = pos.distanceTo(before)
    phase += dist * 5.2 + Math.abs(angle(root.rotation.y - rot)) * 0.74
    return clamp((dist + 0.128 * Math.abs(angle(root.rotation.y - rot))) / Math.max(0.0001, dt * 1.52))
  }

  function update(dt, t) {
    if (!unlocked()) keys.clear()
    fleet.update(
      dt,
      holding,
      stage === 'go' ? route[0] : pedestrianGoal,
      rail.active || regions.active ? null : wash,
    )
    const nearby = fleet.frontier.cities[0]
    wash.weather = nearby ? localWeather(nearby, fleet.frontier.age) : null
    if (!rail.active) rail.yard()
    if (rail.active) {
      welder.toggle(false)
      welder.update(dt, false, energy)
      work.close()
      if (tether.active) tether.toggle(false)
      field.update(t, wash.weather)
      rail.tick(dt, t)
      return
    }
    scanTime = Math.max(0, scanTime - dt)
    time += dt * (stage === 'lift' || stage === 'lower' ? 1.12 : 1)
    notice -= dt
    if (notice <= 0) $('#msg').textContent = ''
    const network = fleet.frontier.evolution.field
    if (!regions.active && !network.loadout.flight && bot.transport) {
      attachMobility(bot, null)
      bot.motion = null
      bot.root.rotation.x = bot.root.rotation.z = 0
      pos.y = 0
    }
    if (bot.fall) {
      keys.clear()
      if (mode) end('')
      if (tether.active) tether.toggle(false)
      if (holding) {
        holding = cargo.disabled = manualLoad = false
        rigid.setBodyType(R.RigidBodyType.Dynamic, true)
        rigid.setLinvel(velocity, true)
      }
      velocity.setScalar(0)
      say(bot.fall.s.control?.phase || 'Balance lost', 0.2)
    }

    let speed = bot.fall ? 0 : move(dt)
    if (pos.y > 0.01) {
      speed = 0
      say('Flight · ' + Math.round(network.loadout.charge) + '% · Ctrl to land', 0.2)
    }
    walk = T.MathUtils.damp(walk, speed, 11, dt)
    let bend = 0,
      grip = 0,
      target = null,
      u = time,
      look = null
    const carried = V(0, 1.126 + 0.012 * walk * Math.sin(phase * 2), 0.653)
    if (stage === 'power' || stage === 'release') {
      let k = stage === 'power' ? ease(u / 1.26) : 1 - ease(u / 1.14)
      field.connect(k, energy, t)
      look = V(-0.71, 1.27, 0.41)
      if (stage === 'power') {
        if (u >= 1.26 && u - dt < 1.26) fx.latch()
        if (k === 1) power.adjust(dt * (online(1) ? 48 : 24))
        say(k < 1 ? 'Connecting rear power port' : 'Charging  /  ' + Math.floor(energy) + '%', 0.3)
        if (energy >= 100) {
          next('release')
          tone(490, 860, 0.32)
        }
      } else {
        say('Retracting power coupler', 0.3)
        if (!k) end('Power port disconnected')
      }
    } else {
      field.connect(0, energy, t)
      energy = Math.max(
        0,
        energy -
          power.scale *
            dt *
            (walk *
              (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 0.145 : 0.105) *
              (bot.frame?.layout.efficiency ?? 1) +
              (work.dragging ? 0.11 : 0) +
              (holding || work.load ? 0.035 : 0)) *
            (boost ? 0.61 : 1),
      )
    }
    if (stage === 'lift' || stage === 'lower') {
      const lift = stage === 'lift',
        a = lift ? u : 3.26 - u
      const raise = ease((a - 1.54) / 1.62)
      grip = ease(a / 1.29)
      bend = 1.613 * ease(a / 1.25) * (1 - raise)
      carried.lerp(V(0, 0.236, 0.75), 1 - raise)
      if (lift && u >= 1.54 && !holding) {
        deliveryPay = 0
        fx.latch()
        holding = cargo.disabled = true
        rigid.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
      }
      if (!lift && u >= 1.72 && holding) {
        fx.impact(1.7)
        holding = cargo.disabled = false
        const dest = pads[1 - pad]
        if (Math.hypot(crate.position.x - dest.x, crate.position.z - dest.z) < 0.52) {
          pad = 1 - pad
          deliveryPay = manualLoad ? 5 : 3
          fleet.frontier.exchange.fieldPay += deliveryPay
          if (!manualLoad) cargoYaw = pi
        }
        cargo.x = crate.position.x
        cargo.z = crate.position.z
        rigid.setBodyType(R.RigidBodyType.Dynamic, true)
        rigid.setLinvel(V(), true)
        rigid.setAngvel(V(), true)
      }
      if (u >= 3.26) {
        if (lift && !manualLoad) go(pads[1 - pad].clone().add(V(0, 0, 0.75)), pi)
        else
          end(
            lift
              ? 'Cargo secured  /  WASD move · F set down'
              : deliveryPay
                ? 'Delivered  ·  +' + deliveryPay + ' cr  /  Spend at station parts shops'
                : 'Cargo released',
          )
      }
    } else if (holding) grip = 1
    if (holding || stage === 'lift' || stage === 'lower') {
      target = (i) => carried.clone().add(V(i * 0.372, 0.063, -0.127))
      look = carried.clone()
      look.y += 0.66 * walk
    }
    if (holding) {
      rigid.setNextKinematicTranslation(carried.clone().applyQuaternion(root.quaternion).add(pos))
      rigid.setNextKinematicRotation(root.quaternion)
    }
    player.setNextKinematicTranslation(V(pos.x, pos.y + hull(bot, shell, 1), pos.z))
    wash.sources.length = 0
    if (!regions.active) wash.source(bot, pos, bot.transport, bot.motion, root.rotation.y)
    if (!regions.active && pos.z < -7 && !wash.air)
      wash.configure(fleet.frontier.cities[0]?.field?.site, 15, false, -13)
    if (!regions.active && (pos.z < -7 || wash.particles.length)) wash.tick(dt, t)
    bot.flow = wash.react(bot, pos, bot.motion?.mass)
    acc += dt
    while (acc >= 1 / 60) {
      if (wash.sources.length) {
        for (const item of debris) wash.impulse(item.body, 1 / 60)
        if (!holding) wash.impulse(rigid, 1 / 60)
      }
      rigHome(1 / 60)
      recovery.step()
      world.step()
      acc -= 1 / 60
    }
    if (holding) {
      crate.position.copy(carried).applyQuaternion(root.quaternion).add(pos)
      crate.quaternion.copy(root.quaternion)
    } else {
      crate.position.copy(rigid.translation())
      crate.quaternion.copy(rigid.rotation())
      cargo.x = crate.position.x
      cargo.z = crate.position.z
    }
    for (let d of debris) {
      const { object, body } = d
      object.position.copy(body.translation())
      object.quaternion.copy(body.rotation())
      let vy = body.linvel().y
      if (d.vy < -1.12 && vy > d.vy + 0.95)
        fx.impact(Math.min(1.45, -d.vy * 0.31), T.MathUtils.clamp((object.position.x - pos.x) / 2, -0.8, 0.8))
      d.vy = vy
    }
    shadow.position.set(crate.position.x, 0.014, crate.position.z)
    shadow.material.opacity = Math.max(0.2, 1.1 - crate.position.y)
    bot.crate = holding ? { center: carried, half: 0.225, top: 0.225 } : null
    const hands = work.before(
      dt,
      view === 2 &&
        unlocked() &&
        !holding &&
        !mode &&
        !tether.active &&
        !bot.missing.size &&
        !bot.fall &&
        !fleet.watching &&
        !tour.watching &&
        pos.y < 0.01,
      objective(),
    )
    if (hands && !bot.fall) {
      bend = work.bend
      if (work.load) bot.crate = { center: work.hand, half: 0.16, top: 0.16 }
      target = hands
      grip = 1
    }
    if (tether.held) {
      target = (i) => V(0.37 * i, 1, 0.54)
      grip = 1
    }
    const fitted = fleet.frontier.exchange.fitted
    bot.mass =
      64 +
      armor.filter((id) => id != null).length * 0.8 +
      2 * fitted.arms +
      2.5 * fitted.battery +
      1.5 * fitted.drive
    bot.lineForce = tether.held ? tether.state().load : 0
    const carryArm = recovery.reach()
    if (carryArm && !bot.fall) {
      bend = carryArm.bend
      target = carryArm.target
      grip = 1
    }
    const down = !!bot.fall
    pose(bot, t, phase, walk, bend, target, grip, dt)
    recovery.update()
    if (bot.missing.size && holding) {
      holding = cargo.disabled = manualLoad = false
      rigid.setBodyType(R.RigidBodyType.Dynamic, true)
      rigid.setLinvel(velocity, true)
      end('Load released  /  Repair arm with 6')
    }
    if ((!down && bot.fall) || (bot.missing.size && (work.screw || work.load))) {
      work.close()
      if (work.screw) work.dropScrew()
      if (work.load) setDown()
      fx.impact(2)
    }
    if (down && !bot.fall) {
      const offset = bot.body.position.clone().applyQuaternion(root.quaternion)
      const next = pos.clone().add(V(offset.x, 0, offset.z))
      if (nav.allowed(next.x, next.z, 0.664) && fleet.canMove(next, false)) pos.copy(next)
    }
    if (bot.contact) fx.foot(bot.contact, holding)
    if (look) {
      const d = look
        .clone()
        .sub(bot.head.position.clone().applyEuler(bot.body.rotation).add(bot.body.position))
      bot.head.rotation.y = T.MathUtils.clamp(Math.atan2(d.x, d.z), -0.73, 0.73)
      bot.head.rotation.x = T.MathUtils.clamp(
        Math.atan2(-d.y, Math.hypot(d.x, d.z)) - bot.body.rotation.x,
        -0.4,
        0.62,
      )
    } else if (view && !bot.fall)
      bot.head.rotation.set(
        T.MathUtils.clamp(pitch - bot.body.rotation.x, -0.74, 0.72),
        T.MathUtils.clamp(angle(az - root.rotation.y) - bot.body.rotation.y, -1.16, 1.16),
        0,
      )
    trackYaw = T.MathUtils.damp(trackYaw, bot.head.rotation.y, 11, dt)
    trackPitch = T.MathUtils.damp(trackPitch, bot.head.rotation.x, 11, dt)
    if (!bot.fall) {
      bot.head.rotation.y = trackYaw
      bot.head.rotation.x = trackPitch
    }
    field.update(t, wash.weather)
    incident.tick(t, pos, online, fx, say, !mode && !work.dragging && !bot.fall && !regions.active, power)
    fx.update({
      walk,
      held: holding,
      grip,
      mode: stage,
      u,
      out: pos.z < -8,
      rain: (wash.weather ? wash.weather.rain > 1 : t % 85 > 52) && pos.z < -8,
      cut: work.dragging || welder.arc,
      spin: turnRate,
      dt,
    })
    batteryLights(bot, energy)
    $('#percent').textContent =
      Math.ceil(energy) + '%' + (power.scale < 1 ? ' / ' + fleet.frontier.exchange.battery + ' Wh' : '')
    $('#battery')
      .querySelectorAll('i')
      .forEach(
        (el, i) =>
          (el.style.background =
            i < Math.round(energy / 10)
              ? energy < 20
                ? '#ff633b'
                : stage === 'power'
                  ? '#65efe6'
                  : '#ffbc49'
              : '#ffffff41'),
      )
    const s = objective()
    $('#job').textContent = view === 2 ? 'External' : 'Eyes'
    $('#load').textContent = holding || work.load || work.screw ? 'Set down' : 'Lift'
    $('#exit').textContent = pos.z < -8 ? 'Hangar' : 'Outside'
    $('.place').textContent =
      pos.z > 7
        ? '07   /   ASSEMBLY HALL'
        : pos.z > -8
          ? '04   /   SERVICE BAY'
          : pos.z > -20
            ? '05   /   RAIL YARD'
            : '06   /   RELAY FIELD'
    $('#count').textContent = sites.reduce((sum, o) => sum + o.level, 0) + ' / 46'
    if (s) {
      const f = camera.getWorldDirection(V())
      const dx = s.point.x - pos.x,
        dz = s.point.z - pos.z
      $('#bearing').style.transform = 'rotate(' + angle(Math.atan2(f.x, f.z) - Math.atan2(dx, dz)) + 'rad)'
      $('#track').textContent = s.name + '   ·   ' + Math.ceil(Math.hypot(dx, dz)) + ' m'
    } else $('#track').textContent = 'All sites online'
    frame(dt)
    if (!bot.fall) work.after(dt)
    updateGuide(s)
    bot.head.visible = view !== 2 || fleet.watching
    fleet.observe(actual)
    fleet.tourFrame(actual, dt)
    welder.update(
      dt,
      unlocked() &&
        !view &&
        !bot.fall &&
        !fleet.watching &&
        !tour.watching &&
        !holding &&
        !mode &&
        !work.load &&
        (!work.pending || bot.missing.size > 0) &&
        !tether.active,
      energy,
    )
    regions.update(dt)
  }

  const bodyState = (b) => ({ p: b.translation(), q: b.rotation(), linear: b.linvel(), angular: b.angvel() })
  function put(b, v) {
    b.setTranslation(v.p, true)
    b.setRotation(v.q, true)
    b.setLinvel(v.linear, true)
    b.setAngvel(v.angular, true)
  }
  update.save = () => ({
    version: 1,
    motion: bot.motion,
    pos: pos.toArray(),
    rot: root.rotation.y,
    energy,
    deliveryPay,
    armor: [...armor],
    metal: bot.metal,
    severed: recovery.save(),
    fasteners: work.save(),
    handPart: work.load
      ? [work.load.source.id, work.load.index]
      : work.pending && [work.pending.source.id, work.pending.index],
    placedPart: placed && [
      placed.source.id,
      placed.object.position.toArray(),
      placed.object.quaternion.toArray(),
    ],
    boost,
    holding,
    pad,
    cargoYaw,
    plates,
    mode,
    stage,
    time,
    phase,
    manualLoad,
    yaw,
    route: route.map((v) => v.toArray()),
    stock: [...stock.keys()],
    fieldRope: tether.save(),
    crate: bodyState(rigid),
    solids: solids.filter((o) => !o.build),
    logs: incident.logs.map((l) => l.taken),
    levels: sites.map((s) => s.level),
    parts: sites.slice(0, 7).map((s) =>
      s.parts.map((o) => {
        const d = debris.find((d) => d.object === o)
        return d ? bodyState(d.body) : !!o.userData.removed
      }),
    ),
    drums: debris.slice(0, 12).map((d) => bodyState(d.body)),
    fleet: fleet.save(),
    journey: rail.save(),
    visit: regions.save(),
    ropeKit: regions.ropeKit(),
  })
  update.restore = (data) => {
    const change = V(...data.pos).sub(pos)
    controls.target.add(change)
    camera.position.add(change)
    pos.fromArray(data.pos)
    bot.motion = data.motion ?? null
    root.rotation.y = data.rot
    cam = 1
    player.setTranslation(V(pos.x, 1, pos.z), true)
    energy = data.energy
    deliveryPay = data.deliveryPay ?? data.rhythm?.deliveryPay ?? 0
    boost = data.boost
    holding = cargo.disabled = data.holding
    pad = data.pad
    cargoYaw = data.cargoYaw
    plates = data.plates
    mode = data.mode
    stage = data.stage
    time = data.time
    phase = data.phase
    manualLoad = data.manualLoad
    yaw = data.yaw
    route = data.route.map((v) => V(...v))
    if (mode === 'work') {
      mode = stage = ''
      route = []
      time = 0
    }
    if (holding) rigid.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    put(rigid, data.crate)
    tether.restore(data.fieldRope)
    cargo.x = data.crate.p.x
    cargo.z = data.crate.p.z
    data.drums.forEach((v, j) => put(debris[j].body, v))
    incident.logs.forEach((l, j) => {
      l.taken = data.logs[j]
      l.o.visible = !l.taken
    })
    for (const [j, s] of sites.entries()) {
      s.level = data.levels[j]
      if (s.parts) {
        // An older save can have released a part before its timed cycle ended.
        s.level = data.parts[j].filter(Boolean).length
        s.parts.forEach((o, k) => {
          const saved = data.parts[j][k]
          if (!saved) return
          o.userData.removed = true
          if (data.handPart?.[0] === s.id && data.handPart[1] === k) {
            work.carry(s, k)
            if (k === 3 && s.id) stock.set(s.id, s)
          } else if (k === 3 && data.placedPart?.[0] === s.id) {
            scene.add(o)
            o.position.fromArray(data.placedPart[1])
            o.quaternion.fromArray(data.placedPart[2])
            placed = { object: o, index: k, source: s, name: s.part }
            if (s.id) stock.set(s.id, s)
          } else if (k < 3 && data.armor?.[k] === s.id) {
            armor[k] = s.id
            work.mount(o, k)
          } else if (k < 3) {
            drop(o, 1)
            put(debris.at(-1).body, saved)
          } else if (!s.id) {
            bot.body.add(o)
            o.position.set(0, 0.162, 0.302)
            o.rotation.set(0, 0, 0)
          } else {
            scene.add(o)
            o.visible = false
            if (data.stock.includes(s.id)) stock.set(s.id, s)
          }
        })
      } else {
        if (s.level > 0) s.cover.position.z = s.point.z - 0.49
        if (s.level > 0 && s.level < 3) s.cover.position.y = 1.75
        if (s.level > 1) {
          const core = sites[s.id].parts[3]
          scene.add(core)
          core.visible = true
          core.position.copy(s.point).add(V(0, 1.06, -0.67))
          core.rotation.set(0, 0, 0)
        }
        if (s.level === 3) {
          s.status.material = cyan
          s.lamp.material.color.set(0x33e8ff)
        }
      }
    }
    bot.metal = data.metal || {}
    recovery.restore(data.severed)
    work.restore(data.fasteners)
    nextStored()
    fleet.restore(data.fleet)
    rail.restore(data.journey)
    regions.loadRope(data.ropeKit)
    if (!rail.active) regions.restore(data.visit)
  }
  update.tour = showSite
  update.compareFrom = tour.compareFrom
  update.atlas = regions
  update.prepare = fleet.prepare
  update.focus = () =>
    rail.active
      ? rail.focus()
      : tour.watching
        ? actual.getWorldDirection(V()).multiplyScalar(5).add(actual.position)
        : pos
  update.state = () => ({
    structure: welder.state(),
    journey: rail.save(),
    fleet: fleet.snapshot(),
    atlas: regions.state(),
    wash: wash.stats,
    pos: pos.toArray(),
    heading: root.rotation.y,
    balance: {
      fall: !!bot.fall,
      phase: bot.fall?.s.control?.phase,
      tilt: bot.step?.physics?.tilt.length(),
      reaction: bot.step?.physics?.reaction,
    },
    stage,
    mode,
    holding,
    plates,
    energy,
    service: {
      active: work.active,
      ...work.status(),
      armor: [...armor],
      carrying: work.load?.name,
      placed: placed?.name,
      credits: fleet.frontier.exchange.fieldPay,
    },
    sites: sites.map((s) => s.level),
    view,
    valid: nav.allowed(pos.x, pos.z),
    gripError: holding
      ? Math.max(
          ...bot.limbs.map((l) =>
            l.hand.position.distanceTo(
              crate.position
                .clone()
                .sub(pos)
                .applyQuaternion(root.quaternion.clone().invert())
                .add(V(l.i * 0.372, 0.063, -0.127)),
            ),
          ),
        )
      : 0,
    fieldRope: tether.state(),
    crate: crate.position.toArray(),
    arms: bot.limbs.map((l) => [
      l.arm.position.distanceTo(l.fore.position),
      l.fore.position.distanceTo(l.hand.position),
    ]),
  })
  return update
}
