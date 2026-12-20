// Relative angular velocity. No absolute orientation or samples leave the device.
export class MotionLook {
  constructor(emit, active) {
    this.emit = emit
    this.active = active
    this.stop = () => { this.last = 0 }
    this.sample = event => {
      const rate = event.rotationRate
      if (!this.active() || !Number.isFinite(event.timeStamp) ||
          !Number.isFinite(rate?.beta) || !Number.isFinite(rate?.gamma)) {
        this.last = 0
        return
      }
      const now = event.timeStamp
      const dt = this.last ? (now - this.last) * .001 : 0
      this.last = now
      if (dt <= 0 || dt > .1) return
      const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180
      const pitch = rate.beta * Math.cos(angle) - rate.gamma * Math.sin(angle)
      const yaw = rate.beta * Math.sin(angle) + rate.gamma * Math.cos(angle)
      const quiet = v => Math.abs(v) < .65 ? 0 : v
      if (quiet(yaw) || quiet(pitch)) this.emit(-quiet(yaw) * dt / 135, quiet(pitch) * dt / 110)
    }
  }
  async enable() {
    this.disable()
    const api = window.DeviceMotionEvent
    if (!isSecureContext || !api) return false
    const request = this.pending = {}
    let granted = false
    try {
      granted = !api.requestPermission || await api.requestPermission() === 'granted'
    } catch { /* A rejected request is the same as a denial. */ }
    // A reset or a newer tap supersedes an outstanding OS permission dialog.
    // Let callers distinguish cancellation from a denied permission.
    if (this.pending !== request) return null
    this.pending = null
    if (!granted) return false
    this.listeners = new AbortController()
    const options = { signal:this.listeners.signal }
    window.addEventListener('devicemotion', this.sample, options)
    window.addEventListener('blur', this.stop, options)
    window.addEventListener('orientationchange', this.stop, options)
    document.addEventListener('visibilitychange', this.stop, options)
    return true
  }
  disable() {
    this.pending = null
    this.listeners?.abort()
    this.listeners = null
    this.stop()
  }
}
