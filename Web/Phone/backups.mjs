import { exportFile, requestPersistence } from './saves.mjs'

const slots = {
  current: 'Current game', auto: 'Autosave', quick: 'Quicksave', 'last-choice': 'Before the last choice',
  'manual-1': 'Manual 1', 'manual-2': 'Manual 2', 'manual-3': 'Manual 3',
}

// Use the browser's top layer. The game canvas and held inputs stay paused under the dialog.
export function savePanel({ bank, snapshot, restore, confirm = message => window.confirm(message) }) {
  const dialog = document.createElement('dialog')
  dialog.className = 'gh-files'
  dialog.setAttribute('aria-label', 'Local save files')
  dialog.innerHTML = `<header><h2>Save files</h2><button type="button" name="back">Back</button></header>
    <p>Progress stays in this browser. Keep a separate copy before clearing site data.</p>
    <label>Source or destination <select name="slot"></select></label>
    <div class="gh-options">
      <button type="button" name="write">Save here</button>
      <button type="button" name="restore">Load on resume</button>
      <button type="button" name="open">Import backup</button>
      <input type="file" name="backup" accept=".json,application/json" hidden>
      <button type="button" name="prepare">Prepare export</button>
      <button type="button" name="keep">Request storage</button>
    </div>
    <a hidden>Download backup</a><p role="status"></p>`
  const get = key => dialog.querySelector('[name=' + key + ']')
  const slot = get('slot'), file = get('backup')
  const output = dialog.querySelector('[role=status]'), link = dialog.querySelector('a')
  for (const [id, name] of Object.entries(slots)) slot.add(new Option(name, id))
  let busy = false, url
  function clear() {
    if (url) URL.revokeObjectURL(url)
    url = null
    link.hidden = true
    link.removeAttribute('href')
    output.textContent = ''
    file.value = ''
  }
  function refresh() {
    const manual = slot.value.startsWith('manual-')
    get('write').hidden = !manual && slot.value !== 'quick'
    get('restore').hidden = !restore || slot.value === 'current'
    get('open').hidden = !manual
    for (const node of dialog.querySelectorAll('button, select')) node.disabled = busy
  }
  async function run(job) {
    if (busy) return
    busy = true
    clear()
    refresh()
    try { output.textContent = await job(slot.value) }
    catch (error) { output.textContent = error?.message || 'Storage unavailable. Try exporting the current game.' }
    finally {
      busy = false
      if (!dialog.open) clear()
      refresh()
      if (dialog.open) output.scrollIntoView({ block:'nearest' })
    }
  }
  slot.onchange = () => { clear(); refresh() }
  get('keep').onclick = () => run(async () => await requestPersistence()
    ? 'Persistent storage granted. Keep a separate backup too.'
    : 'Storage is best effort. Download a backup to keep it safe.')
  get('write').onclick = () => run(async name => {
    if (!await confirm('Save current progress to ' + slots[name] + ' and replace any previous contents?'))
      return 'Save canceled.'
    await bank.write(name, snapshot(), true)
    return 'Saved to ' + slots[name] + '.'
  })
  get('restore').onclick = () => run(async name => {
    const bytes = await bank.read(name)
    if (!bytes) return 'This slot is empty.'
    if (!await confirm('Load ' + slots[name] + ' on resume and replace the current progress?'))
      return 'Load canceled.'
    await restore(bytes)
    return 'Ready to load ' + slots[name] + '. Tap Back, then Resume.'
  })
  get('prepare').onclick = () => run(async name => {
    let blob
    if (name === 'current') {
      const bytes = snapshot()?.slice()
      if (!bytes?.byteLength || !await bank.validate(bytes)) throw new Error('No valid current snapshot.')
      blob = await exportFile(bytes, bank.format)
    } else blob = await bank.exportSlot(name)
    url = URL.createObjectURL(blob)
    link.href = url
    link.download = 'GlassHarbor-' + name + '.json'
    link.hidden = false
    link.focus()
    return 'Tap Download backup and check the saved file.'
  })
  get('open').onclick = () => file.click()
  file.onchange = () => {
    const chosen = file.files?.[0]
    if (!chosen || !slot.value.startsWith('manual-')) return
    run(async name => {
      const ok = await bank.importSlot(name, chosen, () => confirm('Replace ' + slots[name] + ' with this backup?'))
      return ok ? 'Imported into ' + slots[name] + '. The active game is unchanged.' : 'Import canceled.'
    })
  }
  dialog.oncancel = event => { if (busy) event.preventDefault() }
  dialog.onclose = clear
  get('back').onclick = () => dialog.close()
  document.body.append(dialog)
  return {
    attach(card) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = 'Save files'
      button.onclick = () => { refresh(); dialog.showModal() }
      card.append(button)
    },
    destroy() {
      dialog.close()
      clear()
      dialog.remove()
    },
  }
}
