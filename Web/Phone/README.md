# Phone page companion

The [Quay build command](../../Docs/PHONE_BUILD.md) copies this client into the isolated UE 5.9 Wasm stage. The generated `phone.html` embeds Epic's original `index.html` on the same origin and overlays the phone HUD. No engine package is included here. The separate [touch study](../../Docs/MOBILE.md#control-study) runs against a still image and has its own preferences.

## Course integration

1. [The manifest](../../tools/harbor_tools/phone_course.py) combines the approved layout with the [C++ schema](../../Source/GlassHarbor/Phone/GHPhoneFields.inl). The launcher installs the production modules and stylesheet beside it. Browser test drivers, study art, private logs and source files stay out of the web tree.
2. [The page](page.mjs) mounts the touch overlay only on the phone route. Before creating the frame it requires landscape, a usable viewport, a secure isolated context and compatible GPU features. The generated manifest lists the texture sets found in the actual UAT and Shipping outputs. A missing inventory prevents startup. Epic's original loader owns the final compatibility decision and selects the texture set. Confirm the shipping frame, worker scope, device lifetime, audio, focus and fullscreen behavior against the installed revision.
3. [The connection](../../Source/GlassHarbor/Phone/GHPhoneWire.h) polls `window.parent.GlassHarborPhone.read` and calls `commit` at tick time on the single browser thread. It uses Emscripten `EM_JS` and copies the state before a heap resize can detach the original view. The program cannot use this main-thread bridge unchanged if the installed engine runs gameplay in a worker. A packet length mismatch stops the session.
4. [The course adapter](course.mjs) holds input until the course reports that warm-up finished. Audio tones start on a gesture. A page hide, app switch or rotation cancels held actions. Resume explicitly marks the first frame so background time is discarded even if Wasm froze before a paused tick. [The recorder](recording.mjs) preserves available game tick intervals, draw counts and heap readings. Whole-tab measurements must come from the device.

## Reusing the client in gameplay

Keep the [approved targets](../../Docs/MOBILE.md#owner-review) and the installed page's default arguments. Mount `controls.css`, a relatively positioned full-viewport parent, the game canvas, an empty absolute touch layer and an accessible status overlay. Use `viewport-fit=cover`. Provide the following project-owned methods through the game's own adapter.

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

The paused page includes **Save files**. [The panel](backups.mjs) can export the current snapshot without needing IndexedDB, export a stored slot, request persistent storage, save to a manual or quick slot and import to a manual slot with confirmation. Choose **Prepare export**, then **Download backup**. An import leaves the running session unchanged. If the adapter implements `restore(bytes)`, **Load on resume** queues a validated slot for the next active tick. Call `options.onRestoreRejected()` when the engine cannot restore the saved position. This protects the previous autosave until the next session.

The adapter receives `options.saves` (also `phone.bank`) and `options.requestPersistence`. The study, Quay course and future game have separate database names and backup identifiers. The course format, `glass-harbor-phone-course-v1`, contains exactly 21 little-endian floats. Both JS and C++ check all ranges, integer flags and the version. Never import a study or course file into a game slot.

- Use `read(name)` to inspect a slot, `write(name, bytes)` for a checkpoint or manual save, and `read(name, true)` for the prior value retained on a confirmed import. Allowed names are `auto`, `last-choice`, `quick`, `manual-1`, `manual-2` and `manual-3`.
- On Export, await `exportSlot(name)` and let the player download the resulting JSON Blob through a local link. On Import, take a file from the player and call `importSlot(name, file, confirmReplace)`. Show the target slot in the confirmation. A refusal leaves the old value alone. A checksum detects accidental damage. Always run semantic validation too.
- If storage fails, keep the last good in-memory state and offer `exportFile(snapshot, 'glass-harbor-game')` from `saves.mjs`. Data outside the site is recoverable only through the player's backup. A hard kill can prevent a last write or an error card.

## Verification

The optional [study test](../../tools/tests/browser_phone.py) uses mock engine calls. The [course test](../../tools/tests/browser_course.py) compiles a separate C++ driver to Wasm and exercises the same bridge in Chromium and WebKit. Both use in-memory local responses. Neither runs Unreal or a physical device. Test the [actual course](../../Docs/PHONE_BUILD.md) and the [game device protocol](../../Docs/MOBILE.md#device-protocol) separately.
