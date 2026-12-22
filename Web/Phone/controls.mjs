// Paths are decorative. The localized label is also the accessible name.
const paths = {
  menu: 'M6 5v14h3V5zM15 5v14h3V5z',
  sprint: 'M14 5a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 14 5M4 11l3-4h5l4 5h4M12 8l-3 6 5 2 2 5M10 13l-3 6H2',
  crouch: 'M15 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6 14l4-6h3l3 4h5M7 14l8 1-4 5H5M2 22h20',
  jump: 'M12 21V3M5 10l7-7 7 7M5 16l7-7 7 7',
  reload: 'M5 9a8 8 0 1 1 0 7M5 3v7h7',
  weapons: 'M3 6h16v5H9l-1 8H3l2-8H3zM21 7v3M9 14h4v-3',
  aim: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h5m10 0h5M12 2v5m0 10v5M12 12h.1',
  fire: 'M8 16 6 14l7-8 6-2-2 6-8 7zM4 16l3 3M1 18l4 4M8 5 3 10m15 5-5 5',
  interact: 'M9 13V5a2 2 0 0 1 4 0v5l6 1a2 2 0 0 1 2 2l-2 8H9l-6-7c-1-2 1-3 3-2l3 2M6 2l-1 4M17 2l1 4',
  scan: 'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M6 12a6 6 0 1 0 12 0 6 6 0 1 0-12 0M2 12h20',
  lull: 'M2 12h4l3-8 4 16 3-11 2 3h4',
  blade: 'M3 21l5-5m-3-3 6 6m-1-3 10-10 1-4-5 1L7 14',
  close: 'M20 12H4l6-6m-6 6 6 6',
  overload: 'M13 2 4 14h7l-1 8 10-13h-8z',
  blind: 'M3 3l18 18M3 12l4-4m5-2c7 0 10 6 10 6l-3 4M3 12s3 6 9 6h2',
  echo_ping: 'M2 11a10 10 0 0 1 20 0M6 11a6 6 0 0 1 12 0M10 11a2 2 0 1 1 4 0M12 11v9',
  thermal: 'M12 2c1 5-6 8-6 13a6 6 0 0 0 12 0c0-3-1-4-2-6l-2 3z',
  zoom: 'M2 10a8 8 0 1 0 16 0 8 8 0 1 0-16 0M16 16l6 6M6 10h8m-4-4v8',
  murmur: 'M3 18l9-7 9 7M3 10l9-7 9 7',
  wake: 'M2 12S6 5 12 5s10 7 10 7-4 7-10 7S2 12 2 12M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  lullaby: 'M17 17A9 9 0 0 1 7 3a9 9 0 1 0 14 13z',
}
export function boundsFor(view, spec) {
  const cs = getComputedStyle(view)
  const [t, r, b, l] = ['Top', 'Right', 'Bottom', 'Left'].map(
    side => Math.ceil(parseFloat(cs['padding' + side]) || 0) + spec.gutter)
  const width = view.clientWidth - l - r
  const height = view.clientHeight - t - b
  const error = view.clientWidth <= view.clientHeight ? 'rotate' :
    width < spec.minSafe[0] || height < spec.minSafe[1] ? 'expand' : null
  return { top: t, left: l, width, height, error }
}

export function regions(data, area, left) {
  return data.map(a => {
    const stretch = a.edge === 'fill'
    const w = stretch ? area.width - a.x - a.end : a.w
    const h = stretch ? area.height - a.y : a.h
    const x = (a.side === 'action') !== left ? area.width - a.x - w : a.x
    const y = a.edge === 'bottom' ? area.height - a.y - h : a.y
    return { key: a.key, x: x + area.left, y: y + area.top, w, h }
  })
}

export const controlDefaults = {
  size: 'regular', left: false, opacity: .83, sensitivity: 1, invertY: false, deadZone: .12,
  assist: .5, toggles: [], highContrast: false, subtitles: 1, subtitleOpacity: .9, rtl: false, labels: true,
  uiScale: 1, vision: 'standard',
}
export const palettes = {
  standard: ['#79ffdc','#ffc28a'], protanopia: ['#75dfff','#ffdc6b'],
  deuteranopia: ['#94dcff','#ffb55c'], tritanopia: ['#6fffc8','#ffb4d8'],
}
export function appearance(root, prefs, area) {
  const size = prefs.uiScale
  const colors = palettes[prefs.vision]
  // Keep safe-area geometry and the four explicit subtitle sizes independent of text scale.
  root.style.setProperty('--gh-menu', Math.max(16, Math.round(17 * size)) + 'px')
  root.style.setProperty('--gh-hud', Math.max(14, Math.round(15 * size)) + 'px')
  root.style.setProperty('--gh-mint', colors[0])
  root.style.setProperty('--gh-warm', colors[1])
  root.classList.toggle('gh-tight', area.width < 600 * size || area.height < 315)
  root.classList.toggle('gh-strong', prefs.highContrast)
}
// These four regions keep their positions on every action layer.
const continuous = new Set(['move', 'look', 'sprint', 'crouch'])
export class TouchDeck {
  constructor(root, spec, emit, prefs = {}) {
    this.root = root
    this.spec = spec
    this.send = (action, phase, x = 0, y = 0) => emit({ action, phase, x, y })
    this.prefs = { ...controlDefaults, ...prefs }
    this.deck = 'play'
    this.active = new Map()
    this.held = new Set()
    this.listen = new AbortController()
    for (const event of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
      root.addEventListener(event, e => this.pointer(e), { signal: this.listen.signal })
    }
    root.addEventListener('contextmenu', e => e.preventDefault(), { signal: this.listen.signal })
    // Suppress only the synthetic mouse sequence. Pointer events still report
    // every finger, including secondary touches which never receive a click.
    root.addEventListener('touchstart', e => e.preventDefault(), {
      passive: false, signal: this.listen.signal,
    })
    root.addEventListener('click', e => {
      // Keyboard and accessibility software can invoke a button directly.
      const el = e.target.closest('[data-action]')
      const key = el?.dataset.action
      if (e.detail !== 0 || !key || ['move', 'look'].includes(key)) return
      if (!this.spec.bindings[key].press) this.tap(key)
      else if (this.prefs.toggles.includes(key)) this.toggle(key, el)
      else {
        this.send(key, 'start')
        this.send(key, 'end')
      }
    }, { signal: this.listen.signal })
    this.render()
  }
  toggle(key, el) {
    if (this.held.delete(key)) this.send(key, 'end')
    else { this.held.add(key); this.send(key, 'start') }
    el.classList.toggle('latched', this.held.has(key))
    el.setAttribute('aria-pressed', String(this.held.has(key)))
  }
  // Browser bars can resize the viewport while the player is moving.
  // Reposition existing nodes so their captures and toggles survive. Active
  // touches keep the bounds at the start of the gesture until they lift.
  refit() {
    const { root, prefs, spec } = this
    const area = boundsFor(root, spec)
    if (area.error || !root.childElementCount) return this.render()
    const data = spec.sizes[prefs.size][this.deck]
    for (const {key, x, y, w, h} of regions(data, area, prefs.left)) {
      const el = root.querySelector('[data-action="' + key + '"]')
      if (!el) return this.render()
      el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`
    }
  }
  render(keepMotion = false) {
    const { root, prefs, spec } = this
    const area = boundsFor(root, spec)
    const keep = !area.error && keepMotion
    this.release(keep)
    for (const node of Array.from(root.children)) {
      if (!keep || !continuous.has(node.dataset.action)) node.remove()
    }
    root.classList.toggle('contrast', prefs.highContrast)
    root.classList.toggle('labels', prefs.labels)
    root.style.setProperty('--opacity', String(prefs.opacity))
    root.dir = prefs.rtl ? 'rtl' : 'ltr'
    root.dataset.deck = this.deck
    if (area.error) return area.error
    const data = spec.sizes[prefs.size][this.deck]
    for (const {key, x, y, w, h} of regions(data, area, prefs.left)) {
      if (keep && continuous.has(key)) continue
      const el = document.createElement(key === 'look' || key === 'move' ? 'div' : 'button')
      el.className = 'touch touch-' + key
      el.dataset.action = key
      el.setAttribute('aria-label', spec.labels[key])
      if (prefs.toggles.includes(key)) {
        el.classList.toggle('latched', this.held.has(key))
        el.setAttribute('aria-pressed', String(this.held.has(key)))
      }
      el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`
      if (key === 'move') {
        el.innerHTML = '<i class="grip"></i>'
      } else if (key !== 'look') {
        if (paths[key]) el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`
        const label = document.createElement('span')
        label.textContent = spec.labels[key]
        el.append(label)
        if (spec.hackCosts?.[key] != null) {
          const cost = document.createElement('small')
          cost.textContent = String(spec.hackCosts[key])
          el.append(cost)
          el.setAttribute('aria-label', [spec.labels[key], cost.textContent].join(' · '))
        }
      }
      root.append(el)
    }
    return null
  }
  tap(key) {
    // GH-UI-002: in the adaptive campaign HUD, Gear and Halo open radial menus
    // instead of swapping the action layer. The opening touch continues as a drag.
    if (this.adaptive && (key === 'weapons' || key === 'scan')) {
      this.send(key === 'weapons' ? 'gear_tap' : 'halo_scan', 'tap')
      return
    }
    const next = key === 'close' ? 'play' : this.spec.sizes.regular[key] ? key : null
    if (next) {
      if (this.deck === 'scan') this.send('halo_scan', 'end')
      this.deck = next
      this.render(true)
      if (next === 'scan') this.send('halo_scan', 'start')
      this.send('layer_' + next, 'tap')
      return
    }
    if (key === 'menu') this.release()
    const action = this.spec.bindings[key].tap || key
    this.send(action, 'tap')
    if (this.deck !== 'play' && key !== 'menu' && !['thermal', 'zoom'].includes(key)) this.tap('close')
  }
  pointer(event) {
    const id = event.pointerId
    let el = event.target.closest('[data-action]')
    // Chromium touch adjustment can retarget a finger in the gap between two
    // buttons onto a nearby button. Trust the finger's own coordinates instead.
    let origin = event.target
    if (event.pointerType === 'touch' && this.freeLook) {
      const hit = document.elementFromPoint(event.clientX, event.clientY)
      if (hit && event.type === 'pointerdown') {
        origin = hit
        const under = this.root.contains(hit) ? hit.closest('[data-action]') : null
        el = under && under !== this.root ? under : null
      }
    }
    if (event.type === 'pointerdown') {
      if (event.button !== 0 || this.active.has(id)) return
      // Free HUD space (outside the look rectangle, its rounded corners, gaps
      // between buttons) still turns the camera. Status buttons keep their taps.
      const free = !el && this.freeLook && !origin.closest?.('button,a,input,select,textarea,[data-act]')
      if (!el && !free) return
      if (free) el = this.root.querySelector('[data-action="look"]') || this.root
      const key = free ? 'look' : el.dataset.action
      if (Array.from(this.active.values()).some(p => p.key === key)) return
      event.preventDefault()
      // The OS can revoke a touch as the browser chrome changes.
      // Start a held action only if we can observe its release.
      try { (free ? this.root : el).setPointerCapture(id) } catch { return }
      const p = { el, key, x: event.clientX, y: event.clientY, bounds: el.getBoundingClientRect(), capture: free ? this.root : el }
      this.active.set(id, p)
      el.classList.add('pressed')
      if (key === 'move') this.move(p, event)
      if (this.spec.bindings[key].press) {
        if (this.prefs.toggles.includes(key)) this.toggle(key, el)
        else this.send(key, 'start')
      }
      return
    }
    const p = this.active.get(id)
    if (!p) return
    if (event.type === 'lostpointercapture' && event.target !== p.capture) return
    if (event.type === 'pointermove') {
      if (p.key === 'move') this.move(p, event)
      if (['look', 'fire', 'aim'].includes(p.key)) {
        const scale = this.prefs.sensitivity / this.root.clientHeight
        this.send('look', 'move', (event.clientX - p.x) * scale,
          (event.clientY - p.y) * scale * (this.prefs.invertY ? 1 : -1))
        p.x = event.clientX
        p.y = event.clientY
      }
      return
    }
    this.active.delete(id)
    this.lift(p)
    if (this.adaptive && event.type === 'pointerup' && ['weapons', 'scan'].includes(p.key)) this.send(p.key, 'release')
    const b = p.bounds
    if (event.type === 'pointerup' && p.key !== 'look' && event.clientX >= b.left && event.clientX <= b.right &&
        event.clientY >= b.top && event.clientY <= b.bottom && this.spec.bindings[p.key].tap) this.tap(p.key)
    if (event.type !== 'pointerup' && this.held.delete(p.key)) {
      p.el.classList.remove('latched')
      p.el.setAttribute('aria-pressed', 'false')
      this.send(p.key, 'end')
    }
  }
  move(p, event) {
    const r = p.bounds.width * .34
    const x = (event.clientX - p.bounds.left - p.bounds.width / 2) / r
    const y = (event.clientY - p.bounds.top - p.bounds.height / 2) / r
    const length = Math.hypot(x, y)
    const f = Math.max(0, Math.min(1, (length - this.prefs.deadZone) / (1 - this.prefs.deadZone))) /
      Math.max(length, .0001)
    p.el.firstChild.style.transform = `translate(${x * f * r}px,${y * f * r}px)`
    this.send('move', 'move', x * f, -y * f)
  }
  lift(p) {
    p.el.classList.remove('pressed')
    if (p.key === 'move') {
      p.el.firstChild.style.transform = ''
      this.send('move', 'end')
    } else if (this.spec.bindings[p.key].press && !this.prefs.toggles.includes(p.key)) {
      this.send(p.key, 'end')
    }
  }
  release(keepMotion = false) {
    for (const [id, p] of this.active) {
      if (keepMotion && continuous.has(p.key)) continue
      this.lift(p)
      this.active.delete(id)
    }
    if (keepMotion) return
    for (const key of this.held) this.send(key, 'end')
    this.held.clear()
    this.root.querySelectorAll('.latched').forEach(el => {
      el.classList.remove('latched')
      el.setAttribute('aria-pressed', 'false')
    })
  }
  reset() {
    this.release()
    if (this.deck === 'scan') this.send('halo_scan', 'end')
    this.deck = 'play'
    this.render()
  }
  destroy() {
    this.release()
    if (this.deck === 'scan') this.send('halo_scan', 'end')
    this.listen.abort()
    this.root.replaceChildren()
  }
}
