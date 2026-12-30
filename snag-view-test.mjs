import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-snag',
  server: { hmr:false,host: '127.0.0.1', port: 5327 },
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
  const storm = process.argv.includes('--storm')
  await page.evaluate((t) => advance(t * 60), storm ? 1423 : 832)
  await page.keyboard.press('n')
  await page.evaluate(() => advance(4))
  const id = storm ? 8 : 6
  const index = page.locator('#index')
  await index.fill(String(id))
  await index.press('Enter')
  await page.evaluate(() => advance(4))
  await page.locator('#sos').click({ timeout: 5000 })
  const m = await page.evaluate(() => {
    advance(3)
    return state().atlas.rescue
  })
  console.log('Watching', m)
  assert.equal(m.city, id)
  if (storm) assert.ok(m.gust >= 20)
  let tripped = false,
    winding = false,
    standing = false,
    shot = false,
    pressed = false
  for (let i = 0; i < 80; i++) {
    const [snags, report] = await page.evaluate(() => {
      advance(15)
      return [state().atlas.snags, document.querySelector('#responsePanel').innerText]
    })
    if (snags.length || i % 4 === 0) console.log(i, snags, report.split('\n')[3])
    const triggered = storm ? report.includes('Winching') : snags.length
    if (snags.some((u) => u.hands > 1)) pressed = true
    if (!storm && tripped && !shot && snags.some((u) => u.hands > 1) && process.argv.includes('--shots')) {
      await page.evaluate(() => advance(9, true))
      await page.screenshot({ path: 'push.jpg', quality: 94 })
    }
    if (triggered && !shot && (storm || pressed) && process.argv.includes('--shots')) {
      shot = true
      await page.evaluate(() => advance(2, true))
      await page.screenshot({ path: storm ? 'storm-line.jpg' : 'trip.jpg', quality: 94 })
    }
    if (snags.length) tripped = true
    else if (tripped) standing = true
    winding ||= report.includes('Winching')
    if (storm ? winding : standing) break
  }
  assert.ok(storm ? winding : tripped && standing && pressed)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
