import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { sections } from './structure.js'

const V = (...a) => new T.Vector3(...a)
const chain = ['arm', 'fore', 'hand', 'digits']
const rank = (k) => chain.findIndex((n) => k.startsWith(n))
const vec = (b) => V().copy(b.translation())

// Remove the lost chain from the independent fall solver, including motors.
// The severed assembly now belongs to the persistent yard physics world.
function disconnect(bot, d) {
  const s = bot.fall?.s
  if (!s) {
    d.removedFrom = null
    return
  }
  if (s === d.removedFrom) {
    // Retain the proximal stub in its parent frame while the rest tumbles.
    if (d.stub) {
      const { parent, offset, q } = d.stub
      d.link.node.position.copy(offset).applyQuaternion(parent.quaternion).add(parent.position)
      d.link.node.quaternion.multiplyQuaternions(parent.quaternion, q)
    }
    return
  }
  const link = s.list.find((l) => l.key === d.link.key)
  const parent = bot.fall.nodes[link?.parent?.key]
  if (parent) {
    const inverse = parent.quaternion.clone().invert()
    d.stub = {
      parent,
      offset: d.link.node.position.clone().sub(parent.position).applyQuaternion(inverse),
      q: inverse.multiply(d.link.node.quaternion),
    }
  }
  const cut = new Set(
    s.list.filter((l) => d.keys.includes(l.key.replace(/^digit(-?1):.*/, 'digits$1'))).map((l) => l.body),
  )
  s.springs = s.springs.filter((j) => !cut.has(j.a) && !cut.has(j.b))
  s.list = s.list.filter((l) => !cut.has(l.body))
  for (const b of cut) s.world.removeRigidBody(b)
  d.removedFrom = s
}

// splitWeb already clips triangles exactly at the section plane.
function separate(l, group) {
  const mid = l.bounds.getCenter(V()).y
  const point = V()
  for (const { mesh, geometry, matrix } of l.meshes) {
    const pos = geometry.attributes.position
    const top = [],
      bottom = []
    for (let i = 0; i < pos.count; i += 3) {
      const y = point.fromBufferAttribute(pos, i).applyMatrix4(matrix).y
      ;(y < mid ? bottom : top).push(i, i + 1, i + 2)
    }
    const fragment = new T.Mesh(geometry.clone(), mesh.material)
    fragment.geometry.setIndex(bottom)
    fragment.applyMatrix4(matrix)
    fragment.castShadow = true
    group.add(fragment)
    geometry.setIndex(top)
  }
}
export function armRecovery(bot, scene, world, camera, fx) {
  const lost = new Map()
  bot.missing = new Set()
  let restored = [],
    held = null,
    aim = null
  const clamp = new T.Mesh(
    new T.CylinderGeometry(0.02, 0.029, 1, 10),
    new T.MeshStandardMaterial({ color: 0xb8c3c6, metalness: 0.78, roughness: 0.3 }),
  )
  scene.add(clamp)
  clamp.visible = false
  const origin = (d) => d.link.node.localToWorld(d.link.bounds.getCenter(V()))
  const orientation = (d) => d.link.node.getWorldQuaternion(new T.Quaternion())
  function detach(l, save) {
    const { key, side } = l
    const keys = chain.slice(rank(key)).map((n) => n + side)
    const group = new T.Group()
    const d = { link: l, keys, group, hidden: [], mode: 'loose' }
    const q = orientation(d),
      pivot = origin(d)
    const mid = l.bounds.getCenter(V())
    const cut = new T.Group()
    cut.position.copy(mid).negate()
    group.add(cut)
    separate(l, cut)
    const limb = bot.limbs.find((a) => a.i === side)
    const length = rank(key) === 0 ? 0.81 : rank(key) === 1 ? 0.43 : 0.15
    const mass = rank(key) === 0 ? 5.4 : rank(key) === 1 ? 2.8 : 0.94
    d.mass = mass

    for (const name of chain.slice(rank(key) + 1, 3)) {
      const o = limb[name]
      const copy = o.clone()
      copy.position.copy(o.getWorldPosition(V()).sub(pivot).applyQuaternion(q.clone().invert()))
      copy.quaternion.copy(q).invert().multiply(o.getWorldQuaternion(new T.Quaternion()))
      if (save?.children) {
        const x = save.children[d.hidden.length]
        if (x) {
          copy.position.fromArray(x.p)
          copy.quaternion.fromArray(x.q)
        }
      }
      group.add(copy)
      d.hidden.push(o)
      o.visible = false
    }
    scene.add(group)
    const b = (d.body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setRotation(save?.q || q)
        .setTranslation(...(save?.pos || pivot.toArray()))
        .setLinearDamping(0.47)
        .setAngularDamping(1.2)
        .setCcdEnabled(true),
    ))
    // Approximate each retained piece with a separate collider in the broken frame.
    const centers = [
      V(0, -length * 0.19, 0),
      ...group.children.slice(1).map((o) => V(0, -0.08, 0).applyQuaternion(o.quaternion).add(o.position)),
    ]
    d.grip = centers[0].clone()
    for (const c of centers) {
      world.createCollider(
        R.ColliderDesc.ball(rank(key) === 2 ? 0.069 : 0.113)
          .setTranslation(...c.toArray())
          .setMass(mass / centers.length)
          .setCollisionGroups(0x0004fffd)
          .setRestitution(0.17)
          .setFriction(0.87),
        b,
      )
    }
    const falling = bot.fall?.s.list.find((o) => o.key === key)?.body
    const velocity = falling
      ? V().copy(falling.linvel()).applyQuaternion(bot.root.quaternion)
      : bot.step?.velocity?.clone() || V()
    b.setLinvel(save?.v || velocity.clampLength(0, 3), true)
    b.setAngvel(save?.w || V(side, 0, side * 2), true)
    for (const k of keys) bot.missing.add(k)
    lost.set(side, d)
    disconnect(bot, d)
    if (save?.mode === 'seated') seat(d)
    if (save?.mode === 'held') pick(d)
    if (!save) fx.impact(1.3)
  }
  function release() {
    if (!held) return
    held.mode = 'loose'
    held.body.setGravityScale(1, true)
    held = null
    clamp.visible = false
  }
  function pick(d) {
    const other = -d.link.side
    d.hand = lost.has(other) ? 0 : other
    d.target = null
    d.lift = 0
    held = d
    d.mode = 'held'
    d.body.setGravityScale(0, true)
  }
  function seat(d) {
    if (held === d) release()
    d.mode = 'seated'
    d.link.seam.visible = true
    d.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    d.body.setEnabled(false)
    d.group.visible = false
    for (const m of d.link.meshes) m.geometry.setIndex(null)
    for (const o of d.hidden) o.visible = true
  }
  function remove(d) {
    if (held === d) release()
    for (const key of d.keys) bot.missing.delete(key)
    for (const o of d.hidden) o.visible = true
    world.removeRigidBody(d.body)
    d.group.children[0].children.forEach((o) => o.geometry.dispose())
    d.group.removeFromParent()
    lost.delete(d.link.side)
  }
  function update() {
    for (const d of lost.values()) {
      if (!d.link.p.broken) {
        remove(d)
        continue
      }
      const link = sections(bot).find((l) => l.key === d.link.key)
      if (link !== d.link && link?.seam) {
        const copy = save().find((x) => x.key === link.key)
        remove(d)
        detach(link, copy)
        continue
      }
      disconnect(bot, d)
    }
    for (const l of sections(bot)) {
      if (!/^(arm|fore|hand)-?1$/.test(l.key) || !l.p.broken || !l.seam || lost.has(l.side)) continue
      detach(
        l,
        restored.find((x) => x.key === l.key),
      )
    }
    restored = []
    for (const d of lost.values()) {
      if (d.link.seam) d.link.seam.visible = d.mode === 'seated'
      d.group.position.copy(d.body.translation())
      d.group.quaternion.copy(d.body.rotation())
      if (d.mode !== 'seated') for (const o of d.hidden) o.visible = false
    }
    if (!held) return
    if (bot.fall) {
      release()
      return
    }
    const d = held
    if (d.hand && lost.has(d.hand)) d.hand = 0
    const target = d.hand
      ? bot.limbs.find((a) => a.i === d.hand).hand.localToWorld(V(0, -0.17, 0))
      : bot.body.localToWorld(V(0, 0.27, 0.68))
    const p = d.group.localToWorld(d.grip.clone())
    const base = d.hand ? target : bot.body.localToWorld(V(0, 0.27, 0.28))
    clamp.visible = true
    clamp.position.lerpVectors(base, p, 0.5)
    clamp.scale.y = base.distanceTo(p)
    clamp.quaternion.setFromUnitVectors(V(0, 1, 0), p.clone().sub(base).normalize())
    d.target = target
    if (
      d.mode === 'aligning' &&
      origin(d).distanceTo(vec(d.body)) < 0.035 &&
      orientation(d).angleTo(d.group.quaternion) < 0.13
    ) {
      seat(d)
      fx.latch()
    }
  }
  function step() {
    if (!held?.target) return
    const d = held,
      b = d.body
    const joining = d.mode === 'aligning'
    d.lift += 1 / 60
    if (d.lift < 0.32) return
    const q = joining ? orientation(d) : bot.root.quaternion
    const target = joining ? origin(d) : d.target.clone().sub(d.grip.clone().applyQuaternion(q))
    // Damped magnetic gripper, with bounded acceleration and angular velocity.
    const error = target.sub(vec(b))
    const velocity = V().copy(b.linvel())
    const impulse = error.multiplyScalar(220).addScaledVector(velocity, -28).clampLength(0, 44)
    b.applyImpulse(impulse.multiplyScalar(d.mass / 60), true)
    const delta = q.clone().multiply(new T.Quaternion().copy(b.rotation()).invert())
    b.setAngvel(
      V(delta.x, delta.y, delta.z)
        .multiplyScalar(Math.sign(delta.w) * 22)
        .clampLength(0, 6),
      true,
    )
  }
  function reach() {
    if (!held) return null
    const d = held
    const extend = T.MathUtils.smoothstep(d.lift, 0, 0.4)
    const rise = T.MathUtils.smoothstep(d.lift, 0.46, 1.26)
    const low = extend * (1 - rise)
    const point = bot.root.worldToLocal(vec(d.body)).clamp(V(-0.35, 0.27, 0.23), V(0.35, 0.6, 0.6))
    return {
      bend: 1.16 * low + 0.2 * rise,
      target: (i) => {
        if (i === d.link.side) return V(i * 0.26, 1.14 - 0.41 * low, 0.45)
        return V(i * 0.09, 1.14, 0.54).lerp(point, low)
      },
    }
  }
  function selected(link) {
    const d = lost.get(link?.side)
    return d && d.link.key === link.key && d.mode !== 'seated' ? d : null
  }
  function focus(link, controls) {
    const d = selected(link)
    if (!d) return null
    const center = bot.root.localToWorld(V(0, 0.78, 0))
    const point = vec(d.body)
    const dist = point.distanceTo(bot.root.position)
    const dir = point.clone().sub(center)
    dir.y = 0
    if (dir.length() < 0.1) dir.set(1, 0, 0)
    dir.normalize()
    const offset = V(dir.z, 1, -dir.x)
      .normalize()
      .multiplyScalar(Math.max(3, Math.min(5, dist * 1.6)))
    const look = center.lerp(point, 0.38)
    if (d.mode !== 'loose') {
      look.copy(bot.root.localToWorld(V(0, 1.22, 0.28)))
      offset.copy(V(d.link.side * 0.95, 0.52, 1.75).applyQuaternion(bot.root.quaternion))
    }
    controls.target.copy(look)
    controls.object.position.copy(look).add(offset)
    return look
  }
  function prompt(link, mouse, pressed) {
    aim = null
    const d = selected(link)
    if (!d) return null
    const free = d.mode === 'loose'
    const point = free ? d.group.localToWorld(d.grip.clone()) : origin(d)
    const distance = point.distanceTo(bot.root.position)
    const projected = point.clone().project(camera)
    aim = {
      key: link.key,
      mode: d.mode,
      x: ((1 + projected.x) * innerWidth) / 2,
      y: ((1 - projected.y) * innerHeight) / 2,
      distance,
    }
    if (free && distance > 1.75) return 'Move closer · ' + distance.toFixed(1) + ' m'
    if (d.mode === 'aligning') return 'Aligning fracture faces · F release'
    if (held && held !== d) return 'F release the other part first'
    if (
      pressed &&
      (mouse.distanceTo(new T.Vector2(aim.x, aim.y)) < 34 ||
        mouse.distanceTo(new T.Vector2(aim.x, aim.y - 20)) < 24)
    ) {
      if (free) pick(d)
      else d.mode = 'aligning'
      fx.latch()
    }
    return free ? 'Click the fallen section to grip it' : 'Click the exposed break to seat · F release'
  }
  const save = () =>
    restored.length
      ? restored
      : [...lost.values()].map((d) => ({
          key: d.link.key,
          mode: d === held ? 'held' : d.mode,
          pos: vec(d.body).toArray(),
          q: d.body.rotation(),
          v: d.body.linvel(),
          w: d.body.angvel(),
          children: d.group.children
            .slice(1)
            .map((o) => ({ p: o.position.toArray(), q: o.quaternion.toArray() })),
        }))
  return {
    update,
    step,
    reach,
    focus,
    prompt,
    selected,
    release,
    get held() {
      return held
    },
    save,
    rootBreak: (l) => lost.get(l.side)?.link === l,
    state: () => ({
      aim,
      loose: [...lost.values()].map((d) => ({
        key: d.link.key,
        mode: d.mode,
        hand: d.hand,
        pos: vec(d.body).toArray(),
      })),
    }),
    restore: (data) => {
      restored = data || []
    },
  }
}
