import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 5196 } })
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
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto(server.resolvedUrls.local[0] + '?test=logic')
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const f = await page.evaluate(() => {
    advance(60 * 470)
    return state().fleet
  })
  console.log(f.frontier.totals, f.population)
  assert.ok(f.frontier.totals.cities >= 1 && f.population > 8)
  await page.keyboard.press('n')
  async function capture(name) {
    const atlas = await page.evaluate((shots) => {
      advance(10, shots)
      return state().atlas
    }, process.argv.includes('--shots') || process.argv.includes(name))
    console.log(name, atlas)
    if (process.argv.includes('--shots') || process.argv.includes(name))
      await page.screenshot({ path: name + '.jpg', quality: 94, timeout: 95000 })
    return atlas
  }
  const a = await capture('city')
  assert.ok(a.active)
  await page.locator('#watchField').click({ timeout: 4000 })
  await page.locator('[data-track="flight"]').click()
  assert.equal((await capture('flight')).selected, 5)
  await page.evaluate(() => advance(9 * 60))
  await page.locator('[data-track="swimming"]').click()
  assert.equal((await capture('swimming')).mode, 'field')
  await page.locator('#index').fill('1')
  await page.locator('#index').dispatchEvent('change')
  await page.locator('#watchField').click()
  assert.match(await page.locator('#fieldDetails').textContent(), /Scout/)
  await page.locator('#watchField').click()
  await page.locator('#showEvolution').click()
  await capture('evolution')
  assert.ok(await page.locator('#lineage svg').count())
  const source = page.locator('#lineage article button').first()
  if (await source.count()) {
    const design = await source.textContent()
    await source.click()
    assert.ok((await page.locator('#lineage svg').textContent()).includes(design + ' /'))
  }
  await page.locator('#showLab').click({ timeout: 5000 })
  assert.equal(await page.locator('#labPanel progress').count(), 3)
  await capture('research')
  await page.locator('#showRoster').click({ timeout: 5000 })
  assert.ok((await page.locator('#rosterRows button').count()) > 0)
  await capture('payroll')
  await page.locator('#showRoster').click()
  await page.keyboard.press('f')
  assert.ok((await capture('citizen')).unit)
  await page.keyboard.press('c')
  await page.keyboard.down('w')
  await page.evaluate(() => advance(90))
  await page.keyboard.up('w')
  const walk = await capture('streets')
  assert.equal(walk.mode, 'walk')
  assert.ok(walk.position[2] < -1)
  // On foot the arrows turn the robot. Browse only from the overview.
  await page.keyboard.down('ArrowRight')
  await page.evaluate(() => advance(30))
  await page.keyboard.up('ArrowRight')
  assert.equal((await page.evaluate(() => state().atlas.selected)), walk.selected)
  await page.keyboard.press('c')
  await page.keyboard.press('ArrowRight')
  assert.notEqual((await capture('neighbor')).selected, a.selected)
  const connected = await page.evaluate(() => {
    let pair = null
    for (let j = 0; j < state().fleet.frontier.totals.regions; j++) {
      const [x, z] = state().atlas.coords
      if (Math.abs(x) + Math.abs(z) >= 2) {
        for (const [code, dx, dz] of [
          ['KeyD', 1, 0],
          ['KeyA', -1, 0],
          ['KeyW', 0, -1],
          ['KeyS', 0, 1],
        ]) {
          const start = state().atlas
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
          window.dispatchEvent(new KeyboardEvent('keydown', { code }))
          for (let k = 0; k < 32 && state().atlas.selected === start.selected; k++) advance(60)
          window.dispatchEvent(new KeyboardEvent('keyup', { code }))
          if (state().atlas.freight) {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
            for (let k = 0; k < 28 && state().atlas.freight; k++) advance(60)
            window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
          }
          if (state().atlas.selected !== start.selected) {
            pair = [x, z, ...state().atlas.coords]
            break
          }
          if (state().atlas.mode === 'walk') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }))
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }))
        }
        if (pair) break
      }
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }))
    }
    return pair
  })
  console.log('Road crossing', connected)
  assert.ok(connected)
  await page.keyboard.press('m')
  assert.ok(await page.locator('#atlas.expanded').count())
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('#atlas').isHidden())
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
