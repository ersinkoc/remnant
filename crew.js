import { cleanReplica } from './structure.js'
import { attachMobility } from './mobility.js'
import { dailyHaul } from './world-line.js'
import { hull } from './anatomy.js'
import { yardLab } from './industry.js'
import { career, profileText, completeJob, intention } from './careers.js'
import { Frontier } from './frontier.js'
import {
  projects,
  racks,
  stageAt,
  completed,
  newSite,
  footprint,
  syncFootprint,
  totalSteps,
  districtView,
  birthPoint,
} from './settlement.js'
import * as T from 'three'
import {
  V,
  group,
  add,
  box,
  cyl,
  steel,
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
} from './parts.js'
import { pose, outfit } from './robot.js'
import { navigation } from './navigation.js'

const Y = V(0, 1, 0),
  wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x))
const ease = (x) => T.MathUtils.smoothstep(x, 0, 1)
const front = (yaw, length) => V(0, 0, length).applyAxisAngle(Y, yaw)
const facing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
const colors = [0xf09547, 0x68afb7, 0xbec589, 0xe8c368, 0xad98d9, 0x68ddbf, 0xe76455, 0xd4e6ed]
export const tasks = {
  explore: 'Launching expedition',
  dispatch: 'Deploying survey rover',
  fetch: 'Seeking material',
  load: 'Loading scrap',
  supply: 'Delivering parts',
  weld: 'Fabricating',
  reserve: 'Solar recharge',
  haul: 'Collecting arm',
  take: 'Retrieving arm',
  refit: 'Rebuilding salvage',
  patrol: 'On patrol',
  power: 'Seeking power',
  charge: 'Induction charging',
  fault: 'Actuator fault',
  rescue: 'Answering distress call',
  replace: 'Replacing arm',
  pause: 'Scanning',
  yield: 'Giving way',
}
const routes = [
  [1, 3.8],
  [-1.28, -4.95],
  [1.27, -6.11],
  [0, -9.6],
  [-6, -14.5],
  [1, -15],
  [8, -13.75],
  [6.71, -18.68],
  [-8, -19.5],
  [-8.75, -23.55],
  [2, -25],
  [9, -26.1],
  [-1.25, -11.33],
  [1.6, -0.21],
]

// Share the player's geometry and textures, but keep independent joint transforms and decals.
function makeWorker(scene, source, id, index, x, z) {
  const root = source.root.clone()
  const map = new Map()
  function pair(src, o) {
    map.set(src, o)
    src.children.forEach((v, j) => pair(v, o.children[j]))
  }
  pair(source.root, root)
  cleanReplica(source, map)
  root.position.set(x, 0, z)
  root.rotation.y = index === 0 ? 0 : pi
  scene.add(root)
  const body = map.get(source.body),
    head = map.get(source.head)
  const limbs = source.limbs.map((l) =>
    Object.fromEntries(
      Object.entries(l).map(([k, v]) => [
        k,
        k === 'i' ? v : k === 'fingers' ? v.map((o) => map.get(o)) : map.get(v),
      ]),
    ),
  )
  const serial = root.getObjectByName('serial')
  label(serial.parent, id, 0, 0.015, 0.048, 0.339, 0.146)
  serial.removeFromParent()
  const paint = white.clone()
  paint.color.setHex(colors[index]).multiplyScalar(1.38)
  const shell = source.limbs[0].fore.children.find((v) => v.material?.map && v.material.bumpMap)?.material
  root.traverse((o) => {
    if (o.isMesh && o.material === shell) o.material = paint
  })
  const tag = group(body, 0, 0.672, -0.441)
  box(tag, paint, 0, 0, 0, 0.262, 0.139, 0.032, 0.011)
  label(tag, id, 0, 0, -0.018, 0.33, 0.13).rotation.y = pi
  const lamp = box(body, cyan, 0, 0.761, -0.266, 0.201, 0.026, 0.097)
  const aura = glow(body, 0, 0.792, -0.271, 0.42, colors[index], 0.44)
  const torch = glow(root, 0, 1, 0.6, 0.51, 0x54faff, 0.88)
  const arc = box(root, steel, 0, 0, 0, 0.023, 0.023, 1)
  torch.visible = arc.visible = false
  const arm = limbs[1]
  const installed = group(arm.fore)
  for (const o of arm.fore.children.slice()) if (o !== installed) installed.add(o)
  return { root, body, head, limbs, installed, paint, arm, lamp, aura, arc, torch }
}

function powerPad(scene, x, z) {
  const platform = group(scene, x, 0.015, z)
  cyl(platform, iron, 0, 0, 0, 0.802, 0.023, 'y', 40)
  for (let r of [0.69, 0.76]) {
    const mesh = new T.Mesh(new T.TorusGeometry(r, 0.011, 5, 44), yellow)
    mesh.rotation.x = pi / 2
    add(platform, mesh, 0, 0.016, 0)
  }
  for (let j = 0; j < 12; j++) {
    const mark = group(platform)
    mark.rotation.y = (pi * j) / 6
    box(mark, steel, 0, 0.017, 0.599, 0.064, 0.012, 0.102)
  }
  batch(platform)
  const ring = add(platform, new T.Mesh(new T.TorusGeometry(0.541, 0.019, 7, 48), black), 0, 0.028, 0)
  ring.rotation.x = pi / 2
  const light = glow(platform, 0, 0.149, 0, 1.9, 0x2df6ec, 0.6)
  light.visible = false
  return { point: V(x, 0, z), ring, light }
}

export function crew(scene, source, solids, R, world, fx) {
  const offline = !world
  const stations = [
    [-1.42, -5.64],
    [7.38, -15.36],
    [-8.68, -22.82],
    [2.5, -25.9],
  ].map(([x, z]) => powerPad(scene, x, z))
  const units = [],
    salvage = [],
    history = [],
    falling = []
  const stats = { collected: 0, recycled: 0, removed: 0, repaired: 0, charged: 0, walked: 0 }
  let now = 0,
    tickAt = 0,
    watch = -1,
    active = null,
    lastStepSound = 0,
    seed = 7459
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const player = source.root.position
  footprint(solids)
  const nav = navigation(solids)
  function record(u, detail) {
    history.unshift({ t: Math.floor(now), text: u.id + '  /  ' + detail })
    history.length = Math.min(120, history.length)
  }
  for (const [index, [x, z, power, health]] of [
    [1.14, -5.94, 68, 0],
    [2.29, 0.89, 82, 73],
    [-0.83, -9.37, 21, 58],
    [-7.6, -14.43, 71, 34],
    [7.61, -22.9, 94, 92],
    [0, 11.65, 79, 100],
    [0, 11.65, 79, 100],
    [0, 11.65, 79, 100],
  ].entries()) {
    const id = String(index + 21),
      bot = offline ? bareWorker(scene, x, z) : makeWorker(scene, source, id, index, x, z)
    const collider = world?.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.984, z),
    )
    const shell = world?.createCollider(R.ColliderDesc.capsule(0.63, 0.35), collider)
    const u = {
      index,
      id,
      bot,
      collider,
      shell,
      p: bot.root.position,
      power,
      health,
      task: 'pause',
      path: [],
      age: 0,
      phase: 0,
      walk: 0,
      stuck: 0,
      wait: 0,
      waitFor: 0,
      dist: 0,
      rack: -1,
      pack: false,
      aim: 0,
      profile: career(id, 0),
      delivery: null,
      counts: {
        deliveries: 0,
        built: 0,
        welded: 0,
        bundles: 0,
        collected: 0,
        recycled: 0,
        charged: 0,
        removed: 0,
        repaired: 0,
        received: 0,
        failed: 0,
      },
      cargo: null,
      job: null,
      elapsed: 0,
      deadline: 0,
    }
    units.push(u)
  }

  const pool = units.splice(5)
  const workers = [...units, ...pool]
  for (const u of pool) {
    u.bot.root.visible = false
    u.collider?.setEnabled(false)
    if (!offline) pose(u.bot, 0)
  }
  const construction = offline ? null : districtView(scene, workers)
  if (!offline)
    for (const u of workers) {
      const base = construction.loads[u.index]
      u.trays = [1, 2].map((n) => {
        const o = base.clone()
        o.position.set(0, n * 0.236, 0)
        base.add(o)
        return o
      })
    }
  function paid(u, detail) {
    const before = u.profile
    const distance = Math.max(0, u.dist - (u.lastTrip ?? 0))
    const work = {
      service: detail.includes('actuator') ? 1 : detail.includes('construction') ? 0.45 : 0,
      load: u.delivery ? u.delivery.qty + 1 : detail.includes('actuator') ? 5 : 2,
      draw: Math.max(0, 100 - u.power) + (u.counts.charged > (u.lastCharge ?? 0) ? 45 : 0),
      distance,
    }
    u.lastTrip = u.dist
    u.lastCharge = u.counts.charged
    const c = frontier.cities[0]
    const p = (u.profile = completeJob(before, work, c?.lab ?? yardLab, c?.lab ? frontier.age : now))
    u.counts.deliveries = p.jobs
    u.counts.earned = p.earned
    u.counts.spent = p.spent
    record(u, detail + ' · +' + (p.earned - before.earned) + ' cr')
    if (p.spent !== before.spent) {
      if (p.layout) record(u, 'Fabricating ' + p.layout.code + ' · ' + p.layout.reason)
      record(u, 'Fitted ' + p.last + ' · ' + p.lastReason + ' · −' + (p.spent - before.spent) + ' cr')
      if (u.cargo?.parent === u.bot.body) carry(u, u.cargo)
    }
  }
  let site = newSite()
  const frontier = new Frontier()
  const solids3d = new Map()
  if (!offline)
    for (const o of solids.filter((o) => o.build)) {
      const c = world.createCollider(
        R.ColliderDesc.cuboid(o.w, o.h / 2, o.d).setTranslation(o.x, o.y + o.h / 2, o.z),
      )
      solids3d.set(o, c)
    }
  function geometry() {
    syncFootprint(solids, site.done, site.stock)
    for (const [o, c] of solids3d) c.setEnabled(!o.disabled)
  }
  geometry()
  function launch(arm = null) {
    const u = pool.shift()
    units.push(u)
    u.bot.root.visible = true
    u.collider?.setEnabled(true)
    u.p.copy(birthPoint)
    u.bot.root.rotation.y = pi
    u.bot.installed.removeFromParent()
    if (arm) {
      u.bot.installed = arm
      u.bot.arm.fore.add(arm)
      arm.position.setScalar(0)
      arm.quaternion.identity()
      u.deadline = 2
      record(u, 'Commissioned in Assembly Hall')
    }
    u.collider?.setTranslation(V(u.p.x, 0.984, u.p.z), true)
  }
  const hauling = (u) => ['fetch', 'load'].includes(u.task)
  const installing = (u) => ['supply', 'weld'].includes(u.task)
  function assignBuild(u) {
    const { p, step } = stageAt(site.done)
    if (u.power < 35 || now < 4) return false
    const survey = !frontier.launched && (site.done >= 1 || now > 60)
    if (survey && u.pack && !units.some((v) => v.task === 'explore' || v.task === 'dispatch')) {
      for (const post of [V(1.05, 0, -26.4), V(-1.36, 0, -26.3), V(4.2, 0, -26.1)]) {
        if (available(post, u) && send(u, 'explore', post)) {
          u.aim = pi
          record(u, 'Taking a survey kit to the northern pass')
          return true
        }
      }
    }
    if (!p && !survey) return false
    const arm = p?.unit && step === p.stages.length - 1
    if (p && !units.some(installing) && (arm ? u.cargo && !u.pack : u.pack)) {
      for (const [x, z] of p.work) {
        const point = V(x, 0, z)
        if (available(point, u, 1.21) && send(u, 'supply', point)) {
          u.aim = facing(point, V(p.x, 0, p.z))
          return true
        }
      }
    }
    if (
      u.pack ||
      units.filter((v) => v.pack || hauling(v)).length >= 2 ||
      site.installed + units.filter((v) => v.pack || hauling(v)).length >=
        totalSteps - projects.filter((project) => project.unit).length + (survey ? 1 : 0)
    )
      return false
    // Keep a serviced actuator in circulation for the next distress call.
    if (arm && u.cargo) return false
    const choices = racks
      .map(([x, z], i) => ({ point: V(x, 0, z), i }))
      .filter(({ i }) => site.stock[i] > 0 && !units.some((v) => hauling(v) && v.rack === i))
    choices.sort((a, b) => a.point.distanceToSquared(u.p) - b.point.distanceToSquared(u.p))
    for (const { point, i } of choices) {
      const theta = facing(u.p, point)
      for (const d of [0, pi / 2, -pi / 2, pi]) {
        const dest = point.clone().sub(front(theta + d, 1.058))
        if (available(dest, u, 1.27) && nav.allowed(dest.x, dest.z, 0.655) && send(u, 'fetch', dest)) {
          u.aim = theta + d
          u.rack = i
          return true
        }
      }
    }
    return false
  }
  function finishBuild(u) {
    const { p, step } = stageAt(site.done)
    const arm = p.unit && step === p.stages.length - 1
    if (arm) {
      if (
        !u.cargo ||
        !available(birthPoint, u, 1.15) ||
        units.some((b) => b.p.distanceTo(birthPoint) < 1.17)
      ) {
        if (u.cargo) carry(u, u.cargo)
        return idle(u)
      }
      launch(u.cargo)
      u.cargo = null
      u.counts.built++
    } else {
      if (!u.pack) return idle(u)
      for (const wall of solids) {
        if (wall.rack !== undefined || wall.build !== site.done + 1 || wall.y > 2.42) continue
        const occupied = (q) =>
          Math.hypot(
            Math.max(0, Math.abs(wall.x - q.x) - wall.w),
            Math.max(0, Math.abs(wall.z - q.z) - wall.d),
          ) < 0.665
        if (occupied(player) || units.some((v) => occupied(v.p))) return idle(u)
      }
      u.pack = false
      site.installed++
    }
    site.done++
    u.counts.welded++
    paid(u, 'Delivered construction parts')
    record(u, p.name + ' · ' + p.stages[step] + ' installed')
    if (step === p.stages.length - 1) {
      site.milestones.push({ id: u.id, name: p.name, t: Math.floor(now), unit: p.unit })
      record(u, p.name + (p.unit ? ' commissioned' : ' completed'))
    }
    geometry()
    signal(u, 0.85)
    idle(u)
  }
  function looseArm(assembly, point, broken) {
    const part = {
      mesh: assembly,
      broken,
      point: point.clone(),
      shadow: shade(scene, point.x, point.z, 0.82, 0.59),
    }
    scene.add(assembly)
    assembly.position.copy(point)
    assembly.position.y = 0.118
    assembly.rotation.set(pi / 2, 0, 0)
    part.beacon = glow(scene, point.x, 0.175, point.z - 0.17, 0.39, broken ? 0xff5322 : 0x55fcdf, 0.54)
    salvage.push(part)
    return part
  }
  for (const [j, [x, z]] of [
    [1.42, -0.697],
    [-6.3, -13.2],
    [7.85, -23.92],
    [-3.52, -23.25],
    [1.18, -16.1],
  ].entries()) {
    const a = units[(j + 3) % units.length].bot.installed.clone()
    looseArm(a, V(x, 0, z), false)
  }
  const assemblies = [...units.map((u) => u.bot.installed), ...salvage.map((part) => part.mesh)]
  function state(u, key) {
    u.task = key
    u.age = 0
    u.stuck = 0
    u.wait = 0
    u.path = []
  }
  function release(u) {
    if (u.job?.owner === u) u.job.owner = null
    u.job = null
    u.dest = null
  }
  function idle(u) {
    release(u)
    state(u, 'pause')
    u.deadline = 0.34 + rand() * 0.78
  }
  function available(point, u, margin = 1.28) {
    return player.distanceTo(point) > margin && units.every((v) => v === u || v.p.distanceTo(point) > margin)
  }
  function plan(u, dest, avoid = false) {
    if (!nav.allowed(dest.x, dest.z, 0.648)) return []
    // A worker can stop within the steering margin on a turn. In that
    // case plan the escape with the same hard clearance used for movement.
    const clearance = nav.allowed(u.p.x, u.p.z, 0.648) ? 0.648 : 0.636
    if (!avoid) return nav.path(u.p, dest, clearance, 1500)
    const extra = []
    for (const p of [player, ...units.filter((v) => v !== u).map((v) => v.p)]) {
      if (p.distanceTo(dest) < 1.17 || p.distanceTo(u.p) < 1.14) continue
      extra.push({ x: p.x, z: p.z, w: 0, d: 0, radius: 1.215, h: 2.16, y: 0 })
    }
    return navigation([...solids, ...extra]).path(u.p, dest, clearance, 850)
  }
  function send(u, key, dest, job = null) {
    const path = plan(u, dest)
    if (!path.length) return false
    release(u)
    state(u, key)
    u.dest = dest
    u.path = path
    u.job = job
    if (job) job.owner = u
    return true
  }
  function turn(u, yaw, dt) {
    const r = u.bot.root.rotation,
      d = wrap(yaw - r.y)
    r.y += T.MathUtils.clamp(d, -dt * 3.48, dt * 3.48)
    if (Math.abs(d) < 0.055) {
      r.y = yaw
      return true
    }
    return false
  }
  function pickup(u) {
    const choices = salvage
      .filter((o) => !o.owner)
      .sort((a, b) => a.point.distanceToSquared(u.p) - b.point.distanceToSquared(u.p))
    for (const part of choices) {
      const dir = facing(u.p, part.point)
      for (const shift of [0, pi / 2, -pi / 2, pi]) {
        const spot = part.point.clone().sub(front(dir + shift, 0.678))
        if (!available(spot, u, 1.24)) continue
        if (send(u, 'haul', spot, part)) return true
      }
    }
    return false
  }
  function patrol(u) {
    // A dispatch survives yielding and visits to a charger. No payment
    // until the original endpoint is reached.
    if (u.delivery && !u.pack) {
      const p = V(...u.delivery.to)
      if (!nav.allowed(p.x, p.z, 0.648)) u.delivery = null
      else if (send(u, 'patrol', p)) return
      else if ((u.delivery.retries = (u.delivery.retries || 0) + 1) < 4) return idle(u)
      else {
        record(u, 'Delivery released · depot unreachable')
        u.delivery = null
      }
    }
    const patrolRoutes = site.done >= 9 ? [...routes, [2.32, 12.33], [-2.15, 10.06]] : routes
    let points = patrolRoutes
      .map(([x, z]) => V(x, 0, z))
      .filter((p) => p.distanceTo(u.p) > 3 && available(p, u))
    if (u.p.z < -8 && units.filter((b) => b.p.z > -7 || b.dest?.z > -6).length < 1)
      points = points.filter((p) => p.z > -7)
    while (points.length) {
      const next = points.splice(Math.floor(rand() * points.length), 1)[0]
      if (send(u, 'patrol', next)) {
        if (!u.pack && u.power > 39 && !u.delivery) {
          const to = next.z < -8 ? 'Rail yard' : next.z > 7 ? 'Assembly hall' : 'Service bay'
          u.delivery = { to: next.toArray(), name: to, qty: (u.operating ?? u.profile).capacity }
          record(
            u,
            'Accepted ' + to + ' run · ' + u.delivery.qty + (u.delivery.qty === 1 ? ' part' : ' parts'),
          )
        }
        return
      }
    }
    idle(u)
  }
  function decide(u) {
    if (u.power < 39) {
      const pads = stations
        .filter((o) => !o.owner && available(o.point, u))
        .sort((a, b) => a.point.distanceToSquared(u.p) - b.point.distanceToSquared(u.p))
      for (const pad of pads) if (send(u, 'power', pad.point, pad)) return
      if (u.power < 22) {
        idle(u)
        return
      }
    }
    if (
      !active &&
      !u.pack &&
      u.health <= 0 &&
      u.power > 40 &&
      (now < 1 || u.p.z < -11) &&
      available(u.p, u, 1.6)
    ) {
      // Reserve a clear stance for the technician before taking this unit offline.
      for (let j = 0; j < 8; j++) {
        const yaw = (j * pi) / 4,
          spot = u.p.clone().add(front(yaw, 1.31))
        if (!nav.allowed(spot.x, spot.z, 0.72) || !available(spot, u, 1.23)) continue
        active = { unit: u, yaw, point: spot }
        release(u)
        state(u, 'fault')
        u.counts.failed++
        record(u, 'Right arm offline · assistance requested')
        return
      }
    }
    if (active && !active.owner && u !== active.unit && u.cargo && !u.pack && u.power > 39) {
      if (send(u, 'rescue', active.point, active)) {
        record(u, 'Responding to unit ' + active.unit.id)
        return
      }
    }
    if (!u.cargo && !u.pack && active && !active.owner && pickup(u)) return
    if (u.delivery) return patrol(u)
    if (assignBuild(u)) return
    if (!u.cargo && !u.pack && pickup(u)) return
    patrol(u)
  }
  function arrive(u, dt) {
    if (u.task === 'patrol' && u.delivery && u.p.distanceTo(V(...u.delivery.to)) < 0.04) {
      paid(u, u.delivery.name + ' received ' + u.delivery.qty + (u.delivery.qty === 1 ? ' part' : ' parts'))
      u.delivery = null
    }
    let target = null,
      after = 'pause'
    if (u.task === 'explore') {
      target = u.aim
      after = 'dispatch'
    }
    if (u.task === 'fetch') {
      target = u.aim
      after = 'load'
    }
    if (u.task === 'supply') {
      target = u.aim
      after = 'weld'
    }
    if (u.task === 'power') {
      target = 0
      after = 'charge'
    }
    if (u.task === 'haul') {
      target = facing(u.p, u.job.point)
      after = 'take'
    }
    if (u.task === 'rescue') {
      target = active.yaw + pi
      after = 'replace'
    }
    if (target === null) return idle(u)
    if (!turn(u, target, dt)) return
    state(u, after)
    if (after === 'charge') record(u, 'Connected to induction pad')
    if (after === 'replace') record(u, 'Servicing unit ' + active.unit.id)
  }
  function advance(u, dt, loaded) {
    const point = u.path[0]
    if (!point) return arrive(u, dt)
    const diff = point.clone().sub(u.p),
      length = diff.length()
    if (length < 0.012) {
      u.path.shift()
      return
    }
    const yaw = facing(u.p, point)
    turn(u, yaw, dt)
    const stride = Math.min(
      length,
      dt *
        (u.bot.structuralPace ?? 1) *
        u.profile.pace *
        (1 - (u.lineDrag || 0)) *
        (1 - (u.flow?.slow || 0)) *
        (u.cargo ? 1.27 : 1.55) *
        Math.max(0, Math.cos(wrap(yaw - u.bot.root.rotation.y))),
    )
    if (stride < 0.00001) return
    const dest = u.p.clone().addScaledVector(diff, stride / length)
    const tooClose = (p, r) => p.distanceTo(dest) < r && p.distanceTo(dest) < p.distanceTo(u.p)
    if (
      !nav.allowed(dest.x, dest.z, 0.636) ||
      tooClose(player, loaded ? 1.66 : 1.26) ||
      units.some((b) => u !== b && tooClose(b.p, 1.22))
    ) {
      u.stuck += dt
      if (u.stuck > 0.42 + u.index * 0.075) {
        u.wait++
        u.stuck = 0
        const path = plan(u, u.dest, true)
        if (!path.length || u.wait > 2) {
          idle(u)
          for (let j = 0; j < 10; j++) {
            const step = u.p.clone().add(front(rand() * pi * 2, 1.7))
            if (available(step, u) && send(u, 'yield', step)) break
          }
        } else u.path = path
      }
      return
    }
    u.p.copy(dest)
    u.dist += stride
    stats.walked += stride
    u.stuck = 0
    u.phase += stride * 5.2
    u.health = Math.max(0, u.health - stride * (0.81 + u.index * 0.05) * (completed(site.done, 4) ? 0.78 : 1))
  }
  function spark(u, tip, t) {
    const { arc, torch, limbs } = u.bot
    const start = limbs[1].hand.position
    torch.visible = arc.visible = true
    torch.position.copy(tip)
    torch.material.opacity = 0.5 + 0.4 * Math.sin(t * 46)
    arc.position.lerpVectors(start, tip, 0.5)
    arc.scale.z = start.distanceTo(tip)
    arc.quaternion.setFromUnitVectors(V(0, 0, 1), tip.clone().sub(start).normalize())
  }
  function signal(u, weight = 1) {
    if (offline) return
    const dist = u.p.distanceTo(watch >= 0 ? units[watch].p : player)
    if (dist < 8)
      fx.impact(weight / (1 + 0.53 * dist), T.MathUtils.clamp((u.p.x - player.x) * 0.18, -0.9, 0.9))
  }
  function carry(u, object) {
    u.bot.body.add(object)
    object.position.set(u.profile.battery ? 0 : 0.14, 0.564, -0.558 - 0.15 * Math.min(2, u.profile.battery))
    object.rotation.set(0, 0, 0)
    u.cargo = object
  }
  function animate(u, dt) {
    const { bot, task, age: a } = u
    let reach = null,
      bend = 0,
      grip = 0,
      target = null,
      welding = false
    bot.torch.visible = bot.arc.visible = false
    bot.lamp.material = task === 'fault' || u.power < 25 ? amber : cyan
    bot.aura.material.opacity = task === 'fault' ? 0.51 + 0.4 * Math.sin(now * 9) : 0.31
    if (task === 'dispatch') {
      grip = ease(a / 0.8)
      bend = grip * 1.25
      target = V(0, 1.14 - grip * 0.74, 0.64)
      welding = a > 0.94 && a < 2.6
      if (a > 3.1) {
        frontier.start(seed >>> 0, u.id)
        u.pack = false
        paid(u, 'Delivered survey kit')
        u.counts.expeditions = (u.counts.expeditions || 0) + 1
        signal(u)
        record(u, 'Survey rover deployed · exploration started')
        idle(u)
      }
    } else if (task === 'load') {
      const h = 0.184 + Math.floor((site.stock[u.rack] - 1) / 2) * 0.255
      const lift = ease((a - 1) / 1.07)
      grip = ease(a / 0.9)
      bend = (1.68 - h * 0.99) * grip * (1 - lift)
      target = V(0, h, 0.79).lerp(V(0, 1.17, 0.54), lift)
      if (!offline && a > 1) {
        const load = construction.loads[u.index]
        load.visible = true
        load.position.copy(target)
      }
      if (a > 2.12) {
        if (site.stock[u.rack] > 0) {
          site.stock[u.rack]--
          geometry()
          u.pack = true
          u.counts.bundles++
          record(u, 'Collected a fabrication kit')
        }
        idle(u)
      }
    } else if (task === 'weld') {
      grip = ease(a / 0.72)
      bend = 0.52 * grip
      target = V(0.07 * Math.sin(a * 4), 1.01 + 0.17 * Math.sin(a * 2), 0.635)
      welding = a > 0.78 && a < 3.51
      if (!u.pack && u.cargo && !offline) {
        const q = ease((a - 0.34) / 2.34)
        const socket = pool[0].bot.arm.fore
        const destination = socket.getWorldPosition(V()).sub(u.p).applyAxisAngle(Y, -bot.root.rotation.y)
        target = V(0, 1.21, 0.555).lerp(destination, q * 0.52)
        bot.root.add(u.cargo)
        u.cargo.position.lerpVectors(V(0, 1.23, 0.52), destination, q)
        u.cargo.quaternion
          .copy(bot.root.quaternion)
          .invert()
          .multiply(socket.getWorldQuaternion(new T.Quaternion()))
      }
      if (a > 3.9) finishBuild(u)
    } else if (u.pack && task !== 'charge' && task !== 'reserve' && task !== 'fault') {
      grip = 0.99
      target = V(0, 1.145, 0.584)
    } else if (task === 'take') {
      const part = u.job,
        q = ease((a - 1.08) / 1.26)
      grip = ease(a / 0.96) * (1 - ease((a - 2.41) / 0.48))
      bend = 1.65 * grip * (1 - q)
      target = V(0, 0.19, 0.68).lerp(V(0, 1.18, 0.57), q)
      if (a > 1.08) {
        part.mesh.position.copy(target).applyQuaternion(bot.root.quaternion).add(u.p)
        part.mesh.rotation.set(pi / 2, bot.root.rotation.y, 0, 'YXZ')
        part.shadow.visible = part.beacon.visible = false
      }
      if (a >= 2.4) {
        part.shadow.removeFromParent()
        part.beacon.removeFromParent()
        salvage.splice(salvage.indexOf(part), 1)
        carry(u, part.mesh)
        stats.collected++
        u.counts.collected++
        record(u, part.broken ? 'Collected worn actuator' : 'Recovered spare actuator')
        signal(u, 0.68)
        if (part.broken) {
          release(u)
          state(u, 'refit')
        } else idle(u)
      }
    } else if (task === 'refit') {
      target = V(0, 1.24, 0.55)
      grip = ease(a / 0.52) * (1 - ease((a - 2.36) / 0.5))
      if (a > 0.16 && a < (completed(site.done, 7) ? 1.48 : 2.48)) {
        bot.root.add(u.cargo)
        u.cargo.position.copy(target)
        u.cargo.rotation.set(pi / 2, 0, 0)
        welding = true
      } else if (a >= (completed(site.done, 7) ? 1.48 : 2.48)) {
        carry(u, u.cargo)
        stats.recycled++
        u.counts.recycled++
        record(u, 'Reconditioned actuator')
        idle(u)
      }
    } else if (task === 'fault') {
      turn(u, active.yaw, dt)
      bend = 0.73 * ease(a / 1.26)
      grip = ease(a / 0.87)
      reach = (i) => (i > 0 ? V(0.29, 1.13, 0.584) : V(-0.48, 0.698, 0.25))
    } else if (task === 'replace') {
      const victim = active.unit.bot
      const socket = victim.arm.fore.getWorldPosition(V()).sub(u.p).applyAxisAngle(Y, -bot.root.rotation.y)
      const gripPoint = V(-0.29, 1.16, 0.736)
      const retreat = V(-0.24, 1.13, 0.506)
      bend = 0.51 * ease(a / 0.9) * (1 - ease((a - 5.22) / 0.8))
      grip = ease(a / 0.83) * (1 - ease((a - 5.22) / 0.8))
      target = gripPoint.clone().lerp(retreat, ease((a - 1.42) / 0.82) * (1 - ease((a - 3.1) / 1.02)))
      welding = (a > 0.81 && a < 1.53) || (a > 4.25 && a < 5.24)
      if (a >= 1.5 && !active.removed) {
        active.removed = victim.installed
        active.removed.visible = true
        scene.attach(active.removed)
        victim.arm.fore.visible = false
        victim.arm.hand.visible = false
        stats.removed++
        u.counts.removed++
        record(u, 'Removed failed arm from ' + active.unit.id)
        signal(u)
      }
      if (active.removed && !active.dropped) {
        const pull = ease((a - 1.5) / 1.1)
        active.removed.position
          .lerpVectors(socket, V(-0.71, 0.69, 0.43), pull)
          .applyQuaternion(bot.root.quaternion)
          .add(u.p)
        if (pull === 1) {
          const spot = u.p.clone().add(V(-0.93, 0, 0.43).applyQuaternion(bot.root.quaternion))
          falling.push({
            mesh: active.removed,
            from: active.removed.position.clone(),
            q: active.removed.quaternion.clone(),
            spot,
            u,
            t: 0,
          })
          active.dropped = true
        }
      }
      if (a >= 2.84 && u.cargo) {
        const q = ease((a - 2.84) / 1.42)
        if (u.cargo.parent !== scene) {
          scene.attach(u.cargo)
          active.from = u.cargo.position.clone()
          active.rotation = u.cargo.quaternion.clone()
        }
        const route = V(0.65, 1.23, 0.574).applyQuaternion(bot.root.quaternion).add(u.p)
        const end = victim.arm.fore.getWorldPosition(V())
        u.cargo.position
          .copy(active.from)
          .multiplyScalar((1 - q) ** 2)
          .addScaledVector(route, 2 * q * (1 - q))
          .addScaledVector(end, q * q)
        u.cargo.quaternion.slerpQuaternions(
          active.rotation,
          victim.arm.fore.getWorldQuaternion(new T.Quaternion()),
          q,
        )
        if (q === 1) {
          victim.installed = u.cargo
          victim.arm.fore.add(u.cargo)
          u.cargo.position.setScalar(0)
          u.cargo.quaternion.identity()
          victim.arm.fore.visible = true
          victim.arm.hand.visible = true
          u.cargo = null
          signal(u)
        }
      }
      if (a >= 6.08) {
        const client = active.unit
        client.counts.received++
        client.health = 86 + rand() * 14
        record(u, 'Unit ' + client.id + ' returned to service')
        stats.repaired++
        u.counts.repaired++
        paid(u, 'Delivered replacement actuator')
        active = null
        idle(client)
        idle(u)
      }
    } else if (task === 'reserve') {
      bend = 0.29
      bot.aura.material.opacity = 0.35 + 0.26 * Math.cos(now * 3)
      u.power = Math.min(28, u.power + dt * 0.54)
      if (u.power >= 28) {
        record(u, 'Auxiliary charge complete')
        idle(u)
      }
    } else if (task === 'charge') {
      u.job.ring.material = cyan
      u.job.light.visible = true
      u.job.light.material.opacity = 0.58 + 0.24 * Math.cos(6 * now)
      u.power = Math.min(100, u.power + dt * (completed(site.done, 3) ? 13.6 : 8.6))
      if (u.power >= 100) {
        u.job.light.visible = false
        u.job.ring.material = black
        stats.charged++
        u.counts.charged++
        record(u, 'Charge complete')
        idle(u)
      }
    }
    const courier = u.delivery && ['patrol', 'yield', 'pause'].includes(task) && !u.pack
    if (courier) {
      target = V(0, 1.14, 0.595)
      grip = 1
    }
    if (!offline) {
      const extending = task === 'load' || task === 'take' || task === 'replace' || courier
      attachMobility(bot, extending ? u.grapple : null, now)

      outfit(bot, u.id, u.operating ?? u.profile, u.power, frontier.cities[0]?.lab ? frontier.age : now)
      if (bot.installed?.parent === bot.arm.fore) bot.installed.visible = !bot.frame
      if (bot.arm.casing) bot.arm.casing.visible = bot.arm.hand.visible
      for (const module of bot.modules)
        if (module.parent === bot.arm.fore) module.visible = bot.arm.hand.visible
      u.trays.forEach((tray, j) => (tray.visible = !!courier && j + 1 < u.delivery.qty))
      const o = construction.loads[u.index]
      if (task !== 'load' || a <= 1) o.visible = !!(u.pack || courier)
      bot.crate = courier
        ? { center: o.position, half: 0.132, top: 0.132 + 0.236 * Math.min(2, u.delivery.qty - 1) }
        : null
      if (u.pack || courier) o.position.copy(target || V(0, 1.145, 0.584))
    }
    if (target) reach = (i) => target.clone().add(V(i * 0.143, 0.076, -0.125))
    if (offline) return
    const tow = courier && u.delivery.qty > 1 && u.walk > 0.01
    dailyHaul(scene, u, tow, dt, solids)
    if (tow && u.trailer?.live) {
      construction.loads[u.index].visible = false
      grip = 0
      reach = null
      bot.crate = null
    }
    pose(bot, now + u.index, u.phase, u.walk, bend, reach, grip, dt)
    if (u.flow && bot.motor) {
      const yaw = bot.root.rotation.y
      bot.body.rotation.z += T.MathUtils.clamp(
        ((u.flow.fz + (u.flow.windZ || 0)) * Math.sin(yaw) -
          (u.flow.fx + (u.flow.windX || 0)) * Math.cos(yaw)) *
          0.0016,
        -0.095,
        0.095,
      )
    }
    if (grip) bot.head.rotation.x += 0.26 * grip
    if (welding) spark(u, target, now)
    if (bot.contact && now - lastStepSound > 0.16) {
      signal(u, 0.38)
      lastStepSound = now
    }
  }

  // Only rigidly attached pieces are instanced. Forearms, inventory and animated
  // tools can move between owners, so those meshes stay in the scene graph.
  const shared = new Map()
  for (const u of offline ? [] : workers) {
    const b = u.bot
    for (const node of [b.body, b.head, ...b.limbs.flatMap((l) => [l.thigh, l.shin, l.foot, l.arm])]) {
      for (const m of node.children) {
        if (!m.isMesh || m.material.transparent || m === b.lamp) continue
        const key = m.geometry.uuid + m.material.uuid
        if (!shared.has(key)) shared.set(key, [])
        shared.get(key).push([u, m])
      }
    }
  }
  const batches = []
  for (const entries of shared.values()) {
    if (entries.length < 2) continue
    const first = entries[0][1]
    const inst = new T.InstancedMesh(first.geometry, first.material, entries.length)
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    inst.frustumCulled = false
    inst.castShadow = true
    inst.receiveShadow = true
    scene.add(inst)
    for (const [, o] of entries) o.visible = false
    batches.push({ entries, inst })
  }
  function prepare() {
    construction?.refresh(site, now)
    for (const u of units) if (u.bot.root.visible) u.bot.root.updateMatrixWorld(true)
    for (const { entries, inst } of batches) {
      let count = 0
      for (const [u, o] of entries)
        if (u.bot.root.visible && !u.bot.frame) inst.setMatrixAt(count++, o.matrixWorld)
      inst.count = count
      inst.instanceMatrix.needsUpdate = true
    }
  }
  const button = globalThis.document?.querySelector('#crew'),
    message = globalThis.document?.querySelector('#activity'),
    panel = globalThis.document?.querySelector('#fleet')
  const choices = offline
    ? []
    : workers.map((u) => {
        const b = document.createElement('button')
        b.onclick = () => follow(u.index)
        panel.append(b)
        return b
      })
  function follow(id) {
    construction?.exit()
    watch = id
    button.classList.toggle('active', watch >= 0)
    panel.hidden = watch < 0
    document.querySelector('#unwatch').hidden = watch < 0
  }
  const cycle = () => follow(((watch + 2) % (units.length + 1)) - 1)
  if (!offline) {
    button.onclick = cycle
    document.querySelector('#unwatch').onclick = () => follow(-1)
  }
  function refresh() {
    button.querySelector('span').textContent = '● ' + String(units.length).padStart(2, '0')
    choices.forEach((b, j) => (b.hidden = j >= units.length))
    const summary = history[0]?.text || 'Network connected'
    if (message.textContent !== summary) message.textContent = summary
    if (watch < 0) return
    for (const u of units) {
      const b = choices[u.index]
      const task = u.task === 'patrol' && u.delivery ? 'Hauling to ' + u.delivery.name : tasks[u.task]
      const text =
        u.id +
        '  ' +
        task +
        '  ' +
        Math.ceil(u.power) +
        '%  ·  ' +
        u.profile.wallet +
        ' cr' +
        (u.index === watch
          ? '\n' +
            profileText(u.operating ?? u.profile) +
            (u.bot.transport
              ? ' · F-' + u.bot.transport.id + ' grapple'
              : u.treads && u.p.z < -8
                ? ' · F-' + u.treads.id + ' traction'
                : '') +
            (u.operating?.invention ? ' · E-' + u.operating.invention.id : '') +
            '\n' +
            intention(u.profile)
          : '')
      if (b.textContent !== text) b.textContent = text
      b.classList.toggle('active', u.index === watch)
    }
  }

  function makeWay(u, goal, loaded) {
    if (
      !goal ||
      !['power', 'patrol', 'haul', 'rescue', 'charge', 'fetch', 'supply', 'explore'].includes(u.task) ||
      u.p.distanceTo(player) > 3.05
    )
      return
    const radius = loaded ? 1.77 : 1.46
    const segment = new T.Line3(player, goal)
    const nearest = segment.closestPointToPoint(u.p, true, V())
    if (nearest.distanceTo(u.p) > radius) return
    const bearing = facing(player, goal)
    let choices = []
    for (let i = 0; i < 16; i++) {
      const q = u.p.clone().add(front(bearing + (i * pi) / 8, 2.1))
      if (!nav.allowed(q.x, q.z, 0.68) || !available(q, u, 1.37)) continue
      const clearance = q.distanceTo(segment.closestPointToPoint(q, true, V()))
      if (clearance < radius) continue
      choices.push({ q, score: clearance + q.distanceTo(player) * 0.15 })
    }
    choices.sort((a, b) => b.score - a.score)
    for (const { q } of choices) {
      const road = plan(u, q)
      if (road.length !== 1) continue
      if (u.task === 'charge') {
        u.job.light.visible = false
        u.job.ring.material = black
      }
      if (send(u, 'yield', q)) break
    }
  }
  function update(dt, loaded, goal, wash) {
    now += dt
    frontier.advance(dt)
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i]
      f.t += dt
      const progress = Math.min(1, f.t / 0.383)
      f.mesh.position.lerpVectors(f.from, f.spot, progress)
      f.mesh.position.y = Math.max(0.118, f.from.y + 0.39 * f.t - 4.905 * f.t * f.t)
      f.mesh.quaternion.slerpQuaternions(
        f.q,
        new T.Quaternion().setFromAxisAngle(V(1, 0, 0), pi / 2),
        progress,
      )
      if (progress === 1) {
        looseArm(f.mesh, f.spot, true)
        signal(f.u, 0.82)
        falling.splice(i, 1)
      }
    }
    for (const u of units) {
      u.flow =
        wash?.sources.length || (wash?.air && u.p.z < -9)
          ? wash.react(u, u.p, 72 + (u.delivery?.qty ?? 0) * 4)
          : null
      if (!offline) {
        u.bot.flow = u.flow
        u.bot.floorObstacles = solids
        u.bot.mass = 72
        if (u.bot.fall) {
          pose(u.bot, now, 0, 0, 0, null, 0, dt)
          u.walk = 0
          continue
        }
      }
      u.age += dt
      u.elapsed += dt
      const old = u.p.clone()
      // If the approach is blocked, relocate before the technician disconnects the arm.
      if (u.task === 'fault' && u.age > 105 && active.owner?.task !== 'replace') {
        if (active.owner) idle(active.owner)
        active = null
        record(u, 'Service lane blocked · relocating')
        patrol(u)
      }
      if (u.power < 6 && ['patrol', 'power', 'pause', 'haul', 'yield', 'rescue'].includes(u.task)) {
        release(u)
        state(u, 'reserve')
        record(u, 'Emergency solar recharge')
      }
      if (u.power < 26 && ['patrol', 'haul', 'rescue', 'supply', 'fetch', 'explore'].includes(u.task)) idle(u)
      if (u.task === 'pause' && u.age >= u.deadline) decide(u)
      if (
        active &&
        !active.owner &&
        u.cargo &&
        !u.pack &&
        u.power > 39 &&
        u.task === 'patrol' &&
        u.age > 1.2 &&
        now >= u.waitFor
      ) {
        u.waitFor = now + 0.46
        if (available(active.point, u, 1.21) && send(u, 'rescue', active.point, active))
          record(u, 'Responding to unit ' + active.unit.id)
      }
      if (u.dest && u.age > 0.15 && u.waitFor <= now) {
        makeWay(u, goal, loaded)
        u.waitFor = now + 0.34
      }
      if (
        u.dest &&
        ['patrol', 'haul', 'power', 'rescue', 'yield', 'fetch', 'supply', 'explore'].includes(u.task)
      )
        advance(u, dt, loaded)
      if (u.fitSource !== u.profile || u.fitTick !== frontier.evolution.next) {
        u.fitSource = u.profile
        u.fitTick = frontier.evolution.next
        u.operating = frontier.evolution.fit(u.profile, frontier.age)
        const field = frontier.evolution.field
        u.grapple = field.adapt('reach', u.id, u.operating.capacity)
        u.treads = field.adapt('grip', u.id, u.operating.capacity)
      }
      u.lineDrag = 0
      const dist = u.p.distanceTo(old)
      if (u.task !== 'charge' && u.task !== 'reserve') {
        const recovery =
          (u.pack || u.delivery || u.cargo) && u.grapple ? Math.min(0.16, 0.045 * u.grapple.reach) : 0
        const traction = u.treads && u.p.z < -8 ? Math.min(0.12, 0.06 * u.treads.grip) : 0
        const draw =
          (1 - recovery - traction) *
          ((u.task === 'fault' ? 0.02 : 0.176) * dt + dist * (completed(site.done, 9) ? 0.38 : 0.54))
        u.power = Math.max(
          0,
          u.power -
            ((draw * 100 * (u.profile.layout?.efficiency ?? 1) * (u.operating.energyFactor ?? 1)) /
              u.operating.wh) *
              (u.power < 13 ? 0.48 : 1),
        )
      }
      u.walk = T.MathUtils.damp(u.walk, Math.min(1, dist / (dt * 1.38)), 12, dt)
      u.collider?.setNextKinematicTranslation(V(u.p.x, hull(u.bot, u.shell, 0.984), u.p.z))
      const distance = u.p.distanceTo(watch >= 0 ? units[watch].p : player)
      u.bot.root.visible = distance < 24 || !!construction?.watching
      if (u.elapsed >= 1 / (distance < 9 || u.task === 'replace' || u.task === 'fault' ? 30 : 12) - 0.00001) {
        animate(u, u.elapsed)
        u.elapsed = 0
      }
    }

    if (!offline && now >= tickAt) {
      refresh()
      tickAt = now + 0.2
    }
  }
  const candidate = new T.PerspectiveCamera()
  function observe(camera, index = watch) {
    if (index < 0 || !units[index]) return
    const u = units[index],
      target = u.p.clone(),
      service = active && (active.owner === u || active.unit === u) && active.owner?.task === 'replace'
    if (service) target.lerp((u === active.unit ? active.owner : active.unit).p, 0.5)
    target.y = service ? 1.07 : 1.14
    const yaw = service ? active.yaw - pi / 2 : pi * 0.23
    candidate.copy(camera)
    candidate.fov = 43
    candidate.near = 0.04
    candidate.updateProjectionMatrix()
    for (const delta of [0, pi, -0.73, 0.73, pi - 0.73, pi + 0.73]) {
      candidate.position.copy(target).add(front(yaw + delta, service ? 3.72 : 4.65))
      candidate.position.y += service ? 1.13 : 1.47
      candidate.lookAt(target)
      nav.clip(candidate, target, camera)
      if (camera.position.distanceTo(target) > 3.38) return
    }
    candidate.position.copy(target).add(V(0, 4, 0.9))
    candidate.lookAt(target)
    nav.clip(candidate, target, camera)
  }
  function canMove(dest, loaded) {
    const radius = loaded ? 1.57 : 1.15
    for (const u of units) {
      if (u.p.distanceTo(dest) < radius && u.p.distanceTo(dest) < u.p.distanceTo(player)) return false
    }
    return true
  }
  function yieldRoute(loaded) {
    const blockers = units.map((u) => ({
      x: u.p.x,
      z: u.p.z,
      w: 0,
      d: 0,
      radius: loaded ? 1.569 : 1.149,
      y: 0,
      h: 2.2,
    }))
    return navigation([...solids, ...blockers])
  }

  // Store references by index. The same arm can pass through several owners.
  function save() {
    const id = (mesh) => assemblies.indexOf(mesh)
    const jobs = [active, ...stations, ...salvage]
    return {
      now,
      frontier: frontier.save(),
      growth: structuredClone(site),
      seed,
      stats: { ...stats },
      history: history.slice(),
      units: units.map((u) => ({
        metal: u.bot.metal,
        rack: u.rack,
        pack: u.pack,
        aim: u.aim,
        id: u.id,
        p: u.p.toArray(),
        yaw: u.bot.root.rotation.y,
        installed: u.bot.installed.parent === u.bot.arm.fore ? id(u.bot.installed) : -1,
        cargo: id(u.cargo),
        job: u.job ? jobs.indexOf(u.job) : -1,
        path: u.path.map((p) => p.toArray()),
        dest: u.dest?.toArray(),
        power: u.power,
        health: u.health,
        task: u.task,
        age: u.age,
        phase: u.phase,
        walk: u.walk,
        stuck: u.stuck,
        wait: u.wait,
        waitFor: u.waitFor,
        dist: u.dist,
        elapsed: u.elapsed,
        deadline: u.deadline,
        counts: { ...u.counts },
        profile: { ...u.profile },
        lastTrip: u.lastTrip,
        lastCharge: u.lastCharge,
        delivery: u.delivery && { ...u.delivery },
      })),
      salvage: salvage.map((o) => ({ id: id(o.mesh), point: o.point.toArray(), broken: o.broken })),
      falling: falling.map((f) => ({
        id: id(f.mesh),
        unit: f.u.index,
        t: f.t,
        spot: f.spot.toArray(),
        from: f.from.toArray(),
        q: f.q.toArray(),
      })),
      active: active && {
        unit: active.unit.index,
        yaw: active.yaw,
        point: active.point.toArray(),
        removed: id(active.removed),
        dropped: !!active.dropped,
      },
    }
  }
  function restore(data) {
    now = data.now
    frontier.restore(data.frontier)
    site = data.growth ? structuredClone(data.growth) : newSite()
    geometry()
    while (units.length < data.units.length) launch()
    seed = data.seed
    Object.assign(stats, data.stats)
    history.splice(0, history.length, ...data.history)
    for (const a of assemblies) a.removeFromParent()
    for (const s of salvage) {
      s.shadow.removeFromParent()
      s.beacon.removeFromParent()
    }
    salvage.length = 0
    falling.length = 0
    for (const pad of stations) {
      pad.owner = null
      pad.light.visible = false
      pad.ring.material = black
    }
    for (const part of data.salvage) looseArm(assemblies[part.id], V(...part.point), part.broken)
    for (const f of data.falling) {
      const mesh = assemblies[f.id]
      scene.add(mesh)
      mesh.position.fromArray(f.from)
      falling.push({
        mesh,
        u: units[f.unit],
        t: f.t,
        spot: V(...f.spot),
        from: V(...f.from),
        q: new T.Quaternion().fromArray(f.q),
      })
    }
    const a = data.active
    active = a && {
      unit: units[a.unit],
      yaw: a.yaw,
      point: V(...a.point),
      removed: assemblies[a.removed],
      dropped: a.dropped,
    }
    if (active?.removed && !active.dropped) scene.add(active.removed)
    const jobs = [active, ...stations, ...salvage]
    data.units.forEach((v, index) => {
      const u = units[index],
        b = u.bot
      b.metal = v.metal || {}
      for (const key of [
        'power',
        'health',
        'task',
        'age',
        'phase',
        'walk',
        'stuck',
        'wait',
        'waitFor',
        'dist',
        'elapsed',
        'deadline',
      ])
        u[key] = v[key]
      u.pack = v.pack ?? false
      u.aim = v.aim ?? 0
      u.rack = v.rack ?? -1
      Object.assign(u.counts, v.counts)
      u.lastTrip = v.lastTrip ?? v.dist
      u.lastCharge = v.lastCharge ?? u.counts.charged
      u.profile = v.profile ? { ...v.profile } : career(u.id, u.counts.deliveries)
      if (!v.profile && u.counts.earned != null) {
        u.profile.earned = u.counts.earned
        u.profile.spent = u.counts.spent || 0
        u.profile.wallet = u.profile.earned - u.profile.spent
      }
      u.delivery = v.delivery ?? null
      u.p.fromArray(v.p)
      b.root.rotation.y = v.yaw
      u.path = v.path.map((p) => V(...p))
      u.dest = v.dest ? V(...v.dest) : null
      u.job = jobs[v.job] || null
      if (u.job) u.job.owner = u
      u.cargo = null
      if (v.cargo >= 0) carry(u, assemblies[v.cargo])
      b.installed = assemblies[v.installed] || active?.removed
      b.arm.fore.visible = b.arm.hand.visible = v.installed >= 0
      if (v.installed >= 0) {
        b.arm.fore.add(b.installed)
        b.installed.position.setScalar(0)
        b.installed.quaternion.identity()
      }
      if (u.task === 'charge') {
        u.job.ring.material = cyan
        u.job.light.visible = true
      }
      u.collider?.setTranslation(V(u.p.x, 0.984, u.p.z), true)
      if (!offline) pose(b, now, u.phase, u.walk)
    })
  }
  function snapshot() {
    return {
      watch,
      frontier: frontier.save(),
      population: units.length + frontier.totals.robots,
      growth: structuredClone(site),
      ...stats,
      units: units.map((u) => ({
        id: u.id,
        task: u.task,
        p: u.p.toArray(),
        meters: +u.dist.toFixed(2),
        power: +u.power.toFixed(1),
        health: +u.health.toFixed(1),
        carrying: !!(u.cargo || u.delivery || u.pack),
        profile: u.profile,
        delivery: u.delivery,
        valid: nav.allowed(u.p.x, u.p.z, 0.63),
      })),
      history: history.slice(),
    }
  }
  return {
    update,
    save,
    restore,
    prepare,
    canMove,
    observe,
    snapshot,
    construction,
    frontier,
    get roster() {
      return units
    },
    get residents() {
      return units.length
    },
    tourFrame: (camera, dt) => construction?.presentation(camera, dt, site, observe),
    cycle,
    leave: () => {
      follow(-1)
      construction?.exit()
    },
    yieldRoute,
    get watching() {
      return watch >= 0
    },
  }
}

// The server needs transforms for arm ownership and navigation, not a WebGL renderer.
function bareWorker(scene, x, z) {
  const root = group(scene, x, 0, z),
    body = group(root),
    fore = group(root)
  return {
    root,
    body,
    installed: group(fore),
    arm: { fore, hand: group(root) },
    arc: group(root),
    torch: group(root),
    lamp: group(root),
    aura: { material: {} },
  }
}
export function unattended(save) {
  const scene = new T.Scene(),
    player = group(scene, ...save.pos)
  const fleet = crew(
    scene,
    { root: player },
    save.solids.filter((o) => !o.build),
    null,
    null,
    null,
  )
  fleet.restore(save.fleet)
  return { step: (dt) => fleet.update(dt, save.holding), snapshot: fleet.save }
}
