// Deliberately isolated from game storage. The background is a single concept still.
const frame = document.querySelector('#canvas')
const deck = document.querySelector('#deck')
const sheet = document.querySelector('#sheet')
const gate = document.querySelector('#gate')
const expandButton = gate.querySelector('button')
const canExpand = () => document.fullscreenEnabled && !!document.documentElement.requestFullscreen
const screenLabel = () => document.fullscreenElement ? 'Exit full screen' : 'Go full screen'
const signal = document.querySelector('#signal')
const settings = { ...controlDefaults, toggles: ['sprint', 'crouch', 'aim'], zones: false, tier: 'auto' }
const fullNames = { echo_ping: 'Echo Ping', arc_blade: 'Arc-blade', overload: 'Overload',
  thermal: 'Thermal', murmur: 'Murmur', lullaby: 'Lullaby', piercing: 'Armor-piercing',
  standard: 'Standard', halo_scan: 'Halo scan', weapons: 'Weapons', play: 'Ready', ammo: 'Ammunition' }
const nameOf = key => fullNames[key] || spec.labels[key] || key
const number = n => Math.round(n * 100)
const defaultText = 'Move, swipe or tap a control'
let clear, selected = 'main', generation = 0
let lastSound, audio, adapterResult, logicResult
const held = new Set()
const controls = new TouchDeck(deck, spec, event => receive(event), settings)
const gyro = new MotionLook((x,y) => receive({ action:'look', phase:'move',
  x:x * settings.sensitivity, y:y * settings.sensitivity * (settings.invertY ? -1 : 1) }),
  () => sheet.hidden && gate.hidden && !document.hidden)
function tell(message, timeout=1600) {
  signal.textContent = message
  clearTimeout(clear)
  clear = setTimeout(() => { signal.textContent = '' }, timeout)
}
function receive({action, phase, x, y}) {
  if (action === 'pause') { panel('main'); return }
  if (action.startsWith('layer_')) {
    frame.classList.toggle('scanning', controls.deck === 'scan')
    if (controls.deck === 'scan') tell('')
    else if (controls.deck !== 'play') tell(nameOf(controls.deck))
    return
  }
  if (phase === 'start') held.add(action)
  if (phase === 'end') held.delete(action)
  const other = Array.from(held, nameOf)
  if (phase === 'move' && action === 'move') other.push('Move ' + number(Math.hypot(x,y)) + '%')
  if (phase === 'move' && action === 'look') other.push('Look ' + (Math.abs(x) > Math.abs(y) ?
    (x > 0 ? 'right' : 'left') : (y > 0 ? 'up' : 'down')))
  if (phase === 'tap') {
    other.push(nameOf(action))
    if (['sparrow', 'rattle', 'bellows', 'arc_blade'].includes(action)) {
      document.querySelector('#gun').textContent = nameOf(action)
      frame.classList.toggle('melee', action === 'arc_blade')
    }
  }
  if (other.length) tell(other.join(' + '))
}
function fit() {
  Object.assign(controls.prefs, settings)
  frame.classList.toggle('mirror', settings.left)
  frame.classList.toggle('help', settings.zones)
  const blocked = controls.render()
  appearance(frame, settings, boundsFor(deck,spec))
  if (!sheet.hidden && selected === 'device') updateReport()
  if (blocked) {
    frame.dataset.blocked = blocked
    gate.querySelector('h2').textContent = notices[blocked][0]
    expandButton.hidden = blocked !== 'expand' || !canExpand()
    expandButton.textContent = screenLabel()
    let tip = 'If the screen stays upright, unlock rotation on your phone.'
    if (blocked === 'expand') {
      if (document.fullscreenElement) tip = 'Try reducing display zoom or using a larger screen.'
      else if (canExpand()) tip = 'Hide the browser bars to make more space for your thumbs.'
      else tip = 'Hide the toolbar in your browser’s page menu or reduce display zoom.'
    }
    gate.querySelector('p').textContent = tip
    gate.hidden = false
    return
  }
  delete frame.dataset.blocked
  gate.hidden = true
  const look = deck.querySelector('.touch-look')
  const caption = frame.querySelector('.caption')
  caption.style.left = (look.offsetLeft + look.offsetWidth / 2) + 'px'
  caption.style.setProperty('--caption-width', Math.max(118,look.offsetWidth - 8) + 'px')
  caption.style.setProperty('--caption-size', spec.subtitles[settings.subtitles] + 'px')
  caption.style.setProperty('--caption-opacity', settings.highContrast ? 1 : settings.subtitleOpacity)
  document.querySelector('.footnote').hidden = look.offsetWidth < 284
  signal.style.left = caption.style.left
  signal.style.maxWidth = look.offsetWidth + 'px'
}
const bytesOf = prefs => new TextEncoder().encode(JSON.stringify(prefs))
const readLayout = bytes => ({uiScale:1,vision:'standard',...JSON.parse(new TextDecoder().decode(bytes))})
function isLayout(bytes) {
  try {
    const p = readLayout(bytes)
    return Object.keys(p).length === Object.keys(settings).length &&
      ['auto', 'low', 'medium'].includes(p.tier) &&
      Object.hasOwn(palettes,p.vision) && p.uiScale >= .8 && p.uiScale <= 1.5 &&
      Object.keys(settings).every(k => Object.hasOwn(p, k) && typeof p[k] === typeof settings[k]) &&
      Object.hasOwn(spec.sizes, p.size) && Array.isArray(p.toggles) &&
      p.toggles.every(x => spec.toggles.includes(x)) && p.opacity >= .5 && p.opacity <= 1 &&
      p.deadZone >= 0 && p.deadZone <= .4 && p.assist >= 0 && p.assist <= 1 &&
      p.sensitivity >= .4 && p.sensitivity <= 2 && p.subtitleOpacity >= 0 && p.subtitleOpacity <= 1 &&
      Number.isInteger(p.subtitles) &&
      p.subtitles >= 0 && p.subtitles <= 3
  } catch { return false }
}
const bank = new SaveBank(isLayout, 'glass-harbor-control-study')
const backup = 'glass-harbor-control-study'
let saved = false
async function storeFit() {
  try {
    await bank.write('auto', bytesOf(settings))
    saved = true
  } catch { saved = false }
}
function configure(key, value) {
  settings[key] = value
  generation++
  fit()
}
const option = (key, label) => `<label><span>${label}</span><input type="checkbox" data-option="${key}" ${settings[key] ? 'checked' : ''}></label>`
const action = (key, label) => `<button type="button" data-go="${key}">${label}</button>`
const combo = (key, label, values) => `<label>${label}<select data-option="${key}">${values.map(([k,v]) =>
  `<option value="${k}" ${settings[key] === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`
const range = (key, label, min, max) => `<label><span>${label}</span><input type="range" data-option="${key}" min="${min}" max="${max}" step=".01" value="${settings[key]}"><output>${number(settings[key])}%</output></label>`
function sections() {
  return {
    main: ['Touch study', action('fit','Layout & text') + action('motion','Input preferences') +
      action('learn','Try the controls') + action('device','Device checks') + action('data','Layout backup') +
      action('dialogue', 'Sample dialogue') + (canExpand() ? action('fullscreen', screenLabel()) : '') +
      '<p class="note">This is a touch rehearsal on a static image. It does not load Unreal or measure game performance.</p>'],
    fit: ['Layout & text', option('left', 'Left-handed') +
      combo('size','Button size',[['compact','Compact'],['regular','Regular'],['large','Large']]) +
      range('uiScale','UI scale',.8,1.5) +
      combo('vision','Marker colors',Object.keys(palettes).map(k=>[k,k[0].toUpperCase()+k.slice(1)])) +
      range('opacity', 'Button opacity',.5,1) + combo('subtitles','Subtitles',spec.subtitles.map((v,i)=>[i, v+' px'])) +
      range('subtitleOpacity','Subtitle background',0,1) + option('labels','Show labels') +
      option('highContrast','High contrast') + option('zones','Show look area') +
      option('rtl','Test right-to-left menus') + '<p class="note">The direction test keeps the English labels and preserves the selected hand.</p>'],
    motion: ['Input preferences', range('sensitivity','Sensitivity',.4,2) +
      range('deadZone','Stick dead zone',0,.4) + range('assist','Aim assist',0,1) + option('invertY','Invert vertical look') +
      '<h3>Toggle instead of hold</h3>' + spec.toggles.map(key =>
        `<label>${nameOf(key)}<input data-toggle="${key}" type="checkbox" ${settings.toggles.includes(key)?'checked':''}></label>`).join('') +
      '<p class="note">The study stores the assist value. Try it against the camera in the Unreal course.</p>'],
    learn: ['Try the controls', '<ul><li>Drag the stick and swipe the center at the same time. Small stick movements walk.</li>' +
      '<li>Drag on Fire or Aim to turn. Sprint and crouch sit above the stick.</li>' +
      '<li>Tap Gear to select a weapon or ammo. Tap Blade to equip the Arc-blade.</li>' +
      '<li>Halo previews a camera 18 m away. Each hack shows its Bandwidth cost. Surge is Overload, Ping is Echo Ping and Heat is thermal vision.</li>' +
      '<li>Lull opens Murmur, Lullaby and Wake. Tap Back to close a deck.</li></ul>'],
    device: ['Device checks', '<p id="report"></p>' +
      combo('tier','Graphics preference',[['auto','Auto'],['low','Low'],['medium','Medium']]) +
      action('check', 'Check WebGPU') + (checkModule ? action('wasm','Test Wasm logic') : '') +
      action('gyro', gyro.listeners ? 'Disable gyro look' : 'Enable gyro look') +
      action('audio','Play a tone') + action('report','Download device check') +
      '<p id="test-result" role="status">Run Check WebGPU before saving your report. It includes only study readings. Enter model, OS and browser separately in the log.</p>' +
      '<p class="note">This static image has no live 3D rendering. The study never requests a full GPU device or connects to a server.</p>'],
    data: ['Layout backup', '<p>These files contain your control preferences only. No game progress is stored in this study.</p>' +
      action('keep','Request persistent storage') + action('export','Export layout') + action('import','Import layout') +
      '<input id="load" hidden type="file" accept=".json,application/json"><p role="status" id="test-result"></p>'],
    dialogue: ['Madam Oyelaran', '<p>“One sealed case. One walk to the docks. We have a deal?”</p>' +
      ['Who’s paying?', 'What’s in the case?', 'Tell me about the route.', 'I’ll think about it.'].map((v,i) => action('answer_' + (i+1),v)).join('')],
  }
}
function panel(key) {
  selected = key
  const [title, html] = sections()[key]
  if (sheet.hidden) { controls.reset(); held.clear(); frame.classList.remove('scanning') }
  sheet.hidden = false
  deck.inert = true
  sheet.innerHTML = `<section class="menu" dir="${settings.rtl?'rtl':'ltr'}"><header><div><small>Glass Harbor</small><h2>${title}</h2></div>
      ${action(key==='main'?'resume':'main',key==='main'?'Done':'Back')}</header><div class="scroll">${html}</div></section>`
  if (key === 'device') updateReport()
  if (key === 'data') sheet.querySelector('#test-result').textContent = saved ? 'Layout saved locally.' : 'Export a backup to keep your layout.'
}
function deviceReport() {
  const s = boundsFor(deck,spec)
  const width = deck.clientWidth, height = deck.clientHeight
  const insets = [s.top, width - s.width - s.left, height - s.height - s.top, s.left]
  return {
    format:'glass-harbor-touch-study-v1', unrealTested:false,
    viewportCss:[window.innerWidth,window.innerHeight], controlsCss:[width,height],
    usableCss:[s.width,s.height], safeTrblCss:insets.map(x => x - spec.gutter), dpr:window.devicePixelRatio,
    secure:!!globalThis.isSecureContext, isolated:!!globalThis.crossOriginIsolated,
    webgpu:adapterResult ?? null, wasmLogic:logicResult ?? null, autoEstimate:tierFor('auto'), preference:settings.tier,
    layout:{ size:settings.size, left:settings.left, rtl:settings.rtl, subtitlesPx:spec.subtitles[settings.subtitles],
      markerColors:settings.vision, uiScalePct:number(settings.uiScale) },
    gyroListening:!!gyro.listeners, toneContext:lastSound ?? null,
  }
}
function updateReport() {
  const d = deviceReport()
  sheet.querySelector('#report').textContent = [
    `${d.controlsCss.join(' × ')} CSS px · DPR ${d.dpr}`,
    `Safe area ${d.usableCss.join(' × ')} with margin`,
    `Insets T/R/B/L  ${d.safeTrblCss.join(' / ')} px`,
    `Auto estimate ${d.autoEstimate}`,
    d.webgpu ? d.webgpu.error ? notices[d.webgpu.error][0] : d.webgpu.supported.join(' + ').toUpperCase() : '',
    d.wasmLogic ? 'Wasm logic · ' + d.wasmLogic : '',
  ].filter(Boolean).join('\n')
}
function resume() {
  sheet.hidden = true
  deck.inert = false
  fit()
  void storeFit()
}
function download(blob, filename = 'GlassHarbor-layout.json') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}

sheet.addEventListener('input', event => {
  const el = event.target, key = el.dataset.option, toggle = el.dataset.toggle
  if (toggle) {
    configure('toggles', spec.toggles.filter(k => k === toggle ? el.checked : settings.toggles.includes(k)))
  } else if (key) {
    configure(key, el.type === 'checkbox' ? el.checked : ['size','tier','vision'].includes(key) ? el.value : Number(el.value))
    if (el.type === 'range') el.nextElementSibling.textContent = number(settings[key]) + '%'
    if (key === 'rtl') sheet.querySelector('.menu').dir = el.checked ? 'rtl' : 'ltr'
  }
})
sheet.addEventListener('change', async event => {
  if (event.target.id !== 'load') { void storeFit(); return }
  const status = sheet.querySelector('#test-result')
  try {
    const bytes = await readFile(event.target.files?.[0], backup)
    if (!isLayout(bytes)) throw new Error('Incompatible settings')
    if (!confirm('Replace your control preferences with this layout?')) return
    generation++
    Object.assign(settings, readLayout(bytes))
    await storeFit()
    fit()
    status.textContent = saved ? 'Layout restored.' : 'Layout applied for this visit.'
  } catch (error) { status.textContent = error.message }
  event.target.value = ''
})
// Request full screen only from a direct tap. Browser navigation can also exit it.
async function toggleScreen(button) {
  button.disabled = true
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen({navigationUI:'hide'})
  } catch {
    const tip = document.fullscreenElement ? 'Use your browser to exit full screen.' :
      'Full screen unavailable. Try hiding the toolbar in your browser.'
    if (frame.dataset.blocked === 'expand') gate.querySelector('p').textContent = tip
    else if (gate.hidden) button.textContent = tip
  } finally { button.disabled = false }
}
expandButton.addEventListener('click', () => toggleScreen(expandButton))
document.addEventListener('fullscreenchange', () => {
  const button = sheet.querySelector('[data-go=fullscreen]')
  if (button) button.textContent = screenLabel()
  fit()
})
sheet.addEventListener('click', async event => {
  const key = event.target.closest('[data-go]')?.dataset.go
  if (!key) return
  if (key === 'resume') return resume()
  if (key === 'fullscreen') return toggleScreen(event.target.closest('[data-go]'))
  if (key.startsWith('answer_')) { resume(); tell('Dialogue option ' + key.slice(-1)); return }
  const output = sheet.querySelector('#test-result')
  try {
    if (key === 'keep') {
      output.textContent = await requestPersistence() ? 'Persistent storage granted.' : 'Storage is best effort. Keep a backup.'
    } else if (key === 'export') {
      download(await exportFile(bytesOf(settings), backup))
      output.textContent = 'Backup prepared. Check Downloads.'
    } else if (key === 'import') sheet.querySelector('#load').click()
    else if (key === 'check') {
      const result = adapterResult = await capabilities({requireIsolation:false})
      if (selected === 'device' && !sheet.hidden) updateReport()
      output.textContent = result.error ? notices[result.error].join(' ') :
        `Adapter available · ${result.supported.join(' + ').toUpperCase()} supported. ${globalThis.crossOriginIsolated ? 'Isolated.' : 'Unisolated study.'} Check the real UE loader separately.`
    } else if (key === 'wasm' && checkModule) {
      logicResult = 'unavailable'
      try {
        const bytes = Uint8Array.from(atob(checkModule), c => c.charCodeAt(0))
        const {instance} = await WebAssembly.instantiate(bytes)
        instance.exports._initialize()
        const code = instance.exports.PhoneCheck()
        logicResult = code === 0 ? 'passed' : 'failed at check ' + code
      } catch { /* Report the failure locally without collecting device details. */ }
      if (selected === 'device' && !sheet.hidden) updateReport()
      output.textContent = 'Wasm logic ' + logicResult + '. This small course test runs without Unreal or graphics.'
    } else if (key === 'gyro') {
      if (gyro.listeners) gyro.disable()
      else if (!await gyro.enable()) {
        output.textContent = 'Gyro unavailable. Swipe to look.'
        return
      }
      event.target.textContent = gyro.listeners ? 'Disable gyro look' : 'Enable gyro look'
      output.textContent = gyro.listeners ? 'Return to the image and tilt the phone to try look input.' : 'Gyro is off.'
    } else if (key === 'report') {
      download(new Blob([JSON.stringify(deviceReport(),null,2)], {type:'application/json'}), 'GlassHarbor-device.json')
      output.textContent = 'Device check prepared. Check Downloads.'
    } else if (key === 'audio') {
      audio ??= new AudioContext()
      await audio.resume()
      const t = audio.currentTime
      const osc = audio.createOscillator(), gain = audio.createGain()
      osc.frequency.value = 520
      gain.gain.setValueAtTime(.001,t)
      gain.gain.exponentialRampToValueAtTime(.08,t+.013)
      gain.gain.exponentialRampToValueAtTime(.001,t+.48)
      osc.connect(gain).connect(audio.destination)
      osc.start(t)
      osc.stop(t+.51)
      lastSound = audio.state
      output.textContent = 'Tone requested · Audio ' + lastSound
    } else panel(key)
  } catch (error) { if (output) output.textContent = error.message }
  finally { if (key !== 'import') output?.scrollIntoView({block:'nearest'}) }
})
window.addEventListener('keydown', event => {
  if (gate.hidden && event.key === 'Escape') sheet.hidden ? panel('main') : selected === 'main' ? resume() : panel('main')
})
function interrupt() {
  controls.reset()
  held.clear()
  frame.classList.remove('scanning')
  void audio?.suspend()
  void storeFit()
}
window.addEventListener('blur', interrupt)
window.addEventListener('pagehide', interrupt)
document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt() })
// Safe insets can settle after rotation without another window resize.
// Observe the padded content box, not just the outer viewport.
new ResizeObserver(fit).observe(deck)
window.addEventListener('resize', fit)
fit()
tell(defaultText, 4500)
bank.read('auto').then(value => {
  if (value && !generation) {
    saved = true
    Object.assign(settings, readLayout(value))
    fit()
  }
}).catch(() => {})
