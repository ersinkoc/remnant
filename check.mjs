import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
let page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
page.on('pageerror', (e) => console.log(e.stack))
page.on('console', (m) => console.log(m.text().slice(0, 1200)))

await page.goto('http://localhost:5173/?test=logic')
await page.waitForSelector('#loader', { state: 'detached', timeout: 45000 })
async function capture(name, code, n, until) {
  await page.evaluate(
    ({ code, n, until }) => {
      if (code) document.dispatchEvent(new KeyboardEvent('keydown', { code }))
      for (let i = 0; until !== undefined && state().stage !== until && i < 1700; i++) advance(1)
      advance(n, true)
      if (code) window.dispatchEvent(new KeyboardEvent('keyup', { code }))
    },
    { code, n, until },
  )
  console.log(name, await page.evaluate(() => state().stage))
  await page.screenshot({ path: name + '.jpg', quality: 94, timeout: 95000 })
}
for (const name of process.argv.slice(2)) {
  if (name === 'crew') await capture(name, '', 37)
  if (name === 'service') {
    await page.evaluate(() => {
      for (let i = 0; i < 560 && state().fleet.removed === 0; i++) advance(6)
    })
    await capture(name, 'KeyV', 42)
  }
  if (name === 'charge') await capture(name, 'KeyR', 103, 'power')
  if (name === 'carry') await capture(name, 'KeyF', 193, 'lift')
  if (name === 'work') {
    await page.keyboard.down('w')
    await page.keyboard.down('d')
    await page.evaluate(() => advance(62))
    await page.keyboard.up('w')
    await page.keyboard.up('d')
    await page.evaluate(() => advance(20))
    await capture(name, 'KeyE', 70)
  }
  if (name === 'outside') await capture(name, 'KeyX', 96, '')
  if (name === 'shoulder') await capture(name, 'KeyC', 20)
  if (name === 'optics') await capture(name, 'KeyC', 20)
  if (name === 'shot') await capture(name, '', 2)
  await page.evaluate(() => advance(1080))
}
await browser.close()
