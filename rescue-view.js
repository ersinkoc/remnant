import { applyRecovery, recoverySite } from './recovery-physics.js'
import { approachPath } from './player-rescue.js'
import * as T from 'three'
import { V, group, box, cyl, steel, iron, black, amber, cyan, yellow } from './parts.js'
import { pose, outfit, recoveryHands } from './robot.js'
import { attachMobility } from './mobility.js'
import { rescueState } from './rescue.js'
const pi = Math.PI,
  smooth = T.MathUtils.smoothstep
const up = V(0, 1, 0)
function connect(o, a, b) {
  const v = b.clone().sub(a)
  o.position.lerpVectors(a, b, 0.5)
  o.scale.y = Math.max(0.001, v.length())
  o.quaternion.setFromUnitVectors(up, v.normalize())
}
function approach(p, x, z, distance) {
  const dx = x - p.x,
    dz = z - p.z
  const angle = Math.atan2(dx, dz)
  const k = Math.min(1, distance / Math.max(0.001, Math.hypot(dx, dz)))
  p.x += k * dx
  p.z += k * dz
  return angle
}

export function rescueView(base, city, personal = false, obstacles = []) {
  function local(m, x, y, z) {
    return personal ? V(m.px + x * m.dx - z * m.dz, y, m.pz + x * m.dz + z * m.dx) : V(x, y, z)
  }
  const root = group(base)
  const cables = Array.from({ length: 8 }, () => cyl(root, steel, 0, 0, 0, 0.022, 1))
  const latch = group(root)
  box(latch, iron, 0, 0, 0, 0.135, 0.064, 0.42, 0.015)
  for (const z of [-0.15, 0.15]) box(latch, yellow, 0, 0.034, z, 0.11, 0.026, 0.067)
  const guide = cyl(root, steel, 0, 0, 0, 0.014, 1)
  const guideTip = box(root, cyan, 0, 0, 0, 0.056, 0.046, 0.054, 0.009)
  const picker = cyl(root, steel, 0, 0, 0, 0.019, 1)
  const tip = group(root)
  cyl(tip, black, 0, 0.063, 0, 0.046, 0.078)
  for (const i of [-1, 1]) box(tip, yellow, i * 0.035, 0.015, 0, 0.014, 0.078, 0.042)
  const lead = cyl(root, yellow, 0, 0, 0, 0.016, 1)
  const spool = group(root)
  box(spool, iron, 0, 0, 0, 0.38, 0.28, 0.44, 0.03)
  cyl(spool, yellow, 0, 0.08, 0, 0.137, 0.49, 'z')
  for (const s of [-1, 1]) cyl(spool, black, 0, 0.08, s * 0.22, 0.165, 0.04, 'z')
  const fault = group(root)
  box(fault, black, 0, 0, 0, 0.25, 0.125, 0.23, 0.016)
  const chip = box(fault, amber, 0, 0.072, 0, 0.195, 0.037, 0.168, 0.007)
  const beacon = new T.PointLight(0xff5e21, 0, 3)
  fault.add(beacon)
  const stripes = []
  for (let i = 0; i < 2; i++) {
    const kit = group(root)
    box(kit, yellow, 0, 0, 0, 0.41, 0.38, 0.16, 0.03)
    box(kit, black, 0, 0, -0.09, 0.34, 0.29, 0.03)
    box(kit, cyan, 0, 0, -0.115, 0.21, 0.057, 0.017)
    box(kit, cyan, 0, 0, -0.115, 0.057, 0.21, 0.017)
    stripes.push(kit)
  }
  const lamp = box(root, cyan, 0, 0, 0, 0.11, 0.08, 0.19, 0.014)
  const sparks = Array.from({ length: 10 }, () => box(root, amber, 0, 0, 0, 0.013, 0.043, 0.013))
  const rings = [0, 1].map(() => {
    const o = new T.Mesh(
      new T.RingGeometry(0.93, 1, 44),
      new T.MeshBasicMaterial({ color: 0xb8eff9, transparent: true, opacity: 0.6, side: T.DoubleSide }),
    )
    o.rotation.x = -pi / 2
    root.add(o)
    return o
  })
  root.visible = false
  return {
    actor(unit, t, dt, depth) {
      const { bot, w, profile } = unit,
        p = bot.root.position
      const m = city.rescue
      const carrying = m?.victim === w.id
      const index = m?.crew.indexOf(w.id) ?? -1
      if (!carrying && index < 0) {
        if (unit.personal !== personal || (!unit.onCall && !unit.returning)) return false
        unit.onCall = false
        bot.root.rotation.set(0, -pi / 2, 0, 'YXZ')
        bot.step = null
        unit.returning = true
      }
      unit.cargo.visible = unit.platform.visible = false
      bot.crate = null
      bot.root.visible = true
      attachMobility(bot, null)
      if (m) recoverySite(m, obstacles)
      let state = rescueState(m, t)
      const age = t - (m?.start || 0)
      const fallen = carrying && age >= 0
      unit.battery = fallen && !state.raised ? (state.broken ? 0 : 18) : 78
      outfit(bot, w.id, profile, unit.battery, t)
      if (carrying) {
        recoverySite(m, obstacles, bot)
        state = rescueState(m, t)
      }
      const old = p.clone()
      const left = index === 0
      if (unit.returning) {
        if (personal && unit.onDeck) {
          unit.path = approachPath(p, { x: -unit.homeRadius, z: 0 }, obstacles)
          unit.onDeck = false
        }
        const r = unit.homeRadius
        const via = unit.path?.[0]
        if (via && Math.hypot(p.x - via.x, p.z - via.z) < 0.09) unit.path.shift()
        const heading = approach(p, unit.path?.[0]?.x ?? -r, unit.path?.[0]?.z ?? 0, 1.42 * dt)
        bot.root.rotation.y = heading
        pose(bot, t, t * 7, 1, 0, null, 0, dt)
        unit.role = 'Returning to service'
        if (Math.hypot(p.x + r, p.z) < 0.06) {
          unit.returning = false
          unit.rejoin = true
        }
        return true
      }
      const x = carrying ? state.x : left ? m.anchor : state.point + 0.06
      const z = carrying ? state.z : left ? (m.anchorZ ?? 0) : personal ? m.side : -1.43
      const stage = carrying || personal || (left && m.anchorZ) ? 0 : 1 - smooth(age, 1, 17)
      const goal = local(m, left ? x - stage * 5 : index === 1 ? x + (5 - x) * stage : x, 0.04, z)
      const { x: tx, z: tz } = goal
      if (!unit.onCall) {
        unit.onCall = true
        unit.personal = personal
        unit.returning = false
        unit.onDeck = false
        if (personal || (left && m.anchorZ)) {
          unit.onDeck = true
          unit.path = age <= 1 ? approachPath(p, left ? goal : local(m, 2, 0.04, m.side), obstacles) : []
        }
        if (!unit.route || (personal ? age > 1 : age >= 0)) {
          unit.path = []
          p.set(tx, 0.04, tz)
          unit.onDeck = true
        }
        bot.step = null
      }
      unit.route = null
      let yaw = personal
        ? Math.atan2(m.dx, m.dz) + (left ? 0 : m.side < 0 ? -pi / 2 : pi / 2)
        : carrying
          ? -pi / 2
          : left
            ? m.anchorZ
              ? pi
              : pi / 2
            : 0
      if (fallen) p.set(x, 0.04, 0)
      else if (Math.hypot(tx - p.x, tz - p.z) > 0.02) {
        // Reach a crossroads before turning into the response lane.
        const first = Math.abs(p.x) < 0.03 || Math.abs(p.z) < 0.03
        if (first) unit.onDeck = true
        if (personal || (left && m.anchorZ)) {
          const via = unit.path?.[0]
          if (via && Math.hypot(p.x - via.x, p.z - via.z) < 0.09) unit.path.shift()
          const target = unit.path?.[0] || goal
          yaw = approach(p, target.x, target.z, 3.8 * dt)
        } else if (!unit.onDeck) {
          const north = Math.abs(p.x / 9 - Math.round(p.x / 9)) < 0.03
          yaw = approach(p, north ? p.x : 0, north ? 0 : p.z, 2.1 * dt)
        } else if (Math.abs(p.z) > 1.48 && Math.abs(tx - p.x) > 0.05) yaw = approach(p, p.x, 0, 2.1 * dt)
        else yaw = approach(p, tx, tz, 2.1 * dt)
      }
      const tilt = carrying ? state.tilt : 0
      p.y = carrying ? state.height : 0.04
      const moving = !fallen && old.distanceTo(p) > 0.003
      const working = !moving && !carrying && age > m.hook - 1 && !state.control
      const bend = working ? (left ? 0.39 : 1.04) : 0
      const jam = state.unpicking
      const pickup = jam && working && !left ? local(m, jam.x, jam.y, jam.z) : null
      if (pickup) yaw = Math.atan2(pickup.x - p.x, pickup.z - p.z)
      bot.root.rotation.set(-tilt, yaw, 0, 'YXZ')
      if (fallen) bot.step = null
      const grip = working ? 1 : 0
      const limp = fallen && state.broken && m.component === 1
      pose(
        bot,
        t,
        t * 6,
        moving ? 1 : 0,
        bend,
        working
          ? (i) => V(i * 0.236, left ? 1.06 : 0.93, left ? 0.56 : 0.71)
          : limp
            ? (i) => V(i > 0 ? 0.96 : -0.48, 0.97, 0.05)
            : null,
        limp ? 1 : grip,
        dt,
      )
      if (fallen) {
        applyRecovery(bot, m, state)
        recoveryHands(bot, state)
      }
      unit.role = carrying
        ? state.phase + ' · ' + m.part
        : left
          ? jam
            ? 'Winch · Paying out slack'
            : 'Rescue · Winch operator'
          : jam
            ? 'Clearing crossed line'
            : 'Rescue · Field technician'
      if (!carrying) {
        const kit = stripes[index]
        kit.position.copy(
          V(0, 0.39, -0.44)
            .applyEuler(bot.body.rotation)
            .add(bot.body.position)
            .applyQuaternion(bot.root.quaternion)
            .add(p),
        )
        kit.quaternion.copy(bot.root.quaternion).multiply(bot.body.quaternion)
      }
      return true
    },
    tick(t, staff, depth, visitor, help) {
      const m = city.rescue
      root.visible = !!m
      if (!m) return
      const s = rescueState(m, t),
        age = t - m.start
      const [victim, winch, medic] = [m.victim, ...m.crew].map((id) =>
        personal && id === 7 ? visitor : staff.find((u) => u.w.id === id)?.bot,
      )
      if (!victim || !winch || !medic) {
        root.visible = false
        return
      }
      const hip = (s.hitch?.clone() ?? V(0, -0.066, 0.3))
        .applyQuaternion(victim.body.quaternion)
        .add(victim.body.position)
        .applyQuaternion(victim.root.quaternion)
        .add(victim.root.position)
      const socket = [
        V(0, -0.11, 0.26),
        V(0.46, 0.59, 0.22),
        V(0, 0.27, 0.33),
        V(0, 0.115, 0.302).applyEuler(victim.head.rotation).add(victim.head.position),
      ][m.component]
      if (s.hitch?.z < 0) socket.z = -0.42
      if (s.hitch?.x) {
        socket.x = s.hitch.x
        socket.z = 0
      }
      const mount = socket
        .applyEuler(victim.body.rotation)
        .add(victim.body.position)
        .applyQuaternion(victim.root.quaternion)
        .add(victim.root.position)
      fault.position.copy(mount)
      fault.quaternion.copy(victim.root.quaternion).multiply(victim.body.quaternion)
      if (m.component === 3) fault.quaternion.multiply(victim.head.quaternion)
      fault.rotateX(Math.PI / 2)
      fault.visible = age >= 0 && !s.control
      chip.material = s.broken ? amber : cyan
      beacon.intensity = s.broken ? 2 + 1.9 * Math.sin(t * 8) : 0
      spool.position.copy(V(0, 1, 0.59).applyQuaternion(winch.root.quaternion).add(winch.root.position))
      latch.position.copy(hip)
      spool.rotation.y = winch.root.rotation.y - pi / 2
      latch.quaternion
        .copy(victim.root.quaternion)
        .multiply(victim.body.quaternion)
        .multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2))
      latch.visible = spool.visible = s.rope.length > 0 && s.raised === 0
      while (cables.length < s.rope.length - 1) cables.push(cyl(root, steel, 0, 0, 0, 0.022, 1))
      let previous = spool.position
      for (const [i, cable] of cables.entries()) {
        cable.visible = latch.visible && i < s.rope.length - 1
        if (!cable.visible) continue
        cable.material = s.knotted || s.hits.length ? yellow : steel
        const node = s.rope[i + 1]
        const next = i === s.rope.length - 2 ? hip : local(m, node.x, node.y, node.z)
        connect(cable, previous, next)
        previous = next
      }
      guide.visible = guideTip.visible = !!s.guided && !personal && visitor.root.visible
      if (guide.visible) {
        guideTip.position.copy(s.guided)
        connect(
          guide,
          visitor.limbs[1].hand.position
            .clone()
            .applyQuaternion(visitor.root.quaternion)
            .add(visitor.root.position),
          s.guided,
        )
      }
      picker.visible = tip.visible = !!s.unpicking
      if (s.unpicking) {
        const p = s.unpicking
        tip.position.copy(local(m, p.x, p.y, p.z))
        const palm = medic.limbs[0].hand.position
          .clone()
          .applyQuaternion(medic.root.quaternion)
          .add(medic.root.position)
        connect(picker, palm, tip.position.clone().add(V(0, 0.1, 0)))
      }
      lamp.visible = lead.visible = age >= m.hook && !s.control && !s.unpicking
      lamp.position.copy(mount).y += 0.12
      const hand = help ? visitor : medic
      connect(
        lead,
        hand.limbs[1].hand.position.clone().applyQuaternion(hand.root.quaternion).add(hand.root.position),
        lamp.position,
      )
      for (const [i, spark] of sparks.entries()) {
        spark.visible = lamp.visible && (s.job === 1 || help)
        const f = (t * 2 + i * 0.387) % 1
        spark.position
          .copy(lamp.position)
          .add(V(Math.cos(i * 13) * f * 0.28, 0.23 * f - 0.51 * f * f, Math.sin(i * 17) * f * 0.25))
        spark.scale.setScalar(1 - f)
      }
      for (const [i, ring] of rings.entries()) {
        ring.visible = m.water && age >= 0 && age < 14 && depth > 0.08
        const u = (t * 0.94 + i * 0.5) % 1
        ring.material.opacity = (1 - u) * 0.74
        ring.position.copy(local(m, s.point, 0.106 + depth, s.pointZ))
        ring.scale.setScalar(0.38 + u * 0.88)
      }
    },
    dispose() {
      root.traverse((o) => o.geometry?.dispose())
      rings.forEach((o) => o.material.dispose())
      root.removeFromParent()
    },
  }
}
