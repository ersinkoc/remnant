import { walk, tick, eyes, clickPart, drive, fit, fasten, strip, repair } from './hands-test.mjs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-play',
  server: { host: '127.0.0.1', port: 5396, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  await page.goto(server.resolvedUrls.local[0] + '?test=logic')
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const shot = async (name) => {
    if (!process.argv.includes('--shots')) return
    await page.evaluate(() => advance(1, true))
    await page.screenshot({ path: 'unit07-' + name + '.jpg', quality: 90, timeout: 95000 })
  }
  await page.evaluate(() => advance(30))
  assert.equal(await page.locator('#missionName').innerText(), 'Salvage Wreck 12')
  await shot('start')
  assert.equal(
    await page.evaluate(() => {
      advance(240)
      return state().energy
    }),
    100,
  )
  const before = await tick(page)
  await page.keyboard.press('m')
  await page.locator('#sites button').first().click()
  assert.deepEqual((await tick(page, 60)).pos, before.pos)
  await walk(page, 0.56, -1.44)
  const s = await eyes(page)
  assert.equal(s.targets.filter((a) => a[0] === 'screw').length, 8)
  await shot('driver')
  await drive(page)
  assert.equal((await tick(page)).service.targets[1][3], 4)
  assert.ok((await clickPart(page, 'tool')).service.tool)
  await drive(page, false, 2)
  assert.equal((await tick(page, 120)).service.targets[0][3], 2)
  await shot('turning')
  await fasten(page)
  const plate = await clickPart(page, 'part', 'Right shoulder')
  assert.equal(plate.service.carrying, 'Right shoulder')
  await shot('clamp')
  const fitted = await fit(page)
  assert.equal(fitted.service.armor[2], 0)
  for (let i = 0; i < 2; i++) {
    await clickPart(page, 'part')
    await page.keyboard.press('f')
    await tick(page, 20)
  }
  await fasten(page)
  assert.equal((await clickPart(page, 'part')).service.carrying, 'Power cell')
  await fit(page)
  await walk(page, -1.16, -1.44)
  await walk(page, -1.16, -10.9)
  await walk(page, -4.7, -11.11)
  const held = await strip(page)
  assert.equal(held.service.carrying, 'Alternator', JSON.stringify(held))
  await shot('carry')
  await page.keyboard.press('f')
  assert.equal((await tick(page)).service.placed, 'Alternator')
  await page.keyboard.press('h')
  await tick(page, 35)
  assert.equal((await clickPart(page, 'pickup')).service.carrying, 'Alternator')
  await page.keyboard.press('h')
  await walk(page, -1.47, -11.08)
  await walk(page, -1.47, -13.95)
  await walk(page, -8.56, -13.95)
  await walk(page, -8.56, -11.39)
  await walk(page, -10.6, -11.39)
  await repair(page)
  const result = await tick(page)
  console.log(result)
  assert.equal(result.sites[7], 3)
  assert.equal(result.plates, 6)
  assert.equal(result.service.credits, 15)
  await page.keyboard.press('e')
  const saved = await page.evaluate(() => state().fleet.frontier)
  const { Frontier } = await import('./frontier.js')
  const restored = new Frontier()
  restored.restore(saved)
  assert.equal(restored.exchange.wallet, 15)
  await page.keyboard.press('q')
  await page.evaluate(() => advance(5))
  assert.match(await page.locator('#missionName').innerText(), /shard/)
  await shot('shard')
  // Simulate an existing low-battery save without touching the local world.
  let disk
  await page.route('**/__remnant', async (route) => {
    const data = route.request().postDataJSON()
    if (data.type !== 'open') disk = data.state
    await route.fulfill({ json: data.type === 'open' ? { state: disk } : { saved: true } })
  })
  const url = server.resolvedUrls.local[0] + '?test=storage'
  await page.goto(url)
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const snapshot = structuredClone(disk)
  await page.goto('about:blank')
  disk = { ...snapshot, energy: 6 }
  await page.goto(url)
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const idle = await page.evaluate(() => {
    advance(300)
    return state()
  })
  assert.equal(idle.energy, 6)
  assert.equal(idle.mode, '')
  assert.equal(await page.locator('#missionName').innerText(), 'Recharge at the dock')
  await page.keyboard.press('r')
  const charged = await page.evaluate(() => {
    advance(1200)
    return state()
  })
  assert.equal(charged.energy, 100)
  assert.equal(charged.mode, '')
  console.log('Reserve and manual recharge', idle.energy, charged.energy)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
