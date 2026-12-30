import { insert, openHousing, walk, tick, strip, eyes, clickPart, drive, fasten, fit } from './hands-test.mjs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { installWorld, createWorld } from './world-service.mjs'
const dir = mkdtempSync(join(tmpdir(), 'remnant-test-'))
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-hand-world',
  server: { host: '127.0.0.1', port: 5193, hmr: false },
  plugins: [
    {
      name: 'world-test',
      configureServer(s) {
        installWorld(s, dir)
      },
    },
  ],
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
async function open() {
  const page = await context.newPage()
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto(server.resolvedUrls.local[0] + '?test=storage')
  await page.waitForSelector('#loader', { state: 'detached', timeout: 30000 })
  return page
}
function db() {
  const files = ['world.json', 'previous.json'].map((f) => join(dir, f))
  return files
    .filter(existsSync)
    .map((file) => JSON.parse(readFileSync(file, 'utf8')))
    .sort((a, b) => b.at - a.at)[0]
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  let p = await open()
  await walk(p, 0.56, -1.44)
  await eyes(p)
  await clickPart(p, 'tool')
  await fasten(p)
  await clickPart(p, 'part')
  await fit(p)
  for (let n = 0; n < 2; n++) {
    await clickPart(p, 'part')
    await p.keyboard.press('f')
    await tick(p, 10)
  }
  await fasten(p)
  await clickPart(p, 'part')
  await fit(p)
  const before = await p.evaluate(() => {
    advance(14 * 60)
    return state()
  })
  assert.equal(before.sites[0], 4)
  await p.close({ runBeforeUnload: true })
  await delay(800)
  const saved = db()
  assert.equal(saved.state.levels[0], 4)
  assert.ok(saved.away)
  console.log('Page closed at', saved.state.fleet.now)
  await delay(11400)
  const later = db()
  console.log('No page connected. Disk checkpoint at', later.state.fleet.now)
  assert.ok(later.state.fleet.now > saved.state.fleet.now + 5)
  p = await open()
  const after = await p.evaluate(() => state())
  assert.deepEqual(after.pos, before.pos)
  assert.equal(after.service.armor[0], 0)
  assert.equal(after.energy, before.energy)
  assert.deepEqual(after.sites, before.sites)
  assert.ok(after.fleet.walked > before.fleet.walked)
  assert.equal(await p.locator('#journal').isVisible(), true)
  assert.equal(await p.locator('#journal .workers button').count(), 5)
  await p.screenshot({ path: 'report.jpg', quality: 94 })
  console.log(await p.locator('#entries').innerText())
  await p.keyboard.press('Escape')
  await walk(p, -1.16, -1.44)
  await walk(p, -1.16, -10.9)
  await walk(p, -4.7, -11.11)
  await walk(p, -4.7, -11.29)
  await p.keyboard.press('e')
  assert.equal((await strip(p)).service.carrying, 'Alternator')
  await p.close({ runBeforeUnload: true })
  await delay(500)
  p = await open()
  if (await p.locator('#journal').isVisible()) await p.keyboard.press('Escape')
  assert.equal((await tick(p)).service.carrying, 'Alternator')
  await walk(p, -1.47, -11.08)
  await walk(p, -1.47, -13.95)
  await walk(p, -8.56, -13.95)
  await walk(p, -8.56, -11.39)
  await walk(p, -10.6, -11.39)
  await openHousing(p)
  await clickPart(p, 'socket')
  await insert(p)
  const half = await drive(p, true, 2)
  const progress = half.service.targets.find((t) => t[0] === 'screw')[3]
  assert.ok(progress > 0 && progress < 1)
  assert.equal((await tick(p)).service.pending, 'Alternator')
  await p.close({ runBeforeUnload: true })
  await delay(400)
  p = await open()
  assert.equal(await p.evaluate(() => state().sites[7]), 1)
  if (await p.locator('#journal').isVisible()) await p.keyboard.press('Escape')
  const partial = await eyes(p)
  assert.equal(partial.targets.find((t) => t[0] === 'screw')[3], progress)
  assert.deepEqual(partial.screws, half.service.screws)
  await fasten(p, true)
  await clickPart(p, 'close')
  await fasten(p, true)
  assert.equal(await p.evaluate(() => state().sites[7]), 3)
  await p.close({ runBeforeUnload: true })
  await delay(500)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
const restart = createWorld(dir)
try {
  const resumed = await restart.handle({ type: 'open', client: 'reopen' })
  assert.equal(resumed.state.levels[7], 3)
  console.log('World restored after server restart')
} finally {
  restart.close()
}
