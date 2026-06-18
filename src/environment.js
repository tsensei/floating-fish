import * as THREE from 'three'
import { makeConcreteTextures, makeSkyTexture } from './textures.js'

/* ============================================================
   Environment — the sunlit rural concrete courtyard.
   Ground slab + hazy sky + fog + a few stray leaves for scale,
   and a warm three-light rig (key sun / hemisphere fill /
   cool rim) that keeps the deep disc body from going flat.
   ============================================================ */

function makeLeaf() {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.08, 0.06, 0.1, 0.22, 0, 0.32)
  s.bezierCurveTo(-0.1, 0.22, -0.08, 0.06, 0, 0)
  const geo = new THREE.ShapeGeometry(s)
  const mat = new THREE.MeshStandardMaterial({
    color: 0x8a6a3a,
    roughness: 0.85,
    side: THREE.DoubleSide,
  })
  return new THREE.Mesh(geo, mat)
}

export function buildEnvironment(scene, groundY = 0) {
  // --- sky + fog ---
  scene.background = makeSkyTexture()
  scene.fog = new THREE.Fog(0xe4dabf, 22, 70)

  // --- concrete slab ---
  const { map, roughnessMap } = makeConcreteTextures()
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshStandardMaterial({ map, roughnessMap, roughness: 1, metalness: 0 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = groundY
  ground.receiveShadow = true
  scene.add(ground)

  // --- stray leaves near the shadow, for scale + authenticity ---
  const leaves = new THREE.Group()
  const leafSpots = [
    [1.6, 0.9, 0.5], [-2.1, -1.3, 1.7], [0.4, 2.4, -0.6], [-1.2, 1.9, 2.3],
  ]
  for (const [x, z, rot] of leafSpots) {
    const leaf = makeLeaf()
    leaf.rotation.x = -Math.PI / 2
    leaf.rotation.z = rot
    leaf.position.set(x, groundY + 0.01, z)
    leaf.castShadow = true
    leaves.add(leaf)
  }
  scene.add(leaves)

  // --- lights ---
  const sun = new THREE.DirectionalLight(0xfff2dd, 1.2)
  sun.position.set(3.5, 15, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 40
  sun.shadow.camera.left = -8
  sun.shadow.camera.right = 8
  sun.shadow.camera.top = 8
  sun.shadow.camera.bottom = -8
  sun.shadow.bias = -0.0005
  scene.add(sun)
  scene.add(sun.target)

  const hemi = new THREE.HemisphereLight(0xeaddc0, 0x8a7f63, 0.65)
  scene.add(hemi)

  const rim = new THREE.DirectionalLight(0xbfe0ff, 0.45)
  rim.position.set(-6, 4, -8)
  scene.add(rim)

  return { ground, leaves, sun, hemi, rim }
}
