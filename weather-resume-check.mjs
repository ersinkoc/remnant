import assert from 'node:assert/strict'
import fs from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
const data = ['world', 'previous']
  .map((key) =>
    JSON.parse(fs.readFileSync(process.env.LOCALAPPDATA + '/Remnant/district-04/' + key + '.json')),
  )
  .sort((a, b) => b.at - a.at)[0]
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-resume',
  server: { host: '127.0.0.1', port: 5304 },
})
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  const live = process.argv.includes('--live-loop')
  const ages = []
  const errors = []
  if (live)
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 1
    })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('pageerror', (e) => console.log(e.stack))
  await page.route('**/__remnant', (route) => {
    const r = JSON.parse(route.request().postData() || '{}')
    if (r.state) ages.push(r.state.fleet.now)
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: r.type === 'open' ? { state: data.state, report: data.report } : { saved: 1 },
    })
  })
  await page.goto(server.resolvedUrls.local[0] + (live ? '' : '?test=storage'))
  await page.waitForSelector('#loader', { state: 'detached', timeout: 30000 })
  if (live) {
    await page.waitForTimeout(9500)
    console.log('Clock without animation frames', ages)
    assert.ok(ages.at(-1) > ages[0] + 5)
    assert.deepEqual(errors, [])
  } else
    console.log(
      await page.evaluate(() => {
        advance(1350)
        return [state().fleet.frontier.age, state().journey.step]
      }),
    )
} finally {
  await browser.close()
  await server.close()
}
