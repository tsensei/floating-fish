import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

/* ============================================================
   PostFX — restrained, framerate-protective grade.
   High-threshold bloom (only the brightest specular catchlights
   glow — never the sky, never the shadow), then a gentle warm
   color grade + vignette to match a midday phone photo.
   Falls back to a raw render when disabled.
   ============================================================ */

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.42 },
    uWarm: { value: 0.045 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uWarm;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // subtle warm grade
      c.rgb += vec3(uWarm, uWarm * 0.35, -uWarm * 0.55);
      // vignette
      float d = distance(vUv, vec2(0.5));
      float vig = 1.0 - smoothstep(0.42, 0.78, d) * uVignette;
      c.rgb *= vig;
      gl_FragColor = c;
    }
  `,
}

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
    this.enabled = true

    const size = renderer.getSize(new THREE.Vector2())
    const composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))

    const bloom = new UnrealBloomPass(
      new THREE.Vector2(size.x, size.y),
      0.35, // strength
      0.4, // radius
      0.85, // threshold — high, so only bright catchlights bloom
    )
    composer.addPass(bloom)

    const grade = new ShaderPass(GradeShader)
    composer.addPass(grade)

    composer.addPass(new OutputPass())

    this.composer = composer
    this.bloom = bloom
    this.grade = grade
  }

  setSize(w, h) {
    this.composer.setSize(w, h)
  }

  render() {
    if (this.enabled) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
  }
}
