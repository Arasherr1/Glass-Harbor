// Static template companion. The UE adapter owns its canvas, WebGPU device, clock and save format.
export const notices = {
  rotate: ['Turn your phone sideways', 'Start in landscape. Keep the phone this way while the harbor loads.'],
  expand: ['Make room for the controls', 'Expand the landscape view or close the browser toolbar.'],
  ready: ['Glass Harbor', 'Tap to begin. Sound starts with your tap.'],
  loading: ['Entering Halcyon Reach', 'Keep this tab open and hold the phone in landscape.'],
  high: ['Preparing the quay', 'Checking high tide. Keep the phone in landscape.'],
  low: ['Preparing the quay', 'Checking low tide. Keep the phone in landscape.'],
  shaders: ['Preparing graphics', 'Waiting for the current pipeline jobs to finish.'],
  slow: ['Still loading', 'The first visit can take longer. Wait here or reload the page.'],
  interrupted: ['Loading stopped', 'The view changed or the tab went into the background. Return to landscape and reload.'],
  resume: ['Game paused', 'Tap to resume the game and sound.'],
  previous: ['Startup was interrupted', 'Close other tabs and try again on Low. Your last completed save stays on this device.'],
  insecure: ['Open the secure game link', 'WebGPU needs a secure browser connection. Open the HTTPS link directly.'],
  gpu: ['WebGPU is unavailable', 'Update Chrome or Safari and open the link outside any in-app browser.'],
  adapter: ['No compatible graphics device', 'Update your OS and browser, or use a supported device.'],
  texture: ['Texture format unavailable', 'This GPU needs a compatible texture set. Try the full BC and ASTC release.'],
  isolation: ['The game page is missing required headers', 'Open the original game link in its own tab.'],
  memory: ['The game ran out of memory', 'Close extra tabs, then reload on Low. The last completed checkpoint is available if stored.'],
  lost: ['Graphics interrupted', 'Close other tabs, then reload to return to your last completed save.'],
  failed: ['The harbor could not load', 'Check your connection and reload. Previously stored saves are kept.'],
}

export async function capabilities({ secure = globalThis.isSecureContext, gpu = navigator.gpu,
  isolated = globalThis.crossOriginIsolated, requireIsolation = true,
  sets = ['astc', 'bc'], mobile = true } = {}) {
  if (!secure) return { error: 'insecure' }
  if (!gpu?.requestAdapter) return { error: 'gpu' }
  let adapter
  try { adapter = await gpu.requestAdapter() } catch { return { error: 'adapter' } }
  if (!adapter || adapter.isFallbackAdapter || adapter.info?.isFallbackAdapter) return { error: 'adapter' }
  const preference = mobile ? ['astc', 'bc'] : ['bc', 'astc']
  const supported = preference.filter(set => adapter.features.has('texture-compression-' + set))
  const texture = supported.find(set => sets.includes(set))
  if (!texture) return { supported, error: 'texture' }
  // Keep Epic's compatibility test as the authority for all other required features.
  return { texture, supported, error: requireIsolation && !isolated ? 'isolation' : null }
}

export function tierFor(choice, { deviceMemory, hardwareConcurrency } = navigator) {
  if (choice === 'low' || choice === 'medium') return choice
  // Neither property is a GPU benchmark. Be conservative where either hint is absent.
  return deviceMemory >= 8 && hardwareConcurrency >= 8 ? 'medium' : 'low'
}

export function faultKind(error) {
  const text = String(error?.name || '') + ' ' + String(error?.message ?? error)
  return /out.of.memory|outofmemory|allocation failed|cannot enlarge memory|invalid array buffer length/i.test(text)
    ? 'memory' : 'failed'
}

export function statusCard(element, name, label, next) {
  const [heading, message] = notices[name] || notices.failed
  const title = document.createElement('h2')
  const body = document.createElement('p')
  title.textContent = heading
  body.textContent = message
  element.replaceChildren(title, body)
  element.setAttribute('role', 'status')
  if (label && next) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    button.addEventListener('click', next, { once: true })
    element.append(button)
  }
  element.hidden = false
}

const STARTED = 'gh-start-incomplete'
const NEXT_TIER = 'gh-next-tier'
function tabValue(key, value) {
  try {
    if (value === undefined) return sessionStorage.getItem(key)
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch { /* A storage-disabled browser can still see the recovery card. */ }
}

export class PhoneSession {
  constructor({ engine, bank, card, bounds, warn, tier = 'auto', sets, probe = capabilities, onPaused }) {
    Object.assign(this, { engine, bank, card, bounds, warn, tier, sets, probe, onPaused })
    this.state = 'idle'
    this.events = new AbortController()
    const listen = (target, event, fn) => target.addEventListener(event, fn, { signal: this.events.signal })
    const pause = () => this.pause()
    listen(document, 'visibilitychange', () => { if (document.hidden) pause() })
    listen(document, 'freeze', pause)
    listen(window, 'pagehide', pause)
    listen(window, 'blur', () => {
      // The player can focus Epic's same-origin Start button during a course boot.
      if (this.state === 'loading' && this.engine.loaderFocused?.()) return
      pause()
    })
    const reportMemory = event => {
      if (faultKind(event.reason ?? event.error ?? event.message) === 'memory') this.stop('memory')
    }
    listen(window, 'error', reportMemory)
    listen(window, 'unhandledrejection', reportMemory)
    listen(window, 'pageshow', () => this.fit())
    listen(window, 'resize', () => this.fit())
    listen(window, 'orientationchange', () => this.fit(true))
    if (screen.orientation) listen(screen.orientation, 'change', () => this.fit(true))
    if (window.visualViewport) listen(window.visualViewport, 'resize', () => this.fit())
    this.fit()
  }
  fit(rotated = false) {
    const blocked = this.bounds()
    if (rotated || blocked) this.waking = null
    if (this.state === 'loading' && (rotated || blocked)) return this.stop('interrupted')
    if (this.state === 'running') {
      if (!blocked && !rotated) { this.engine.resize(); return }
      this.pause()
    }
    if (!['idle', 'paused'].includes(this.state)) return
    if (blocked) return statusCard(this.card, blocked)
    if (this.state === 'paused') {
      statusCard(this.card, 'resume', 'Resume', () => this.resume())
      this.onPaused?.(this.card)
      return
    }
    const previous = tabValue(STARTED)
    statusCard(this.card, previous ? 'previous' : 'ready', previous ? 'Retry on Low' : 'Start',
      () => this.start(previous ? 'low' : tabValue(NEXT_TIER) || this.tier))
  }
  async start(choice) {
    if (this.state !== 'idle' || this.bounds() || document.hidden) return this.fit()
    this.state = 'loading'
    this.started = performance.now()
    tabValue(STARTED, '1')
    tabValue(NEXT_TIER, null)
    statusCard(this.card, 'loading')
    this.attempt = new AbortController()
    this.timeout = setTimeout(() => {
      if (this.state === 'loading') {
        this.showingRetry = true
        statusCard(this.card, 'slow', 'Reload', () => location.reload())
      }
    }, 90000)
    try {
      // Unlock from the actual touch event before any asynchronous probe.
      try {
        Promise.resolve(this.engine.unlockAudio()).catch(() => this.warn('Tap sound to enable audio.'))
      } catch { this.warn('Tap sound to enable audio.') }
      const result = await this.probe({ sets: this.sets })
      if (this.state !== 'loading') return
      if (result.error) return this.stop(result.error)
      let save
      try { save = await this.bank.read('auto') }
      catch {
        this.blockAutoWrite = true
        this.warn('Could not read the last save. Export a backup before leaving.')
      }
      if (this.state !== 'loading') return
      const tier = tierFor(choice)
      await this.engine.begin({ tier, choice, texture: result.texture, save, signal: this.attempt.signal,
        progress: (phase, pending) => {
          if (this.state !== 'loading' || this.showingRetry) return
          if (phase !== this.phase) {
            this.phase = phase
            statusCard(this.card, ['loading','high','low','shaders'][phase])
          }
          if (phase === 3 && pending !== this.remaining) {
            this.remaining = pending
            this.card.querySelector('p').textContent = pending ? pending + ' pipeline jobs pending.' : 'Finishing checks.'
          }
        },
        onError: error => this.stop(faultKind(error)), onDevice: device => this.watchDevice(device),
        onRestoreRejected: () => { this.blockAutoWrite = true },
        onInterruption: () => this.pause(), checkpoint: name => this.persist(name) })
      if (this.state !== 'loading') return
      clearTimeout(this.timeout)
      tabValue(STARTED, null)
      this.state = 'running'
      this.readyAt = performance.now()
      this.card.hidden = true
      this.timer = setInterval(() => this.persist(), 15000)
      if (document.hidden || this.bounds()) this.pause()
    } catch (error) { this.stop(faultKind(error)) }
  }
  watchDevice(device) {
    device.lost.then(() => this.stop('lost'))
    device.addEventListener('uncapturederror', event => {
      if (faultKind(event.error) === 'memory') this.stop('memory')
    }, { signal: this.events.signal })
  }
  async persist(name = 'auto') {
    if (this.state !== 'running' && this.state !== 'pausing') return false
    if (this.blockAutoWrite && name === 'auto') return false
    try {
      const data = this.engine.snapshot()
      if (!data?.byteLength) return false
      await this.bank.write(name, data)
      return true
    } catch { this.warn('Save failed. Export a backup before closing the tab.'); return false }
  }
  pause() {
    this.waking = null
    if (this.state === 'loading') return this.stop('interrupted')
    if (this.state !== 'running') return
    this.state = 'pausing'
    try {
      this.engine.cancelInput()
      this.engine.pause()
    } catch (error) { return this.stop(faultKind(error)) }
    void this.persist()
    this.state = 'paused'
    this.fit()
  }
  async resume() {
    if (this.state !== 'paused' || document.hidden || this.bounds()) return this.fit()
    // Another interruption can arrive while the OS is restoring audio focus.
    const attempt = this.waking = {}
    try {
      await this.engine.unlockAudio()
    } catch { this.warn('Audio is off. Tap sound to retry.') }
    if (attempt !== this.waking) return this.fit()
    this.waking = null
    if (this.state !== 'paused' || document.hidden || this.bounds()) return this.fit()
    try {
      this.engine.resize()
      this.engine.resume()
      this.state = 'running'
      this.card.hidden = true
    } catch (error) { this.stop(faultKind(error)) }
  }
  stop(reason) {
    if (this.state === 'stopped') return
    if (this.state === 'running') this.pause()
    if (this.state === 'stopped') return
    this.state = 'stopped'
    this.cleanup()
    tabValue(STARTED, null)
    const retryLow = reason === 'memory' || reason === 'lost'
    statusCard(this.card, reason, retryLow ? 'Reload on Low' : 'Reload', () => {
      if (retryLow) tabValue(NEXT_TIER, 'low')
      location.reload()
    })
  }
  cleanup() {
    this.state = 'stopped'
    this.waking = null
    clearInterval(this.timer)
    clearTimeout(this.timeout)
    this.events.abort()
    this.attempt?.abort()
  }
}
