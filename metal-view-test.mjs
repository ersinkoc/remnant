import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-metal',
  server: { host: '127.0.0.1', port: 5399, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  let disk
  await page.route('**/__remnant', async (route) => {
    const data = route.request().postDataJSON()
    if (data.type !== 'open') disk = data.state
    await route.fulfill({ json: data.type === 'open' ? { state: disk } : { saved: true } })
  })
  await page.goto(server.resolvedUrls.local[0] + '?test=storage')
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

  const up = await page.evaluate(() => {
    advance(390)
    return state()
  })
  console.log('Fallen parts', up.structure.loose, up.pos)
  assert.ok(!up.balance.fall && up.balance.reaction > 0 && up.valid)
  assert.ok(up.structure.pace < 1)
  await page.keyboard.press('6')
  const info = await page.evaluate(() => {
    advance(25, true)
    return state().structure
  })
  console.log('Impact damage', info.damage)
  if (process.argv.includes('--shots')) await page.screenshot({ path: 'unit07-metal.jpg' })
  assert.ok(info.targets.length)
  async function deposit(x, y) {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.evaluate(() => advance(16))
    await page.mouse.up()
  }
  await deposit(...info.targets[0])
  assert.equal(await page.evaluate(() => state().structure.damage.length), info.damage.length)
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  for (let i = 0; i < 50 && !disk?.metal?.[info.selected]?.bead[0]; i++)
    await new Promise((r) => setTimeout(r, 50))
  assert.equal(disk.metal[info.selected].bead[0], 1)
  await page.reload()
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  await page.evaluate(() => advance(5))
  assert.equal(await page.evaluate((k) => state().structure.parts[k].bead[0], info.selected), 1)
  await page.keyboard.press('6')
  await page.evaluate(() => advance(5))
  await page.keyboard.press('Tab')
  await page.evaluate(() => advance(5))
  assert.notEqual(await page.evaluate(() => state().structure.selected), info.selected)
  for (let i = 0; i < 110; i++) {
    const part = await page.evaluate(() => {
      advance(2)
      return state().structure
    })
    if (!part.damage.length) break
    if (part.loose.some((d) => d.key === part.selected && d.mode !== 'seated')) {
      const { x, y, distance, mode } = part.aim
      console.log('Arm recovery', mode, distance)
      if (mode === 'held') assert.equal(part.loose.find((d) => d.key === part.selected).hand, 1)
      if (process.argv.includes('--shots')) {
        await page.evaluate(() => advance(1, true))
        await page.screenshot({ path: 'unit07-' + mode + '.jpg' })
      }
      assert.ok(distance < 1.75 || mode !== 'loose')
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.evaluate(() => advance(2))
      await page.mouse.up()
      await page.evaluate(() => advance(105))
      continue
    }
    if (!part.targets.some((t) => t[2] < 1)) {
      await page.evaluate(() => advance(55))
      continue
    }
    const target = part.targets.find((t) => t[2] < 1)
    assert.ok(target, part.selected)
    await deposit(...target)
  }
  const done = await page.evaluate(() => state().structure)
  console.log('After welding', done.damage, done.pace)
  assert.deepEqual(done.damage, [])
  assert.equal(done.pace, 1)
  assert.deepEqual(done.loose, [])
  assert.ok(up.structure.loose.length)
  assert.ok(up.structure.loose[0].pos[1] < 0.3)
  assert.ok(done.parts[info.selected].repairs)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
