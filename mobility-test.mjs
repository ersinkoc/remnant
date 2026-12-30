import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-mobility',
  server: { host: '127.0.0.1', port: 5297 },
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

  await page.locator('#myRig').click({ timeout: 4000 })
  for (const name of ['flight', 'swim'])
    await page.locator('#fit' + name).selectOption({ index: 1 }, { timeout: 4000 })
  await page.locator('#mountRig').click()
  async function move(key, n) {
    await page.keyboard.down(key)
    const result = await page.evaluate((n) => {
      advance(n)
      return state().atlas
    }, n)
    await page.keyboard.up(key)
    return result
  }
  if (process.argv.includes('--wash')) {
    await page.keyboard.down('Space')
    await page.evaluate(() => advance(29))
    const dry = await capture('downwash')
    await page.keyboard.up('Space')
    assert.ok(dry.wash.dust > 0 && dry.wash.scattered > 0)
    await move('Control', 150)
  }
  const wet = await move('w', 146)
  console.log(wet)
  assert.equal(wet.mobility, 'swim')
  assert.ok(wet.position[1] < -0.5)
  assert.ok(wet.wash.wave > 0.002 && wet.wash.spray > 0)
  await capture('unit-swim')
  if (process.argv.includes('--wash')) {
    await page.keyboard.down('w')
    await page.evaluate(() => advance(49))
    await capture('wake')
    await page.keyboard.up('w')
  }
  const up = await move('Space', 130)
  assert.equal(up.mobility, 'flight')
  assert.ok(up.position[1] > 5 && up.loadout.charge < 100)
  assert.ok(up.wash.dust > 0 && up.wash.scattered > 0)
  await capture('unit-flight')
  const hover = await move('w', 110)
  assert.ok(
    hover.position[2] < -7 &&
      hover.position[1] > up.position[1] &&
      Math.abs(hover.dynamics.vertical) < 0.6 &&
      hover.dynamics.speed > 1,
  )
  const stable = await page.evaluate(() => {
    advance(135)
    return state().atlas
  })
  assert.ok(
    Math.abs(stable.position[1] - hover.position[1]) < 0.35 && Math.abs(stable.dynamics.vertical) < 0.08,
  )
  const landed = await move('Control', 260)
  console.log({ up, hover, landed })
  assert.equal(landed.mobility, 'ground')
  if (process.argv.includes('--wash')) {
    await move('Space', 25)
    const result = await page.evaluate(() => {
      for (let j = 0; j < 90 && !state().atlas.wash.reactingUnit; j++) advance(12)
      return state().atlas.wash
    })
    console.log('Nearby response', result)
    assert.ok(result.reactingUnit && result.peakBrake > 0)
    await move('Control', 155)
  }
  const activity = await page.evaluate(() => {
    const seen = new Set()
    for (let i = 0; i < 165; i++) {
      advance(30)
      for (const [, type] of state().atlas.transports) seen.add(type)
    }
    return [...seen]
  })
  console.log(activity)
  for (const type of ['flight', 'swim', 'reach']) assert.ok(activity.includes(type))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
