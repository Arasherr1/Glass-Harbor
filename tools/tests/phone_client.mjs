// Imported into the ephemeral Playwright response, never into the game or study.
async ({ PhoneSession, SaveBank, readFile, exportFile, requestPersistence, capabilities, tierFor, MotionLook }) => {
  const assert = (ok, message) => { if (!ok) throw new Error(message) }
  const fails = async (fn, text) => {
    try { await fn() } catch (e) { assert(e.message.includes(text), e.message); return }
    throw new Error('Expected rejection for ' + text)
  }
  const a = new Uint8Array([9, 1, 1]), b = new Uint8Array([9, 2]), bad = new Uint8Array([8])
  const bank = new SaveBank(bytes => bytes[0] === 9, 'gh-client-test')
  assert(await bank.read('auto') === null, 'Empty database')
  const first = bank.write('auto', a)
  a[1] = 77
  await first
  const saved = await bank.exportSlot('auto')
  assert((await readFile(saved, 'gh-client-test'))[1] === 1, 'Copied snapshot')
  await bank.write('auto', b)
  assert(!await bank.importSlot('auto', saved, () => false), 'Declined import')
  assert((await bank.read('auto'))[1] === 2, 'Keep slot on cancel')
  assert(await bank.importSlot('auto', saved, () => true), 'Confirmed import')
  assert((await bank.read('auto', true))[1] === 2, 'Keep prior slot on success')
  assert((await bank.read('auto'))[1] === 1, 'Imported bytes')
  const malformed = JSON.parse(await saved.text())
  malformed.sha256 = '0'.repeat(64)
  await fails(() => bank.importSlot('auto', new Blob([JSON.stringify(malformed)]), () => true), 'damaged')
  await fails(() => bank.write('manual-3', bad), 'Invalid save')
  await fails(() => bank.read('manual-4'), 'Unknown save slot')
  await fails(() => readFile(saved, 'unrelated'), 'compatible')
  await fails(() => readFile({size: 27_000_000}, 'gh-client-test'), 'too large')
  assert((await bank.read('auto'))[1] === 1, 'Damaged import did not change the slot')
  await Promise.all([bank.write('auto', a), bank.write('auto', b)])
  assert((await bank.read('auto'))[1] === 2, 'Write order')
  assert(!await requestPersistence({persist: () => Promise.reject()}), 'Persistence denied')
  assert(await requestPersistence({persisted: () => true}), 'Persistence granted')
  assert(tierFor('auto', {}) === 'low' && tierFor('medium', {}) === 'medium', 'Device selection')
  assert(tierFor('auto', {deviceMemory:8,hardwareConcurrency:8}) === 'medium', 'Initial tier')
  async function probe(features, overrides={}) {
    const gpu = {requestAdapter:async () => features && { features:new Set(features.map(t => 'texture-compression-' + t)) }}
    return capabilities({ secure:true, isolated:true, gpu, ...overrides })
  }
  assert((await probe(['bc'], {gpu:null})).error === 'gpu', 'Missing WebGPU')
  assert((await probe(null)).error === 'adapter', 'Missing adapter')
  for (const fallback of [{isFallbackAdapter:true},{info:{isFallbackAdapter:true}}])
    assert((await probe([], {gpu:{ requestAdapter:async () => fallback }})).error === 'adapter', 'Fallback GPU')
  assert((await probe([], {secure:false})).error === 'insecure', 'No secure context')
  assert((await probe(['astc'], {isolated:false})).error === 'isolation', 'Isolation required')
  assert((await probe(['astc'], {sets:['bc']})).error === 'texture', 'Missing texture cook')
  assert((await probe(['astc','bc'])).texture === 'astc', 'Mobile selection')
  assert((await probe(['astc','bc'], {mobile:false})).texture === 'bc', 'Desktop selection')
  assert((await probe(['bc','astc'])).supported.join() === 'astc,bc', 'Both formats reported')
  const turns = []
  let active = true
  const gyro = new MotionLook((x,y)=>turns.push([x,y]),()=>active)
  const inputRate = (timeStamp, beta=0, gamma=0) => gyro.sample({timeStamp,rotationRate:{beta,gamma}})
  inputRate(10,90)
  inputRate(30,.5)
  assert(!turns.length, 'Ignore the first sample and sensor noise')
  inputRate(50,90)
  assert(turns.length === 1 && turns[0].some(v => Math.abs(v) > .001), 'Relative gyro motion')
  active = false
  inputRate(70,90)
  active = true
  inputRate(90,90)
  inputRate(900,90)
  inputRate(920,null,90)
  inputRate(940,90)
  gyro.disable()
  inputRate(960,90)
  assert(turns.length === 1, 'No phantom motion after interruption or incomplete samples')

  const card = document.createElement('div')
  document.body.append(card)
  const log = []
  let bound = 'rotate', hooks
  const engine = {
    unlockAudio: () => log.push('audio'), begin: async options => { hooks=options;log.push('boot') },
    snapshot: () => {log.push('save');return b}, cancelInput:()=>log.push('cancel'),
    pause:()=>log.push('pause'), resume:()=>log.push('resume'), resize:()=>log.push('resize'),
  }
  const params = {engine, card, bank, bounds:() => bound, warn:text=>log.push(text),
                  probe:async () => ({ texture:'astc' })}
  const session = new PhoneSession(params)
  assert(card.textContent.includes('sideways') && !log.length, 'Portrait guard')
  bound = null
  session.fit()
  assert(!!card.querySelector('button') && !log.length, 'No audio or boot before a tap')
  await session.start('low')
  assert(hooks.tier === 'low' && hooks.texture === 'astc' && hooks.save[1] === 2, 'Cold resume')
  assert(log.join(',') === 'audio,boot', 'Gesture first')
  window.dispatchEvent(new Event('pagehide'))
  await bank.queue
  assert(log.slice(-3).join(',') === 'cancel,pause,save', 'Save and cancel on pagehide')
  assert(session.state === 'paused' && !card.hidden, 'Paused card')
  await session.resume()
  assert(log.slice(-3).join(',') === 'audio,resize,resume', 'Explicit audio recovery')
  hooks.onInterruption()
  assert(session.state === 'paused', 'Call interruption')
  const unlock = engine.unlockAudio
  let allowAudio
  engine.unlockAudio = () => new Promise(r => { allowAudio = r })
  const waking = session.resume()
  hooks.onInterruption()
  allowAudio()
  await waking
  assert(session.state === 'paused', 'Another interruption cancels an in-flight audio resume')
  engine.unlockAudio = unlock
  await session.resume()
  hooks.onError(new Error('Wasm out of memory'))
  assert(session.state === 'stopped' && card.textContent.includes('Reload on Low'), 'OOM recovery')
  let finish
  const slow = new PhoneSession({...params,engine:{...engine,begin:() => new Promise(r=>finish=r)}})
  const starting = slow.start('low')
  for (let i=0; !finish && i<100; i++) await new Promise(resolve => setTimeout(resolve, 10))
  assert(!!finish, 'Loading stub')
  slow.fit(true)
  finish()
  await starting
  assert(slow.state === 'stopped' && card.textContent.includes('Loading stopped'), 'Rotate mid-boot')
  const incompatible = new PhoneSession({...params,probe:async()=>({error:'gpu'})})
  await incompatible.start('low')
  assert(card.textContent.includes('WebGPU is unavailable'), 'Readable GPU failure')
  const lost = new PhoneSession(params)
  await lost.start('low')
  const device = new EventTarget()
  device.lost = Promise.resolve({})
  hooks.onDevice(device)
  await Promise.resolve()
  assert(lost.state === 'stopped' && card.textContent.includes('Graphics interrupted'), 'Device loss')
  const rejection = new PhoneSession(params)
  await rejection.start('low')
  hooks.onRestoreRejected()
  assert(!await hooks.checkpoint('auto'), 'Position rejection blocks overwriting the autosave')
  rejection.cleanup()
  let overwritten = false
  const incompatibleSave = new PhoneSession({...params, bank:{
    read:async()=>{ throw new Error('Incompatible state') },
    write:async()=>{ overwritten=true },
  }})
  await incompatibleSave.start('medium')
  incompatibleSave.pause()
  assert(!overwritten, 'A failed restore cannot silently overwrite the autosave')
  incompatibleSave.cleanup()
  const { mountPhone } = await import('/companion.mjs')
  const input = document.createElement('div')
  document.body.append(input)
  const events = []
  const app = mountPhone({ card, input, spec:study.spec, probe:params.probe,
    engine:{...engine, input:e => events.push(e.action), validateSave:bytes=>bytes[0]===9},
    warn:message=>{ throw new Error(message) } })
  await app.session.start('low')
  assert(!input.inert && card.hidden && hooks.saves === app.bank, 'Companion mounted')
  input.querySelector('.touch-blade').click()
  input.querySelector('.touch-menu').click()
  assert(events.includes('arc_blade') && input.inert && app.session.state === 'paused', 'Input and pause')
  card.querySelector('button:last-of-type').click()
  const dialog = document.querySelector('.gh-files')
  assert(dialog?.open && dialog.getBoundingClientRect().height > 100, 'Local backup dialog')
  const control = key => dialog.querySelector('[name=' + key + ']')
  const ready = async () => {
    for (let i=0; control('back').disabled && i<200; i++) await new Promise(r=>setTimeout(r, 10))
    assert(!control('back').disabled, 'Backup operation timed out')
  }
  assert(control('open').hidden && control('write').hidden, 'Current game cannot be overwritten')
  control('prepare').click()
  await ready()
  const exportLink = dialog.querySelector('a')
  assert(!exportLink.hidden && exportLink.download === 'GlassHarbor-current.json', 'Download prepared')
  const current = await (await fetch(exportLink.href)).blob()
  assert((await readFile(current, 'glass-harbor-game'))[1] === 2, 'Download from live snapshot')
  control('slot').value = 'manual-2'
  control('slot').dispatchEvent(new Event('change'))
  assert(!control('open').hidden && exportLink.hidden, 'Slot changed')
  const realConfirm = window.confirm
  try {
    window.confirm = () => true
    control('write').click()
    await ready()
    assert((await app.bank.read('manual-2'))[1] === 2, 'Manual save UI')
    const upload = async (blob, allow) => {
      window.confirm = () => allow
      const data = new DataTransfer()
      data.items.add(new File([blob], 'sample.json', { type:'application/json' }))
      control('backup').files = data.files
      control('backup').dispatchEvent(new Event('change'))
      await ready()
    }
    const backup = await exportFile(a, 'glass-harbor-game')
    await upload(backup, false)
    assert((await app.bank.read('manual-2'))[1] === 2, 'Canceled file import')
    await upload(backup, true)
    assert((await app.bank.read('manual-2'))[1] === 77, 'Manual file import')
    await upload(new Blob(['broken']), true)
    assert((await app.bank.read('manual-2'))[1] === 77, 'Malformed file preserves manual slot')
    assert((await app.bank.read('manual-2', true))[1] === 2, 'Prior slot preserved')
  } finally { window.confirm = realConfirm }
  control('back').click()
  assert(!dialog.open && app.session.state === 'paused', 'Dialog closed without unpausing game')
  await app.session.resume()
  assert(!input.inert && app.session.state === 'running', 'Companion resumed')
  await app.bank.queue
  assert((await app.bank.read('auto'))[1]===2, 'Autosave reached real IndexedDB')
  app.destroy()
  assert(input.inert && !input.children.length && !dialog.isConnected, 'Companion detached')
  input.remove()
  card.remove()
  return 'IndexedDB, save dialog, export, import, compatibility, pause, audio, gyro logic, rotation, OOM and GPU recovery passed'
}
