import { connectJournal } from './journal.js'
import { lighting } from './light.js'
import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { district } from './district.js'
import { game } from './game.js'
import { robot } from './robot.js'
import { yard } from './yard.js'
import { add } from './parts.js'
const $ = (s) => document.querySelector(s)
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
document.body.append(renderer.domElement)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.04
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(41, 1, 0.045, 100)
scene.background = new T.Color(0xfff0ce)
scene.fog = new T.FogExp2(0x839d9e, 0.056)
scene.environmentIntensity = 0.51
let env = new HDRLoader().load('/sky.hdr', () => {
  env.mapping = T.EquirectangularReflectionMapping
  scene.environment = env
})
const sun = add(scene, new T.DirectionalLight(0xffde9d, 7.1), 5, 8, -4)
sun.castShadow = true
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 28 })
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.008
sun.shadow.bias = -0.00022
sun.shadow.radius = 3
add(scene, new T.HemisphereLight(0xa2d5ff, 0xa29580, 0.71))
add(scene, new T.DirectionalLight(0xffe6cc, 1.26), -4, 4, 3)
const bot = robot(scene)
bot.root.position.set(-1.04, 0, 0)
bot.root.rotation.y = 0.61
const { spare, water, motes, donor } = yard(scene)
const field = district(scene, donor, spare, bot)
const orbitCam = camera.clone()
const controls = new OrbitControls(orbitCam, renderer.domElement)
controls.enablePan = false
controls.enableDamping = true
controls.minDistance = 0.79
controls.maxDistance = 7
controls.maxPolarAngle = 1.68
function resize() {
  camera.aspect = innerWidth / innerHeight
  renderer.setPixelRatio(Math.min(1.6, devicePixelRatio, Math.sqrt(2950000 / (innerWidth * innerHeight))))
  renderer.setSize(innerWidth, innerHeight)
  camera.updateProjectionMatrix()
  orbitCam.copy(camera)
}
resize()
window.onresize = resize
camera.position.set(camera.aspect < 0.94 ? -1.04 : 0, 1.43, 4.55)
orbitCam.copy(camera)
controls.target.set(camera.aspect < 0.94 ? -1.04 : 0, 1.22, 0)
controls.update()
$('#battery').innerHTML = '<i></i>'.repeat(10)
let last = 0,
  t = 0,
  update
const test = import.meta.env.DEV && new URLSearchParams(location.search).get('test')
const software = /swiftshader|llvmpipe|basic render/i.test(
  renderer
    .getContext()
    .getParameter(
      renderer.getContext().getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL || 7937,
    ),
)
function simplify() {
  scene.environment = null
  water.visible = false
  renderer.shadowMap.enabled = false
  const simple = new Map()
  scene.traverse((object) => {
    const m = object.material
    if (!m?.isMeshStandardMaterial) return
    if (!simple.has(m)) {
      const { color, map, transparent, depthWrite, side } = m
      if (map) map.anisotropy = 1
      simple.set(m, new T.MeshLambertMaterial({ color, map, transparent, depthWrite, side }))
    }
    object.material = simple.get(m)
  })
  sun.intensity = 2.45
  window.onresize = () => {
    resize()
    renderer.setPixelRatio(Math.min(0.84, Math.sqrt(325000 / (innerWidth * innerHeight))))
  }
  window.onresize()
}

const draw = software && !test ? () => renderer.render(scene, camera) : lighting(renderer, scene, camera)
const lightOffset = new T.Vector3(5, 8, -4)
function trackSun() {
  update.prepare()
  sun.target.position.copy(update.focus())
  sun.target.updateMatrixWorld()
  sun.position.copy(sun.target.position).add(lightOffset)
}
let frameId
function loop(now, background = false) {
  now = Math.max(last, now)
  let dt = last
    ? Math.min(background || document.hidden ? 2 : software ? 1.5 : 0.25, Math.max(0, (now - last) / 1000))
    : 1 / 60
  last = now
  const steps = Math.max(1, Math.ceil(dt * 60))
  for (let i = 0; i < steps; i++) {
    t += dt / steps
    update(dt / steps, t)
  }
  motes.position.x = Math.sin(t * 0.23) * 0.45
  if (!background && (!document.hidden || test)) {
    if (!update.atlas.draw(renderer, camera, dt)) {
      trackSun()
      draw()
    }
  }
  if (!test && !document.hidden && !background) frameId = requestAnimationFrame(loop)
}
T.DefaultLoadingManager.onLoad = async () => {
  update = await game(scene, bot, field, camera, controls)
  if (!test || test === 'storage') {
    try {
      t = await connectJournal(update)
    } catch (error) {
      console.error(error)
      const loader = $('#loader')
      loader.textContent = import.meta.env.PROD
        ? 'Cannot open this world. Allow browser storage and reload.'
        : 'Cannot load the saved world. Start the local server and reload.'
      loader.style.letterSpacing = 'normal'
      return
    }
  }
  if (software && !test) simplify()
  if (test) {
    window.state = update.state
    window.advance = (n, render = false) => {
      for (let i = 0; i < n; i++) update(1 / 60, (t += 1 / 60))
      if (render && !update.atlas.draw(renderer, camera, 1 / 60)) {
        trackSun()
        draw()
      }
      return [
        bot.root.position.toArray(),
        document.querySelector('.active')?.dataset.action,
        $('#job').textContent,
        $('#percent').textContent,
        $('#msg').textContent,
      ]
    }
  }
  if (test !== 'logic' && test !== 'storage') loop(performance.now())
  $('#loader')?.remove()
  if (!test) {
    last = performance.now()
    // Continue the same simulation without submitting WebGL work in a hidden tab.
    // An occluded window can lose animation frames while its save timer
    // remains alive. Keep one clock, with a draw-free fallback in that case.
    setInterval(() => {
      const now = performance.now()
      if (document.hidden || now - last > 950) loop(now, true)
    }, 250)
    const visibility = () => {
      cancelAnimationFrame(frameId)
      if (!document.hidden) frameId = requestAnimationFrame(loop)
    }
    document.addEventListener('visibilitychange', visibility)
    if (document.hidden) visibility()
  }
}
