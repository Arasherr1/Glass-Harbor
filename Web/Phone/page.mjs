import { mountPhone } from './companion.mjs'
import { appearance, boundsFor, controlDefaults, palettes } from './controls.mjs'
import { statusCard, faultKind } from './session.mjs'
import { MotionLook } from './motion.mjs'
import { Course } from './course.mjs'

const by = id => document.getElementById(id)
const root = by('course'), card = by('status'), deck = by('actions')
const prefsKey = 'glass-harbor-course-prefs-1'
const notices = ['', 'Fired', 'Hit', 'Reload', 'Reloaded', 'Blade', 'Find camera', 'Low signal',
  'Overload', 'Blind', 'Echo Ping', 'Interrupted', 'Murmur', 'Lullaby', 'Wake', 'No charge',
  'Get closer', 'Recorded', 'Lap saved', 'Load failed', 'Tap Use']
const names = ['','Sparrow','Rattle','Bellows','Arc-blade']
const magazines = ['', 'sparrow','rattle','bellows']
let messageTimer, warningTimer
function warn(text) {
  by('warning').textContent = text
  by('warning').hidden = false
  clearTimeout(warningTimer)
  warningTimer = setTimeout(() => {by('warning').hidden = true},6500)
}
function text(id, value) {
  if (by(id).textContent !== value) by(id).textContent = value
}

function readSettings(spec) {
  const result = { ...controlDefaults, toggles:['sprint','aim','crouch'], tier:'auto', sounds:true, fov:90 }
  const ranges = { opacity:[.5,1], sensitivity:[.4,2], assist:[0,1], deadZone:[0,.4], subtitleOpacity:[0,1] }
  try {
    const value = JSON.parse(localStorage.getItem(prefsKey))
    if (!value) return result
    for (const name of Object.keys(result))
      if (typeof result[name] === 'boolean' && typeof value[name] === 'boolean') result[name] = value[name]
    if (['low','medium','auto'].includes(value.tier)) result.tier = value.tier
    if (Object.hasOwn(spec.sizes,value.size)) result.size = value.size
    if (Object.hasOwn(palettes,value.vision)) result.vision = value.vision
    if (Number.isInteger(value.fov) && value.fov >= 70 && value.fov <= 110) result.fov = value.fov
    if (Number.isFinite(value.uiScale) && value.uiScale >= .8 && value.uiScale <= 1.5)
      result.uiScale = value.uiScale
    if (Number.isInteger(value.subtitles) && spec.subtitles[value.subtitles]) result.subtitles = value.subtitles
    if (Array.isArray(value.toggles)) result.toggles = spec.toggles.filter(k => value.toggles.includes(k))
    for (const [name,[min,max]] of Object.entries(ranges))
      if (Number.isFinite(value[name]) && value[name] >= min && value[name] <= max) result[name] = value[name]
  } catch { /* A private tab can still play with defaults. */ }
  return result
}

// Course feedback only. The original UE loader retains its own sound gesture.
function feedback() {
  let audio
  return {
    unlock() {
      if (!audio) {
        audio = new AudioContext()
        audio.onstatechange = () => {
          if (audio.state === 'interrupted') window.GlassHarborPhone?.options.onInterruption()
        }
      }
      return audio.resume()
    },
    suspend() { if (audio?.state === 'running') void audio.suspend().catch(() => {}) },
    play(note) {
      if (audio?.state !== 'running') return
      const osc = audio.createOscillator(), gain = audio.createGain()
      const now = audio.currentTime
      osc.frequency.value = note
      gain.gain.setValueAtTime(.03, now)
      gain.gain.exponentialRampToValueAtTime(.001, now + .08)
      osc.connect(gain).connect(audio.destination)
      osc.start(now)
      osc.stop(now + .09)
    },
  }
}

export function openCourse({ controls:spec, wire, textureSets }, probe) {
  if (!Array.isArray(textureSets) || !textureSets.length ||
      textureSets.some(set => set !== 'bc' && set !== 'astc')) {
    throw new Error('Missing cooked texture inventory')
  }
  const stage = by('stage'), hud = document.querySelector('.hud')
  const settings = by('settings'), dialog = by('choice')
  const sound = feedback()
  let phone, loader, preferences, lastTier = '', hasLoaded = false
  function boot(options) {
    loader = document.createElement('iframe')
    loader.title = 'Glass Harbor · Unreal test map'
    loader.allow = 'autoplay; fullscreen'
    loader.src = './index.html'
    loader.addEventListener('load', () => {
      if (options.signal.aborted) return
      // Let Epic show its original compatibility message and Click startup.
      if (!engine.ready && engine.warmStarted == null && !phone.session.showingRetry) card.hidden = true
      try {
        const child = loader.contentWindow
        const inspect = e => {
          const error = e.error || e.reason || e.message
          if (faultKind(error) === 'memory') options.onError(error)
        }
        child.addEventListener('error', inspect, {signal:options.signal})
        child.addEventListener('unhandledrejection', inspect, {signal:options.signal})
      } catch { options.onError(new Error('Expected the same-origin UE loader')) }
    })
    stage.replaceChildren(loader)
    return () => {
      gyro.disable()
      loader.remove()
      hud.hidden = true
      settings.close()
      dialog.close()
      revoke()
    }
  }
  function fit() {
    appearance(document.body,preferences,boundsFor(deck,spec))
    const look = deck.querySelector('.touch-look')
    if (!look) return
    root.classList.toggle('left', preferences.left)
    root.style.setProperty('--mid', (look.offsetLeft + look.offsetWidth / 2) + 'px')
    root.style.setProperty('--column', (look.offsetWidth - 8) + 'px')
    root.style.setProperty('--subtitle', spec.subtitles[preferences.subtitles] + 'px')
    root.style.setProperty('--backing', String(preferences.highContrast ? 1 : preferences.subtitleOpacity))
  }
  function display(s, f) {
    if (!hasLoaded) {
      hasLoaded = true
      hud.hidden = false
      loader.style.pointerEvents = 'none'
      requestAnimationFrame(fit)
    }
    const visibleTarget = f.targetDistance > 0 && f.targetDistance <= 2500
    const readout = visibleTarget ? 'Camera · ' + Math.round(f.targetDistance / 100) + ' m' : 'Find the camera'
    text('vitals', '✚ ' + s.health + '   ∿ ' + Math.floor(s.bandwidth) + '   ◆ ' + s.charges)
    text('weapon', names[s.weapon] + (s.weapon === 4 ? '' : '  ' + s[magazines[s.weapon]] + ' / ' + s.reserve))
    text('tide', (s.tideTime < 360 ? '≋ ↑ High' : '≋ ↓ Low') + ' · Lap ' + s.laps)
    hud.classList.toggle('scan', !!f.scan)
    text('target', f.upload ? 'Upload ' + Math.round(100 * (1 - f.upload)) + '%' :
      f.scan ? (f.thermal ? 'Thermal · ' : '') + readout :
      f.route ? '↑ Return gate · east' : engine.record.active ? '● Recording' : '')
    if (f.message) {
      text('hint', notices[f.message] || '')
      clearTimeout(messageTimer)
      messageTimer = setTimeout(() => text('hint',''),1800)
      if (preferences.sounds) sound.play(f.message === 2 ? 740 : 360)
    }
    lastTier = (f.medium ? 'Medium' : 'Low') + ' · ' + f.width + ' × ' + f.height + ' requested · ' + f.fullCrowd + ' detailed'
    if (f.question && !dialog.open && !document.hidden && !settings.open) {
      phone.touch.reset()
      dialog.showModal()
    }
    if (!f.question && dialog.open) dialog.close()
  }
  const engine = new Course({schema:wire, surface:stage, display, warn, boot, sound})
  engine.loaderFocused = () => !!loader && document.activeElement === loader
  const gyro = new MotionLook((x,y) => engine.input({
    action:'look',phase:'move',x:x * preferences.sensitivity,
    y:y * preferences.sensitivity * (preferences.invertY ? -1 : 1),
  }),() => phone.session.state === 'running' && !dialog.open && !document.hidden)
  const links = []
  function revoke() {
    while (links.length) URL.revokeObjectURL(links.pop())
    by('files').replaceChildren()
  }
  function paused(element) {
    dialog.close()
    const open = document.createElement('button')
    open.textContent = 'Options & recording'
    open.id = 'options-button'
    open.onclick = openSettings
    element.append(open)
    if (engine.tier !== 'low') {
      const low = document.createElement('button')
      low.textContent = 'Switch to Low'
      low.onclick = () => {
        engine.choose('low')
        by('tier').value = 'low'
        savePreferences()
        low.remove()
        warn('Phone Low will apply on Resume.')
      }
      element.append(low)
    }
  }
  phone = mountPhone({ input:deck,card,spec,engine,warn,preferences:readSettings(spec),
    sets:textureSets, probe, onPaused:paused })
  preferences = phone.touch.prefs
  appearance(document.body,preferences,boundsFor(deck,spec))
  new ResizeObserver(() => requestAnimationFrame(fit)).observe(deck)
  for (const [i,label] of ['Move & aim', 'Scan the camera', 'Cross the quay', 'Return to practice'].entries()) {
    const option = document.createElement('button')
    option.textContent = label
    option.onclick = () => { engine.input({action:'answer_' + (i+1),phase:'tap'}); dialog.close() }
    dialog.querySelector('.gh-options').append(option)
  }
  dialog.oncancel = event => { event.preventDefault(); phone.session.pause() }
  for (const [index,size] of spec.subtitles.entries()) by('subtitles').add(new Option(size+' px',index))
  for (const key of spec.toggles) {
    const label = document.createElement('label'), tick = document.createElement('input')
    tick.type = 'checkbox'
    tick.checked = preferences.toggles.includes(key)
    tick.onchange = () => {
      const other = preferences.toggles.filter(k => k !== key)
      preferences.toggles = tick.checked ? [...other,key] : other
    }
    label.append(spec.labels[key], tick)
    by('toggles').append(label)
  }
  for (const el of settings.querySelectorAll('input[id],select')) {
    const name = el.id
    const check = el.type === 'checkbox'
    const output = settings.querySelector('output[for="' + name + '"]')
    const showValue = () => {
      if (output) output.textContent = name === 'fov' ? el.value + '°' : Math.round(100 * el.value) + '%'
    }
    if (check) el.checked = preferences[name]
    else el.value = preferences[name]
    showValue()
    el.oninput = () => {
      preferences[name] = check ? el.checked :
        ['size','tier','vision'].includes(name) ? el.value : Number(el.value)
      showValue()
      if (name === 'vision' || name === 'uiScale') fit()
      if (name === 'tier') engine.choose(el.value)
    }
  }
  function openSettings() {
    revoke()
    by('tier').value = engine.choice
    const data = engine.record
    const files = data.files()
    const lines = [lastTier, data.active ? 'Armed for Resume' : data.ended || 'No recording yet']
    const s = phone.session
    const seconds = ms => (ms/1000).toFixed(2) + ' s'
    lines.push('Navigation to input ' + seconds(s.readyAt))
    lines.push('Start tap to input ' + seconds(s.readyAt - s.started))
    if (engine.warmDuration != null) lines.push('Course warm-up ' + seconds(engine.warmDuration))
    if (engine.peakHeapBytes) lines.push('Peak Wasm since first tick ' + (engine.peakHeapBytes/1048576).toFixed(1) + ' MiB')
    if (files) {
      lines.push(data.count + ' frames · ' + (data.elapsed/1000).toFixed(1) + ' s')
      lines.push('Peak Wasm in trace ' + data.peak.toFixed(1) + ' MiB')
      for (const [name, blob] of Object.entries(files)) {
        const link = document.createElement('a')
        link.textContent = 'Save ' + name
        link.href = URL.createObjectURL(blob)
        links.push(link.href)
        link.download = name + '.csv'
        by('files').append(link)
      }
    }
    text('report', lines.join('\n'))
    by('record').disabled = !!data.active
    settings.showModal()
  }
  by('gyro').onclick = async () => {
    if (gyro.listeners) gyro.disable()
    else if (!await gyro.enable()) {
      text('motion-state','Gyro unavailable. Swipe to look.')
      return
    }
    text('gyro', gyro.listeners ? 'Disable gyro look' : 'Enable gyro look')
    text('motion-state', gyro.listeners ? 'Sensor requested. Swipe also stays active.' : '')
  }
  by('record').onclick = () => {
    if (engine.record.count && !confirm('Replace the previous recording? Save its files first.')) return
    revoke()
    engine.record.start()
    by('record').disabled = true
    text('report','Armed. Tap Back, then Resume.')
  }
  function savePreferences() {
    try { localStorage.setItem(prefsKey, JSON.stringify(preferences)) }
    catch { warn('Settings apply to this visit only.') }
  }
  settings.onclose = () => {
    revoke()
    phone.touch.render()
    fit()
    savePreferences()
    if (phone.session.state === 'paused') phone.session.fit()
  }
  by('back').onclick = () => settings.close()
  return phone
}

async function start() {
  try {
    const response = await fetch('./phone/manifest.json')
    if (!response.ok) throw new Error('Missing phone layout')
    openCourse(await response.json())
  } catch { statusCard(card, 'failed', 'Reload', () => location.reload()) }
}
start()
