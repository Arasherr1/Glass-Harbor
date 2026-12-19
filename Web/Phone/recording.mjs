// Collect game-frame samples only. No requestAnimationFrame estimates or JS-heap proxies.
const LIMIT = 360000
const MIB = 1024 * 1024
export class Recording {
  start() {
    this.active = true
    this.count = this.elapsed = this.peak = 0
    this.times = new Float64Array(LIMIT)
    this.calls = new Uint32Array(LIMIT)
    this.memory = []
    this.next = 0
    this.skip = true
    this.ended = ''
  }
  sample(ms, draws, heap) {
    if (!this.active || !Number.isFinite(ms) || ms <= 0) return
    if (this.skip) { this.skip = false; return }
    this.times[this.count] = ms
    if (Number.isInteger(draws) && draws > 0 && draws <= 0xffffffff) this.calls[this.count] = draws
    ++this.count
    this.elapsed += ms
    const wasm = Number.isSafeInteger(heap) && heap > 0 ? heap / MIB : 0
    if (this.elapsed >= this.next || wasm > this.peak) {
      this.memory.push([this.elapsed, wasm])
      this.peak = Math.max(this.peak, wasm)
      this.next = this.elapsed + 30000
    }
    this.lastHeap = wasm
    if (this.count === LIMIT) this.stop('Frame limit reached')
  }
  stop(reason = 'Stopped') {
    if (!this.active) return
    this.active = false
    this.ended = reason
    if (this.count && this.memory.at(-1)[0] < this.elapsed) this.memory.push([this.elapsed, this.lastHeap])
  }
  files() {
    if (this.active || !this.count) return null
    const frames = ['frame_ms,draw_calls\n']
    for (let start = 0; start < this.count; start += 4096) {
      let rows = ''
      for (let i = start; i < Math.min(start + 4096, this.count); ++i) {
        rows += this.times[i].toFixed(6) + ',' + (this.calls[i] || '') + '\n'
      }
      frames.push(rows)
    }
    const samples = ['elapsed_s,tab_mib,wasm_mib\n']
    for (const [ms, wasm] of this.memory)
      samples.push((ms / 1000).toFixed(6) + ',,' + (wasm || '') + '\n')
    return {
      frames: new Blob(frames, { type:'text/csv' }),
      memory: new Blob(samples, { type:'text/csv' }),
    }
  }
}
