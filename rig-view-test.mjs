import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-line',
  server: { host: '127.0.0.1', port: 5374, hmr: false },
})
await server.listen()
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--disable-renderer-backgrounding'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  await page.goto(server.resolvedUrls.local[0] + '?test=logic')
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const go = async (n = 1, key = '') => {
    if (key) await page.keyboard.down(key)
    const result = await page.evaluate((n) => {
      advance(n)
      const s = state()
      return [
        s.atlas.active ? s.atlas.fieldRope : s.fieldRope,
        s.atlas.active ? s.atlas.sled : s.crate,
        s.atlas.active ? s.atlas.position : s.pos,
      ]
    }, n)
    if (key) await page.keyboard.up(key)
    return result
  }
  async function pick(name) {
    let [r] = await go()
    for (let j = 0; j < r.targets.length && r.selected !== name; j++) [r] = await go(1, 'Tab')
    assert.equal(r.selected, name)
    return go(3, 'e')
  }
  async function shot(name) {
    if (!process.argv.includes('--shots')) return
    await page.evaluate(() => advance(1, true))
    await page.screenshot({ path: name + '.jpg', quality: 94 })
  }
  const [home, crate] = await go(20, 'y')
  console.log(home, crate)
  assert.ok(home.active)
  await go(2, 'g')
  assert.ok(await page.locator('#closeCord').isVisible())
  await shot('hands-home')
  await go(2, 'g')
  assert.ok((await go(4))[0].active)
  await pick('T-06 crate')
  await shot('rig-home')
  let [pull, moved] = await go(75, 'z')
  console.log(pull, moved)
  assert.ok(Math.hypot(moved[0] - crate[0], moved[2] - crate[2]) > 0.25)
  await go(1, 'r')
  const [release] = await go()
  const worker = release.targets.find((o) => o.startsWith('Unit '))
  if (worker) {
    const [tie] = await pick(worker)
    assert.ok(tie.ends[0].startsWith('r'))
    await go(1, 'r')
  }
  const [fixed] = await pick('Structure')
  assert.ok(fixed.ends.length === 1)
  await go(1, 'y')
  await go(60 * 185)
  await go(3, 'n')
  const [street, sled] = await go(5, 'y')
  console.log(street, sled)
  assert.ok(street.active)
  await pick('Salvage sled')
  const [attached] = await pick('Tree')
  console.log(attached)
  assert.equal(attached.ends.length, 2)
  await shot('rig-street')
  await go(1, 'e')
  const [towed, after] = await go(70, 'z')
  console.log(towed, after)
  assert.ok(Math.abs(after[0] - sled[0]) > 0.15)
  await go(1, 'r')
  assert.deepEqual((await go())[0].ends, [])
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
