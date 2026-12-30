import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { robot, pose, pivot } from './robot.js'

// Separating axes of the two rubber sole rectangles, including toe trim.
function clearSoles([a, b]) {
  const up = new Vector3(0, 1, 0)
  const center = (l) => new Vector3(0, 0, 0.057).applyAxisAngle(up, l.yaw).add(l.plant)
  const delta = center(a).sub(center(b))
  const radius = (l, t) => 0.144 * Math.abs(Math.cos(t - l.yaw)) + 0.224 * Math.abs(Math.sin(t - l.yaw))
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(
    (t) => Math.abs(delta.dot(new Vector3(1, 0, 0).applyAxisAngle(up, t))) > radius(a, t) + 0.002,
  )
}
for (const fps of [12, 30, 60, 120]) {
  const bot = robot(new Group())
  const dt = 1 / fps
  const previous = new Map()
  let slip = 0,
    steps = 0,
    peak = 0,
    transfer = 0,
    err = 0,
    spread = Infinity,
    maxReach = 0,
    drift = 0
  function frame(t, walk = 0) {
    pose(bot, t, 6 * t, walk, 0, null, 0, dt)
    if (bot.contact) steps++
    assert.ok(clearSoles(bot.limbs))
    assert.ok(Math.abs(bot.limbs[0].load + bot.limbs[1].load - 1) < 1e-10)
    assert.ok(bot.limbs.some((l) => l.foot.position.y < 0.1510001))
    for (const l of bot.limbs) {
      const { foot, shin, thigh, i, load } = l
      const lift = foot.position.y - 0.151
      assert.ok(lift >= -1e-9)
      if (lift > 1e-8) {
        assert.ok(load < 1e-9)
        peak = Math.max(peak, lift)
        previous.delete(l)
      } else {
        // Measure the rendered sole, not the controller's target.
        const sole = [new Vector3(-0.12, -0.151, -0.15), new Vector3(0.12, -0.151, 0.26)].map((v) =>
          foot.localToWorld(v),
        )
        if (previous.has(l)) sole.forEach((v, j) => (slip = Math.max(slip, v.distanceTo(previous.get(l)[j]))))
        previous.set(l, sole)
        if (load > 0.5 && load < 1) transfer++
      }
      err = Math.max(
        err,
        Math.abs(thigh.position.distanceTo(shin.position) - 0.46),
        Math.abs(shin.position.distanceTo(foot.position) - 0.46),
      )
      spread = Math.min(spread, i * foot.position.x)
      maxReach = Math.max(maxReach, Math.abs(foot.position.z))
      drift = Math.max(drift, Math.abs(bot.body.position.y - 1))
    }
  }
  frame(0)
  for (const direction of [1, -1]) {
    const keys = new Set([direction > 0 ? 'ArrowLeft' : 'ArrowRight'])
    const start = bot.root.rotation.y
    let shift = 0,
      last = 0
    bot.crate = direction < 0 ? {} : null
    for (let n = 0; n < 6 * fps; n++) {
      pivot(bot, keys, dt)
      frame(n * dt)
      if (bot.contact) {
        assert.notEqual(last, bot.contact)
        last = bot.contact
      }
      shift = Math.max(shift, bot.body.position.x * bot.step.load)
    }
    assert.ok((bot.root.rotation.y - start) * direction > 2 * Math.PI)
    assert.ok(shift > 0.018)
    keys.clear()
    for (let n = 0; n < 2 * fps; n++) {
      pivot(bot, keys, dt)
      frame(n * dt)
    }
    for (const l of bot.limbs) {
      assert.ok(Math.abs(l.load - 0.5) < 0.001)
      assert.ok(Math.abs(l.foot.rotation.y) < 0.04)
    }
  }
  assert.ok(transfer > 0 && peak > 0.08 && slip < 1e-8)
  bot.crate = null
  steps = 0
  for (let n = 0; n < 8 * fps; n++) {
    const t = n * dt,
      spin = t < 2 ? 3.64 : t < 4 ? -4 : t < 6 ? 4.6 : -3.2
    const yaw = bot.root.rotation.y + spin * dt
    bot.root.rotation.y = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    if (t > 4) bot.root.position.addScaledVector(bot.root.getWorldDirection(new Vector3()), 1.75 * dt)
    frame(t, t > 4 ? 1 : 0)
  }
  console.log({ fps, steps, slip, peak, spread, maxReach, drift, err })
  assert.ok(err < 1e-6 && steps > 24 && spread > 0.11 && maxReach < 0.4 && drift < 0.14)
  assert.ok(slip < 1e-8)
}
