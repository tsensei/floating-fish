import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Fish } from './fish.js'
import { buildEnvironment } from './environment.js'
import { FakeShadow } from './shadow.js'
import { PostFX } from './postfx.js'
import { buildUI } from './ui.js'

/* ============================================================
   Floating Fish — main entry.
   A giant gourami hovers over a sunlit concrete slab; its
   shadow stays pinned to the ground (the meme). Orbit around,
   crank the float height, give it sunglasses, startle it.
   ============================================================ */

const GROUND_Y = 0

// ---- shared, UI-controllable state ----
const state = {
  hoverHeight: 2.6, // fish group height above the slab
  realism: 0.7, // shadow honesty (0 cursed → 1 honest)
  sunAngle: 35, // sun azimuth, degrees
  wagSpeed: 1.0, // swim tempo
  sunglasses: false,
  autoOrbit: true,
}

// ---- renderer ----
const canvas = document.getElementById('scene')
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
})
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

// ---- scene + camera ----
const scene = new THREE.Scene()

// subtle reflections for the wet-skin sheen
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
pmrem.dispose() // release the generator's internal render targets

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 200)
// the iconic low 3/4 "meme angle" — broadside to the fish so its deep
// gourami profile reads, with a slight turn toward camera
const MEME_CAM = new THREE.Vector3(8.4, 2.4, 2.7)
const CAM_TARGET = new THREE.Vector3(0, 1.5, 0)
camera.position.copy(MEME_CAM)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.06
controls.minDistance = 3.5
controls.maxDistance = 16
controls.maxPolarAngle = Math.PI * 0.49 // never look from below the slab
controls.target.copy(CAM_TARGET)
controls.autoRotateSpeed = 0.6

// ---- world ----
const env = buildEnvironment(scene, GROUND_Y)
const fish = new Fish()
scene.add(fish.group)

const shadow = new FakeShadow(GROUND_Y)
shadow.setRealism(state.realism)
scene.add(shadow.mesh)

const postfx = new PostFX(renderer, scene, camera)

// debug handle (harmless; handy for live inspection)
window.__ff = { scene, fish, shadow, camera, controls, state, renderer }

// ---- sun angle → light position + shadow offset direction ----
const sunDir = new THREE.Vector2(1, 0)
function applySunAngle(deg) {
  state.sunAngle = deg
  const az = THREE.MathUtils.degToRad(deg)
  env.sun.position.set(Math.cos(az) * 8, 15, Math.sin(az) * 8)
  env.sun.target.position.set(0, 0, 0)
  sunDir.set(Math.cos(az), Math.sin(az)).normalize()
}
applySunAngle(state.sunAngle)

// ---- interaction: click the fish to make it flick ----
const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
let lastInteract = 0
const now = () => performance.now() / 1000

renderer.domElement.addEventListener('pointerdown', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1
  raycaster.setFromCamera(pointer, camera)
  if (raycaster.intersectObject(fish.body, true).length > 0) fish.flickTail(0.34)
})
controls.addEventListener('start', () => {
  lastInteract = now()
  controls.autoRotate = false
})

// ---- resize ----
function onResize() {
  const w = window.innerWidth
  const h = window.innerHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h)
  postfx.setSize(w, h)
}
window.addEventListener('resize', onResize)

// ---- UI ----
buildUI({ state, controls, applySunAngle })

// ---- main loop ----
const clock = new THREE.Clock()

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05)
  const t = clock.elapsedTime

  // swim
  fish.swimSpeed = state.wagSpeed
  fish.update(dt)
  fish.setSunglasses(state.sunglasses)

  // hover height + gentle buoyancy bob
  fish.group.position.y = state.hoverHeight + Math.sin(t * 0.6) * 0.16
  fish.group.rotation.y = Math.sin(t * 0.4) * 0.04
  fish.group.rotation.z = Math.sin(t * 0.9) * 0.025

  // decoupled shadow: tracks x/z + sun offset, Y stays on the slab
  const gap = fish.group.position.y - GROUND_Y
  const offX = -sunDir.x * gap * 0.05
  const offZ = -sunDir.y * gap * 0.05
  shadow.update(fish.group.position, gap, offX, offZ)

  // idle auto-orbit
  if (state.autoOrbit && t - lastInteract > 4) controls.autoRotate = true

  controls.update()
  postfx.render()
  requestAnimationFrame(tick)
}

// hide the loading overlay once the first frame is ready
requestAnimationFrame(() => {
  tick()
  const loading = document.getElementById('loading')
  if (loading) {
    loading.classList.add('hidden')
    setTimeout(() => loading.remove(), 900)
  }
})
