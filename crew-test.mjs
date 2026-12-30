import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 5192 } })
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0] + '?test=logic')
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const report = await page.evaluate(() => {
    let minGap = 100,
      minPower = 100,
      invalid = 0,
      worst,
      firstFix,
      firstCharge
    const samples = [],
      start = state()
    const tasks = start.fleet.units.map(() => new Set())
    for (let i = 1; i <= 3600; i++) {
      advance(15)
      const s = state(),
        f = s.fleet
      if (f.repaired && !firstFix) firstFix = i / 4
      if (f.charged && !firstCharge) firstCharge = i / 4
      for (const [j, u] of f.units.entries()) {
        ;(tasks[j] ??= new Set()).add(u.task)
        if (!u.valid) invalid++
        if (u.power < minPower) {
          minPower = u.power
          worst = [i / 4, u.id, u.task]
        }
        for (const v of [s.pos, ...f.units.slice(j + 1).map((a) => a.p)])
          minGap = Math.min(minGap, Math.hypot(u.p[0] - v[0], u.p[2] - v[2]))
      }
      if (i % 600 === 0)
        samples.push([i / 4, f.collected, f.repaired, f.charged, ...f.units.map((u) => u.meters)])
    }
    return {
      samples,
      minGap,
      minPower,
      worst,
      invalid,
      firstFix,
      firstCharge,
      tasks: tasks.map((set) => [...set]),
      end: state().fleet,
    }
  })
  console.log(JSON.stringify(report))
  assert.ok(report.end.units.length > 5)
  const profiles = report.end.units.slice(0, 5).map((u) => u.profile)
  assert.ok(profiles.every((p) => p.jobs > 0 && p.spent > 0 && p.wallet === p.earned - p.spent))
  assert.ok(new Set(profiles.map((p) => [p.arms, p.drive, p.battery].join('/'))).size > 1)
  assert.ok(profiles.some((p) => p.arms + p.drive + p.battery > 4))
  assert.ok(profiles.every((p) => p.reason && p.part))
  assert.ok(report.end.growth.done >= 13)
  assert.equal(report.invalid, 0)
  assert.ok(report.minGap >= 1.13)
  assert.ok(report.minPower > 0)
  assert.ok(report.firstFix < 50 && report.firstCharge < 40)
  assert.ok(report.end.repaired >= 5 && report.end.collected >= 7 && report.end.recycled > 1)
  assert.ok(report.end.units.slice(0, 5).every((u) => u.meters > 140))
  for (const actions of report.tasks.slice(0, 5))
    assert.ok(actions.includes('charge') && actions.includes('take'))
  assert.ok(report.samples.at(-1)[2] > report.samples.at(-2)[2])
  assert.deepEqual(errors, [])
  await page.keyboard.press('v')
  assert.equal(await page.evaluate(() => state().fleet.watch), 0)
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => state().fleet.watch), -1)
} finally {
  await browser.close()
  await server.close()
}
