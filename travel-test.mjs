import { chromium } from 'playwright'
import { createServer } from 'vite'
import { Frontier } from './frontier.js'
import { shipment } from './trade.js'
import assert from 'node:assert/strict'
const net = new Frontier()
net.start(7328, '22')
net.advance(2100)
const [line, next] = net.exchange.itinerary(1, 8)
assert.ok(line)
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-travel',
  server: { hmr: false, host: '127.0.0.1', port: 5198 },
})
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

  const press = (k) => page.keyboard.press(k)
  const advanceBy = async (n, file) => {
    const s = await page.evaluate(
      ([n, render]) => {
        advance(n, render)
        return state()
      },
      [n, !!file && (process.argv.includes('--shots') || process.argv.includes(file))],
    )
    if (file && (process.argv.includes('--shots') || process.argv.includes(file)))
      await page.screenshot({ path: file + '.jpg', quality: 92, timeout: 95000 })
    console.log(s.mode, s.stage, s.pos, s.journey.step, s.journey.id, s.journey.x, s.journey.p)
    return s.journey
  }
  await press('t')
  await page.locator('#lineIndex').fill(String(line.id))
  await page.locator('#lineIndex').press('Enter')
  await page.locator('#joinLine').click({ timeout: 5000 })
  assert.equal((await advanceBy(1800, 'station')).step, 'platform')
  await press('j')
  await advanceBy(2, 'job-board')
  await page.locator('#jobSearch').fill('008')
  await page.locator('[data-job="8"]').click({ timeout: 4000 })
  const packed = await advanceBy(130)
  assert.equal(packed.job.to, 8)
  assert.ok(packed.job.need > 0 && packed.job.hops >= 3)
  await press('e')
  let boarding = await advanceBy(1)
  assert.ok(['wait', 'board'].includes(boarding.step))
  assert.equal(boarding.line, line.id)
  if (boarding.step === 'wait') {
    const still = await advanceBy(1)
    assert.equal(still.x, 0)
  }
  await press('n')
  await press('t')
  const departure = await advanceBy(1)
  const { legAt } = await import('./trade.js')
  const scheduled = legAt(line, departure.index ?? departure.service)
  const ride = await advanceBy(Math.round((scheduled.leave + 6 - departure.age) * 60), 'ride')
  assert.equal(ride.live.number, scheduled.number)
  assert.equal(ride.live.qty, scheduled.qty + 1)
  assert.equal(ride.live.carrier, line.carrier)
  assert.equal(ride.x, ride.trainX)
  assert.equal(ride.x, shipment(line, ride.age).fraction * 240)
  assert.equal(ride.step, 'ride')
  assert.ok(ride.job && ride.x > 110 && ride.x < 130)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  for (let i = 0; i < 60 && disk.journey?.x !== ride.x; i++) await page.waitForTimeout(50)
  assert.equal(disk.journey.x, ride.x)
  await page.goto('about:blank')
  assert.equal(disk.journey.step, 'ride')
  await page.goto(url)
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  assert.ok(Math.abs((await advanceBy(1)).x - ride.x) < 1)
  await press('c')
  await advanceBy(145, 'forward')
  const arrival = await advanceBy(445, 'arrival')
  assert.equal(arrival.id, 1)
  assert.equal(arrival.step, 'platform')
  await press('f')
  const kept = await advanceBy(130, 'loaded-transfer')
  assert.equal(kept.paid, 0)
  assert.equal(kept.job.id, packed.job.id)
  assert.equal(kept.job.rides, 1)
  await press('r')
  const middle = await advanceBy(360)
  const crossing = await advanceBy(2)
  assert.ok(Math.hypot(...middle.world.map((x, i) => x - crossing.world[i])) < 0.3)
  const transfer = await advanceBy(375, 'transfer')
  assert.equal(transfer.line, next.id)
  assert.equal(transfer.station, line.b)
  assert.equal(transfer.step, 'platform')
  const path = net.exchange.itinerary(1, 8)
  const stations = [1, line.b]
  for (const [i, l] of path.slice(1).entries()) {
    if (i > 0) {
      await press('r')
      assert.equal((await advanceBy(750)).line, l.id)
    }
    await press('e')
    const stop = await advanceBy(3800)
    const to = l.a === stations.at(-1) ? l.b : l.a
    stations.push(to)
    assert.equal(stop.station, to)
    assert.equal(stop.job.id, packed.job.id)
    assert.equal(stop.job.rides, i + 2)
    assert.equal(stop.paid, 0)
  }
  await press('f')
  const done = await advanceBy(130)
  assert.equal(done.paid, 1)
  assert.equal(done.job, null)
  assert.equal(done.gear.wallet, packed.job.fee)
  await press('k')
  await advanceBy(3)
  await page.locator('[data-fit="arms"]').click({ timeout: 4000 })
  await page.locator('[data-fit="battery"]').click({ timeout: 4000 })
  const equipped = await advanceBy(20, 'workshop')
  assert.equal(equipped.gear.capacity, 2)
  assert.equal(equipped.gear.battery, 160)
  assert.equal(equipped.gear.wallet, packed.job.fee - 14)
  assert.deepEqual(equipped.gear.hero, equipped.gear.rider)
  assert.equal(equipped.gear.hero.arms, 1)
  await press('k')
  await advanceBy(1)
  await press('p')
  await advanceBy(620)
  await page.keyboard.down('w')
  const walk = await advanceBy(370, 'visit')
  assert.ok(walk.p[2] > 12)
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await advanceBy(375)
  await page.keyboard.up('s')
  await press('p')
  await advanceBy(680)
  await page.selectOption('#railGoal', '1')
  await press('f')
  const large = await advanceBy(130)
  assert.equal(large.job.qty, 2)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  for (let i = 0; i < 60 && disk.journey?.job?.qty !== 2; i++) await page.waitForTimeout(50)
  assert.equal(disk.journey.job.qty, 2)
  await page.reload()
  await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
  const refitted = await advanceBy(3)
  assert.deepEqual(refitted.gear, equipped.gear)
  assert.equal(refitted.job.qty, 2)
  assert.equal(refitted.job.id, large.job.id)
  for (const l of [...path].reverse()) {
    if ((await advanceBy(1)).line !== l.id) {
      await page.locator('#connections [data-line="' + l.id + '"]').click({ timeout: 4000 })
      assert.equal((await advanceBy(750)).line, l.id)
    }
    await press('e')
    stations.pop()
    assert.equal((await advanceBy(3800)).station, stations.at(-1))
  }
  await press('f')
  const paid = await advanceBy(150)
  assert.equal(paid.paid, 2)
  assert.equal(paid.gear.wallet, equipped.gear.wallet + large.job.fee)
  await press('u')
  await advanceBy(830)
  assert.equal(await page.evaluate(() => state().energy), 100)
  const saved = await page.evaluate(() => state().fleet.frontier)
  const restored = new Frontier()
  restored.restore(saved)
  assert.equal(saved.courier.length, 2 * (path.length + 2) + 2)
  assert.equal(restored.exchange.earnings, packed.job.fee + large.job.fee)
  assert.equal(restored.exchange.wallet, paid.gear.wallet)
  assert.equal(restored.exchange.capacity, 2)
  assert.deepEqual(restored.save(), saved)
  await press('p')
  assert.equal((await advanceBy(640)).step, 'home')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
