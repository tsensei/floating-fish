import * as THREE from 'three'
import { makeShadowTexture } from './textures.js'

/* ============================================================
   FakeShadow — the secret sauce of the meme.

   A flat dark ellipse lying on the concrete. It tracks the
   fish's horizontal (x,z) position and the sun angle, but its
   Y is LOCKED to the ground and it ignores the fish's vertical
   bob. So the fish breathes up and down while the shadow stays
   nailed to the slab — the exact uncanny artifact that made the
   original photo go viral.

   As the fish floats higher the shadow shrinks and fades, but a
   "realism" control decides how honestly it reacts: honest =
   physical falloff, cursed = stays big and dark no matter how
   high the fish drifts (maximum dissonance).
   ============================================================ */

export class FakeShadow {
  constructor(groundY = 0) {
    this.groundY = groundY
    this.realism = 0.7 // 0 = cursed (no reaction), 1 = honest falloff
    this.baseScaleX = 1.35
    this.baseScaleZ = 3.1
    this.h0 = 2.6 // reference hover height where the shadow is "full"
    this.baseOpacity = 0.72

    const tex = makeShadowTexture()
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: this.baseOpacity,
    })
    this.material = mat

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = groundY + 0.006
    mesh.renderOrder = 1
    this.mesh = mesh
  }

  /**
   * @param {THREE.Vector3} fishPos  the fish group's world position
   * @param {number} hoverHeight     vertical gap (fish belly above slab)
   * @param {number} offsetX         horizontal shadow offset from sun angle
   * @param {number} offsetZ
   */
  update(fishPos, hoverHeight, offsetX = 0, offsetZ = 0) {
    this.mesh.position.x = fishPos.x + offsetX
    this.mesh.position.z = fishPos.z + offsetZ
    // y stays locked to the ground — the whole point.

    // honest physical falloff vs. cursed constant
    const honest = THREE.MathUtils.clamp(1 - (hoverHeight - this.h0) * 0.085, 0.4, 1.25)
    const cursed = 1.0
    const k = THREE.MathUtils.lerp(cursed, honest, this.realism)

    this.mesh.scale.set(this.baseScaleX * k, this.baseScaleZ * k, 1)
    this.material.opacity = this.baseOpacity * THREE.MathUtils.lerp(1.0, k, this.realism)
  }

  setRealism(v) {
    this.realism = THREE.MathUtils.clamp(v, 0, 1)
  }
}
