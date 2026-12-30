import { Raycaster, Vector2, Quaternion, MathUtils } from 'three'
import { V, group, cyl, box, steel, iron, rubber, copper, mat, batch } from './parts.js'

const names = ['Front guard', 'Left shoulder', 'Right shoulder']
const forward = V(0, 0, 1)
const clamp = MathUtils.clamp
const amber = mat(0xff9f14, 0.42, 0.32, { emissive: 0x5d2300 })
const loose = mat(0x54f7d2, 0.42, 0.32, { emissive: 0x075546 })
const dark = mat(0x12171a, 0.22, 0.43)
const turns = 4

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
  function screws(part, positions) {
    const set = positions.map(([x, y, z]) => {
      const seat = group(part, x, y, z)
      cyl(seat, dark, 0, 0, 0, 0.032, 0.011, 'z', 18)
      const screw = group(seat)
      cyl(screw, steel, 0, 0, -0.016, 0.011, 0.052, 'z')
      const head = cyl(screw, amber, 0, 0, 0, 0.026, 0.023, 'z', 6)
      cyl(screw, dark, 0, 0, 0.012, 0.014, 0.003, 'z', 6)
      box(screw, steel, 0, 0, 0.014, 0.021, 0.004, 0.003)
      return { seat, screw, head, depth: turns }
    })
    bolts.set(part, set)
  }
  function depth(b, value) {
    b.depth = clamp(value, 0, turns)
    b.screw.position.z = 0.015 + 0.009 * (turns - b.depth)
    b.screw.rotation.z = -b.depth * Math.PI * 0.75
    b.head.material = b.depth === 0 ? loose : amber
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
  for (const list of bolts.values()) for (const b of list) depth(b, turns)
  function mount(object, index) {
    const [parent, offset] = hardpoints[index]
    parent.add(object)
    object.visible = true
    object.position.copy(offset)
    object.rotation.set(index === 3 ? -0.5 : 0, 0, index === 1 ? -0.234 : index === 2 ? 0.234 : 0)
  }
  function carry(source, index) {
    const object = source.parts[index]
    load = parts.get(object)
    object.visible = true
    scene.attach(object)
    for (const b of bolts.get(object)) depth(b, 0)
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
    return V(part.index === 1 ? -0.26 : part.index === 2 ? 0.26 : 0, 0.235, 0.73)
  }
  function seat(part) {
    if (selfPart(part)) {
      bot.body.add(part.object)
      part.object.position.copy(bracket(part))
      part.object.rotation.set(-0.88, 0, 0)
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
  function fasteners(o, tight = false) {
    for (const b of bolts.get(o)) {
      if (tight ? b.depth === turns : b.depth === 0) continue
      add('screw', b.screw, (tight ? 'Tighten' : 'Loosen') + '  ' + b.depth + '/' + turns, b, tight)
    }
  }
  const free = (o) => bolts.get(o).every((b) => b.depth === 0)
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
    if (pending) {
      fasteners(pending.object, true)
      return
    }
    if (load && selfPart(load)) {
      socket.visible = true
      socket.position.copy(bot.body.localToWorld(bracket(load)))
      socket.quaternion.copy(bot.body.getWorldQuaternion(new Quaternion()))
      socket.rotateX(-0.88)
      add('socket', socket, 'Seat ' + load.name)
      return
    }
    if (placed()) {
      add('pickup', placed().object, 'Pick up ' + placed().name)
      return
    }
    if (!site || site.point.distanceTo(root.position) > 1.12 || root.position.z < site.point.z - 0.18) return
    if (!tool) add('tool', racks.get(site), 'Take power driver')
    if (site.parts) {
      for (const o of site.parts) {
        const part = parts.get(o)
        if (o.userData.removed || (part.index === 3 && site.level < 3)) continue
        if (!free(o)) fasteners(o)
        else add('part', o, 'Grip ' + part.name)
      }
    } else if (site.level === 0) {
      if (free(site.cover)) add('open', site.cover, 'Lift access panel')
      else fasteners(site.cover)
    } else if (site.level === 1 && load?.source.id === site.id) {
      socket.position.copy(site.point).add(V(0, 1.06, -0.67))
      socket.quaternion.identity()
      socket.visible = true
      add('socket', socket, 'Seat ' + load.name)
    } else if (site.level === 2) {
      if (site.cover.position.y > 1.4) add('close', site.cover, 'Lower access panel')
      else fasteners(site.cover, true)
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
      if (item.kind === 'screw') {
        if (d < best && d < Math.max(17, canvas.clientHeight * 0.03)) {
          hit = item
          best = d
        }
      } else if (best === Infinity && ray.intersectObject(item.o, true).length) hit = item
    }
    return hit
  }
  function stop() {
    engaged = grabbing = null
    otherHand = false
    bot.handDrive = null
  }
  function close() {
    stop()
    enabled = false
    hud.hidden = true
    socket.visible = driverMesh.visible = bit.visible = collar.visible = false
    canvas.style.cursor = ''
  }
  function turn(n) {
    const item = engaged
    if (!item || !tool || !touching(item)) return
    const b = item.b
    const old = b.depth
    depth(b, b.depth + Math.sign(n))
    if (b.depth === old) return
    spin += Math.sign(n) * Math.PI * 0.75
    fx.tone(n > 0 ? 360 : 470, n > 0 ? 140 : 230, 0.09)
    if (item.tight ? b.depth === turns : b.depth === 0) {
      engaged = null
      fx.latch()
      if (item.tight) {
        const o = pending?.object || site.cover
        if (bolts.get(o).every((v) => v.depth === turns)) {
          if (pending) lock(pending)
          else {
            site.level = 3
            commit(site, o, 'close')
          }
        }
      }
    }
    save()
    targets()
  }
  function gripAction(item) {
    return ['socket', 'part', 'pickup', 'open', 'close'].includes(item?.kind)
  }
  function touching(item) {
    const l = wrist(gripAction(item) ? -side : side)
    item.local = root.worldToLocal(contact(item.o))
    if (item.kind === 'socket' && load.object.position.distanceTo(contact(item.o)) > 0.32) return false
    return l.position.distanceTo(item.local) < (item.kind === 'screw' ? 0.65 : 0.37)
  }
  function use(item) {
    const { kind, o } = item
    if (kind === 'tool') {
      tool = true
      for (const rack of racks.values()) rack.visible = false
      say('Driver in hand  /  Hold a screw and scroll up')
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
    if (engaged && Math.abs(e.clientX - lastX) > 12) {
      const delta = e.clientX - lastX
      lastX = e.clientX
      turn(delta)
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
      if (item.kind === 'screw' && !tool) return say('Pick up the orange driver first')
      if (!load && Math.abs(item.local.x) > 0.12) side = Math.sign(item.local.x) * (gripAction(item) ? -1 : 1)
      if (item.kind === 'screw') {
        engaged = item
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
      if (engaged) turn(e.deltaY)
      else reach = clamp(reach - Math.sign(e.deltaY) * 0.05, 0.3, 1.04)
    },
    { capture: true, passive: false },
  )
  window.addEventListener('keydown', (e) => {
    if (enabled && e.code === 'AltLeft') {
      e.preventDefault()
      otherHand = true
    }
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'AltLeft') otherHand = false
  })
  window.addEventListener('pointerup', (e) => {
    if (e.button === 0) engaged = null
  })
  window.addEventListener('pointercancel', stop)
  window.addEventListener('blur', stop)
  function before(dt, on, s) {
    if (!on && enabled) close()
    enabled = on
    site = s
    if (!on && !load) {
      bot.handDrive = null
      return null
    }
    if (on) targets()
    hover = on ? pick() : null
    if (engaged && !items.some((a) => a.o === engaged.o)) engaged = null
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
      closed: !!load || gripAction(grabbing?.item),
      tool,
      grabbing: grabbing?.item.kind === 'tool',
    }
    const target = (i) => {
      if (enabled && load && i === side && !active && !otherHand) return V(side * 0.51, 1.105, 0.32)
      if (!enabled || i !== selected)
        return i === -side && load ? V(i * 0.29, 1.21, 0.4) : V(i * 0.39, 1.19, 0.39)
      const dest = aim.clone()
      dest.z -= isDriver ? 0.28 : 0.17
      if (isDriver) dest.x += i * 0.215
      dest.y += isDriver ? -0.045 : 0.04
      dest.z = clamp(dest.z, 0.19, 0.86)
      dest.x = clamp(dest.x, -0.86, 0.86)
      return dest
    }
    return target
  }
  function after(dt) {
    brace()
    if (load) hold()
    if (!enabled) return
    targets()
    hover = pick()
    if (grabbing) {
      const { item } = grabbing
      grabbing.remaining -= dt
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
    const aim = engaged || (!otherHand && hover)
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
    if (aim) hint = aim.label
    if (!tool && aim?.kind === 'screw') hint = 'Pick up the orange driver first'
    if (engaged) hint = touching(engaged) ? 'Thread ' + engaged.b.depth + ' / 4' : 'Move closer'
    const help =
      engaged || aim?.kind === 'screw'
        ? (engaged || aim).tight
          ? 'Hold left + scroll down'
          : 'Hold left + scroll up'
        : 'RMB look   ·   Alt other hand   ·   E external'
    hud.textContent = hint + '   /   ' + help
  }
  function restore(data) {
    if (!data) {
      if (load || placed()) {
        tool = true
        for (const rack of racks.values()) rack.visible = false
      }
      for (const s of sites)
        if (!s.parts && s.level > 0 && s.level < 3) for (const b of bolts.get(s.cover)) depth(b, 0)
      return
    }
    tool = data.tool
    side = data.side || -1
    for (const rack of racks.values()) rack.visible = !tool
    let i = 0
    for (const list of bolts.values()) for (const b of list) depth(b, data.depths[i++] ?? turns)
    if (data.pending && load) seat(release())
    for (const id of data.closed || []) sites[6 + id].cover.position.y = 1.06
  }
  return {
    before,
    after,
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
      if (grabbing.item.kind === 'pickup') return 1.42
      return grabbing.item.local.y < 1.38 && grabbing.item.local.z > 0.74 ? 0.6 : 0
    },
    swap() {
      if (!engaged && !grabbing && !load) side = -side
    },
    save() {
      return {
        tool,
        side,
        pending: !!pending,
        depths: [...bolts.values()].flat().map((b) => b.depth),
        closed: sites.filter((s) => !s.parts && s.level === 2 && s.cover.position.y < 1.4).map((s) => s.id),
      }
    },
    status() {
      return {
        tool,
        side,
        pending: pending?.name,
        targets: items.map((a) => [
          a.kind,
          Math.round(((a.ndc.x + 1) * innerWidth) / 2),
          Math.round(((1 - a.ndc.y) * innerHeight) / 2),
          a.b?.depth,
          a.label,
        ]),
      }
    },
  }
}
