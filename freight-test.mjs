import { chromium } from 'playwright'
import { createServer } from 'vite'
import { Frontier } from './frontier.js'
import { shipment } from './trade.js'
import assert from 'node:assert/strict'
const net = new Frontier()
net.start(7328, '22')
net.advance(2100)
let line = net.exchange.lines.find(
  (l) => !l.regional && l.bridge && net.age > l.railAt + 40 && l.service.every(Boolean),
)
assert.ok(line)
const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 5197 } })
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  let disk
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.route('**/__remnant', async (route) => {
    const data = route.request().postDataJSON()
    if (data.type !== 'open') disk = data.state
    await route.fulfill({ json: data.type === 'open' ? { state: disk } : { saved: true } })
  })
  const url = server.resolvedUrls.local[0] + '?test=storage'
  await page.goto(url)
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const snapshot = structuredClone(disk)
  snapshot.fleet.frontier = net.save()
  await page.goto('about:blank')
  disk = snapshot
  await page.goto(url)
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  await page.keyboard.press('t')
  const capture = async (name, n) => {
    const freight = await page.evaluate(
      ([frames, show]) => {
        advance(frames, show)
        return state().atlas.freight
      },
      [n, process.argv.includes('--shots')],
    )
    console.log(name, freight.id, freight.mode, freight.leg.status, freight.leg.qty, freight.clock)
    if (process.argv.includes('--shots'))
      await page.screenshot({ path: name + '.jpg', quality: 94, timeout: 95000 })
    return freight
  }
  await page.locator('#lineIndex').fill(String(line.id))
  await page.locator('#lineIndex').press('Enter')
  await page.locator('#replayRail').click()
  await page.keyboard.press('o')
  const rail = await capture('rail', 660)
  assert.ok(rail.leg.train && !rail.live && rail.leg.qty > 0)
  await page.keyboard.press('v')
  assert.equal((await capture('cab', 24)).mode, 'cab')
  await page.locator('#replayRoad').click()
  const road = await capture('hauler', 1120)
  assert.ok(!road.leg.train && road.leg.qty > 0)
  await page.locator('#replayWorks').click()
  await capture('bridge', 810)
  await page.keyboard.press('l')
  await page.keyboard.press('c')
  const live = await capture('crossing', 10)
  assert.equal(live.mode, 'walk')
  assert.ok(live.live)
  const station = live.leg.fraction < 0.5 ? line.b : line.a
  await page.keyboard.down('w')
  await page.evaluate(() => advance(25 * 60))
  await page.keyboard.up('w')
  const walked = await page.evaluate(() => state().atlas)
  assert.equal(walked.selected, station)
  assert.equal(walked.mode, 'walk')
  assert.equal(walked.freight, null)
  console.log('Walked into', station)
  await page.keyboard.press('t')
  const dest = await page.evaluate(() => {
    advance(2)
    return state().atlas.freight.leg.to
  })
  await page.locator('#lineTo').click()
  assert.equal(await page.evaluate(() => state().atlas.selected), dest)
  await page.keyboard.press('t')
  await page.locator('[data-line-filter=rail]').click()
  assert.ok((await capture('train', 10)).leg.train)
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => state().atlas.freight), null)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
