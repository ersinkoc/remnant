import { overload } from './thread-contact.js'
import { fasteners, driveThread, fullAngle } from './fasteners.js'
import { Raycaster, Vector2, Quaternion, MathUtils } from 'three'
import { V, group, cyl, box, steel, iron, rubber, copper, mat, batch } from './parts.js'

const names = ['Front guard', 'Left shoulder', 'Right shoulder']
const forward = V(0, 0, 1)
const clamp = MathUtils.clamp
const amber = mat(0xff9f14, 0.42, 0.32, { emissive: 0x5d2300 })
const loose = mat(0x54f7d2, 0.42, 0.32, { emissive: 0x075546 })
const dark = mat(0x12171a, 0.22, 0.43)

function driver(parent) {
  const o = group(parent)
  box(o, rubber, 0, -0.05, 0, 0.066, 0.19, 0.09, 0.016)
  box(o, amber, 0, -0.145, 0, 0.099, 0.059, 0.117, 0.012)
  cyl(o, amber, 0, 0.05, 0, 0.063, 0.165, 'z')
  for (let i = 0; i < 4; i++) cyl(o, rubber, 0, 0.05, -0.076 + 0.013 * i, 0.065, 0.005, 'z')
  cyl(o, steel, 0, 0.05, 0.094, 0.05, 0.044, 'z')
  cyl(o, dark, 0, 0.05, 0.132, 0.035, 0.051, 'z', 12)
  cyl(o, steel, 0, 0.05, 0.195, 0.01, 0.08, 'z', 6)
  box(o, loose, 0, 0.05, -0.085, 0.042, 0.012, 0.01)
  batch(o)
  return o
}

// Optical input and all hit tests share the main game camera. No separate scene.
export function handwork({
  bot,
  scene,
  camera,
  canvas,
  sites,
  world,
  R,
  fx,
  commit,
  save,
  say,
  placed,
  pickup,
}) {
  const root = bot.root
  const hardpoints = [
    [bot.body, V(0, 0.51, 0.41)],
    [bot.limbs.find((l) => l.i === -1).arm, V(-0.109, 0.126, 0.055)],
    [bot.limbs.find((l) => l.i === 1).arm, V(0.109, 0.126, 0.055)],
    [bot.body, V(0, 0.155, 0.45)],
  ]
  const bolts = new Map()
  const racks = new Map()
  const mouse = new Vector2(-0.4, -0.38),
    ray = new Raycaster()
  let otherHand = false,
    reach = 0.66
  const hud = document.getElementById('optics')
  let enabled = false,
    load = null,
    pending = null,
    tool = false,
    side = -1,
    hover = null,
    engaged = null,
    site = null,
    items = []
  let fixture = null
  const rails = [-1, 1].map((sign) => {
    const piston = cyl(scene, steel, 0, 0, 0, 0.022, 1)
    piston.visible = false
    return { sign, piston }
  })
  let lastX = 0,
    spin = 0,
    grabbing = null
  const hand = V()
  const limb = (i) => bot.limbs.find((l) => l.i === i)
  const wrist = (i) => limb(i).hand
  const driverMesh = driver(scene)
  const bit = cyl(scene, steel, 0, 0, 0, 0.009, 1, 'z', 6)
  const collar = cyl(scene, copper, 0, 0, 0, 0.019, 0.046, 'z', 8)
  const socket = group(scene)
  for (const s of [-1, 1]) {
    box(socket, loose, s * 0.127, 0, 0, 0.019, 0.29, 0.038, 0.004)
    for (const y of [-0.13, 0.13]) box(socket, steel, s * 0.108, y, 0, 0.052, 0.029, 0.05)
  }
  box(socket, iron, 0, 0, -0.033, 0.25, 0.25, 0.03)
  batch(socket)
  for (const o of [driverMesh, bit, collar, socket]) o.visible = false
  const parts = new Map()
  const hardware = fasteners({ world, R, scene, amber, dark, loose, fx })
  let driveTime = 0,
    mode = 1,
    power = false
  const tools = ['', 'Driver', 'Pilot drill', 'Extractor', 'Thread tap']
  const bits = tools.map((name, i) => {
    const attachment = group(scene)
    if (i > 1) {
      cyl(
        attachment,
        i === 2 ? steel : i === 3 ? copper : iron,
        0,
        0,
        -0.05,
        i === 2 ? 0.007 : 0.012,
        0.1,
        'z',
        8,
      )
      for (let j = 0; j < 7; j++) {
        const tooth = box(
          attachment,
          i === 3 ? copper : steel,
          0,
          0,
          -0.009 - j * 0.012,
          i === 2 ? 0.018 : 0.029,
          0.005,
          0.004,
        )
        tooth.rotation.z = j * (i === 3 ? -0.74 : 0.74)
      }
      batch(attachment)
    }
    attachment.visible = false
    return attachment
  })
  function tiltAt(item) {
    const dx = ((mouse.x - item.ndc.x) * canvas.clientWidth) / 2
    const dy = ((mouse.y - item.ndc.y) * canvas.clientHeight) / 2
    const distance = Math.hypot(dx, dy)
    const span = Math.max(17, canvas.clientHeight * 0.03)
    return Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy) * clamp((distance / span - 0.38) * 0.32, 0, 0.2)
  }
  function selectTool(n) {
    if (!tool || engaged || grabbing) return
    if (n === 5) {
      if (load || hardware.held) return say('Free your hand first')
      if (!hardware.spare()) return say('No scrap to exchange')
      mode = 1
      say('Replacement screw ready')
      save()
    } else {
      mode = n
      say(tools[n] + ' fitted')
    }
    fx.latch()
  }
  function screws(part, positions) {
    bolts.set(
      part,
      positions.map((p) => hardware.hole(part, p)),
    )
  }
  for (const s of sites) {
    const rack = driver(scene)
    rack.position.copy(s.point).add(V(s.parts ? 0.34 : 0.56, s.parts ? 1.12 : 1.28, -0.56))
    rack.rotation.y = -Math.PI / 2
    racks.set(s, rack)
    const holster = group(scene)
    holster.position.copy(rack.position)
    box(holster, iron, 0, -0.096, -0.16, 0.139, 0.19, 0.1, 0.012)
    box(holster, steel, 0, -0.188, -0.05, 0.17, 0.024, 0.24, 0.007)
    for (const sign of [-1, 1]) box(holster, rubber, sign * 0.069, -0.141, -0.025, 0.024, 0.081, 0.15, 0.008)
    batch(holster)
    if (s.parts) {
      const [guard, left, right, core] = s.parts
      screws(
        guard,
        [-1, 1].flatMap((x) => [-1, 1].map((y) => [x * 0.116, y * 0.128, 0.03])),
      )
      for (const p of [left, right])
        screws(p, [
          [-0.06, 0.055, 0.138],
          [0.06, 0.055, 0.138],
        ])
      screws(core, [
        [-0.081, 0.1, 0.104],
        [0.081, 0.1, 0.104],
      ])
      s.parts.forEach((p, i) => parts.set(p, { source: s, index: i, object: p, name: names[i] || s.part }))
    } else
      screws(s.cover, [
        [-0.278, 0.22, 0.032],
        [0.278, 0.22, 0.032],
      ])
  }
  function mount(object, index) {
    const [parent, offset] = hardpoints[index]
    parent.add(object)
    bot.plates ??= []
    bot.plates[index] = object
    bot.plateRevision = (bot.plateRevision || 0) + 1
    object.visible = true
    object.position.copy(offset)
    object.rotation.set(index === 3 ? -0.5 : 0, 0, index === 1 ? -0.234 : index === 2 ? 0.234 : 0)
  }
  function carry(source, index) {
    const object = source.parts[index]
    load = parts.get(object)
    object.visible = true
    scene.attach(object)
    // A six-axis lock joins the jaws to a dynamic workpiece. The jaw
    // proxy has no collider. The workpiece still collides with scenery.
    const p = contact(object),
      q = object.quaternion
    const jaw = world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y, p.z).setRotation(q),
    )
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setCcdEnabled(true),
    )
    const size = index === 0 ? [0.15, 0.16, 0.023] : index === 3 ? [0.12, 0.155, 0.09] : [0.1, 0.085, 0.135]
    world.createCollider(
      R.ColliderDesc.cuboid(...size)
        .setMass(index === 3 ? 2.3 : 0.8)
        .setCollisionGroups(0x0001fffd),
      body,
    )
    const identity = new Quaternion()
    world.createImpulseJoint(R.JointData.fixed(V(), identity, V(), identity), jaw, body, true)
    fixture = { jaw, body }
    hold()
  }
  function release() {
    const part = load
    world.removeRigidBody(fixture.jaw)
    world.removeRigidBody(fixture.body)
    fixture = null
    scene.attach(part.object)
    load = null
    return part
  }
  function hold() {
    if (!load) return
    const l = wrist(-side)
    // The part rides on the gripper, even when the wrist hits its reach limit.
    hand.set(0, -0.19, 0).applyQuaternion(l.quaternion).add(l.position)
    const q = root.quaternion
      .clone()
      .multiply(l.quaternion)
      .multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2))
    fixture.jaw.setNextKinematicTranslation(hand.clone().applyQuaternion(root.quaternion).add(root.position))
    fixture.jaw.setNextKinematicRotation(q)
    load.object.position.copy(fixture.body.translation())
    load.object.quaternion.copy(fixture.body.rotation())
  }
  function selfPart(part) {
    return part.index < 3 || part.source.id === 0
  }
  function bracket(part) {
    return V(part.index === 1 ? -0.26 : part.index === 2 ? 0.26 : 0, 0.235, 0.65)
  }
  function seat(part) {
    if (selfPart(part)) {
      bot.body.add(part.object)
      part.object.position.copy(bracket(part))
      part.object.rotation.set(-1.98, 0, 0)
    } else {
      scene.add(part.object)
      part.object.position.copy(sites[6 + part.source.id].point).add(V(0, 1.06, -0.67))
      part.object.rotation.set(0, 0, 0)
    }
    pending = part
  }
  function lock(part) {
    const self = selfPart(part)
    const s = self ? part.source : sites[6 + part.source.id]
    pending = null
    if (self) mount(part.object, part.index)
    else s.level = 2
    commit(s, part.object, self ? 'fit' : 'install', part.index)
    say(self ? part.name + ' secured' : 'Module secured  /  Close the panel')
  }
  function contact(o) {
    return o.getWorldPosition(V())
  }
  function add(kind, o, label, b = null, tight = false) {
    o.updateWorldMatrix(true, true)
    const p = contact(o)
    const local = root.worldToLocal(p.clone())
    const self = (pending && selfPart(pending)) || (kind === 'socket' && selfPart(load))
    if (!self && kind !== 'pickup' && (local.z < 0.05 || local.z > 1.55)) return
    const ndc = p.clone().project(camera)
    if (ndc.z > 1 || ndc.z < -1) return
    items.push({ kind, o, label, b, tight, p, local, ndc })
  }
  function sockets(o, tight = false) {
    for (const h of bolts.get(o)) {
      if (h.repair) {
        add('screw', h.seat, 'Damaged bore', h, true)
        continue
      }
      if (!h.bolt) {
        if (tight) add('hole', h.seat, 'Empty bore', h, true)
      } else {
        const label = h.failure || (tight ? (h.angle === fullAngle ? 'Seated' : 'Tighten') : 'Loosen')
        add('screw', h.bolt.object, label, h, tight)
      }
    }
  }
  const free = (o) => bolts.get(o).every((h) => !h.bolt && !h.repair)
  function brace() {
    const part = pending || load
    for (const { sign, piston } of rails) {
      piston.visible = !!(part && selfPart(part) && (pending || enabled))
      if (!piston.visible) continue
      const start = bot.body.localToWorld(V(sign * 0.19, 0.19, 0.23))
      const end = bot.body.localToWorld(bracket(part).add(V(sign * 0.091, -0.063, -0.044)))
      piston.position.lerpVectors(start, end, 0.5)
      piston.scale.y = start.distanceTo(end)
      piston.quaternion.setFromUnitVectors(V(0, 1, 0), end.sub(start).normalize())
    }
  }
  function targets() {
    items = []
    socket.visible = false
    if (!enabled) return
    if (!load && !hardware.held)
      for (const bolt of hardware.free) {
        if (bolt.object.position.distanceTo(root.position) < 1.42)
          add('loose', bolt.object, 'Pick up screw', bolt)
      }
    if (pending) {
      sockets(pending.object, true)
      return
    }
    if (load && selfPart(load)) {
      socket.visible = true
      socket.position.copy(bot.body.localToWorld(bracket(load)))
      socket.quaternion.copy(bot.body.getWorldQuaternion(new Quaternion()))
      socket.rotateX(-1.98)
      add('socket', socket, 'Seat ' + load.name)
      return
    }
    if (placed()) {
      add('pickup', placed().object, 'Pick up ' + placed().name)
      if (site?.parts || site?.level !== 0) return
    }
    if (!site || site.point.distanceTo(root.position) > 1.12 || root.position.z < site.point.z - 0.18) return
    if (!tool) add('tool', racks.get(site), 'Take power driver')
    if (site.parts) {
      for (const o of site.parts) {
        const part = parts.get(o)
        if (o.userData.removed || (part.index === 3 && site.level < 3)) continue
        if (!free(o)) sockets(o)
        else add('part', o, 'Grip ' + part.name)
      }
    } else if (site.level === 0) {
      if (free(site.cover)) add('open', site.cover, 'Lift access panel')
      else sockets(site.cover)
    } else if (site.level === 1 && load?.source.id === site.id) {
      socket.position.copy(site.point).add(V(0, 1.06, -0.67))
      socket.quaternion.identity()
      socket.visible = true
      add('socket', socket, 'Seat ' + load.name)
    } else if (site.level === 2) {
      if (site.cover.position.y > 1.4) add('close', site.cover, 'Lower access panel')
      else sockets(site.cover, true)
    }
  }
  function cursor(e) {
    if (document.pointerLockElement) mouse.set(0, 0)
    else {
      const r = canvas.getBoundingClientRect()
      mouse.set(((e.clientX - r.left) * 2) / r.width - 1, 1 - ((e.clientY - r.top) * 2) / r.height)
    }
  }
  function pick() {
    ray.setFromCamera(mouse, camera)
    let hit = null,
      best = Infinity
    for (const item of items) {
      const d = Math.hypot(
        ((item.ndc.x - mouse.x) * canvas.clientWidth) / 2,
        ((item.ndc.y - mouse.y) * canvas.clientHeight) / 2,
      )
      if (['screw', 'hole', 'loose'].includes(item.kind)) {
        if (d < best && d < Math.max(17, canvas.clientHeight * 0.03)) {
          hit = item
          best = d
        }
      } else if (best === Infinity && ray.intersectObject(item.o, true).length) hit = item
    }
    return hit
  }
  function stop() {
    if (engaged) finishStroke()
    engaged = grabbing = null
    driveTime = 0
    otherHand = false
    bot.handDrive = null
  }
  function close() {
    stop()
    enabled = false
    hud.hidden = true
    for (const o of bits) o.visible = false
    socket.visible = driverMesh.visible = bit.visible = collar.visible = false
    canvas.style.cursor = ''
  }
  function turn(n) {
    if (!engaged || !tool || !n) return
    const direction = Math.sign(n)
    fx.tone(direction > 0 ? 370 : 490, direction > 0 ? 138 : 220, 0.12)
    if (Math.sign(driveTime) !== direction) driveTime = 0
    driveTime = clamp(driveTime + direction * 0.175 * Math.min(1, Math.abs(n) / 80), -0.7, 0.7)
  }
  function finishStroke() {
    if (!engaged) return
    const item = engaged,
      h = item.b
    engaged = null
    driveTime = 0
    h.twist = 0
    h.omega = 0
    const o = pending?.object || site?.cover
    if (item.tight && o && bolts.get(o).every((v) => v.bolt && !v.failure && v.angle === fullAngle)) {
      if (pending) lock(pending)
      else if (site.level === 2) {
        site.level = 3
        commit(site, o, 'close')
      }
    }
    save()
  }
  function fail(h) {
    hardware.damage(h)
    fx.impact(1.3)
    say(
      h.failure === 'broken' ? 'Head snapped · 2 drill a pilot hole' : 'Stripped · 3 reverse the extractor',
      3,
    )
    finishStroke()
    targets()
  }
  function motor(dt) {
    if (!engaged || !driveTime) return
    const item = engaged,
      h = item.b
    if (!touching(item)) {
      driveTime = 0
      h.omega = 0
      return
    }
    const dir = Math.sign(driveTime)
    const duration = Math.min(dt, Math.abs(driveTime))
    driveTime -= dir * duration
    if (mode !== 1 || h.repair || h.failure === 'broken' || h.failure === 'stripped') {
      spin += dir * duration * 42
      if (mode === 2 && h.failure === 'broken' && dir > 0) {
        h.pilot = Math.min(1, h.pilot + duration * 2.7)
        hardware.sync(h)
        if (h.pilot === 1) {
          say('Pilot drilled · 3 reverse the extractor')
          finishStroke()
        }
      } else if (
        mode === 3 &&
        dir < 0 &&
        (h.failure === 'stripped' || (h.failure === 'broken' && h.pilot >= 1))
      ) {
        if (h.failure === 'broken') {
          driveThread(h, duration, -1)
          if (!driveTime) h.omega = 0
        } else {
          // A stripped shank has lost the axial drive of the thread.
          h.advance = Math.max(0, h.advance - duration * 0.052)
          h.angle = Math.max(0, h.angle - duration * 42)
        }
        hardware.sync(h)
        if (!h.advance) {
          hardware.extract(h)
          say(h.repair ? 'Thread damaged · 4 run the tap' : 'Shank out · 5 for replacement')
          finishStroke()
          fx.latch()
        }
      } else if (mode === 4 && h.repair && dir > 0) {
        hardware.tap(h, duration * 1.9)
        if (!h.repair) {
          say('Thread restored · 5 for replacement')
          finishStroke()
          fx.latch()
        }
      } else driveTime = 0
      targets()
      return
    }
    if (dir > 0 && h.angle === fullAngle) {
      if (overload(h, duration, power)) fail(h)
      return
    }
    const before = h.angle
    const limit = driveThread(h, duration, dir, 0.155, power && h.failure === 'crossed')
    spin += before - h.angle
    if (limit === 2) {
      fail(h)
      return
    }
    hardware.sync(h)
    if (!limit) {
      if (!driveTime) h.omega = 0
      return
    }
    driveTime = 0
    if (limit < 0) {
      const canCatch = otherHand && !load && !hardware.held
      const palm = wrist(-side).localToWorld(V(0, -0.175, 0))
      const gap = palm.distanceTo(contact(h.bolt.object))
      const caught = hardware.eject(h, canCatch && gap <= 0.32)
      say(caught ? 'Caught screw  /  Z to store' : 'Screw dropped  /  H look down · Q magnetic pulse', 1.8)
      engaged = null
      save()
    } else {
      h.omega = 0
      say('Seated · release now', 1)
    }
    fx.latch()
    targets()
  }
  function pocket() {
    if (load) return say('Set the part down with F to free your hand')
    if (engaged || grabbing) return
    if (!hardware.held) {
      const bore = items.find((a) => a.kind === 'hole')
      if (bore && Math.abs(bore.local.x) > 0.08) side = -Math.sign(bore.local.x)
    }
    if (!hardware.pocket()) return say('Empty pocket  /  Pick up a screw first')
    fx.latch()
    save()
    targets()
  }
  function gripAction(item) {
    return ['hole', 'loose', 'socket', 'part', 'pickup', 'open', 'close'].includes(item?.kind)
  }
  function touching(item) {
    const l = wrist(gripAction(item) ? -side : side)
    item.local = root.worldToLocal(contact(item.o))
    if (item.kind === 'hole') return hardware.aligned(item.b, item.tilt)
    if (item.kind === 'socket' && load.object.position.distanceTo(contact(item.o)) > 0.32) return false
    return l.position.distanceTo(item.local) < (item.kind === 'screw' ? 0.79 : 0.37)
  }
  function use(item) {
    const { kind, o } = item
    if (kind === 'loose') {
      hardware.take(item.b)
      say('Screw in hand  /  Z to store or click a bore')
    } else if (kind === 'hole') {
      if (!hardware.place(item.b, item.tilt)) return
      say(
        item.tilt ? 'Angled entry · Reverse to reseat' : 'First thread engaged  /  Hold left and scroll down',
      )
    } else if (kind === 'tool') {
      tool = true
      for (const rack of racks.values()) rack.visible = false
      say('Hold Alt to catch  /  Hold left + scroll up to loosen')
    } else if (kind === 'part') {
      const part = parts.get(o)
      site.level++
      o.userData.removed = true
      carry(site, part.index)
      commit(site, o, part.index === 3 ? 'extract' : 'remove', part.index, false)
    } else if (kind === 'pickup') pickup()
    else if (kind === 'socket') seat(release())
    else if (kind === 'open') {
      site.cover.position.y = 1.75
      site.level = 1
      commit(site, o, 'open')
    } else if (kind === 'close') {
      site.cover.position.y = 1.06
      site.cover.position.z = site.point.z - 0.49
    }
    fx.latch()
    save()
    targets()
  }
  canvas.addEventListener('pointermove', (e) => {
    if (!enabled) return
    cursor(e)
    power = e.shiftKey
    if (engaged && Math.abs(e.clientX - lastX) > 12) {
      const delta = e.clientX - lastX
      lastX = e.clientX
      turn(delta * 5)
    }
  })
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!enabled || e.button !== 0) return
      e.stopImmediatePropagation()
      e.preventDefault()
      cursor(e)
      const item = pick()
      if (!item) return
      if (item.kind === 'hole') item.tilt = tiltAt(item)
      if (item.kind === 'screw' && !tool) return say('Pick up the orange driver first')
      if (item.kind === 'hole' && !hardware.held)
        return say(hardware.count ? 'Z to take a screw from your pocket' : 'Pick up a loose screw first')
      if (gripAction(item) && item.kind !== 'hole' && hardware.held) return say('Z to store the screw first')
      if (!load && !hardware.held && Math.abs(item.local.x) > 0.12)
        side = Math.sign(item.local.x) * (gripAction(item) || (otherHand && item.kind === 'screw') ? -1 : 1)
      if (item.kind === 'screw') {
        engaged = item
        driveTime = 0
        lastX = e.clientX
        canvas.setPointerCapture(e.pointerId)
      } else grabbing = { item, remaining: 0.65 }
    },
    true,
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!enabled) return
      e.preventDefault()
      e.stopImmediatePropagation()
      power = e.shiftKey
      if (engaged) turn(e.deltaY * (e.deltaMode === 0 ? 1 : 40))
      else reach = clamp(reach - Math.sign(e.deltaY) * 0.05, 0.3, 1.04)
    },
    { capture: true, passive: false },
  )
  window.addEventListener('keydown', (e) => {
    if (enabled && /^Digit[1-5]$/.test(e.code) && !e.repeat) selectTool(+e.code.at(-1))
    if (enabled && e.code === 'AltLeft') {
      e.preventDefault()
      otherHand = true
    }
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'AltLeft') otherHand = false
  })
  window.addEventListener('pointerup', (e) => {
    if (e.button === 0) finishStroke()
  })
  window.addEventListener('pointercancel', stop)
  window.addEventListener('blur', stop)
  function before(dt, on, s) {
    if (!on && enabled) close()
    enabled = on
    site = s
    if (!on && !load && !hardware.held) {
      bot.handDrive = null
      return null
    }
    if (on) targets()
    hover = on ? pick() : null
    if (engaged && !items.some((a) => a.o === engaged.o)) {
      engaged.b.omega = 0
      engaged = null
      driveTime = 0
    }
    if (grabbing && !items.some((a) => a.o === grabbing.item.o)) grabbing = null
    const active = engaged || grabbing?.item || (!otherHand && hover)
    const selected = gripAction(active) || (otherHand && !engaged && !grabbing) ? -side : side
    let aim
    if (active) aim = root.worldToLocal(contact(active.o))
    else {
      ray.setFromCamera(mouse, camera)
      aim = root.worldToLocal(ray.ray.at(reach, V()))
      aim.x = clamp(aim.x * 0.55 + selected * 0.325, -0.74, 0.74)
      aim.y = clamp(aim.y - 0.29, 1.02, 1.48)
    }
    const isDriver = tool && selected === side
    bot.handDrive = {
      side,
      closed: !!load || !!hardware.held || !!(engaged && otherHand) || gripAction(grabbing?.item),
      tool,
      grabbing: grabbing?.item.kind === 'tool',
    }
    const target = (i) => {
      if (enabled && i === -side && otherHand && engaged && !load && !hardware.held) {
        const p = aim.clone()
        p.z -= 0.2
        p.y -= 0.055
        return p
      }
      if (i === -side && hardware.held && active?.kind !== 'hole') return V(i * 0.3, 1.255, 0.43)
      if (enabled && load && i === side && !active && !otherHand) return V(side * 0.51, 1.105, 0.32)
      if (!enabled || i !== selected)
        return i === -side && load ? V(i * 0.29, 1.21, 0.4) : V(i * 0.39, 1.19, 0.39)
      const dest = aim.clone()
      dest.z -= isDriver ? 0.28 : 0.17
      if (isDriver) dest.x += i * 0.215
      dest.y += isDriver ? (pending && selfPart(pending) ? 0.14 : -0.045) : 0.04
      dest.z = clamp(dest.z, 0.19, 0.86)
      dest.x = clamp(dest.x, -0.86, 0.86)
      return dest
    }
    return target
  }
  function after(dt) {
    hardware.update(
      wrist(-side),
      dt,
      grabbing?.item.kind === 'hole' ? grabbing.item.b : null,
      grabbing?.item.tilt || 0,
    )
    brace()
    if (load) hold()
    if (!enabled) return
    targets()
    hover = pick()
    if (grabbing) {
      const { item } = grabbing
      grabbing.remaining -= dt
      if (item.kind === 'loose') {
        const delta = wrist(-side).getWorldPosition(V()).sub(contact(item.o))
        if (delta.length() < 0.58) item.b.body.applyImpulse(delta.multiplyScalar(dt * 15.6), true)
      }
      item.local = root.worldToLocal(contact(item.o))
      if (grabbing.remaining < 0.585 && touching(item)) {
        grabbing = null
        use(item)
        hover = null
      } else if (grabbing.remaining <= 0) {
        grabbing = null
        say('Move closer to reach it')
      }
    }
    motor(dt)
    const aim = engaged || (!otherHand && hover)
    for (const o of bits) o.visible = false
    const driverOn = tool
    driverMesh.visible = driverOn
    bit.visible = collar.visible = false
    if (driverOn) {
      const l = wrist(side)
      driverMesh.position.copy(l.getWorldPosition(V()))
      driverMesh.position.add(V(0, -0.015, 0.105).applyQuaternion(root.quaternion))
      const q = driverMesh.quaternion.copy(root.quaternion)
      if (aim?.kind === 'screw' && touching(aim)) {
        const end = contact(aim.o)
        const start = driverMesh.position.clone().add(V(0, 0.05, 0).applyQuaternion(q))
        const dir = end.clone().sub(start)
        q.setFromUnitVectors(forward, dir.clone().normalize())
        driverMesh.position.copy(start).add(V(0, -0.05, 0).applyQuaternion(q))
        bit.visible = collar.visible = true
        bit.position.lerpVectors(start, end, 0.5)
        bit.scale.y = dir.length()
        bit.quaternion.copy(q).multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2))
        collar.position.copy(end).addScaledVector(dir.normalize(), -0.023)
        collar.quaternion.copy(bit.quaternion)
        collar.rotateY(spin)
        if (mode !== 1) {
          const tip = bits[mode]
          tip.visible = true
          tip.position.copy(end)
          tip.quaternion.copy(q)
          tip.rotateZ(spin)
        }
      }
    }
    hud.hidden = false
    canvas.style.cursor = aim ? 'pointer' : 'crosshair'
    let hint = tool ? 'Driver ready' : 'Click the orange driver'
    if (site && items.length === 0 && !pending && !placed()) {
      const delta = root.worldToLocal(site.point.clone())
      const heading =
        delta.z < 0 ? 'Behind' : Math.abs(delta.x) < 0.6 ? 'Ahead' : delta.x < 0 ? 'Right' : 'Left'
      hint = heading + ' · ' + site.name + ' · ' + Math.ceil(delta.length()) + ' m'
    }
    if (load)
      hint =
        load.name +
        ' held  ·  ' +
        (selfPart(load) ? 'Click cyan mount' : items.length ? 'Open housing   ·   F set down' : hint)
    if (pending) hint = 'Tighten the mounting screws'
    if (site && site.level === 1 && !site.parts && load) hint = 'Click the socket to seat ' + load.name
    if (placed()) hint = 'H look down  ·  Click to recover ' + placed().name
    if (items.some((a) => a.kind === 'hole'))
      hint = hardware.count ? 'Z take screw · Click empty bore' : 'Find loose screws  ·  Q pulse'
    if (hardware.held) hint = 'Screw held  ·  Z store or click bore'
    if (aim) hint = aim.label
    if (aim?.kind === 'hole')
      hint = hardware.held ? 'Click to start thread' : hardware.count ? 'Z take screw' : 'Pick up a screw'
    if (!tool && aim?.kind === 'screw') hint = 'Pick up the orange driver first'
    if (engaged)
      hint = touching(engaged)
        ? Math.round((100 * engaged.b.angle) / fullAngle) + '%  ·  ' + engaged.b.torque.toFixed(1) + ' N·m'
        : 'Move closer'
    if (aim?.kind === 'screw' && aim.tight && !engaged)
      hint = 'Tighten  ·  ' + Math.round((100 * aim.b.angle) / fullAngle) + '%'
    const help =
      engaged || aim?.kind === 'screw'
        ? (engaged || aim).tight
          ? 'Left + wheel down'
          : load
            ? 'F set down to catch screws'
            : otherHand
              ? 'Catching  ·  Left + wheel up'
              : 'Wheel up  ·  Hold Alt to catch'
        : 'RMB look  ·  H down  ·  Z pocket'
    let prompt = help
    if (aim?.kind === 'hole' && hardware.held) {
      const tilt = tiltAt(aim)
      hint = tilt
        ? 'Off axis ' + ((Math.abs(tilt) * 180) / Math.PI).toFixed(1) + '° · Aim at center'
        : 'Aligned · Click to insert'
    }
    if (aim?.kind === 'screw') {
      const h = aim.b
      if (h.repair) hint = 'Stripped bore · 4 tap ' + Math.round((1 - h.repair) * 100) + '%'
      else if (h.failure === 'broken' && h.pilot < 1)
        hint = 'Broken · 2 pilot drill ' + Math.round(h.pilot * 100) + '%'
      else if (h.failure === 'broken' || h.failure === 'stripped')
        hint = '3 extractor · ' + Math.round((h.advance / 0.036) * 100) + '% left'
      else if (h.failure === 'crossed') hint = 'Cross-threaded · Reverse now'
      else if (aim.tight && h.angle === fullAngle) hint = 'Seated · Release now'
      if (h.repair || (h.failure === 'broken' && h.pilot < 1)) prompt = 'Hold left + wheel down'
      else if (h.failure) prompt = 'Hold left + wheel up'
      else if (mode !== 1) prompt = '1 driver'
      else if (h.angle === fullAngle && aim.tight) prompt = 'Extra torque risks damage'
    }
    if (hardware.spares && !hardware.held && !aim)
      hint = '5 replacement screw · ' + hardware.spares + ' available'
    hud.textContent = tools[mode] + '  /  ' + hint + '  /  ' + prompt + '  /  Screws ' + hardware.count
  }
  function restore(data) {
    if (!data) {
      if (load || placed()) {
        tool = true
        for (const rack of racks.values()) rack.visible = false
      }
      const old = []
      for (const [object, set] of bolts) {
        const open = sites.some((s) => s.cover === object && s.level > 0 && s.level < 3)
        for (const _ of set) old.push(open || object === load?.object || object === placed()?.object ? 0 : 4)
      }
      hardware.restore(null, old)
      return
    }
    tool = data.tool
    side = data.side || -1
    for (const rack of racks.values()) rack.visible = !tool
    hardware.restore(data.screws, data.depths)
    if (data.pending && load) seat(release())
    for (const id of data.closed || []) sites[6 + id].cover.position.y = 1.06
  }
  return {
    before,
    after,
    pocket,
    pulse: hardware.pulse,
    dropScrew() {
      hardware.drop()
      save()
    },
    get screw() {
      return !!hardware.held
    },
    close,
    carry,
    release,
    mount,
    hand,
    restore,
    get load() {
      return load
    },
    get pending() {
      return pending
    },
    get active() {
      return enabled
    },
    get dragging() {
      return !!engaged
    },
    get bend() {
      if (!grabbing) return 0
      if (grabbing.item.kind === 'loose') return 1.69
      if (grabbing.item.kind === 'pickup') return 1.42
      return grabbing.item.local.y < 1.38 && grabbing.item.local.z > 0.74 ? 0.6 : 0
    },
    swap() {
      if (!engaged && !grabbing && !load && !hardware.held) side = -side
    },
    save() {
      return {
        tool,
        side,
        pending: !!pending,
        screws: hardware.save(),
        closed: sites.filter((s) => !s.parts && s.level === 2 && s.cover.position.y < 1.4).map((s) => s.id),
      }
    },
    status() {
      return {
        tool,
        side,
        pending: pending?.name,
        toolMode: mode,
        fault: items
          .filter((i) => i.kind === 'screw')
          .map((i) => ({
            type: i.b.failure,
            pilot: i.b.pilot,
            repair: i.b.repair,
            tilt: i.b.tilt,
            contacts: i.b.contactCount,
          })),
        screws: hardware.status(),
        targets: items.map((a) => [
          a.kind,
          Math.round(((a.ndc.x + 1) * innerWidth) / 2),
          Math.round(((1 - a.ndc.y) * innerHeight) / 2),
          a.kind === 'screw' ? a.b.angle / fullAngle : undefined,
          a.label,
        ]),
      }
    },
  }
}
