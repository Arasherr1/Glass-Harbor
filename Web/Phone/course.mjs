import { Recording } from './recording.mjs'
import { tierFor } from './session.mjs'

const picks = {
  weapon: ['sparrow','rattle','bellows','arc_blade'],
  ammunition: ['standard','shock','piercing'],
  hack: ['overload','blind','echo_ping'],
  lull: ['murmur','lullaby','wake'],
}
const clamp = (n, range) => Math.max(-range, Math.min(range, n))
const mapped = (keys, array) => Object.fromEntries(keys.map((key, i) => [key, array[i]]))

// The generated manifest and the C++ packet share one definition in GHPhoneFields.inl.
export class Course {
  constructor({ schema, surface, display, warn, boot, sound }) {
    Object.assign(this, { schema, surface, display, warn, boot, sound })
    this.format = 'glass-harbor-phone-course-v1'
    this.record = new Recording()
    this.names = schema.saved.map(s => s[0])
    this.pauseFlag = false
    this.ready = false
    this.cancelInput()
  }
  cancelInput() {
    this.held = {}
    this.edge = {}
    this.delta = { lookX:0, lookY:0 }
  }
  input({action, phase, x = 0, y = 0}) {
    if (this.pauseFlag || !this.ready) return
    const down = phase === 'start'
    if (action === 'move') {
      this.held.moveX = phase === 'end' ? 0 : clamp(x, 1)
      this.held.moveY = phase === 'end' ? 0 : clamp(y, 1)
    } else if (action === 'look') {
      this.delta.lookX = clamp(this.delta.lookX + x, 2)
      this.delta.lookY = clamp(this.delta.lookY + y, 2)
    } else if (['sprint','crouch','aim','fire','halo_scan'].includes(action)) {
      const key = action === 'halo_scan' ? 'scan' : action
      this.held[key] = down ? 1 : 0
      if (down && key === 'fire') this.edge.fire = 1
    } else if ((action === 'interact' || action === 'jump') && down) {
      this.edge[action] = 1
    } else if (phase === 'tap') {
      if (['reload','zoom','thermal'].includes(action)) this.edge[action] = 1
      for (const [key, choices] of Object.entries(picks)) {
        const i = choices.indexOf(action)
        if (i >= 0) this.edge[key] = i + 1
      }
      // A completed tap dismisses the scan deck before the next engine tick.
      if (this.edge.hack) this.edge.scan = 1
      if (/^answer_[1-4]$/.test(action)) this.edge.answer = Number(action.slice(-1))
    }
  }
  validateSave(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length !== this.names.length * 4) return false
    const floats = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    return this.schema.saved.every(([,min,max,whole],i) => {
      const n = floats.getFloat32(i * 4, true)
      return Number.isFinite(n) && n >= min && n <= max && (!whole || Number.isInteger(n))
    })
  }
  snapshot() { return this.latest?.slice() }
  restore(bytes) {
    if (!this.validateSave(bytes)) throw new Error('This course save is incompatible.')
    this.pending = bytes.slice()
    this.cancelInput()
  }
  unlockAudio() { return this.sound?.unlock() }
  pause() {
    this.pauseFlag = true
    this.record.stop('Paused')
    this.sound?.suspend()
    this.cancelInput()
  }
  resume() {
    this.pauseFlag = false
    this.skipFrame = true
    this.cancelInput()
    this.edge.resumed = 1
  }
  resize() {
    this.width = Math.round(this.surface.clientWidth * devicePixelRatio)
    this.height = Math.round(this.surface.clientHeight * devicePixelRatio)
  }
  begin(options) {
    this.options = options
    this.choice = options.choice || 'auto'
    options.preferences.tier = this.choice
    this.tier = options.tier
    this.resize()
    if (options.save) this.restore(options.save)
    return new Promise((resolve, reject) => {
      this.resolve = resolve
      this.reject = reject
      if (window.GlassHarborPhone) throw new Error('The course is already active.')
      window.GlassHarborPhone = this
      const close = () => {
        this.ready = false
        if (window.GlassHarborPhone === this) delete window.GlassHarborPhone
        this.sound?.suspend()
        this.record.stop('Session interrupted')
        this.unload?.()
        reject(new Error('Canceled'))
      }
      if (options.signal.aborted) return close()
      options.signal.addEventListener('abort', close, {once:true})
      this.unload = this.boot(options)
    })
  }
  choose(choice) {
    if (!['auto','low','medium'].includes(choice)) throw new Error('Unknown tier')
    this.choice = choice
    this.tier = tierFor(choice)
    this.options.preferences.tier = choice
  }
  fail() {
    this.options.onError(new Error('Phone bridge schema mismatch'))
    return false
  }
  read(keys, restore) {
    if (this.options.signal.aborted) return false
    if (keys.length !== this.schema.inputs.length || restore.length !== this.names.length) return this.fail()
    const data = { ...this.held, ...this.edge, ...this.delta,
      version:1, paused:+this.pauseFlag, restore:0, medium:+(this.tier === 'medium'),
      automatic:+(this.choice === 'auto'), viewWidth:this.width, viewHeight:this.height,
      assist:this.options.preferences.assist, fov:this.options.preferences.fov }
    if (this.pending && !this.pauseFlag) {
      const copy = new DataView(this.pending.buffer, this.pending.byteOffset)
      for (let i = 0; i < restore.length; ++i) restore[i] = copy.getFloat32(i * 4, true)
      data.restore = 1
      this.pending = null
    }
    this.schema.inputs.forEach((k,i) => { keys[i] = Number.isFinite(data[k]) ? data[k] : 0 })
    this.edge = {}
    this.delta.lookX = this.delta.lookY = 0
    return true
  }
  commit(state, hud, heapBytes) {
    if (this.pauseFlag || this.options.signal.aborted) return
    if (state.length !== this.names.length || hud.length !== this.schema.frame.length) return this.fail()
    const raw = new Uint8Array(state.buffer, state.byteOffset, state.byteLength)
    const info = mapped(this.schema.frame, hud)
    if (Number.isSafeInteger(heapBytes) && heapBytes > 0)
      this.peakHeapBytes = Math.max(this.peakHeapBytes || 0,heapBytes)
    if (info.restored < 0) {
      this.options.onRestoreRejected()
      this.warn('Could not return to that position. Autosave is off. Use a manual slot.')
    }
    if (!this.validateSave(raw)) {
      this.latest = null
      if (!this.invalid) this.warn('Position out of bounds. No new save was written.')
      this.invalid = true
      return
    }
    this.invalid = false
    if (info.warmPhase) {
      this.warmStarted ??= performance.now()
      this.options.progress(info.warmPhase,info.pipelines)
      return
    }
    // Never retain views into a Wasm buffer across allocation or heap growth.
    this.latest = raw.slice()
    const values = mapped(this.names, state)
    if (!this.ready) {
      this.ready = true
      this.warmDuration = this.warmStarted == null ? null : performance.now() - this.warmStarted
      this.resolve()
    }
    if (!this.skipFrame) this.record.sample(info.frameMs, info.draws, heapBytes)
    this.skipFrame = false
    if (info.question && !this.question) queueMicrotask(() => this.options.checkpoint('last-choice'))
    this.question = !!info.question
    this.display(values, info)
    if (info.checkpoint || info.restored > 0)
      queueMicrotask(() => this.options.checkpoint('auto'))
  }
}
