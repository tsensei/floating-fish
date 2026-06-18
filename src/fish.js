import * as THREE from 'three'

/* ============================================================
   Fish — a procedurally generated giant gourami
   (Osphronemus goramy), built entirely from BufferGeometry.

   The body is a parametric tube: a chain of elliptical
   cross-sections swept along a spine. Gourami are deep-bodied
   and strongly laterally compressed, so each cross-section is
   much taller than it is wide. Long dorsal + anal fins run
   along the back and belly, a fan tail closes the rear, and a
   pair of thread-like pelvic feelers trail underneath — the
   gourami's signature.

   Everything animates from a single traveling sine wave so the
   fish appears to swim gently in place while it hovers.
   ============================================================ */

const clamp = (x, a, b) => Math.min(Math.max(x, a), b)
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t

// ----- body silhouette profiles, all in normalized u along the spine -----
// u = 0 at the nose, u = 1 at the caudal peduncle (tail base).
const BODY_LENGTH = 2.7

// A smooth hump centred at `c` with spread `w`.
const hump = (u, c, w) => Math.exp(-(((u - c) / w) ** 2))

function bodyProfile(u) {
  // Position along the spine: nose at +Z, tail base at -Z.
  const z = (0.5 - u) * BODY_LENGTH

  // Keep a touch of height at the nose (steep gourami forehead),
  // and pinch down to a thin peduncle at the tail.
  const noseTaper = mix(0.42, 1.0, smoothstep(0.0, 0.16, u))
  const tailTaper = mix(1.0, 0.14, smoothstep(0.62, 1.0, u))
  const taper = noseTaper * tailTaper

  // Arched back (top edge) and deep round belly (bottom edge).
  const back = 0.95 * hump(u, 0.40, 0.52) * taper
  const belly = -0.82 * hump(u, 0.52, 0.46) * taper

  const midY = (back + belly) * 0.5
  const halfH = (back - belly) * 0.5

  // Lateral compression: body is narrow side-to-side, widest near the head.
  const halfW = 0.34 * hump(u, 0.30, 0.55) * taper

  return { z, midY, halfH, halfW }
}

function buildBodyGeometry(rings = 80, radial = 28) {
  const positions = []
  const uvs = []
  const uAttr = [] // per-vertex normalized position along the body (for the swim wave)

  for (let i = 0; i <= rings; i++) {
    const u = i / rings
    const p = bodyProfile(u)
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * Math.PI * 2
      const x = p.halfW * Math.cos(v)
      const y = p.midY + p.halfH * Math.sin(v)
      positions.push(x, y, p.z)
      uvs.push(u, j / radial)
      uAttr.push(u)
    }
  }

  const indices = []
  const stride = radial + 1
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * stride + j
      const b = a + stride
      indices.push(a, b, a + 1)
      indices.push(a + 1, b, b + 1)
    }
  }

  // Close the nose with a single apex vertex (a tidy rounded snout).
  // Winding is (apex, j, j+1) so the cap normal points forward (+Z) and the
  // snout renders solid from the front — not see-through.
  const noseP = bodyProfile(0)
  const apexIndex = positions.length / 3
  positions.push(0, noseP.midY, noseP.z + 0.12)
  uvs.push(0, 0.5)
  uAttr.push(0)
  for (let j = 0; j < radial; j++) {
    indices.push(apexIndex, j, j + 1)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setAttribute('aU', new THREE.Float32BufferAttribute(uAttr, 1))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// sample the body's top / bottom edge at a given z (for median fins)
function edgeAt(z, top) {
  const u = clamp(0.5 - z / BODY_LENGTH, 0, 1)
  const p = bodyProfile(u)
  return top ? p.midY + p.halfH : p.midY - p.halfH
}

/**
 * A median fin (dorsal or anal): a thin ribbon in the fish's sagittal
 * plane (x≈0) whose base hugs the real body ridge and whose crest rises
 * away from it, with a softly rippled trailing edge. Seen broadside it
 * reads as a proper fin, not a cardboard flap.
 */
function buildMedianFin(z0, z1, crestFn, top = true, seg = 30) {
  const pos = []
  const inset = top ? -0.05 : 0.05 // sink the base slightly into the body
  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    const z = z0 + (z1 - z0) * t
    const baseY = edgeAt(z, top) + inset
    const crest = crestFn(t)
    const tipY = top ? baseY + crest : baseY - crest
    pos.push(0, baseY, z)
    pos.push(0, tipY, z)
  }
  const idx = []
  for (let i = 0; i < seg; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2)
    idx.push(a + 1, a + 3, a + 2)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// a flat membrane from a 2D outline (caudal fan, pectorals)
function flatShape(points) {
  const shape = new THREE.Shape()
  shape.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1])
  shape.closePath()
  return new THREE.ShapeGeometry(shape)
}

// ----- procedural scale / mottle texture on a canvas -----
function makeSkinTexture(palette) {
  const size = 1024
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')

  // Countershading gradient. The canvas Y axis maps to v — the angle AROUND
  // the body — not top-to-bottom, so we must place colors by where each v
  // lands: v=0.25 is the back (dark), v=0.75 is the belly (light), and the two
  // flanks (v=0, v=0.5) are the same mid tone. Stops at y=0 and y=1 match so
  // there's no seam where the texture wraps. This makes both sides identical.
  const grad = ctx.createLinearGradient(0, 0, 0, size)
  grad.addColorStop(0.0, palette.mid) // +X flank
  grad.addColorStop(0.25, palette.back) // back / dorsal (dark)
  grad.addColorStop(0.5, palette.mid) // -X flank
  grad.addColorStop(0.75, palette.belly) // belly / ventral (light)
  grad.addColorStop(1.0, palette.mid) // +X flank again (seamless)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  // soft mottled blotches (deterministic pseudo-random so it's stable)
  let seed = 1337
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  ctx.globalAlpha = 0.10
  for (let i = 0; i < 260; i++) {
    const r = 18 + rnd() * 70
    ctx.fillStyle = rnd() > 0.5 ? palette.blotchDark : palette.blotchLight
    ctx.beginPath()
    ctx.arc(rnd() * size, rnd() * size, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // the gourami's dark flank blotch — painted on BOTH flanks so the two
  // sides of the fish match. The body's flanks sit at v=0 (canvas y=0, which
  // straddles the texture seam) and v=0.5 (canvas y=size/2).
  ctx.globalAlpha = 0.26
  const drawBlotch = (yc) => {
    for (const oy of [-size, 0, size]) {
      // draw across the wrap seam so a flank at y=0 isn't clipped in half
      const g = ctx.createRadialGradient(size * 0.5, yc + oy, 6, size * 0.5, yc + oy, size * 0.17)
      g.addColorStop(0, palette.blotchDark)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, size, size)
    }
  }
  drawBlotch(0) // +X flank (straddles the seam)
  drawBlotch(size * 0.5) // -X flank
  ctx.globalAlpha = 1

  // overlapping scale arcs
  ctx.globalAlpha = 0.16
  ctx.strokeStyle = palette.scaleLine
  ctx.lineWidth = 1.4
  const step = 26
  for (let y = 0; y < size + step; y += step) {
    for (let x = 0; x < size + step; x += step) {
      const off = (Math.floor(y / step) % 2) * (step / 2)
      ctx.beginPath()
      ctx.arc(x + off, y, step * 0.62, Math.PI * 0.15, Math.PI * 0.85)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  return tex
}

const DEFAULT_PALETTE = {
  back: '#2b2719',
  mid: '#5d5038',
  belly: '#cdc2a0',
  blotchDark: '#1d1810',
  blotchLight: '#d9cfae',
  scaleLine: '#26221a',
  finColor: '#52472f',
  finTint: '#7a6c50',
}

export class Fish {
  constructor(palette = DEFAULT_PALETTE) {
    this.palette = palette
    this.group = new THREE.Group()
    this.t = 0
    this.swimAmp = 0.14 // base lateral wave amplitude
    this.swimSpeed = 1.0 // overall tempo multiplier
    this.flick = 0 // transient "startled" amplitude, decays to 0
    this.eyes = [] // eye groups, used to mount the sunglasses easter egg
    this.sunglasses = null
    this._build()
  }

  _build() {
    const pal = this.palette
    const skin = makeSkinTexture(pal)

    const bodyMat = new THREE.MeshStandardMaterial({
      map: skin,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.45,
    })

    // Wet-skin sheen: a fresnel rim term injected into the fragment shader.
    bodyMat.onBeforeCompile = (shader) => {
      shader.uniforms.uRimColor = { value: new THREE.Color(0xfff2dd) }
      shader.uniforms.uRimPower = { value: 3.2 }
      shader.uniforms.uRimStrength = { value: 0.16 }
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform vec3 uRimColor;
           uniform float uRimPower;
           uniform float uRimStrength;`,
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
           float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), uRimPower);
           gl_FragColor.rgb += uRimColor * rim * uRimStrength;`,
        )
    }

    // --- body ---
    this.bodyGeo = buildBodyGeometry()
    this.bodyMat = bodyMat
    this.body = new THREE.Mesh(this.bodyGeo, bodyMat)
    // The hovering gag uses an art-directed fake ground shadow (see shadow.js),
    // not a real shadow map — so the fish casts/receives nothing.
    this.body.castShadow = false
    this.body.receiveShadow = false
    this.group.add(this.body)

    // cache rest positions + per-vertex u for the swim deformation
    this._pos = this.bodyGeo.attributes.position
    this._base = this._pos.array.slice(0)
    this._u = this.bodyGeo.attributes.aU.array

    // --- fins ---
    const finMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.finColor),
      roughness: 0.6,
      metalness: 0.0,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    })
    this.finMat = finMat

    this.fins = []

    // Dorsal fin: a long ribbon along the back, peaking mid-body, with a
    // softly rippled trailing edge. Base follows the real body ridge.
    const dorsalCrest = (t) =>
      Math.pow(Math.sin(Math.PI * clamp(t * 1.05, 0, 1)), 0.8) * 0.42 + Math.sin(t * 26) * 0.012
    const dorsal = new THREE.Mesh(buildMedianFin(0.7, -1.18, dorsalCrest, true), finMat)
    this.body.add(dorsal)
    this.fins.push({ mesh: dorsal, axis: 'ridge', amp: 0.035, phase: 0 })

    // Anal fin: shorter ribbon along the belly, rear half.
    const analCrest = (t) =>
      Math.pow(Math.sin(Math.PI * clamp(t, 0, 1)), 0.9) * 0.28 + Math.sin(t * 22) * 0.01
    const anal = new THREE.Mesh(buildMedianFin(0.15, -1.05, analCrest, false), finMat)
    this.body.add(anal)
    this.fins.push({ mesh: anal, axis: 'ridge', amp: 0.035, phase: 1.1 })

    // Caudal (tail) fan at the rear, swishing on its pivot.
    const tail = new THREE.Mesh(
      flatShape([[0, 0.0], [0.5, 0.6], [0.74, 0.26], [0.82, 0.0], [0.74, -0.26], [0.5, -0.6]]),
      finMat,
    )
    tail.rotation.y = Math.PI / 2 // lay the fan into the sagittal plane, behind the body
    this.tail = tail
    this.tailPivot = new THREE.Group()
    this.tailPivot.position.set(0, bodyProfile(0.96).midY, -BODY_LENGTH * 0.5 + 0.04)
    this.tailPivot.add(tail)
    this.body.add(this.tailPivot)

    // Pectoral fins: small paddles on each flank, gently sculling.
    const pecGeo = flatShape([[0, 0], [0.34, 0.16], [0.46, 0.0], [0.34, -0.2], [0.08, -0.12]])
    for (const side of [1, -1]) {
      const pivot = new THREE.Group()
      pivot.position.set(side * 0.3, -0.02, 0.5)
      pivot.rotation.y = side * -0.55
      const pec = new THREE.Mesh(pecGeo, finMat)
      pec.scale.set(side, 1, 1)
      pivot.add(pec)
      this.body.add(pivot)
      this.fins.push({ mesh: pivot, axis: 'paddle', amp: 0.3, phase: side > 0 ? 0 : Math.PI, baseZ: side * -0.18 })
    }

    // Pelvic feelers — the thread-like gourami signature.
    for (const side of [1, -1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.16, -0.55, 0.45),
        new THREE.Vector3(side * 0.24, -1.0, 0.15),
        new THREE.Vector3(side * 0.2, -1.35, -0.35),
        new THREE.Vector3(side * 0.1, -1.55, -0.9),
      ])
      const feeler = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 26, 0.022, 6, false),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(pal.finTint), roughness: 0.7 }),
      )
      this.body.add(feeler)
      this.fins.push({ mesh: feeler, axis: 'sway', amp: 0.12, phase: side > 0 ? 0.4 : 2.0 })
    }

    // --- eyes (coppery iris ring + dark pupil + a tiny catchlight) ---
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x6e5436, roughness: 0.4, metalness: 0.1 })
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0c0a06, roughness: 0.12, metalness: 0.2 })
    // a small over-bright catchlight so the high-threshold bloom has something to grab
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
    for (const side of [1, -1]) {
      const eye = new THREE.Group()
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 24), irisMat)
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.088, 20, 20), pupilMat)
      pupil.position.set(side * 0.03, 0, 0.05)
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), glintMat)
      glint.position.set(side * 0.07, 0.045, 0.105)
      eye.add(iris, pupil, glint)
      eye.position.set(side * 0.235, 0.13, 0.84)
      this.body.add(eye)
      this.eyes.push(eye)
    }

    // --- gill plate hint (a subtle ridge line) ---
    const gillMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.back),
      roughness: 0.7,
      transparent: true,
      opacity: 0.5,
    })
    const gill = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.012, 6, 24, Math.PI), gillMat)
    gill.position.set(0, 0.05, 0.5)
    gill.rotation.set(Math.PI / 2, 0, 0)
    this.body.add(gill)

    // a faint mouth crease
    const mouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.016, 6, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.8 }),
    )
    mouth.position.set(0, -0.18, 1.16)
    mouth.rotation.set(0, 0, Math.PI)
    this.body.add(mouth)
  }

  /** Re-skin the fish with a new palette (geometry untouched). */
  setPalette(palette) {
    this.palette = palette
    const skin = makeSkinTexture(palette)
    this.bodyMat.map?.dispose()
    this.bodyMat.map = skin
    this.bodyMat.needsUpdate = true
    this.finMat.color.set(palette.finColor)
  }

  /** Trigger a one-shot "startled" tail snap. */
  flickTail(strength = 0.32) {
    this.flick = Math.min(this.flick + strength, 0.5)
  }

  /**
   * Drive the swim + fin animation by one frame.
   * @param {number} dt  delta time (s); swim tempo is scaled by this.swimSpeed
   */
  update(dt) {
    const speed = this.swimSpeed
    this.t += dt * speed

    // transient flick decays back to a serene hover (~0.8s settle)
    this.flick *= Math.exp(-dt * 3.2)
    if (this.flick < 0.002) this.flick = 0

    // ---- body: traveling lateral wave (head still, tail swishes) ----
    const base = this._base
    const arr = this._pos.array
    const u = this._u
    const amp = this.swimAmp + this.flick
    const k = 2.4 // wavelength along body
    const omega = 6.0
    for (let i = 0; i < u.length; i++) {
      const uu = u[i]
      const env = uu * uu // weight toward the tail
      const dx = amp * env * Math.sin(k * uu - omega * this.t)
      arr[i * 3] = base[i * 3] + dx
    }
    this._pos.needsUpdate = true
    this.bodyGeo.computeVertexNormals()

    // ---- tail fan follows the body's tail swish + adds flutter ----
    if (this.tail) {
      const tailWave = Math.sin(k * 1.0 - omega * this.t)
      const tailGain = 1 + this.flick * 3
      this.tailPivot.rotation.y = tailWave * 0.5 * tailGain
      this.tail.rotation.y = tailWave * 0.2
    }

    // ---- fins ----
    for (const f of this.fins) {
      if (f.axis === 'paddle') {
        f.mesh.rotation.z = (f.baseZ || 0) + Math.sin(this.t * 2.4 + f.phase) * f.amp
        f.mesh.rotation.x = Math.cos(this.t * 2.4 + f.phase) * f.amp * 0.4
      } else if (f.axis === 'sway') {
        f.mesh.rotation.z = Math.sin(this.t * 1.5 + f.phase) * f.amp
        f.mesh.rotation.x = Math.cos(this.t * 1.2 + f.phase) * f.amp * 0.6
      } else {
        // dorsal / anal undulation
        f.mesh.rotation.x = Math.sin(this.t * 4 + f.phase) * f.amp
      }
    }
  }

  /** Toggle the sunglasses easter egg (built lazily on first enable). */
  setSunglasses(on) {
    if (on && !this.sunglasses) this._buildSunglasses()
    if (this.sunglasses) this.sunglasses.visible = on
  }

  _buildSunglasses() {
    const g = new THREE.Group()
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.35, metalness: 0.5 })
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x05080c, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.86,
    })
    for (const side of [1, -1]) {
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.17, 28), lensMat)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 8, 28), frameMat)
      const pos = new THREE.Vector3(side * 0.26, 0.16, 1.04)
      lens.position.copy(pos)
      ring.position.copy(pos)
      g.add(lens, ring)
    }
    // bridge
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), frameMat)
    bridge.rotation.z = Math.PI / 2
    bridge.position.set(0, 0.18, 1.04)
    g.add(bridge)
    g.visible = false
    this.sunglasses = g
    this.body.add(g)
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose()
      if (o.material) {
        if (o.material.map) o.material.map.dispose()
        o.material.dispose()
      }
    })
  }
}

export { DEFAULT_PALETTE }
