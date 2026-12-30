import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = process.argv.includes('--live')
  ? null
  : await preview({ configFile: false, preview: { host: '127.0.0.1', port: 5375 } })
const url = server ? server.resolvedUrls.local[0] : 'https://remnant.oxog.dev/'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('request', (r) => {
    if (r.url().includes('5187/')) errors.push('Unexpected desktop service')
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()])
  })
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })
  console.log(page.url(), response.status())
  assert.equal(response.status(), 200)
  await page.waitForSelector('#loader', { state: 'detached', timeout: 90000 })
  await page.keyboard.press('y')
  await page.waitForSelector('#lineHUD', { timeout: 30000 })
  await page.waitForFunction(
    () =>
      document.querySelector('#lineHUD').textContent.includes('Free') ||
      document.querySelector('#lineHUD').textContent.includes('Tie to'),
  )
  console.log(await page.locator('#lineHUD').innerText())
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('remnant.district.04')))
  if (!server) await page.screenshot({ path: 'live-remnant.jpg', quality: 92, timeout: 60000 })
  await page.goto('about:blank')
  await page.waitForTimeout(3300)
  await page.goto(url, { timeout: 90000 })
  await page.waitForSelector('#loader', { state: 'detached', timeout: 90000 })
  const db = await save()
  assert.ok(db.state.fieldRope)
  assert.ok(db.report.after.now > db.report.before.now)
  assert.ok(await page.locator('#journal').isVisible())
  console.log('Persisted rope, simulated absence', db.report.after.now - db.report.before.now, errors)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  if (server) server.httpServer.close()
}
