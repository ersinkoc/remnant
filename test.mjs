import { strip, fit, repair, tick } from './hands-test.mjs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-hand-all',
  server: { host: '127.0.0.1', port: 5191, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination instanceof AudioDestinationNode) {
        window.meter = this.context.createAnalyser()
        connect.call(this, window.meter)
      }
      return connect.call(this, destination, ...args)
    }
  })
  await page.goto(server.resolvedUrls.local[0] + '?test=logic')
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })

  const start = await page.evaluate(() => state())
  for (const key of ['ArrowLeft', 'ArrowRight']) {
    await page.keyboard.down(key)
    await page.evaluate(() => {
      advance(260)
    })
    await page.keyboard.up(key)
    const settled = await page.evaluate(() => {
      advance(100)
      return state().heading
    })
    if (key === 'ArrowLeft') assert.ok(settled - start.heading > Math.PI * 2)
    else assert.ok(Math.abs(settled - start.heading) < 1e-6)
  }
  assert.deepEqual(await page.evaluate(() => state().pos), start.pos)
  await page.keyboard.press('q')
  await page.waitForTimeout(120)
  const peak = await page.evaluate(() => {
    let samples = new Float32Array(window.meter.fftSize)
    window.meter.getFloatTimeDomainData(samples)
    return Math.max(...samples.map(Math.abs))
  })
  console.log('Mechanical audio peak', peak)
  assert.ok(peak > 0.0001)
  const result = await page.evaluate(() => {
    const press = (code, n = 1) => {
      document.dispatchEvent(new KeyboardEvent('keydown', { code }))
      advance(n)
      window.dispatchEvent(new KeyboardEvent('keyup', { code }))
    }
    const report = []
    let maxError = 0
    function check(label) {
      let s = state()
      report.push([
        label,
        s.pos.map((x) => +x.toFixed(2)),
        s.stage,
        s.holding,
        Math.round(s.energy),
        s.sites.join(''),
        document.querySelector('#msg').textContent,
      ])
      if (!s.valid) throw Error('Collision at ' + JSON.stringify(s))
      for (let [a, b] of s.arms)
        if (Math.abs(a - 0.384) > 0.0001 || Math.abs(b - 0.371) > 0.0001) throw Error('Chain lost')
    }
    function finish(label) {
      let n = 0
      while (state().mode && n++ < 350) {
        advance(10)
        maxError = Math.max(maxError, state().gripError)
        if (!state().valid) throw Error('Collision in ' + label + ' ' + JSON.stringify(state()))
      }
      if (state().mode) throw Error('Timeout ' + JSON.stringify(state()))
      check(label)
    }
    for (const key of ['KeyF', 'KeyW', 'KeyF', 'KeyR', 'KeyG', 'KeyG', 'KeyX', 'KeyX']) {
      press(key, key === 'KeyW' ? 63 : 1)
      finish(key)
    }
    if (
      !report[0][3] ||
      report[2][3] ||
      report[3][4] < 99 ||
      report[4][1][0] !== -1.51 ||
      report[5][1][0] !== 1.11 ||
      report[6][1][2] > -10 ||
      report[7][1][2] < -1
    )
      throw Error('Travel or cargo regression ' + JSON.stringify(report))
    press('KeyM')
    const sites = document.querySelectorAll('#sites button')
    if (sites.length !== 13) throw Error('Missing sites')
    sites[0].click()
    advance(30)
    if (state().mode || state().sites.some(Boolean)) throw Error('Map pins must not perform work')
    for (let i = 0; i < 3; i++) {
      press('KeyC')
      advance(33)
      check('view ' + state().view)
    }
    return { report, s: state(), maxError }
  })
  console.log(result.s, result.maxError)
  assert.ok(result.maxError < 0.005)
  assert.equal(result.s.service.credits, 6)
  // Load a saved approach position for each site to exercise every mesh
  // and persist each installation. play-test covers actual WASD approaches.
  let disk
  await page.route('**/__remnant', async (route) => {
    const data = route.request().postDataJSON()
    if (data.type !== 'open') disk = data.state
    await route.fulfill({ json: data.type === 'open' ? { state: disk } : { saved: true } })
  })
  const url = server.resolvedUrls.local[0] + '?test=storage'
  await page.goto(url)
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const visit = async (x, z) => {
    await page.goto('about:blank')
    disk = { ...disk, pos: [x, 0, z], rot: Math.PI }
    await page.goto(url)
    await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
    await tick(page, 5)
    await page.keyboard.press('e')
    assert.ok((await tick(page)).service.active, 'Inspect ' + x + ', ' + z)
  }
  const wrecks = [
    [0.56, -1.44],
    [-4.7, -11.11],
    [5.3, -11.14],
    [-10, -17.3],
    [10.78, -17.17],
    [-6.74, -23.79],
    [6.76, -23.92],
  ]
  const machines = [
    [-10.6, -11.39],
    [10.6, -11.39],
    [-5.7, -17.39],
    [4.72, -17.34],
    [-10.61, -24.79],
    [10.61, -24.79],
  ]
  for (const [i, p] of wrecks.entries()) {
    console.log('Servicing wreck', 12 + i)
    await visit(...p)
    assert.equal((await strip(page)).sites[i], 4)
    if (!i) await fit(page)
    else {
      await visit(...machines[i - 1])
      await repair(page)
      assert.equal((await tick(page)).sites[6 + i], 3)
    }
  }
  const final = await tick(page)
  assert.equal(final.plates, 21)
  assert.equal(
    final.sites.reduce((a, b) => a + b),
    46,
  )
  assert.equal(result.s.view, 0)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
