import { chromium } from 'playwright'
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 840, height: 540 } })
  p.on('pageerror', console.error)
  p.on('console', (m) => console.log(m.text().slice(0, 200)))
  await p.goto('http://localhost:5173/')
  await p.evaluate(
    () =>
      new Promise((resolve) => {
        function check(t) {
          if (document.getElementById('loader')) return requestAnimationFrame(check)
          document.querySelector('[data-action=work]').click()
          console.log(document.getElementById('msg').textContent, document.querySelector('canvas').width)
          requestAnimationFrame((u) => {
            console.log('Frame', u - t)
            resolve()
          })
        }
        requestAnimationFrame(check)
      }),
  )
} finally {
  await b.close()
}
