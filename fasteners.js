import { Quaternion, RingGeometry } from 'three'
import { V, group, cyl, box, mesh, steel, mat } from './parts.js'
import { pitch, travel, fullAngle, threadMesh, initialize } from './thread-contact.js'
export { pitch, travel, fullAngle, driveThread } from './thread-contact.js'
const tau = 2 * Math.PI
const axis = V(0, 0, 1)
const shaftRotation = new Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)
const toVec = (v) => [v.x, v.y, v.z]
export function fasteners({ world, R, scene, amber, dark, loose, fx }) {
  const pool = [],
    holes = [],
    bag = [],
    free = new Set()
  let held = null
  const damaged = mat(0xb64920, 0.76, 0.42, { emissive: 0x491400 })
  const liner = threadMesh(true)
  const template = group(scene)
  const shaft = group(template)
  shaft.name = 'shaft'
  cyl(shaft, steel, 0, 0, -0.0305, 0.0092, 0.041, 'z', 24)
  mesh(shaft, threadMesh(), steel).name = 'thread'
  const cap = group(template)
  cap.name = 'cap'
  cyl(cap, amber, 0, 0, 0, 0.026, 0.023, 'z', 6).name = 'hex'
  cyl(cap, dark, 0, 0, 0.012, 0.014, 0.003, 'z', 6)
  box(cap, steel, 0, 0, 0.014, 0.021, 0.004, 0.003)
  template.removeFromParent()
  const rim = new RingGeometry(0.012, 0.029, 24)
  const debris = [],
    scrapped = []
  let replaced = 0
  function newBolt() {
    const object = template.clone()
    const bolt = { id: pool.length, object, head: object.getObjectByName('hex') }
    pool.push(bolt)
    return bolt
  }
  function sync(h) {
    const object = h.bolt.object
    const tilt = h.tilt || 0
    object.position.set(0.051 * Math.sin(tilt), 0, 0.051 * Math.cos(tilt) - h.advance)
    object.rotation.set(0, tilt, -h.angle, 'YXZ')
    h.rim.visible = false
    const broken = h.failure === 'broken'
    object.getObjectByName('cap').visible = !broken
    object.getObjectByName('thread').visible = h.failure !== 'stripped'
    h.pilotMark.visible = broken
    h.pilotMark.scale.setScalar(0.25 + 0.75 * h.pilot)
    h.pilotMark.position
      .copy(object.position)
      .addScaledVector(axis.clone().applyQuaternion(object.quaternion), -0.009)
    h.bolt.head.material = h.failure ? damaged : h.angle === fullAngle ? amber : steel
  }
  function insert(h, bolt, angle, tilt = 0) {
    h.bolt = bolt
    initialize(h, angle, tilt)
    h.seat.add(bolt.object)
    bolt.object.visible = true
    sync(h)
  }
  function hole(part, xyz) {
    const seat = group(part, ...xyz)
    const ring = mesh(seat, rim, loose, 0, 0, 0.002)
    const bore = mesh(seat, liner, steel)
    const pilotMark = cyl(seat, dark, 0, 0, 0, 0.006, 0.002, 'z', 12)
    const bolt = newBolt()
    const h = { seat, rim: ring, bore, pilotMark, repair: 0 }
    holes.push(h)
    insert(h, bolt, fullAngle)
    return h
  }
  function clear(h) {
    h.rim.visible = true
    h.pilotMark.visible = false
    initialize(h, 0)
    h.bolt = null
  }
  // Broken heads and spent shanks stay in the district as inert debris.
  function fragment(kind, object, state) {
    const mesh = object.clone()
    scene.add(mesh)
    mesh.position.fromArray(state.p)
    mesh.quaternion.fromArray(state.q)
    const p = mesh.position
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation(mesh.quaternion)
        .setLinvel(...state.v)
        .setAngvel(V(...state.w))
        .setCcdEnabled(true)
        .setAngularDamping(1.3),
    )
    const head = kind === 'cap'
    world.createCollider(
      R.ColliderDesc.cylinder(head ? 0.012 : 0.02, head ? 0.024 : 0.011)
        .setRotation(shaftRotation)
        .setTranslation(0, 0, head ? 0 : -0.03)
        .setMass(head ? 0.218 : 0.118)
        .setCollisionGroups(0x0004fffd),
      body,
    )
    debris.push({ kind, mesh, body })
  }
  function detach(h, kind) {
    const o = h.bolt.object
    const q = o.getWorldQuaternion(new Quaternion()),
      dir = axis.clone().applyQuaternion(q)
    fragment(kind, o.getObjectByName(kind), {
      p: o.getWorldPosition(V()).addScaledVector(dir, 0.02).toArray(),
      q: q.toArray(),
      v: dir.multiplyScalar(0.55).toArray(),
      w: [5, 9, 16],
    })
  }
  function damage(h) {
    if (h.failure === 'broken') detach(h, 'cap')
    sync(h)
  }
  function extract(h) {
    const broken = h.failure === 'broken'
    if (!broken) detach(h, 'cap')
    detach(h, 'shaft')
    scrapped.push(h.bolt.id)
    h.bolt.object.removeFromParent()
    clear(h)
    h.repair = broken ? 0 : 1
    h.rim.material = h.repair ? damaged : loose
    h.bore.material = h.repair ? damaged : steel
    h.bore.visible = !h.repair
  }
  function tap(h, amount) {
    h.repair = Math.max(0, h.repair - amount)
    if (!h.repair) {
      h.rim.material = loose
      h.bore.material = steel
      h.bore.visible = true
    }
  }
  function spare() {
    if (held || replaced >= scrapped.length) return false
    const bolt = newBolt()
    scene.add(bolt.object)
    replaced++
    return take(bolt)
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
  function place(h, tilt = 0) {
    if (!held || h.bolt || h.repair) return false
    insert(h, held, 0.25 * tau, tilt)
    held = null
    return true
  }
  function aligned(h, tilt = 0) {
    if (!held) return false
    const tip = held.object.localToWorld(V(0, 0, -0.051))
    return (
      tip.distanceTo(h.seat.getWorldPosition(V())) < 0.004 &&
      held.object.quaternion.angleTo(
        h.seat
          .getWorldQuaternion(new Quaternion())
          .multiply(new Quaternion().setFromAxisAngle(V(0, 1, 0), tilt)),
      ) < 0.09
    )
  }
  function update(palm, dt, target, tilt = 0) {
    for (const d of debris) {
      d.mesh.position.copy(d.body.translation())
      d.mesh.quaternion.copy(d.body.rotation())
    }
    if (held) {
      const grasp = palm.localToWorld(V(0, -0.175, 0))
      const q = palm.getWorldQuaternion(new Quaternion()).multiply(shaftRotation)
      const bore = target?.seat.getWorldPosition(V())
      // The magnetic jaws guide the tip only inside the wrist envelope.
      if (bore && bore.distanceTo(palm.getWorldPosition(V())) < 0.37) {
        const normal = target.seat
          .getWorldQuaternion(new Quaternion())
          .multiply(new Quaternion().setFromAxisAngle(V(0, 1, 0), tilt))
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
      holes: holes.map((h) =>
        h.bolt ? [h.bolt.id, h.angle, h.advance, h.tilt, h.failure, h.damage, h.pilot] : null,
      ),
      repairs: holes.map((h) => h.repair),
      scrapped: [...scrapped],
      replaced,
      fragments: debris.map(({ kind, body }) => ({
        kind,
        p: toVec(body.translation()),
        q: new Quaternion().copy(body.rotation()).toArray(),
        v: toVec(body.linvel()),
        w: toVec(body.angvel()),
      })),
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
    replaced = data?.replaced || 0
    for (let i = 0; i < replaced; i++) newBolt()
    scrapped.push(...(data?.scrapped || []))
    for (const d of data?.fragments || []) fragment(d.kind, template.getObjectByName(d.kind), d)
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
      const h = holes[i]
      h.repair = data.repairs?.[i] || 0
      if (h.repair) {
        h.rim.material = h.bore.material = damaged
        h.bore.visible = false
      }
      if (entry) {
        const [id, angle, advance, tilt, failure, damage, pilot] = entry
        insert(h, pool[id], angle, tilt)
        if (advance != null) {
          Object.assign(h, { advance, failure, damage, pilot })
          sync(h)
        }
      }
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
    damage,
    extract,
    tap,
    spare,
    get spares() {
      return scrapped.length - replaced
    },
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
        scrapped: scrapped.length,
        replacements: replaced,
        fragments: debris.length,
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
