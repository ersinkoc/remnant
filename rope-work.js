import * as T from 'three'
import { Cord, Rigger, floor } from './cord.js'
import { V, box, cyl, group, steel, iron, black, amber, cyan, mat, label } from './parts.js'
import { pose } from './robot.js'
const up = V(0, 1, 0)
function between(o, a, b) {
  const d = b.clone().sub(a)
  o.position.lerpVectors(a, b, 0.5)
  o.scale.y = Math.max(0.001, d.length())
  o.quaternion.setFromUnitVectors(up, d.normalize())
}
export function ropeWork(scene, bot) {
  const district = scene,
    visitor = bot
  const root = group(scene),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.02, 16)
  const panel = document.getElementById('cordPanel')
  const orange = mat(0xe99833, 0.23, 0.54)
  const ends = [cyan, amber]
  const cord = new Cord()
  const chain = cord.nodes
  const shadowMat = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    color: 0x020912,
  })
  const shadows = chain.slice(1).map(() => cyl(root, shadowMat, 0, 0, 0, 0.012, 1, 'y', 8))
  for (const o of shadows) {
    o.castShadow = false
    o.receiveShadow = false
  }
  const fibre = chain.slice(1).map(() => cyl(root, orange, 0, 0, 0, 0.0127, 1, 'y', 12))
  const beads = chain.map((n, j) => {
    const o = new T.Mesh(
      new T.SphereGeometry(j && j < chain.length - 1 ? 0.0127 : 0.019, 12, 8),
      !j ? cyan : j === chain.length - 1 ? amber : orange,
    )
    root.add(o)
    o.castShadow = true
    return o
  })
  const tools = ends.map((colour, i) => {
    const wrist = group(root)
    cyl(wrist, iron, 0, 0.081, 0, 0.038, 0.069)
    cyl(wrist, colour, 0, 0.099, 0, 0.039, 0.011)
    for (const side of [-1, 1]) box(wrist, steel, side * 0.022, 0.028, 0, 0.011, 0.05, 0.024, 0.004)
    const strut = cyl(root, steel, 0, 0, 0, 0.012, 1)
    const ring = new T.Mesh(new T.RingGeometry(0.031, 0.035, 28), colour)
    ring.rotation.x = -Math.PI / 2
    root.add(ring)
    return { wrist, strut, ring }
  })
  let active = false,
    drag = null,
    selected = 1,
    ai = null,
    previous,
    aspect = 1
  const view = () => {
    const size = Math.max(0.79, 1.05 / aspect)
    cam.left = -size * aspect
    cam.right = size * aspect
    cam.top = size
    cam.bottom = -size
    cam.position.copy(root.position).add(V(0, 3.8, 0.29))
    cam.lookAt(root.position)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  root.visible = false
  function release() {
    cord.release(0)
    cord.release(1)
    drag = null
  }
  function toggle(value) {
    if (value === active) return
    active = root.visible = value
    document.getElementById('atlas').classList.toggle('cordMode', active)
    panel.hidden = !active
    release()
    ai = null
    cord.air = false
    if (active) {
      previous = bot.root.rotation.y
      root.position.copy(bot.root.position).add(V(0, 0.04, -1.02))
      view()
    } else {
      bot.root.rotation.set(0, previous, 0)
      bot.step = null
    }
  }
  function project(p) {
    const p2 = p.clone().add(root.position).project(cam)
    return [(1 + p2.x) / 2, (1 - p2.y) / 2]
  }
  function pointer(e) {
    if (!active) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width,
      y = (e.clientY - rect.top) / rect.height
    const pick = (h) => {
      const ray = new T.Raycaster()
      ray.setFromCamera(new T.Vector2(2 * x - 1, 1 - 2 * y), cam)
      return ray.ray.intersectPlane(new T.Plane(up, -root.position.y - h), V()).sub(root.position)
    }
    if (e.type === 'wheel') {
      if (ai && !ai.done) return
      const g = cord.hands[selected]
      if (g) cord.move(selected, g.target.clone().add(V(0, -Math.sign(e.deltaY) * 0.035, 0)))
      return
    }
    if (e.type === 'pointerdown') {
      if (e.button === 1) {
        release()
        ai = null
        return
      }
      if (ai && !ai.done) return
      ai = null
      selected = e.button === 2 ? 1 : 0
      let nearest = -1,
        best = 42
      chain.forEach(({ p }, j) => {
        const [px, py] = project(p)
        const d = Math.hypot((px - x) * rect.width, (py - y) * rect.height)
        if (d < best) {
          nearest = j
          best = d
        }
      })
      const grip = cord.hands[selected]
      if (!grip && (nearest < 0 || !cord.grab(selected, nearest))) return
      drag = { id: e.pointerId, x, y, release: !!grip, moved: false }
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    if (drag?.id !== e.pointerId) return
    if (e.type === 'pointermove' && Math.hypot(x - drag.x, y - drag.y) > 0.003) {
      drag.moved = true
      const h = cord.hands[selected].target.y
      cord.move(selected, pick(h))
    }
    if (e.type === 'pointerup' || e.type === 'pointercancel') {
      if (!drag.moved && drag.release) cord.release(selected)
      drag = null
    }
  }
  function key(code) {
    if (code === 'Space') {
      ai = null
      release()
      cord.air = false
    }
    if (code === 'KeyB') {
      cord.air = !cord.air
      if (ai) {
        release()
        ai = null
      }
    }
    if (code === 'KeyH') {
      cord.air = false
      release()
      ai = ai && !ai.done ? null : new Rigger(cord)
    }
    if (code === 'Tab') selected = 1 - selected
    if (code === 'KeyZ' || code === 'KeyX') {
      if (ai && !ai.done) return
      cord.release(code === 'KeyZ' ? 0 : 1)
      drag = null
    }
  }
  function tick(t, dt) {
    ai?.tick(dt)

    document.getElementById('cordAir').setAttribute('aria-pressed', String(cord.air))
    cord.tick(dt)

    bot.root.rotation.set(0, Math.PI, 0, 'YXZ')
    bot.step = null
    const target = (i) => {
      const g = cord.hands[i]
      return g ? chain[g.index].p.clone() : V((i * 2 - 1) * 0.49, 0.045, 0.535)
    }
    pose(
      bot,
      t,
      0,
      0,
      0.94,
      (sign) => {
        const i = sign === 1 ? 0 : 1
        const p = target(i)
        return V(-p.x, p.y + 0.26, 1.02 - p.z - 0.08)
      },
      1,
      dt,
    )
    for (let i = 0; i < chain.length; i++) {
      beads[i].position.copy(chain[i].p)
      if (i) {
        between(fibre[i - 1], chain[i - 1].p, chain[i].p)
        const flat = (p) => V(p.x + 0.14 * p.y, 0.002, p.z + 0.12 * p.y)
        between(shadows[i - 1], flat(chain[i - 1].p), flat(chain[i].p))
        shadows[i - 1].scale.z = 0.08
      }
    }
    for (const [i, tool] of tools.entries()) {
      const { wrist, strut, ring } = tool
      const p = target(i),
        g = cord.hands[i]
      const palm = bot.limbs.find((l) => l.i === (i ? -1 : 1)).hand.position
      const home = V(-palm.x, palm.y - 0.04, 1.02 - palm.z)
      wrist.visible = strut.visible = !!g
      if (g) {
        wrist.position.copy(p)
        between(strut, home, p.clone().add(V(0, 0.11, 0)))
      }
      ring.visible = !!g && selected === i
      ring.position.copy(p)
      ring.position.y = 0.007
    }
    const detail = (i) => {
      const g = cord.hands[i]
      return g ? Math.round((chain[g.index].p.y - floor) * 100) + ' cm up' : 'Open'
    }
    const info = [
      cord.knotted ? 'Overhand pattern' : cord.cross.length ? 'Crossed' : 'Open line',
      cord.cross.length + ' crossings',
      ai?.label || 'H · Auto untie',
      detail(0),
      detail(1),
    ]
    for (const [i, e] of [...panel.querySelectorAll('[data-cord]')].entries())
      if (e.textContent !== info[i]) e.textContent = info[i]
    panel.dataset.hand = selected
  }
  return {
    moveTo(home, player) {
      scene = home || district
      bot = player || visitor
      scene.add(root)
    },
    toggle,
    get cord() {
      return cord
    },
    key,
    pointer,
    tick,
    get active() {
      return active
    },
    draw(renderer, source) {
      aspect = source.aspect
      view()
      renderer.render(scene, cam)
    },
    save() {
      return { active, nodes: cord.save(), time: cord.time }
    },
    restore(data) {
      if (!data) return
      for (const [i, p] of data.nodes.entries()) {
        chain[i].p.fromArray(p)
        chain[i].old.copy(chain[i].p)
      }
      cord.time = data.time || 0
      toggle(data.active)
    },
    state() {
      return active
        ? {
            nodes: cord.save(),
            screen: chain.map((n) => project(n.p)),
            grips: cord.hands.map((g) => g?.index ?? null),
            crossings: cord.cross.length,
            knotted: cord.knotted,
            air: cord.air,
            ai: ai?.label,
          }
        : null
    },
  }
}
