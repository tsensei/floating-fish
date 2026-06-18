import { defineConfig } from 'vite'

// Floating Fish — Vite config.
// `base: './'` makes the built bundle work when opened from any path
// (e.g. dragged into a browser or served from a sub-directory).
export default defineConfig({
  base: './',
  server: {
    open: false,
    port: 5180,
  },
  build: {
    outDir: 'dist',
    target: 'es2020',
  },
})
