# Phone page companion

These modules are an integration boundary for the **installed** UE 5.9 Wasm page. They cannot load the game on their own. There is no engine package or playable game in this directory. The [touch study](../../Docs/MOBILE.md#control-study) tests the client with a still image and separate preferences.

## Before attaching

1. Obtain owner approval for any gameplay input or phone preset changes. Pin the engine revision. Read that revision's `Engine/Platforms/Wasm/Docs` and generated page. Retain its compatibility test, startup gesture, loader, service worker and Wasm settings.
2. Generate `touch.json` with `python3 -B tools/harbor.py phone-review`. Use that file and the modules here in the eventual page integration. Keep the control study and `tools/tests` outside the release. Include `controls.css`, a relative full-viewport parent, a game canvas, an empty absolute touch layer and an accessible status overlay above it. Set `viewport-fit=cover`.
3. Mount only on the designated touch route. Desktop web uses the stock Unreal keyboard, mouse and gamepad path. The touch adapter should be the only source of virtual stick events. Suppress any second virtual joystick when the adapter is active.
4. Provide the following local contract in the page glue. These are project-owned method names. Match them to the pinned engine's public APIs and an explicit gameplay bridge. Never assume a generated JS symbol exists.

```js
import { mountPhone } from './companion.mjs'

const phone = mountPhone({
  input: touchLayer, card: statusOverlay,
  spec: layoutFromLocalJSON,
  engine: glassHarborAdapter,
  preferences: { left: false, size: 'regular', tier: 'auto' },
  sets: ['bc', 'astc'], // derived from the actual packaged manifest
  warn: showPersistentMessage
})
```

## Adapter contract

| Method | Required behavior |
| --- | --- |
| `validateSave(bytes)` | Validate version, bounds and all gameplay invariants without mutating the simulation. Return a Boolean or a promise. Accept a `Uint8Array` only from a supported schema. |
| `unlockAudio()` | Called synchronously from Start or Resume. Create or resume audio only on this gesture. Report interruptions to the session. |
| `begin(options)` | Honor `signal` cancellation and consume the selected texture, tier, player preferences and validated autosave. Use the installed loader's compatibility check and map. Resolve after startup, shader warm-up and the first ready game frame. Set the loading progress, call `onDevice` with the actual GPU device and route engine faults through `onError`. |
| `input({action, phase, x, y})` | Dispatch the named action. Phases are `start`, `move`, `end` and `tap`. Movement uses a unit disk with Y forward. Look deltas are relative to display height after scaling and inversion. `layer_*` events describe local UI. Only the gameplay side can interpret proximity, stamina, ammo, skill, lock and contextual rules. Supply translated labels and bind runtime prompts to the active controls. |
| `cancelInput()` | Cancel all held or latched game inputs, active scan and captures on interruption. Never fire or jump on resume. |
| `snapshot()` | Return the last consistent serialized gameplay snapshot synchronously, or no data if unavailable. Avoid expensive serialization on page hide. No more than 8 MiB per slot for this proposal. |
| `pause()`, `resume()`, `resize()` | Freeze simulation, damage, AI, tide time and audio. Refit canvas and coordinate transforms on resize, then resume from a gesture. Ensure game UI and touch overlay cannot consume a tap twice. |

Use `options.checkpoint('auto')` after a committed choice and `await options.checkpoint('last-choice')` before the point of no return. On failure warn the player and provide a retry or backup. `options.onInterruption()` handles a call or lost audio focus. Listen for GPU loss through the provided device. Call `phone.destroy()` before discarding the entire page connection.

## Storage boundary

The paused page includes **Save files**. [The panel](backups.mjs) can export the current snapshot without needing IndexedDB, export a stored slot, request persistent storage, save to a manual or quick slot and import to a manual slot with confirmation. Choose **Prepare export**, then **Download backup**. An import leaves the running game and autosave unchanged. The game's Load action must read and apply the selected slot through its own version-matched loader.

The adapter receives `options.saves` (also `phone.bank`) and `options.requestPersistence`. The study uses its own database and backup identifier. Never import a study file into a game slot.

- Use `read(name)` to inspect a slot, `write(name, bytes)` for a checkpoint or manual save, and `read(name, true)` for the prior value retained on a confirmed import. Allowed names are `auto`, `last-choice`, `quick`, `manual-1`, `manual-2` and `manual-3`.
- On Export, await `exportSlot(name)` and let the player download the resulting JSON Blob through a local link. On Import, take a file from the player and call `importSlot(name, file, confirmReplace)`. Show the target slot in the confirmation. A refusal leaves the old value alone. A checksum detects accidental damage. Always run semantic validation too.
- If storage fails, keep the last good in-memory state and offer `exportFile(snapshot, 'glass-harbor-game')` from `saves.mjs`. Data outside the site is recoverable only through the player's backup. A hard kill can prevent a last write or an error card.

## Verification

The optional [browser test](../../tools/tests/browser_phone.py) supplies mock engine methods and feeds the real files into Chromium and WebKit through in-memory local responses. Use [the device protocol](../../Docs/MOBILE.md#device-protocol) on a real game cook. Live engine exports, device lifetime, UI focus, deployment headers and game state remain unverified.
