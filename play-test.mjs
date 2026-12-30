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
  await page.click('#startTask')
  await page.evaluate(() => {
    for (let i = 0; i < 600 && state().stage !== 'strip'; i++) advance(1)
    advance(40)
  })
  await shot('precision')
  await page.keyboard.press('Space')
  for (let n = 0; n < 3; n++) {
    if (n) await page.keyboard.press('e')
    const result = await page.evaluate(() => {
      let frames = 0
      do {
        advance(2)
        frames += 2
        if (
          !document.querySelector('#syncCut').hidden &&
          !state().rhythm.timing &&
          parseFloat(document.querySelector('#timingBar i').style.left) > 34
        ) {
          document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
        }
      } while (state().mode && frames < 2400)
      const s = state()
      return {
        seconds: frames / 60,
        pos: s.pos,
        energy: s.energy,
        sites: s.sites,
        mode: s.mode,
        rhythm: s.rhythm,
        next: document.querySelector('#missionName').textContent,
      }
    })
    console.log(result)
    assert.equal(result.mode, '')
    assert.equal(result.rhythm.hits, [4, 8, 11][n])
    assert.equal(result.rhythm.credits, [5, 10, 13][n])
    assert.equal(result.sites[[0, 1, 7][n]], n === 2 ? 3 : 4)
  }
  const saved = await page.evaluate(() => state().fleet.frontier)
  const { Frontier } = await import('./frontier.js')
  const restored = new Frontier()
  restored.restore(saved)
  assert.equal(restored.exchange.wallet, 13)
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
