/* ============================================================
   UI — the screenshot-friendly toy layer.
   Sliders (float height, shadow honesty, sun angle, wag speed),
   toggles (reveal the trick, sunglasses, physics off, auto-orbit,
   bloom), and buttons (screenshot, reset to the meme angle).
   Pure DOM, no framework.
   ============================================================ */

function el(tag, cls, html) {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (html != null) n.innerHTML = html
  return n
}

function addSlider(parent, { label, min, max, step, value, fmt, onInput }) {
  const row = el('div', 'ui-row')
  const lab = el('label', null, `<span>${label}</span><span class="val"></span>`)
  const valEl = lab.querySelector('.val')
  const input = el('input')
  input.type = 'range'
  input.min = min
  input.max = max
  input.step = step
  input.value = value
  const sync = () => { valEl.textContent = fmt ? fmt(+input.value) : input.value }
  input.addEventListener('input', () => { onInput(+input.value); sync() })
  sync()
  row.append(lab, input)
  parent.append(row)
  return input
}

function addToggle(parent, { label, active, onChange }) {
  const btn = el('button', 'ui-btn' + (active ? ' active' : ''), label)
  btn.addEventListener('click', () => {
    const on = !btn.classList.contains('active')
    btn.classList.toggle('active', on)
    onChange(on)
  })
  parent.append(btn)
  return btn
}

export function buildUI(ctx) {
  const { state, controls, applySunAngle } = ctx
  const ui = document.getElementById('ui')
  ui.innerHTML = ''

  // header
  const header = el('div', 'ui-title', '<span class="emoji">🐟</span><span>Floating Fish</span>')
  const collapse = el('button', 'ui-btn', '—')
  collapse.style.flex = '0 0 auto'
  collapse.style.minWidth = '30px'
  collapse.title = 'Hide panel'
  header.append(collapse)
  ui.append(header)
  ui.append(el('div', 'ui-subtitle', 'A giant gourami that forgot it isn’t in water. Its shadow stays on the ground.'))

  // sliders
  // base 1.6 keeps the lowest setting just grazing the slab (feelers reach
  // ~1.55 below the body centre) rather than clipping through it
  addSlider(ui, {
    label: 'Float height', min: 0, max: 11, step: 0.1, value: state.hoverHeight - 1.6,
    fmt: (v) => v.toFixed(1),
    onInput: (v) => { state.hoverHeight = 1.6 + v },
  })
  addSlider(ui, {
    label: 'Sun angle', min: 0, max: 360, step: 1, value: state.sunAngle,
    fmt: (v) => v + '°',
    onInput: (v) => applySunAngle(v),
  })
  addSlider(ui, {
    label: 'Wag speed', min: 0, max: 2.5, step: 0.05, value: state.wagSpeed,
    fmt: (v) => v.toFixed(2) + '×',
    onInput: (v) => { state.wagSpeed = v },
  })

  // toggles
  const toggles = el('div', 'ui-toggles')
  addToggle(toggles, { label: 'Sunglasses', active: state.sunglasses, onChange: (v) => { state.sunglasses = v } })
  addToggle(toggles, { label: 'Auto-orbit', active: state.autoOrbit, onChange: (v) => { state.autoOrbit = v; if (!v) controls.autoRotate = false } })
  ui.append(toggles)

  ui.append(el('div', 'ui-hint', 'Drag to orbit · scroll to zoom · click the fish to startle it'))

  // collapse / reopen panel
  document.getElementById('panel-toggle')?.remove() // avoid HMR duplicates
  const reopen = el('button')
  reopen.id = 'panel-toggle'
  reopen.textContent = '⚙'
  document.body.append(reopen)
  collapse.addEventListener('click', () => {
    ui.classList.add('collapsed')
    reopen.classList.add('show')
  })
  reopen.addEventListener('click', () => {
    ui.classList.remove('collapsed')
    reopen.classList.remove('show')
  })
}
