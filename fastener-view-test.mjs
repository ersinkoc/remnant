import { walk, tick, eyes, clickPart, drive, insert, fasten } from './hands-test.mjs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-faults',
  server: { host: '127.0.0.1', port: 5398, hmr: false },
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
  const state = async (n = 1) => (await tick(page, n)).service
  async function point(label, offset = 0) {
    const s = await state()
    const t = s.targets.find((a) => a[4] === label)
    assert.ok(t, JSON.stringify({ label, s }))
    await page.mouse.move(t[1] + offset, t[2])
    await state(5)
  }
  async function tool(key, label, amount) {
    await page.keyboard.press(key)
    await point(label)
    await page.mouse.down()
    await state(10)
    for (let i = 0; i < Math.abs(amount); i++) {
      await page.mouse.wheel(0, 100 * Math.sign(amount))
      await state(12)
    }
    await page.mouse.up()
    return state(4)
  }
  const shot = async (label) => {
    if (!process.argv.includes('--shots')) return
    await page.evaluate(() => advance(1, true))
    await page.screenshot({ path: 'unit07-' + label + '.jpg', quality: 92, timeout: 95000 })
  }
  await walk(page, 0.56, -1.44)
  await eyes(page)
  await clickPart(page, 'tool')
  await fasten(page)
  await clickPart(page, 'part')
  await clickPart(page, 'socket')
  await page.keyboard.press('z')
  await point('Empty bore', 16)
  await page.mouse.down()
  await page.mouse.up()
  const angled = await state(40)
  assert.ok(Math.abs(angled.fault[0].tilt) > 0.05, JSON.stringify(angled))
  await drive(page, true, 1)
  const jam = await state()
  console.log('Jam', jam.fault[0])
  assert.equal(jam.fault[0].type, 'crossed')
  await shot('crossed')
  const stripped = await tool('1', 'crossed', 2)
  assert.equal(stripped.fault[0].type, 'stripped')
  const out = await tool('3', 'stripped', -4)
  assert.ok(out.fault[0].repair > 0)
  await tool('4', 'Damaged bore', 4)
  await page.keyboard.press('5')
  await state(6)
  await clickPart(page, 'hole')
  await drive(page, true)
  await page.keyboard.down('Shift')
  const broken = await tool('1', 'Seated', 1)
  await page.keyboard.up('Shift')
  console.log('Fracture', broken.fault[0], broken.screws)
  assert.equal(broken.fault[0].type, 'broken')
  await shot('broken')
  const wrong = await tool('3', 'broken', -4)
  assert.equal(wrong.fault[0].type, 'broken')
  const pilot = await tool('2', 'broken', 3)
  assert.equal(pilot.fault[0].pilot, 1)
  const extracted = await tool('3', 'broken', -5)
  assert.equal(extracted.screws.scrapped, 2)
  await page.keyboard.press('5')
  await state(6)
  await clickPart(page, 'hole')
  await fasten(page, true)
  const final = await state()
  assert.equal(final.armor[0], 0)
  assert.equal(final.screws.replacements, 2)
  assert.deepEqual(errors, [])
  console.log('Fastener repair complete', final.screws)
} finally {
  await browser.close()
  await server.close()
}
