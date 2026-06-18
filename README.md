# 🐟 Floating Fish

A 3D tribute to [the levitating-gourami meme](https://knowyourmeme.com/) — the photo
of a giant gourami sitting on a concrete slab whose shadow lines up so perfectly
beneath it that the fish appears to *hover*.

This rebuilds that illusion in real time with **Three.js**: a procedurally-modeled
giant gourami gently swims in mid-air over a sunlit courtyard, while its shadow
stays **pinned to the ground** and refuses to follow it up — the exact uncanny
artifact that made the original go viral.

Everything is generated in code. **Zero external model or texture files.**

> Drag to orbit and you'll see the shadow really is a separate object lying on
> the ground — the fish is genuinely floating above it.

## Run it

```bash
npm install
npm run dev      # opens http://localhost:5180
```

Build a static bundle:

```bash
npm run build    # → dist/  (base: './', so it runs from any path)
npm run preview
```

## The toy

| Control | What it does |
| --- | --- |
| **Float height** | Lift the fish off the slab. The shadow stays planted (and subtly shrinks as it rises). |
| **Sun angle** | Sweep the sun; the shadow offsets accordingly. |
| **Wag speed** | Lazy hover ↔ agitated. |
| **Sunglasses** 😎 | It's an easter egg. |
| **Auto-orbit** | Slowly circles the fish when you're not interacting. |

Drag to orbit · scroll to zoom · **click the fish** to startle it.

## How it works

The whole project is procedural — built from `BufferGeometry` and `<canvas>` textures.

- **`src/fish.js`** — the gourami. The body is a parametric tube: elliptical
  cross-sections swept along a spine, with deep-bodied, laterally-compressed
  gourami proportions (a tall, narrow disc). Median fins (dorsal/anal) are thin
  ribbons whose base follows the real body ridge; the caudal fan, pectorals, and
  the signature thread-like pelvic feelers are separate meshes. A single traveling
  sine wave drives the swim; a fresnel term in the fragment shader adds wet-skin
  sheen.
- **`src/shadow.js`** — *the gag.* A flat dark ellipse on the slab that tracks the
  fish's `(x, z)` and the sun angle, but whose `y` is **locked to the ground** and
  ignores the fish's vertical bob. As the fish floats higher it shrinks/fades — but
  only as much as "shadow honesty" allows.
- **`src/environment.js`** — concrete slab (with tiling expansion-joint lines that
  give the eye a ground reference), hazy sky, fog, scattered leaves for scale, and
  a warm three-light rig (key sun + hemisphere fill + cool rim).
- **`src/textures.js`** — all canvas-generated textures: concrete, sky, shadow.
- **`src/postfx.js`** — `EffectComposer` with a high-threshold bloom (so only the
  eye catchlights glow), a warm vignette grade, and an `OutputPass`. Toggleable.
- **`src/main.js`** — renderer, camera, `OrbitControls` (clamped to keep the
  illusion intact, with idle auto-orbit), the render loop, and interaction wiring.
- **`src/ui.js`** — the control panel (vanilla DOM).

## Stack

Three.js `^0.160` · Vite 5 · vanilla JS. No framework.

## License

MIT
