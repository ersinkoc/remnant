import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ configFile: false,cacheDir:"node_modules/.vite-frame", server: { host: '127.0.0.1', port: 5199 } })
await server.listen()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 1310 } })
  page.on('pageerror', (e) => console.error(e.message))
  await page.route('**/frames-check', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<style>body{margin:0;background:#111b20}canvas{display:block}</style><body></body>',
    }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'frames-check')
  const result = await page.evaluate(async (shots) => {
    const { robot, outfit, pose, fitHardware } = await import('/robot.js')
    const { V, box, mat, steel, iron, black, cyan, yellow, sides, group, label } = await import('/parts.js')
    const { completeJob, recruit } = await import('/careers.js')
    const { yardLab } = await import('/industry.js')
    const T = await import('/node_modules/three/build/three.module.js')
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(28, (2 * innerWidth) / innerHeight, 0.04, 90)
    const stats = []
    const work = [
      { load: 9, draw: 22, distance: 36 },
      { load: 1, draw: 33, distance: 122 },
      { load: 2, draw: 96, distance: 29 },
      { load: 3, draw: 40, distance: 18, service: 1 },
      { load: 4, draw: 38, distance: 95 },
      { load: 7, draw: 62, distance: 18, service: 0.38 },
      { load: 3, draw: 12, distance: 16 },
      { load: 3, draw: 19, distance: 124, service: 0.35 },
    ]
    const { Frontier } = await import('/frontier.js')
    const world = new Frontier()
    world.start(7328, '22')
    world.advance(2400)
    const units = []
    for (const [j, task] of work.entries()) {
      const id = 43 + j
      const bot = robot(scene)
      let profile = recruit(id)
      for (let i = 1; i <= 180; i++) profile = completeJob(profile, task, yardLab, 30 * i)
      outfit(bot, id, world.evolution.fit(profile, world.age))
      if (!bot.prototypeMesh) throw Error('missing generated part')
      const f = bot.frame
      bot.crate = { center: V(0, 1.126, 0.653), half: 0.22, top: 0.22 }
      let lengthError = 0,
        gripError = 0,
        ground = 0
      const target = (i) => V(0.372 * i, 1.189, 0.541)
      for (let n = 0; n < 360; n++) {
        const t = n / 60
        bot.root.position.z = t * 1.52
        pose(bot, t, t * 6, 1, 0, target, 1)
        for (const l of bot.limbs) {
          if (!bot.motor)
            lengthError = Math.max(
              lengthError,
              Math.abs(l.thigh.position.distanceTo(l.shin.position) - f.thigh),
              Math.abs(l.shin.position.distanceTo(l.foot.position) - f.shin),
              Math.abs(l.arm.position.distanceTo(l.fore.position) - f.upper),
              Math.abs(l.hand.position.distanceTo(l.fore.position) - f.lower),
            )
          gripError = Math.max(gripError, l.hand.position.distanceTo(target(l.i)))
          if (!bot.motor)
            ground = Math.max(ground, Math.abs(Math.min(...bot.limbs.map((l) => l.foot.position.y)) - 0.151))
          else if (l.foot.visible || l.shin.visible || l.thigh.visible)
            throw Error('Legs left on undercarriage')
          lengthError = Math.max(
            lengthError,
            Math.abs(l.arm.position.distanceTo(l.fore.position) - f.upper),
            Math.abs(l.fore.position.distanceTo(l.hand.position) - f.lower),
          )
        }
      }
      for (const aux of bot.helpers) {
        lengthError = Math.max(
          lengthError,
          Math.abs(aux.upper.position.distanceTo(aux.lower.position) - aux.a),
          Math.abs(aux.lower.position.distanceTo(aux.wrist.position) - aux.b),
        )
        const touch = aux.wrist.position.y + (aux.high ? -0.135 : 0.135)
        gripError = Math.max(gripError, Math.abs(touch - (1.126 + (aux.high ? 0.22 : -0.22))))
      }
      if (bot.motor) {
        const sets = bot.motor.sets
        const prev = sets.map((s) => s.travel)
        if (prev.some((t) => t < 8)) throw Error('No wheel travel')
        bot.root.rotation.y = 0.5
        pose(bot, 6, 0)
        if ((sets[0].travel - prev[0]) * (sets[1].travel - prev[1]) >= 0) throw Error('No differential turn')
        const { beltPoint } = await import('/fabrication.js')
        const r = f.layout.radius - 0.018,
          h = f.layout.span
        if (sets[0].belt) ground = Math.abs(r + beltPoint(3 * h + Math.PI * r, h, r)[0])
        else ground = Math.max(...sets[0].wheels.map((w) => Math.abs(w.bearing.position.y - w.size)))
      }
      stats.push({
        name: f.name,
        base: f.layout.base,
        arms: bot.helpers.length + 2,
        gripError,
        lengthError,
        ground,
      })
      bot.crate = null
      bot.root.position.set(((j % 4) - 1.5) * 1.61, 0, 0)
      bot.root.rotation.y = j < 4 ? -0.24 + j * 0.05 : 0.32 - (j - 4) * 0.06
      bot.step = null
      pose(bot, 1.7 + j, 0)
      units.push(bot)
    }
    const test = robot(scene)
    fitHardware(test, { arms: 1, battery: 1, drive: 0 })
    fitHardware(test, { arms: 1, battery: 1, drive: 1, refitWork: units[0].frame.refitWork })
    if (!test.frame) throw Error('Missing refit')
    test.root.visible = false
    if (shots) {
      const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
      renderer.setSize(innerWidth, innerHeight)
      renderer.toneMapping = T.ACESFilmicToneMapping
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = T.PCFShadowMap
      document.body.append(renderer.domElement)
      scene.background = new T.Color(0x24333a)
      const sun = new T.DirectionalLight(0xffdfb1, 5.3)
      sun.position.set(3.5, 6, 3.8)
      sun.castShadow = true
      Object.assign(sun.shadow.camera, { left: -4, right: 4, bottom: -3, top: 3, near: 0.1, far: 16 })
      sun.shadow.mapSize.set(2048, 2048)
      sun.shadow.normalBias = 0.008
      scene.add(sun, new T.HemisphereLight(0xcce8ff, 0xd4a180, 1.8))
      const rim = new T.DirectionalLight(0x9fe5ff, 5.3)
      rim.position.set(-2, 3, -4)
      scene.add(rim)
      const { HDRLoader } = await import('/node_modules/three/examples/jsm/loaders/HDRLoader.js')
      const sky = await new HDRLoader().loadAsync('/sky.hdr')
      sky.mapping = T.EquirectangularReflectionMapping
      scene.environment = sky
      scene.environmentIntensity = 0.58
      box(scene, mat(0x39464b), 0, -0.37, 0, 15, 0.2, 9)
      box(scene, iron, 0, 2, -2.14, 16, 6, 0.22)
      for (let x = -5; x <= 5; x += 0.5) box(scene, black, x, 2, -2, 0.015, 5, 0.06)
      for (let y = 0.25; y < 4; y += 0.5) box(scene, steel, 0, y, -2.02, 12, 0.023, 0.06)
      for (const bot of units) {
        const x = bot.root.position.x
        const platform = group(scene)
        bot.platform = platform
        box(platform, iron, x, -0.05, 0, 1.49, 0.1, 1.12)
        box(platform, cyan, x, -0.025, 0.56, 0.81, 0.015, 0.013)
        box(platform, black, x, -0.091, 0.627, 1.49, 0.19, 0.14)
        label(platform, bot.frame.name.toUpperCase(), x, -0.085, 0.702, 0.95, 0.138, '#ffdea4')
      }
      camera.position.set(0, 1.74, 6.65)
      camera.lookAt(0, 1.15, 0)
      window.captureFrame = () => {
        renderer.setScissorTest(true)
        for (let row = 0; row < 2; row++) {
          for (let j = 0; j < units.length; j++)
            units[j].root.visible = units[j].platform.visible = Math.floor(j / 4) === row
          renderer.setScissor(0, ((1 - row) * innerHeight) / 2, innerWidth, innerHeight / 2)
          renderer.setViewport(0, ((1 - row) * innerHeight) / 2, innerWidth, innerHeight / 2)
          renderer.render(scene, camera)
        }
        for (const u of units) u.root.rotation.y += Math.PI
      }
      window.captureFrame()
    }
    return stats
  }, process.argv.includes('--shots'))
  console.log(result)
  if (process.argv.includes('--shots')) {
    await page.screenshot({ path: 'fleet-designs.jpg', quality: 94, timeout: 90000 })
    await page.evaluate(() => window.captureFrame())
    await page.screenshot({ path: 'fleet-rear.jpg', quality: 94, timeout: 90000 })
  }
  assert.equal(new Set(result.map((o) => o.base)).size, 3)
  assert.equal(new Set(result.map((o) => o.name)).size, result.length)
  assert.ok(result.some((r) => r.arms >= 4))
  for (const record of result)
    assert.ok(record.lengthError < 1e-6 && record.gripError < 0.005 && record.ground < 0.005)
} finally {
  await browser.close()
  await server.close()
}
