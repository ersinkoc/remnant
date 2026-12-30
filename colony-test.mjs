import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { installWorld } from './world-service.mjs'
import { totalSteps, projects } from './settlement.js'
const dir = mkdtempSync(join(tmpdir(), 'remnant-colony-'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const context = await browser.newContext({ viewport: { width: 1040, height: 585 } })
let server, p
const errors = []
async function open() {
  server = await createServer({
    configFile: false,
    cacheDir: join(dir, 'vite-cache'),
    server: { host: '127.0.0.1', port: 5195 },
    plugins: [
      {
        name: 'world',
        configureServer(s) {
          installWorld(s, dir)
        },
      },
    ],
  })
  await server.listen()
  p = await context.newPage()
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  await p.goto(server.resolvedUrls.local[0] + '?test=storage')
  await p.waitForSelector('#loader', { state: 'detached', timeout: 120000 })
}
async function close() {
  await p.close({ runBeforeUnload: true })
  await new Promise((resolve) => setTimeout(resolve, 800))
  await server.close()
}
const save = () =>
  ['world.json', 'previous.json']
    .map((f) => join(dir, f))
    .filter(existsSync)
    .map((file) => JSON.parse(readFileSync(file, 'utf8')))
    .sort((a, b) => b.at - a.at)[0]
async function capture(name) {
  const shots = process.argv.includes('--shots')
  await p.evaluate((render) => advance(2, render), shots)
  console.log(name, await p.locator('#projectDetail').innerText())
  if (!shots) return
  await p.screenshot({ path: name + '.jpg', quality: 94, timeout: 95000 })
}
try {
  await open()
  await p.evaluate(() => advance(6 * 60))
  await close()
  const last = save()
  assert.ok(last.away)
  // Only the clock in this temporary profile changes. The service must simulate every project.
  last.at = last.away.at = Date.now() - 3600000
  for (const file of ['world.json', 'previous.json']) writeFileSync(join(dir, file), JSON.stringify(last))
  await open()
  const f = await p.evaluate(() => state().fleet)
  console.log(
    'After one hour',
    dir,
    f.units.length,
    f.growth,
    f.units.map((u) => u.meters),
  )
  assert.equal(f.units.length, 8)
  assert.equal(f.growth.done, totalSteps)
  assert.equal(f.growth.installed, 38)
  assert.equal(
    f.growth.stock.reduce((sum, n) => sum + n, 0),
    1,
  )
  assert.ok(f.frontier.trade.delivered > 0 && f.frontier.trade.bridges > 0 && f.frontier.trade.rails > 0)
  assert.ok((await p.locator('#journal').innerText()).includes('deliveries while away'))
  assert.ok(f.frontier.totals.regions > 10)
  assert.ok(f.frontier.totals.robots > 8)
  assert.ok(f.frontier.totals.buildings > 7)
  assert.equal(f.population, f.frontier.totals.robots + f.units.length)
  assert.ok(f.units.slice(5).some((u) => u.meters > 100))
  assert.equal(f.growth.milestones.length, projects.length)
  assert.ok(f.units.slice(5).every((u) => u.meters > 5))
  assert.equal(await p.locator('#journal .workers button').count(), 8)
  assert.equal(await p.locator('#journal .built button').count(), 10)
  await p.screenshot({ path: join(dir, 'summary.jpg') })
  await p.locator('.built button').nth(0).click()
  await capture('gantry')
  await p.keyboard.press('ArrowRight')
  await capture('hall')
  await p.locator('#compare').click()
  await capture('before')
  await p.locator('#compare').click()
  await p.keyboard.press('ArrowRight')
  await capture('newborn')
  await p.keyboard.press('Escape')
  await p.keyboard.down('s')
  const result = await p.evaluate(() => {
    for (let n = 0; n < 40 && state().pos[2] <= 9; n++) advance(30)
    return state().pos
  })
  await p.keyboard.up('s')
  console.log('Walk south', result)
  assert.ok(result[2] > 8)
  await p.keyboard.press('n')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('c')
  await p.keyboard.down('w')
  const visit = await p.evaluate(() => {
    advance(60)
    return state().atlas
  })
  await p.keyboard.up('w')
  assert.ok(visit.active && visit.position[2] < -1)
  await close()
  await open()
  assert.equal(await p.evaluate(() => state().fleet.units.length), 8)
  assert.ok((await p.evaluate(() => state().fleet.population)) >= f.population)
  const restored = await p.evaluate(() => state().atlas)
  assert.equal(restored.selected, visit.selected)
  assert.equal(restored.mode, 'walk')
  assert.deepEqual(restored.position, visit.position)
  console.log('Resumed city', restored)
  await p.evaluate(() => advance(600))
  assert.ok(await p.evaluate(() => state().fleet.units.every((u) => u.valid)))
  assert.deepEqual(errors, [])
  await close()
  console.log('Colony save restored')
} finally {
  await browser.close()
  await server.close()
}
