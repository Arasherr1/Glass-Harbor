# Glass Harbor · mobile game

[Play on your phone](https://glass-harbor.arasher1200.workers.dev/) in landscape in Chrome on Android or Safari on iPhone. A computer shows a QR code pointing to the mobile game. The campaign runs locally in WebGL 2. No sign-in, server-side game, native app, Unreal editor, Wasm package or controller is required.

## First trip down Lantern Row

1. Tap **Start game**. Drag the stick forward and slightly right toward the pink Kettle & Static sign. Swipe to look around. Tap the gold job at the top to turn toward the next step. Walk close and tap the illuminated **Use**.
2. Choose Rook’s background and answer Oyelaran. Walk north to the clock tower and take the cargo lift. Check the job board on the left for extra work. Open **Menu → Map** to mark a location. **Menu → Journal** shows tasks, memories, upgrades and faction standing.
3. Find a route through the market. Talk to Brine, link the network or steal a pass. In the clinic, use cover, the Warden override, the Ward Nine breaker or a hack to get the case. A stolen pass works when crouched.
4. Tap **Halo** to scan. Face a threat and tap **Blind** or **Surge**. Stay in view until the upload completes. Try a speaker, relay or suspended load. **Ping** marks patrols. Hold and drag on **Fire** to track a moving target. Tap **Gear** to change weapons or rounds. Use the health bar to apply gel.
5. Listen to Lull and choose whom to trust. The two pursuers on Garden Span monitor the dock radio. Break contact and crouch, quiet the pursuit, or take the rooftop detour. The dock offers choices based on the run. After the last encounter, explore the changed district or replay the handoff.

Change difficulty, left-handed controls, touch size, look sensitivity, aim assist, motion aiming, graphics, subtitles or sound in **Settings**. If the tab is interrupted, tap **Resume** or reopen the game and tap **Continue**. For an app icon, use **Share → Add to Home Screen** in Safari or the install option in Chrome. Export saves before switching browser or home-screen app.

## Campaign coverage

| Area | Playable now | Remaining design targets |
| --- | --- | --- |
| District | Connected street, market, elevated span, flooded service walk, clinic and dock. Side routes lead to Dry Dock, Ward Nine and the rooftop garden. 39 interactive locations including ten Echoes and four supply caches. Both tides, a wait option, sluice and lifts. | The footprint is about 76 × 158 m. The [GDD](../Docs/GDD.md) targets 400 × 400 m and a fuller undercroft. A practiced route can finish much faster than the planned 60–90 minute main story. |
| Story | Six main beats, three backgrounds with 51 optional questions across 17 contacts, 120 local radio lines, faction choices, three gigs, a hidden job and three endings. Distinct exit, counterattack and two-minute defense encounters. Checkpoint retry, epilogue visits and free roam. | Additional dialogue checks, encounters, social consequences, vendor variety and playtime need expansion and player testing. |
| Combat | Three guns, Arc-blade, damage and reloads, three ammo types, two mod slots per gun, jackets, trauma gel, five hostile types and Prime. Patrols investigate, share alarms, attack and lose sight. Cover, stealth takedowns, devices and three quickhacks. | More coordinated flanking, body concealment, non-lethal specialization, advanced mantle and encounter tuning remain open. |
| Progression | Scrip, XP, path bonuses, faction standing, implant tiers, debt payments, lease bypass, Heat, Sync, three Lull abilities and Echo journal. | The [18 proposed perks](../Docs/PERKS.md) await the design decision in [GDD section 4.8](../Docs/GDD.md#48-implants-and-skills). Current progression uses path and level bonuses. |
| Presentation | Original portraits, animated 3D models, rainfall, signage, reflections, procedural music, synthesized sound and live touch HUD. 40 pedestrian identities with distance and detail culling. | The mobile artwork is stylized. The [reference shots](../Docs/ART_TARGETS.md) remain visual goals. Density, heat, battery use, frame pacing and handling on actual devices are unverified. English only. |
| Saves | An autosave, quicksave, three manual slots, a pre-radio save and dock replay. IndexedDB with previous revisions, synchronous local backup and explicit file export and import. | Browser storage can be evicted. Export valuable saves. No server backups or cross-device synchronization. |

## Build

Use Node.js 22.18+ (tested with 24.22.3), npm and Python 3.10+. Set `PYTHON` if the interpreter is not called `python3`. Run these commands from `Mobile/` inside the repository. A standalone copy of this folder omits the shared input and save modules.

```sh
npm ci
npm test
npm run verify-site
npm run dev
```

For a local run, emulate a touch phone and reload the page, or use an HTTPS development origin on a phone. The production URL is fixed in [device.ts](src/device.ts) and [the desktop QR](art/open-on-phone.svg). Regenerate both together if it changes.

- `npm run art` builds the touch specification from [touch.py](../tools/harbor_tools/touch.py) and copies runtime licenses into the credits. See the [asset log](../Docs/ASSET_LOG.md).
- `npm run build` type-checks, then bundles the application, WebP paintings, fonts and styles into `dist/index.html`. It adds home-screen icons, a manifest and the versioned offline worker. The application can be served without external dependencies.
- `npm run stage` rebuilds and copies the allowlisted release and static headers to `site/`. Commit source and output together. `npm run verify-site` rebuilds and byte-compares them without replacing the release. Only [this directory](site) is published by the [connected Worker](../Docs/WEB_RELEASE.md). The older repository-root `site/` is an archived input study.
- [src/sim](src/sim) owns the state machine, movement, route planning, encounters and save validation. [src/render](src/render) constructs the port, instanced crowds, equipment, weather and surface shaders. [src/ui](src/ui) binds touch and accessibility, HUD, dialogue and menus. [main.ts](src/main.ts) handles the lifecycle, scale adjustment and scene transitions. Development-only console access is removed from production.

## Browser checks

From the repository root run `npx wrangler@4.176.0 dev --local`. In a separate terminal use a Python environment with Playwright, Chromium and WebKit installed. The optional high-density screen checks also use [Pillow](https://pypi.org/project/pillow/) to measure the captured first frame. Start from `Mobile/`. Pass `--url` to change the origin. The offline test opens and shuts down its own temporary web server.

```sh
python3 -B tests/play_browser.py --engine chromium --offline
python3 -B tests/play_browser.py --engine webkit
python3 -B tests/layout_browser.py --engine chromium
python3 -B tests/layout_browser.py --engine webkit
python3 -B tests/offline_browser.py --engine webkit
python3 -B tests/recovery_browser.py --engine webkit
python3 -B tests/lifecycle_browser.py --engine webkit
python3 -B tests/lifecycle_browser.py --engine chromium
python3 -B tests/finish_browser.py
python3 -B tests/finish_browser.py --roam
```

The walkthroughs operate the release controls. The Chromium stick uses touch dispatch. The WebKit driver uses a pointer for a held stick, taps in menus and accessible button activation for repeated waypoint turns. They check the phone gate, controls, gameplay, IndexedDB restoration, save backup, layout, CSV frame reports and game completion. The recovery check simulates blocked storage and failed graphics initialization, then exercises context loss and save export. The lifecycle check covers initial graphics, audio after the first gesture, an interruption and five manual restores. On Chromium it presses the stick and Fire simultaneously. Run one test at a time on a software renderer. The final two commands take the same route to Clean Exit. One rewinds the last choice and the other returns to Oyelaran after the ending. Browser emulation cannot establish real touch comfort or mobile GPU timing. Use the [two-phone protocol](../Docs/MOBILE.md#device-protocol) before claiming performance.
