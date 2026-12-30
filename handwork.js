import { Vector3, Raycaster, Plane, MathUtils } from 'three'
const V = (...a) => new Vector3(...a)
const el = (id) => document.getElementById(id)
const project = (p, camera) => {
  const v = p.clone().project(camera)
  return { x: ((1 + v.x) * innerWidth) / 2, y: ((1 - v.y) * innerHeight) / 2 }
}
const place = (node, p) => {
  node.style.left = p.x + 'px'
  node.style.top = p.y + 'px'
}
const names = ['Front guard', 'Left shoulder', 'Right shoulder']

// Work on the actual district meshes. A drag is provisional until the pointer
// releases over a compatible destination. Leaving the view restores its pose.
export function handwork({ bot, scene, camera, fx, commit, exit }) {
  const panel = el('handwork'),
    grab = el('grabPart'),
    receiver = el('partTarget'),
    scrap = el('scrapTarget')
  const ray = new Raycaster()
  const alternatives = names.map((name, i) => {
    const node = document.createElement('div')
    node.className = 'otherPart'
    node.dataset.part = i
    node.title = name
    panel.append(node)
    return node
  })
  let site = null,
    drag = null,
    load = null,
    step = null
  const root = bot.root
  const hand = V(0, 1.095, 0.62)
  const hardpoints = [
    [bot.body, V(0, 0.51, 0.386)],
    [bot.limbs.find((l) => l.i === -1).arm, V(-0.109, 0.126, 0)],
    [bot.limbs.find((l) => l.i === 1).arm, V(0.109, 0.126, 0)],
    [bot.body, V(0, 0.162, 0.302)],
  ]
  function mount(object, index) {
    const [parent, offset] = hardpoints[index]
    parent.add(object)
    object.visible = true
    object.position.copy(offset)
    object.rotation.set(0, 0, index === 1 ? -0.234 : index === 2 ? 0.234 : 0)
  }
  function carry(source, index) {
    const object = source.parts[index]
    load = { source, index, object, name: names[index] || source.part }
    root.add(object)
    object.visible = true
    object.position.copy(hand)
    object.rotation.set(0, 0, 0)
  }
  function release() {
    const part = load
    scene.attach(part.object)
    load = null
    return part
  }
  function reset() {
    if (!drag) return
    const { object, parent, position, rotation } = drag
    parent.add(object)
    object.position.copy(position)
    object.quaternion.copy(rotation)
    drag = null
    panel.classList.remove('dragging')
    receiver.classList.remove('valid')
    scrap.classList.remove('valid')
  }
  function close() {
    reset()
    if (!site) return
    if (load) carry(load.source, load.index)
    root.visible = true
    site = step = null
    panel.hidden = true
    document.body.classList.remove('handsOn')
    exit()
  }
  function open(s) {
    site = s
    document.exitPointerLock?.()
    panel.hidden = false
    document.body.classList.add('handsOn')
    refresh()
  }
  function refresh() {
    const self = load && (load.index < 3 || load.source.id === 0)
    const index = self ? load.index : site.parts?.findIndex((o) => !o.userData.removed)
    const type = self
      ? 'fit'
      : site.parts
        ? index === 3
          ? 'extract'
          : 'remove'
        : ['open', 'install', 'close'][site.level]
    const insert = type === 'install' || self
    const object = insert ? load.object : site.parts ? site.parts[index] : site.cover
    if (self) object.position.set(index === 2 ? -0.38 : 0.38, 0.96, 0.57)
    if (type === 'install') {
      scene.add(object)
      object.rotation.set(0, 0, 0)
      object.position.copy(site.point).add(V(0.48, 0.67, -0.41))
    }
    const label = self
      ? load.name
      : site.parts
        ? names[index] || site.part
        : insert
          ? site.part
          : 'Access panel'
    step = { object, index, type, label }
    el('workName').textContent = self
      ? index === 3
        ? 'UNIT 07   /   BATTERY BAY'
        : 'UNIT 07   /   ARMOR'
      : site.name.toUpperCase() + '   /   ' + (site.level + 1) + ' OF ' + (site.parts ? 4 : 3)
    el('workHint').textContent = {
      remove: 'Drag any marked plate to Scrap or Carry.',
      extract: 'Pull the ' + label.toLowerCase() + ' into your grippers.',
      fit:
        index === 3
          ? 'Drag the cell from your hands into the chest mount.'
          : 'Drag the plate onto the matching armor mount.',
      open: 'Slide the yellow access panel up.',
      install: 'Drag the ' + label.toLowerCase() + ' into the empty socket.',
      close: 'Pull the panel down to latch it and start the machine.',
    }[type]
    grab.setAttribute('aria-label', 'Grab ' + label)
    grab.querySelector('span').textContent = label
    receiver.textContent = {
      remove: 'Carry',
      extract: 'Grippers',
      fit: 'Mount',
      open: 'Open',
      install: 'Socket',
      close: 'Latch',
    }[type]
    scrap.hidden = type !== 'remove'
    draw()
  }
  function draw() {
    if (!site) return
    const { type, object } = step
    const self = type === 'fit'
    root.visible = self
    camera.up.set(0, 1, 0)
    camera.fov = 52
    const range = Math.max(1, 1.18 / camera.aspect)
    const focus = self
      ? root.localToWorld(V(0, 1.28, 0.32))
      : site.point.clone().add(V(0, site.parts ? 1.13 : 1.16, -0.73))
    const offset = self ? V(0, 0.17, 1.47 * range).applyQuaternion(root.quaternion) : V(0, 0.07, 1.83 * range)
    camera.near = offset.length() - 0.63
    camera.position.copy(focus).add(offset)
    camera.lookAt(focus)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const dest = self
      ? hardpoints[step.index][0].localToWorld(hardpoints[step.index][1].clone())
      : site.parts
        ? null
        : site.point.clone().add(V(0, type === 'open' ? 1.75 : 1.06, -0.69))
    step.to = dest
      ? project(dest, camera)
      : { x: innerWidth * (type === 'remove' ? 0.69 : 0.5), y: innerHeight * 0.81 }
    for (const [i, node] of alternatives.entries()) {
      node.hidden = type !== 'remove' || i === step.index || site.parts[i].userData.removed
      if (!node.hidden) place(node, project(site.parts[i].getWorldPosition(V()), camera))
    }
    if (!drag) step.from = project(object.getWorldPosition(V()), camera)
    place(grab, step.from)
    place(receiver, step.to)
    place(scrap, { x: innerWidth * 0.31, y: innerHeight * 0.81 })
  }
  function pointer(e) {
    ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, camera)
  }
  function begin(e) {
    if (!site || drag || e.button !== 0 || e.target.closest('#leaveWork')) return
    pointer(e)
    if (!grab.contains(e.target)) {
      if (step.type === 'remove') {
        const index = alternatives.findIndex((node, i) => {
          const part = site.parts[i]
          if (part.userData.removed) return false
          part.updateWorldMatrix(true, true)
          return node === e.target || ray.intersectObject(part, true).length > 0
        })
        if (index < 0) return
        step.index = index
        step.object = site.parts[index]
        grab.querySelector('span').textContent = names[index]
        grab.setAttribute('aria-label', 'Grab ' + names[index])
      } else {
        step.object.updateWorldMatrix(true, true)
        if (!ray.intersectObject(step.object, true).length) return
      }
    }
    const { object, type } = step
    panel.setPointerCapture(e.pointerId)
    const normal = camera.getWorldDirection(V())
    const plane = new Plane().setFromNormalAndCoplanarPoint(normal, object.getWorldPosition(V()))
    drag = {
      object,
      parent: object.parent,
      position: object.position.clone(),
      rotation: object.quaternion.clone(),
      id: e.pointerId,
      plane,
      start: ray.ray.intersectPlane(plane, V()),
      normal,
      origin: object.getWorldPosition(V()),
      slide: type === 'open' || type === 'close',
    }
    scene.attach(object)
    panel.classList.add('dragging')
    fx.latch()
    e.preventDefault()
  }
  function move(e) {
    if (!drag || drag.id !== e.pointerId) return
    pointer(e)
    const { object, origin, start, normal, plane } = drag
    const delta = ray.ray.intersectPlane(plane, V()).sub(start)
    if (drag.slide) {
      const sign = step.type === 'open' ? 1 : -1
      object.position.copy(origin)
      object.position.z = site.point.z - 0.49
      object.position.y += sign * MathUtils.clamp(delta.y * sign, 0, 0.69)
    } else {
      // Pull the part clear of the chassis before crossing the body.
      // Move toward the lens along the grab ray to preserve the cursor offset.
      const distance = origin.clone().sub(camera.position).dot(normal)
      const lift = step.type === 'remove' ? Math.max(0, distance - camera.near - 0.23) : 0.11
      object.position
        .copy(origin)
        .add(delta)
        .lerp(camera.position, Math.min(lift, delta.length() * 3) / distance)
    }
    const point = project(object.position, camera)
    const near = (target) =>
      Math.hypot(point.x - target.x, point.y - target.y) < MathUtils.clamp(innerHeight * 0.105, 40, 90)
    drag.recycle = !scrap.hidden && near({ x: innerWidth * 0.31, y: innerHeight * 0.81 })
    drag.valid = near(step.to)
    receiver.classList.toggle('valid', drag.valid)
    scrap.classList.toggle('valid', drag.recycle)
  }
  function finish(e) {
    if (!drag || drag.id !== e.pointerId) return
    move(e)
    const { valid, recycle } = drag
    if (!valid && !recycle) {
      fx.tone(155, 76, 0.12)
      reset()
      draw()
      return
    }
    const { type, index, object } = step
    const scrapPoint = object.position.clone()
    reset()
    const source = site
    if (type === 'remove' || type === 'extract') {
      object.userData.removed = true
      source.level++
      if (!recycle) carry(source, index)
      else {
        scene.attach(object)
        object.position.copy(scrapPoint)
      }
    } else if (type === 'fit') {
      release()
      mount(object, index)
    } else {
      if (type === 'install') {
        release()
        object.position.copy(site.point).add(V(0, 1.06, -0.67))
        object.rotation.set(0, 0, 0)
      } else {
        object.position.y = type === 'open' ? 1.75 : 1.06
        object.position.z = site.point.z - 0.49
      }
      source.level++
    }
    fx.latch()
    const leave =
      type === 'fit' ||
      type === 'close' ||
      (type === 'extract' && source.id !== 0) ||
      (type === 'remove' && !recycle)
    if (leave) close()
    commit(source, object, type, index, recycle)
    if (!leave) refresh()
  }
  panel.addEventListener('pointerdown', begin)
  panel.addEventListener('pointermove', move)
  panel.addEventListener('pointerup', finish)
  panel.addEventListener('pointercancel', reset)
  panel.addEventListener('lostpointercapture', reset)
  panel.oncontextmenu = (e) => {
    e.preventDefault()
    close()
  }
  el('leaveWork').onclick = close
  window.addEventListener('blur', reset)
  function wrist() {
    const side = load.index === 2 ? -1 : 1
    if (!drag) return V(side * 0.38, 0.94, 0.48)
    return root.worldToLocal(drag.object.getWorldPosition(V())).add(V(side * 0.09, -0.05, -0.05))
  }
  return {
    wrist,
    mount,
    get active() {
      return !!site
    },
    get load() {
      return load
    },
    get dragging() {
      return !!drag
    },
    get self() {
      return step?.type === 'fit'
    },
    open,
    close,
    draw,
    carry,
    release,
    hand,
  }
}
