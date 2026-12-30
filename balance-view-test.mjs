import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-fall',
  server: { host: '127.0.0.1', port: 5389, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0] + '?test=logic')
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  const hit = await page.evaluate(() => {
    for (let i = 0; i < 80; i++) {
      advance(4)
      if (state().balance.fall) break
    }
    return state()
  })
  assert.ok(hit.balance.fall)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  const down = await page.evaluate(() => {
    advance(56, true)
    return state()
  })
  assert.ok(down.balance.fall)
  assert.deepEqual(down.pos, hit.pos)
  if (process.argv.includes('--shots')) await page.screenshot({ path: 'unit07-fall.jpg' })
  const up = await page.evaluate(() => {
    advance(390)
    return state()
  })
  assert.ok(!up.balance.fall && up.balance.reaction > 0 && up.valid)
  await page.keyboard.down('ArrowLeft')
  const turned = await page.evaluate(() => {
    advance(60)
    return state()
  })
  await page.keyboard.up('ArrowLeft')
  assert.ok(turned.heading - up.heading > 1)
  console.log({ impact: hit.balance, standing: up.balance, turn: turned.heading - up.heading })
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
