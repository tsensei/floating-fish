import * as THREE from 'three'

/* ============================================================
   Procedural CanvasTextures — zero external asset files.
   Concrete slab, hazy daylight sky, and the soft shadow ellipse.
   ============================================================ */

// small deterministic PRNG so textures are stable across reloads
function makeRng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/**
 * Sun-bleached rural concrete: warm-grey base, multi-octave grime mottle,
 * tiling expansion-joint grid (the all-important ground reference for the
 * floating illusion), hairline cracks and aggregate speckle.
 */
export function makeConcreteTextures() {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const rnd = makeRng(20240617)

  // base
  ctx.fillStyle = '#c9bfa8'
  ctx.fillRect(0, 0, size, size)

  // multi-octave mottling (large -> small translucent blobs)
  const greys = ['#bdb39b', '#d3cab4', '#b3a98f', '#cabf9f', '#a89e84']
  for (const [count, rmin, rmax, alpha] of [
    [60, 110, 240, 0.12],
    [180, 40, 120, 0.1],
    [600, 8, 36, 0.08],
  ]) {
    ctx.globalAlpha = alpha
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = greys[(rnd() * greys.length) | 0]
      ctx.beginPath()
      ctx.arc(rnd() * size, rnd() * size, rmin + rnd() * (rmax - rmin), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1

  // expansion joints: draw at the canvas edges so they tile into a grid
  ctx.strokeStyle = '#8f856d'
  ctx.lineWidth = 7
  ctx.shadowColor = 'rgba(80,72,55,0.5)'
  ctx.shadowBlur = 5
  ctx.beginPath()
  ctx.moveTo(0, 0); ctx.lineTo(size, 0)
  ctx.moveTo(0, 0); ctx.lineTo(0, size)
  ctx.stroke()
  ctx.shadowBlur = 0

  // hairline cracks (jittered random walks, kept off the tiling edges)
  ctx.strokeStyle = 'rgba(70,63,48,0.45)'
  for (let c = 0; c < 5; c++) {
    let x = 120 + rnd() * (size - 240)
    let y = 120 + rnd() * (size - 240)
    let ang = rnd() * Math.PI * 2
    ctx.lineWidth = 1 + rnd() * 1.2
    ctx.beginPath()
    ctx.moveTo(x, y)
    const steps = 18 + (rnd() * 26 | 0)
    for (let i = 0; i < steps; i++) {
      ang += (rnd() - 0.5) * 0.9
      x += Math.cos(ang) * (6 + rnd() * 10)
      y += Math.sin(ang) * (6 + rnd() * 10)
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  // grime stains
  ctx.globalAlpha = 0.08
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = '#6e6450'
    ctx.beginPath()
    ctx.arc(rnd() * size, rnd() * size, 20 + rnd() * 80, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // aggregate speckle
  for (let i = 0; i < 4000; i++) {
    const v = rnd()
    ctx.fillStyle = v > 0.5 ? 'rgba(60,54,42,0.35)' : 'rgba(230,224,205,0.4)'
    ctx.fillRect(rnd() * size, rnd() * size, 1.4, 1.4)
  }

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(7, 7)
  map.anisotropy = 8

  // a cheap roughness map: brighter (rougher) base, joints/cracks slightly smoother
  const rcanvas = document.createElement('canvas')
  rcanvas.width = rcanvas.height = 256
  const rctx = rcanvas.getContext('2d')
  rctx.fillStyle = '#d8d8d8'
  rctx.fillRect(0, 0, 256, 256)
  const rr = makeRng(99)
  for (let i = 0; i < 1200; i++) {
    const g = 150 + (rr() * 90 | 0)
    rctx.fillStyle = `rgb(${g},${g},${g})`
    rctx.fillRect(rr() * 256, rr() * 256, 2, 2)
  }
  const roughnessMap = new THREE.CanvasTexture(rcanvas)
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping
  roughnessMap.repeat.set(7, 7)

  return { map, roughnessMap }
}

/** Warm hazy daylight gradient with a soft sun disc, for scene.background. */
export function makeSkyTexture() {
  const w = 512
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')

  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0.0, '#cdb892') // warm upper sky
  grad.addColorStop(0.45, '#e8dcc0') // hazy mid
  grad.addColorStop(0.72, '#efe7d4') // bright haze near horizon
  grad.addColorStop(1.0, '#d8cdb4') // ground haze
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // soft sun glow, upper area
  const sun = ctx.createRadialGradient(w * 0.72, h * 0.16, 4, w * 0.72, h * 0.16, 150)
  sun.addColorStop(0, 'rgba(255,250,238,0.8)')
  sun.addColorStop(0.3, 'rgba(255,246,224,0.32)')
  sun.addColorStop(1, 'rgba(255,244,220,0)')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, w, h)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Soft radial dark ellipse used by the decoupled fake shadow. */
export function makeShadowTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')

  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2)
  grad.addColorStop(0.0, 'rgba(14,10,4,0.95)')
  grad.addColorStop(0.4, 'rgba(26,20,10,0.8)')
  grad.addColorStop(0.72, 'rgba(38,30,16,0.34)')
  grad.addColorStop(1.0, 'rgba(40,32,18,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  // faint dust noise so it doesn't read as a clean sticker
  const rnd = makeRng(7)
  ctx.globalAlpha = 0.05
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = rnd() > 0.5 ? '#000' : '#5a4a2a'
    ctx.fillRect(rnd() * size, rnd() * size, 1.5, 1.5)
  }
  ctx.globalAlpha = 1

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
