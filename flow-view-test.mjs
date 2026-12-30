import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-flow',
  server: { host: '127.0.0.1', port: 5298 },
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
    advance(60 * 530)
    return state().fleet
  })
  console.log(f.frontier.totals, f.population)
  assert.ok(f.frontier.totals.cities >= 1 && f.population > 8)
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

  await page.evaluate(() => advance(300))
  for (const [index, name] of ['wind', 'current', 'normal'].entries()) {
    await page.keyboard.press('b')
    await page.evaluate(() => advance(60))
    const result = await capture(name)
    assert.equal(result.overlay, (index + 1) % 3)
    if (index !== 2) assert.ok(Number.isFinite(result.flow?.speed))
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
