import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-unit07',
  server: { host: '127.0.0.1', port: 5312 },
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text())
      if (/shader|webgl/i.test(m.text())) errors.push(m.text())
    }
  })
  await page.goto(server.resolvedUrls.local[0] + '?test=logic')
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const f = await page.evaluate(() => {
    advance(60 * 275)
    return state().fleet
  })
  console.log(f.frontier.totals, f.population)
  assert.ok(f.frontier.totals.cities >= 1)
  await page.keyboard.press('n')
  async function capture(name) {
    const atlas = await page.evaluate(
      (shots) => {
        advance(10, shots)
        return state().atlas
      },
      process.argv.includes('--shots') || process.argv.includes(name),
    )
    console.log(name, atlas.injury, atlas.position)
    if (process.argv.includes('--shots') || process.argv.includes(name))
      await page.screenshot({ path: name + '.jpg', quality: 94, timeout: 95000 })
    return atlas
  }

  await page.evaluate(() => advance(15))

  await page.keyboard.press('c')
  const advanceSeconds = (seconds) => page.evaluate((n) => advance(n * 60), seconds)
  await page.keyboard.down('q')
  await advanceSeconds(4)
  assert.ok((await capture('brace')).injury?.braced)
  await page.keyboard.up('q')
  await advanceSeconds(7)
  const hit = await capture('down')
  assert.ok(hit.injury?.broken)
  await page.keyboard.press('n')
  await page.keyboard.press('t')
  await advanceSeconds(17)
  const pull = await capture('winch')
  assert.ok(pull.injury.tension > 0)
  assert.ok(pull.active && pull.mode === 'walk')
  await advanceSeconds(16)
  const fixed = await capture('fixed')
  assert.equal(fixed.injury.broken, false)
  const support = await page.evaluate(() => {
    let peak = 0,
      stood = false
    for (let i = 0; i < 48; i++) {
      advance(10)
      const c = state().atlas.injury?.support
      if (c) {
        peak = Math.max(peak, c.peak)
        stood ||= c.phase === 'Standing'
      }
    }
    return { peak, stood }
  })
  console.log('Support', support)
  assert.ok(support.peak > 10 && support.stood)
  const ready = await capture('ready')
  assert.equal(ready.injury, null)
  await page.keyboard.down('w')
  await advanceSeconds(1)
  await page.keyboard.up('w')
  const moved = await capture('moved')
  assert.notDeepEqual(ready.position, moved.position)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
