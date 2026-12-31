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
  if (Math.hypot(x - final[0], z - final[2]) >= 0.7)
    console.log(
      await page.evaluate(() => {
        const s = state()
        return [s.balance, s.view, s.heading, s.fleet.units.map((u) => u.p), s.service]
      }),
    )
  assert.ok(Math.hypot(x - final[0], z - final[2]) < 0.7)
}

// Use projected world coordinates only to aim real pointer and wheel events.
export async function eyes(page) {
  if (!(await tick(page)).service.active) await page.keyboard.press('e')
  const s = await tick(page, 84)
  assert.ok(s.service.active)
  return s.service
}
async function aim(page, kind, label = '') {
  const s = (await tick(page, 5)).service
  const hit = s.targets.find((a) => a[0] === kind && a[4].includes(label))
  assert.ok(hit, JSON.stringify({ kind, label, s }))
  const [, x, y] = hit
  await page.mouse.move(x, y)
  await tick(page, 9)
}
export async function clickPart(page, kind, label = '') {
  await aim(page, kind, label)
  await page.mouse.down()
  await page.mouse.up()
  return tick(page, 45)
}
export async function drive(page, tight = false, count = 4, catching = !tight) {
  await aim(page, 'screw', tight ? 'Tighten' : 'Loosen')
  if (catching) await page.keyboard.down('Alt')
  await page.mouse.down()
  const atStart = await tick(page, 10)
  const remaining = (s) =>
    s.service.targets.filter((t) => t[0] === 'screw' && t[4] === (tight ? 'Tighten' : 'Loosen')).length
  for (let n = 0; n < count; n++) {
    await page.mouse.wheel(0, tight ? 100 : -100)
    // Release on the first seated indication, including after a partial save.
    const current = await tick(page, 12)
    if (remaining(current) < remaining(atStart)) break
  }
  await page.mouse.up()
  if (catching) await page.keyboard.up('Alt')
  return tick(page, 6)
}
export async function insert(page) {
  const before = await tick(page)
  assert.ok(before.service.screws.pocket > 0, JSON.stringify(before))
  await page.keyboard.press('z')
  await tick(page, 8)
  const after = await clickPart(page, 'hole')
  assert.equal(after.service.screws.held, undefined, JSON.stringify(after))
  assert.equal(after.service.screws.installed, before.service.screws.installed + 1)
}
export async function fasten(page, tight = false) {
  let s = (await tick(page)).service
  for (let i = 0; i < 14; i++) {
    const screw = s.targets.find((a) => a[0] === 'screw' && a[4].includes(tight ? 'Tighten' : 'Loosen'))
    if (!screw) {
      if (tight && s.targets.some((t) => t[0] === 'hole')) {
        await insert(page)
        s = (await tick(page)).service
        continue
      }
      return s
    }
    const after = (await drive(page, tight)).service
    if (!tight) {
      assert.ok(after.screws.held != null, JSON.stringify(after))
      await page.keyboard.press('z')
    }
    s = (await tick(page)).service
  }
  throw Error('Stalled fastener ' + JSON.stringify(s))
}
export async function openHousing(page) {
  await eyes(page)
  await page.keyboard.press('f')
  await tick(page, 20)
  await fasten(page)
  await clickPart(page, 'open')
  await page.keyboard.press('h')
  await tick(page, 32)
  assert.ok((await clickPart(page, 'pickup')).service.carrying)
  await page.keyboard.press('h')
  await tick(page, 32)
}
export async function fit(page) {
  const s = await clickPart(page, 'socket')
  assert.ok(s.service.pending, JSON.stringify(s))
  await fasten(page, true)
  const final = await tick(page)
  assert.ok(!final.service.pending)
  return final
}
export async function strip(page) {
  const s = await eyes(page)
  if (!s.tool) assert.ok((await clickPart(page, 'tool')).service.tool)
  await fasten(page)
  for (let i = 0; i < 3; i++) {
    const b = await clickPart(page, 'part')
    assert.ok(b.service.carrying, JSON.stringify(b))
    await page.keyboard.press('f')
    const after = await tick(page, 12)
    assert.ok(!after.service.carrying, JSON.stringify(after))
  }
  await fasten(page)
  return clickPart(page, 'part')
}
export async function repair(page) {
  await openHousing(page)
  await fit(page)
  await clickPart(page, 'close')
  await fasten(page, true)
}
