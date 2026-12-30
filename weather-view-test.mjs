import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-weather',
  server: { host: '127.0.0.1', port: 5299 },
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
    console.log(name, atlas)
    if (process.argv.includes('--shots') || process.argv.includes(name))
      await page.screenshot({ path: name + '.jpg', quality: 94, timeout: 95000 })
    return atlas
  }

  await page.evaluate(() => advance(15))
  await page.locator('#weatherTab').click({ timeout: 5000 })
  const flood = await capture('stormfront')
  assert.ok(flood.weather.depth > 0.12)
  assert.match(await page.locator('#weatherPanel').innerText(), /damaged/)
  await page.locator('[data-weather="site"]').click({ timeout: 4000 })
  await capture('storm-repair')
  await page.locator('#overview').click()
  await page.keyboard.press('Escape')
  await page.evaluate(() => advance(60 * 170))
  await page.keyboard.press('n')
  await page.evaluate(() => advance(15))
  const restored = await capture('recovery')
  assert.equal(restored.weather.repair, false)
  assert.match(await page.locator('#weatherPanel').innerText(), /Repaired site/)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
