import { boundsFor, TouchDeck } from './controls.mjs'
import { savePanel } from './backups.mjs'
import { PhoneSession } from './session.mjs'
import { requestPersistence, SaveBank } from './saves.mjs'

// Adapter boundary for the version-matched Epic page. Does not start a game by itself.
export function mountPhone({ input, card, spec, engine, warn, preferences = {}, sets, probe, onPaused }) {
  if (spec.schema !== 1) throw new Error('Unsupported Glass Harbor control layout')
  const bank = new SaveBank(bytes => engine.validateSave(bytes), engine.format)
  const files = savePanel({ bank, snapshot: () => engine.snapshot(),
    restore: engine.restore ? bytes => engine.restore(bytes) : null })
  input.classList.add('gh-touch')
  card.classList.add('gh-status')
  input.inert = true
  let session
  const touch = new TouchDeck(input, spec, event => {
    if (session?.state !== 'running') return
    if (event.action === 'pause') session.pause()
    else engine.input(event)
  }, preferences)
  const adapter = {
    loaderFocused: () => engine.loaderFocused?.(),
    unlockAudio: () => engine.unlockAudio(),
    begin: async options => {
      await engine.begin({ ...options, preferences: touch.prefs, saves: bank, requestPersistence })
      if (!options.signal.aborted) {
        touch.render()
        input.inert = false
      }
    },
    snapshot: () => engine.snapshot(),
    cancelInput: () => {
      input.inert = true
      touch.reset()
      engine.cancelInput()
    },
    resize: () => {
      touch.render()
      engine.resize()
    },
    pause: () => engine.pause(),
    resume: () => { engine.resume(); input.inert = false },
  }
  session = new PhoneSession({
    engine: adapter, card, bank, bounds: () => boundsFor(input, spec).error,
    warn, tier: preferences.tier, sets, probe,
    onPaused(element) {
      files.attach(element)
      onPaused?.(element)
    },
  })
  const insets = new ResizeObserver(() => session.fit())
  insets.observe(input)
  session.events.signal.addEventListener('abort', () => {
    insets.disconnect()
    files.destroy()
  }, { once: true })
  return {
    session, bank, touch,
    destroy() {
      session.pause()
      session.cleanup()
      touch.destroy()
      input.inert = true
      card.replaceChildren()
      card.hidden = true
      card.classList.remove('gh-status')
    },
  }
}
