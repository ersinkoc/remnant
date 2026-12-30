import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  cacheDir: 'node_modules/.vite-hand',
  configFile: false,
  server: { hmr:false,host: '127.0.0.1', port: 5340 },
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
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto(server.resolvedUrls.local[0] + '?test=logic')
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  await page.evaluate(() => advance(60 * 185))
  await page.keyboard.press('n')
  await page.keyboard.press('g')
  const tick = (n) =>
    page.evaluate((n) => {
      advance(n)
      return state().atlas.cord
    }, n)
  const shot = async (name) => {
    const data = await page.evaluate(() => {
      advance(1, true)
      return state().atlas.cord
    })
    console.log(name, data?.grips, data?.knotted, data?.crossings, data?.ai)
    if (process.argv.includes('--shots')) await page.screenshot({ path: name + '.jpg', quality: 94 })
    return data
  }
  let d = await shot('cord')
  assert.ok(d && !d.knotted)
  if (process.argv.includes('--air')) {
    await page.keyboard.press('b')
    let caught = false
    for (let i = 0; i < 75; i++) {
      const state = await tick(12)
      if (state.knotted) {
        await page.keyboard.press('b')
        caught = true
        break
      }
    }
    assert.ok(caught)
    d = await shot('air-knot')
    assert.ok(d.grips.every((h) => h === null))
    assert.deepEqual(errors, [])
    await page.keyboard.press('g')
    await page.keyboard.press('g')
    assert.ok((await tick(2)).nodes.some((p) => Math.abs(p[2]) > 0.01))
  } else {
    const [w, h] = [1280, 760]
    async function move(hand, index, x, z, wheel = 0) {
      const button = hand ? 'right' : 'left'
      const [u, v] = d.screen[index]
      await page.mouse.move(u * w, v * h)
      await page.mouse.down({ button })
      for (let i = 0; i < Math.abs(wheel); i++) await page.mouse.wheel(0, -Math.sign(wheel) * 90)
      await page.waitForTimeout(60)
      const y = d.nodes[index][1] + wheel * 0.035
      await page.mouse.move(
        w / 2 + (x * h) / 1.58,
        h / 2 + (((z * 3.8 - y * 0.29) / Math.hypot(0.29, 3.8)) * h) / 1.58,
      )
      d = await tick(48)
      await page.mouse.up({ button })
      console.log(index, d.grips, d.nodes[index], d.knotted, d.crossings)
      assert.equal(d.grips[hand], index)
    }
    await move(0, 22, 0, -0.29)
    await move(1, 45, 0.38, 0.24)
    await move(1, 45, -0.2, 0.12, 2)
    await move(1, 45, -0.26, -0.1)
    await move(1, 45, -0.28, -0.255, 1)
    await move(1, 45, -0.25, -0.32, -3)
    await page.keyboard.press('z')
    await move(0, 16, -0.12, -0.2, 4)
    await move(1, 45, 0.01, -0.17)
    await move(1, 45, 0.23, -0.19, 4)
    await page.keyboard.press('Space')
    await tick(28)
    const tied = await shot('tied')
    assert.ok(tied.knotted)
    await page.keyboard.press('h')
    await tick(110)
    await shot('rigger')
    await tick(1100)
    const clear = await shot('cleared')
    assert.equal(clear.crossings, 0)
    await page.keyboard.press('g')
    assert.equal(await tick(2), null)
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
  await server.close()
}
