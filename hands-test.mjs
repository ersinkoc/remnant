import assert from 'node:assert/strict'
export const tick = (page, n = 1) =>
  page.evaluate((n) => {
    advance(n)
    const s = state()
    return {
      pos: s.pos,
      service: s.service,
      sites: s.sites,
      plates: s.plates,
      valid: s.valid,
      fall: s.balance.fall,
    }
  }, n)
export async function walk(page, x, z) {
  const final = await page.evaluate(
    ([x, z]) => {
      let last = []
      const set = (keys) => {
        for (const code of last)
          if (!keys.includes(code)) window.dispatchEvent(new KeyboardEvent('keyup', { code }))
        for (const code of keys)
          if (!last.includes(code)) document.dispatchEvent(new KeyboardEvent('keydown', { code }))
        last = keys
      }
      for (let i = 0; i < 200; i++) {
        const s = state()
        const dx = x - s.pos[0],
          dz = z - s.pos[2]
        const keys = []
        if (Math.abs(dx) > 0.26) keys.push(dx > 0 ? 'KeyD' : 'KeyA')
        if (Math.abs(dz) > 0.26) keys.push(dz > 0 ? 'KeyS' : 'KeyW')
        set(keys)
        if (!keys.length) break
        advance(4)
      }
      set([])
      advance(25)
      return state().pos
    },
    [x, z],
  )
  console.log('Walk', x, z, final)
  assert.ok(Math.hypot(x - final[0], z - final[2]) < 0.7)
}
export async function drag(page, to = '#partTarget', source = '#grabPart') {
  const center = async (id) => {
    const b = await page.locator(id).boundingBox()
    assert.ok(b, id + ' not visible')
    return [b.x + b.width / 2, b.y + b.height / 2]
  }
  const from = await center(source)
  const target = Array.isArray(to) ? to : await center(to)
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...target, { steps: 8 })
  await page.mouse.up()
  return tick(page, 4)
}
export async function strip(page) {
  for (let n = 0; n < 3; n++) await drag(page, '#scrapTarget')
  return drag(page)
}
export async function repair(page) {
  for (let n = 0; n < 3; n++) await drag(page)
}
