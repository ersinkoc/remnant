import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-rescue',
  server: { hmr:false,host: '127.0.0.1', port: 5308 },
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'] })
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

  await page.locator('#sos').click({ timeout: 4000 })
  const call = await capture('rescue')
  assert.equal(call.rescue.victim, 34)
  assert.equal(call.rescue.crew.length, 2)
  assert.match(await page.locator('#responsePanel').innerText(), /Line contact ×[1-9]/)
  await page.locator('[data-cmd="join"]').click()
  async function move(key, n) {
    await page.keyboard.down(key)
    await page.evaluate((n) => advance(n), n)
    await page.keyboard.up(key)
    return page.evaluate(() => {
      advance(2)
      return state().atlas
    })
  }
  const secured = await move('e', 120)
  assert.deepEqual(secured.rescue.aid, [0])
  await page.evaluate(() => advance(21 * 60))
  const close = await move('w', 98)
  console.log('service position', close.position)
  const replaced = await move('e', 170)
  assert.deepEqual(replaced.rescue.aid, [0, 1])
  await page.evaluate(() => advance(3 * 60))
  await page.keyboard.down('e')
  await capture('rescue-assist')
  await page.evaluate(() => advance(125))
  await page.keyboard.up('e')
  await page.evaluate(() => advance(14 * 60))
  const result = await page.evaluate(() => state().fleet.frontier.rescues)
  assert.equal(result.assisted, 1)
  assert.equal(result.actions.length, 3)
  assert.match(await page.locator('#responsePanel').innerText(), /back online/)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
