import * as T from 'three'
import { sections } from './structure.js'
import { needsRepair, weld } from './metallurgy.js'

export function fieldWelder(bot, scene, camera, canvas, controls, fx, power) {
  bot.playerMetal = true
  const hud = document.createElement('div')
  hud.id = 'welding'
  hud.hidden = true
  hud.innerHTML = '<strong></strong><span></span><small></small>'
  document.body.append(hud)
  const [title, status, hint] = hud.children
  const spark = new T.PointLight(0x64dfff, 0, 0.75)
  const arc = new T.Mesh(
    new T.SphereGeometry(0.008, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  )
  arc.add(spark)
  arc.visible = false
  scene.add(arc)
  const sparks = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(24 * 3), 3)
  sparks.setAttribute('position', positions)
  const shower = new T.Points(
    sparks,
    new T.PointsMaterial({ color: 0xffbb60, size: 0.006, toneMapped: false }),
  )
  shower.frustumCulled = false
  arc.add(shower)
  let oldView
  let pressed = false,
    selected = null,
    targets = [],
    current = null,
    angle = 0
  const mouse = new T.Vector2(-999, -999)
  const damage = () => sections(bot).filter((l) => needsRepair(l.p))
  function pointer(e) {
    mouse.set(e.clientX, e.clientY)
  }
  canvas.addEventListener('pointermove', pointer)
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!bot.inspectMetal || e.button !== 0) return
      e.stopImmediatePropagation()
      pointer(e)
      pressed = true
      canvas.setPointerCapture(e.pointerId)
    },
    true,
  )
  const release = () => {
    pressed = false
  }
  for (const event of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(event, release)
  function toggle(on) {
    if (on) oldView = controls.object.position.clone().sub(controls.target)
    else if (oldView) {
      controls.object.position.copy(controls.target).add(oldView)
      oldView = null
    }
    bot.inspectMetal = on
    selected = null
    arc.visible = false
    targets = []
    pressed = false
    canvas.style.cursor = on ? 'crosshair' : ''
    if (on) document.exitPointerLock?.()
  }
  function next() {
    const parts = damage()
    selected = parts[(parts.indexOf(selected) + 1) % parts.length] || null
    release()
  }
  function focus() {
    if (!bot.inspectMetal) return null
    if (!selected || !needsRepair(selected.p) || !sections(bot).includes(selected)) next()
    if (!selected?.seam) return null
    const { node, targets, out, bounds } = selected
    const center = node.localToWorld(targets[4].clone())
    if (current !== selected) {
      const zoom = T.MathUtils.clamp(bounds.getSize(new T.Vector3()).length() * 1.23, 0.8, 1.52)
      controls.target.copy(center)
      controls.object.position
        .copy(center)
        .addScaledVector(out.clone().transformDirection(node.matrixWorld), zoom)
    }
    current = selected
    return center
  }
  function update(dt, allowed, energy) {
    const list = damage()
    arc.visible = false
    if (!allowed && bot.inspectMetal) toggle(false)
    hud.hidden = !allowed || (!bot.inspectMetal && !list.length)
    hud.classList.toggle('service', !!bot.inspectMetal)
    if (!bot.inspectMetal) {
      current = null
      if (!hud.hidden) title.textContent = 'Frame damage  /  ' + list.length + '   ·   6  Weld'
      return
    }
    targets = []
    const link = selected || sections(bot).reduce((a, b) => (a.p.fatigue > b.p.fatigue ? a : b))
    const { p, key } = link
    const name = key.includes(' ')
      ? key
      : key.replace(/-1$/, ' L').replace(/1$/, ' R').replace('body', 'chassis').replace('fore', 'forearm')
    title.textContent =
      'Arc welder   /   ' +
      name +
      '   ·   ' +
      (p.broken ? 'Fractured' : p.crack ? 'Cracked' : p.set ? 'Bent' : needsRepair(p) ? 'Fatigued' : 'Sound')
    status.textContent =
      Math.round(p.stress) +
      ' MPa   ·   Fatigue ' +
      Math.round(p.fatigue * 100) +
      '%   ·   Crack ' +
      (p.depth * p.crack * 1000).toFixed(1) +
      ' mm'
    hint.textContent = list.length
      ? 'Hold LMB and trace orange seam   ·   Tab next   ·   6 exit'
      : 'No repairs needed   ·   6 exit'
    if (!selected?.seam) return
    camera.updateMatrixWorld()
    const rect = canvas.getBoundingClientRect()
    const normal = link.out.clone().transformDirection(link.node.matrixWorld)
    let nearest = Infinity,
      index = -1,
      point
    for (const [i, t] of link.targets.entries()) {
      const world = link.node.localToWorld(t.clone())
      const screen = world.clone().project(camera)
      const xy = new T.Vector2(
        rect.left + ((1 + screen.x) * rect.width) / 2,
        rect.top + ((1 - screen.y) * rect.height) / 2,
      )
      const d = mouse.distanceTo(xy)
      targets.push([xy.x, xy.y, p.bead[i]])
      if (
        d < nearest &&
        screen.z < 1 &&
        screen.z > -1 &&
        normal.dot(camera.position.clone().sub(world)) > 0
      ) {
        nearest = d
        index = i
        point = world
      }
    }
    if (!pressed || nearest > Math.max(15, rect.height * 0.046)) return
    if (energy <= 0) {
      hint.textContent = 'Battery empty   ·   Recharge before welding'
      return
    }
    if (p.bead[index] >= 1) return
    arc.visible = true
    arc.position.copy(point)
    angle += dt
    spark.intensity = 0.48 + 0.22 * Math.sin(angle * 151)
    for (let i = 0; i < positions.count; i++) {
      const t = (angle + i * 0.037) % 0.19
      positions.setXYZ(i, t * Math.sin(i * 9), t * (0.5 + Math.cos(i * 3)) - 4.9 * t * t, t * Math.sin(i * 5))
    }
    positions.needsUpdate = true
    power.adjust(-0.24 * dt)
    if (weld(p, index, dt)) {
      fx.latch()
      release()
      selected = null
      targets = []
    }
  }
  return {
    toggle,
    next,
    focus,
    update,
    get active() {
      return !!bot.inspectMetal
    },
    get arc() {
      return arc.visible
    },
    state: () => ({
      active: !!bot.inspectMetal,
      selected: selected?.key,
      targets,
      damage: damage().map((l) => l.key),
      parts: bot.metal,
      pace: bot.structuralPace,
    }),
  }
}
