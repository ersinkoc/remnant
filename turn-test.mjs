import assert from 'node:assert/strict'
import { Group } from 'three'
import { robot, pose } from './robot.js'
for (const fps of [12, 30, 60]) {
  const bot = robot(new Group())
  let yaw = 0,
    steps = 0,
    spread = Infinity,
    maxReach = 0,
    drift = 0,
    err = 0
  for (let k = 0; k < 8 * fps; k++) {
    const t = k / fps,
      spin = t < 2 ? 3.64 : t < 4 ? -4 : t < 6 ? 4.6 : -3.2
    bot.root.rotation.y += spin / fps
    if (t > 4)
      bot.root.position.addScaledVector(bot.root.getWorldDirection(bot.body.position.clone()), 1.75 / fps)
    pose(bot, t, 6 * t, t > 4 ? 1 : 0, 0, null, 0, 1 / fps)
    if (bot.contact) steps++
    for (const { foot, shin, thigh, i } of bot.limbs) {
      yaw = Math.max(yaw, Math.abs(foot.rotation.y))
      spread = Math.min(spread, i * foot.position.x)
      maxReach = Math.max(maxReach, Math.abs(foot.position.z))
      err = Math.max(
        err,
        Math.abs(thigh.position.distanceTo(shin.position) - 0.46),
        Math.abs(shin.position.distanceTo(foot.position) - 0.46),
      )
      drift = Math.max(drift, Math.abs(bot.body.position.y - 1))
    }
  }
  console.log({ fps, steps, yawDegrees: (yaw * 180) / Math.PI, spread, maxReach, drift, err })
  if (!process.argv.includes('--measure')) {
    assert.ok(err < 1e-6 && steps > 24 && yaw < 0.58 && spread > 0.13 && maxReach < 0.4 && drift < 0.14)
  }
}
