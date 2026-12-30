import { CatmullRomCurve3, TubeGeometry, Quaternion, RingGeometry } from 'three'
import { V, group, cyl, box, mesh, steel } from './parts.js'

// SI units. The screw is a single-start right-hand 60 degree V thread.
// Axial advance is constrained to pitch * angle / (2 pi). The final
// fraction of a turn compresses the joint under the head.
const tau = 2 * Math.PI
export const pitch = 0.0045,
  travel = 0.036,
  fullAngle = (tau * travel) / pitch
const radius = 0.0105,
  lead = pitch / (tau * radius)
export function threadLoad(angle, direction, stationary = false, friction = 0.155) {
  const penetration = (angle * pitch) / tau
  const preload = 2.8e6 * Math.max(0, penetration - (travel - 0.00078))
  const mu = friction * (stationary ? 1.18 : 1)
  const flank = mu / Math.cos(Math.PI / 6)
  const slope = (flank + direction * lead) / (1 - direction * flank * lead)
  const torque = (preload + 58) * radius * slope + preload * 0.017 * mu
  return { preload, torque }
}

// Reflected inertia and linear torque-speed characteristic of the geared
// driver. Static breakaway and moving friction are evaluated separately.
export function driveThread(thread, dt, command, friction = 0.155) {
  const n = Math.max(1, Math.ceil(dt * 1200))
  const h = dt / n
  for (let i = 0; i < n; i++) {
    const w = thread.omega
    const motor = command * 14 - 0.14 * w
    const direction = Math.sign(w || motor)
    const { torque, preload } = threadLoad(thread.angle, direction, !w, friction)
    thread.preload = preload
    thread.torque = torque
    if (!w && Math.abs(motor) <= torque) continue
    let next = w + ((motor - direction * torque) * h) / 0.0028
    if (w * next < 0) next = 0
    thread.angle += (w + next) * 0.5 * h
    thread.omega = next
    if (thread.angle <= 0 || thread.angle >= fullAngle) {
      thread.angle = Math.max(0, Math.min(fullAngle, thread.angle))
      thread.preload = threadLoad(thread.angle, direction).preload
      return thread.angle === 0 ? -1 : 1
    }
  }
  return 0
}

const axis = V(0, 0, 1)
const shaftRotation = new Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)
const toVec = (v) => [v.x, v.y, v.z]
export function fasteners({ world, R, scene, amber, dark, loose, fx }) {
  const pool = [],
    holes = [],
    bag = [],
    free = new Set()
  let held = null
  const helix = new TubeGeometry(
    new CatmullRomCurve3(
      Array.from({ length: 129 }, (_, i) => {
        const a = (fullAngle * i) / 128
        return V(radius * Math.cos(a), radius * Math.sin(a), -0.049 + (pitch * a) / tau)
      }),
    ),
    128,
    0.0015,
    5,
    false,
  )
  const template = group(scene)
  cyl(template, steel, 0, 0, -0.0305, 0.0097, 0.041, 'z', 16)
  mesh(template, helix, steel)
  cyl(template, amber, 0, 0, 0, 0.026, 0.023, 'z', 6).name = 'hex'
  cyl(template, dark, 0, 0, 0.012, 0.014, 0.003, 'z', 6)
  box(template, steel, 0, 0, 0.014, 0.021, 0.004, 0.003)
  template.removeFromParent()
  const rim = new RingGeometry(0.013, 0.029, 20)
  function sync(h) {
    const object = h.bolt.object
    object.position.set(0, 0, 0.015 + travel - (h.angle * pitch) / tau)
    object.rotation.set(0, 0, -h.angle)
    h.rim.visible = false
    h.bolt.head.material = h.angle === fullAngle ? amber : steel
  }
  function insert(h, bolt, angle) {
    h.bolt = bolt
    h.angle = angle
    h.omega = 0
    h.torque = 0
    h.preload = threadLoad(angle, 1).preload
    h.seat.add(bolt.object)
    bolt.object.visible = true
    sync(h)
  }
  function hole(part, xyz) {
    const seat = group(part, ...xyz)
    cyl(seat, dark, 0, 0, 0, 0.032, 0.011, 'z', 18)
    const ring = mesh(seat, rim, loose, 0, 0, 0.006)
    const object = template.clone()
    const bolt = { id: pool.length, object, head: object.getObjectByName('hex') }
    pool.push(bolt)
    const h = { seat, rim: ring }
    holes.push(h)
    insert(h, bolt, fullAngle)
    return h
  }
  function clear(h) {
    h.rim.visible = true
    h.angle = h.omega = h.preload = h.torque = 0
    h.bolt = null
  }
  function scatter(bolt, v, w) {
    scene.attach(bolt.object)
    bolt.object.visible = true
    bolt.head.material = loose
    const p = bolt.object.position
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation(bolt.object.quaternion)
        .setLinvel(...v)
        .setAngvel(V(...w))
        .setCcdEnabled(true)
        .setLinearDamping(0.12)
        .setAngularDamping(0.85),
    )
    // Offset shaft and heavier head give an eccentric roll on impact.
    const add = (r, length, z, mass) =>
      world.createCollider(
        R.ColliderDesc.cylinder(length / 2, r)
          .setRotation(shaftRotation)
          .setTranslation(0, 0, z)
          .setMass(mass)
          .setFriction(0.47)
          .setRestitution(0.28)
          .setCollisionGroups(0x0004fffd),
        body,
      )
    add(0.024, 0.023, 0, 0.218)
    add(0.0118, 0.04, -0.031, 0.118)
    bolt.body = body
    bolt.lastY = v[1]
    free.add(bolt)
  }
  function take(bolt) {
    if (held) return false
    if (free.delete(bolt)) {
      world.removeRigidBody(bolt.body)
      bolt.body = null
    }
    held = bolt
    bolt.object.visible = true
    bolt.head.material = loose
    return true
  }
  function eject(h, catching) {
    const bolt = h.bolt
    const omega = -h.omega
    scene.attach(bolt.object)
    const dir = axis.clone().applyQuaternion(bolt.object.quaternion)
    clear(h)
    if (catching && take(bolt)) return true
    scatter(bolt, toVec(dir.clone().multiplyScalar((omega * pitch) / tau)), toVec(dir.multiplyScalar(omega)))
    return false
  }
  function pocket() {
    if (held) {
      held.object.visible = false
      bag.push(held)
      held = null
    } else if (bag.length) take(bag.pop())
    else return false
    return true
  }
  function drop() {
    if (!held) return
    scatter(held, [0, 0, 0], [0, 0, 0])
    held = null
  }
  function place(h) {
    if (!held || h.bolt) return false
    insert(h, held, 0.25 * tau)
    held = null
    return true
  }
  function aligned(h) {
    if (!held) return false
    const tip = held.object.localToWorld(V(0, 0, -0.051))
    return (
      tip.distanceTo(h.seat.getWorldPosition(V())) < 0.004 &&
      held.object.quaternion.angleTo(h.seat.getWorldQuaternion(new Quaternion())) < 0.09
    )
  }
  function update(palm, dt, target) {
    if (held) {
      const grasp = palm.localToWorld(V(0, -0.175, 0))
      const q = palm.getWorldQuaternion(new Quaternion()).multiply(shaftRotation)
      const bore = target?.seat.getWorldPosition(V())
      // The magnetic jaws guide the tip only inside the wrist envelope.
      if (bore && bore.distanceTo(palm.getWorldPosition(V())) < 0.37) {
        const normal = target.seat.getWorldQuaternion(new Quaternion())
        const entry = bore.addScaledVector(axis.clone().applyQuaternion(normal), 0.051)
        held.object.position.lerp(entry, 1 - Math.exp(-32 * dt))
        held.object.quaternion.rotateTowards(normal, dt * 16)
      } else {
        held.object.position.copy(grasp)
        held.object.quaternion.copy(q)
      }
    }
    for (const bolt of free) {
      const body = bolt.body
      bolt.object.position.copy(body.translation())
      bolt.object.quaternion.copy(body.rotation())
      const speed = body.linvel().y
      if (bolt.lastY < -1.1 && speed - bolt.lastY > 1) fx.tone(1840, 840, 0.075, 0.037)
      bolt.lastY = speed
    }
  }
  function pulse(pos) {
    for (const { body } of free) {
      const toward = pos.clone().sub(body.translation())
      toward.y = 0
      if (toward.length() < 5) {
        toward.normalize().multiplyScalar(0.46)
        toward.y = 0.32
        body.applyImpulse(toward, true)
      }
    }
  }
  function save() {
    return {
      holes: holes.map((h) => (h.bolt ? [h.bolt.id, h.angle] : null)),
      bag: bag.map((b) => b.id),
      held: held?.id,
      free: Array.from(free, ({ id, body }) => ({
        id,
        p: toVec(body.translation()),
        q: new Quaternion().copy(body.rotation()).toArray(),
        v: toVec(body.linvel()),
        w: toVec(body.angvel()),
      })),
    }
  }
  function restore(data, oldDepths) {
    for (const bolt of pool) {
      scene.add(bolt.object)
      bolt.object.visible = false
    }
    holes.forEach(clear)
    if (!data) {
      // Captive fasteners from old saves become individual pocketed screws.
      holes.forEach((h, i) => {
        const fraction = oldDepths[i] / 4
        if (fraction > 0) insert(h, pool[i], fraction * fullAngle)
        else bag.push(pool[i])
      })
      return
    }
    data.holes.forEach((entry, i) => {
      if (entry) insert(holes[i], pool[entry[0]], entry[1])
    })
    for (const id of data.bag) bag.push(pool[id])
    if (data.held != null) take(pool[data.held])
    for (const { id, p, q, v, w } of data.free) {
      const bolt = pool[id]
      bolt.object.position.fromArray(p)
      bolt.object.quaternion.fromArray(q)
      scatter(bolt, v, w)
    }
  }
  return {
    hole,
    sync,
    eject,
    place,
    take,
    pocket,
    drop,
    update,
    aligned,
    pulse,
    save,
    restore,
    free,
    get held() {
      return held
    },
    get count() {
      return bag.length
    },
    status() {
      return {
        pocket: bag.length,
        held: held?.id,
        loose: Array.from(free, (b) => ({
          id: b.id,
          p: b.object.position.toArray(),
          v: toVec(b.body.linvel()),
          w: toVec(b.body.angvel()),
        })),
        installed: holes.filter((h) => h.bolt).length,
      }
    },
  }
}
