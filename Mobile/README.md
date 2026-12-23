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

## Smarter patrols, residents and free talk

- Guards use low cover and flank when two or more are fighting. Rushers come from the side, drones strafe, searchers fan out and a fallen ally raises the alarm. Story difficulty keeps the simple hold-and-shoot fight. See [tactics.ts](src/sim/tactics.ts).
- Residents run from gunfire, duck, then walk back to their beat.
- **Talk freely** (in conversations) and **Talk to Lull** (pause menu) need a connection. [worker/chat.mjs](../worker/chat.mjs) calls Workers AI at `/api/chat`. It uses the account's daily free allowance, is limited to 8 messages per minute per address and never changes the run. Offline, the scripted choices still work. `npm run dev` has no `/api/chat`; use `npx wrangler dev` from the repository root after staging. Local AI calls use the real Cloudflare account.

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

## Open-world foundation

The current world foundation registers seven Lantern Row chunks and validates their district, layer, bounds, stable IDs, persistent identities and resource budgets. `WorldManager` maintains bounded active/queued/dormant states and protects visited story chunks. `render/view.ts` mounts authored section groups only while their owning chunks are active and releases their renderer-owned mesh/point geometry buffers on eviction. The adjacent Garden Span (`lantern-garden`) and Dock Span (`lantern-dock`) are CPU-lazy: neither is built at startup, and their deterministic builders advance under a shared budget of at most four construction steps per rendered frame. Garden steps are subdivided into groups of at most four Batch geometry writes, including quay rails, crate props, plants, canopy clusters and wire segments. The scheduler shares those steps round-robin between active builders. Final Group packaging is still one synchronous completion step. A completed Group is mounted only after every step finishes; leaving during construction cancels the pending generator. On completed eviction, the renderer disposes mesh/point geometry buffers and drops the Group and typed-array references so the same content can be reconstructed on a later visit. This is a fixed operation-count budget, not a millisecond deadline, and no phone frame-time or heap measurement has been made. Other section factories are still constructed synchronously at startup, and no district bundle/network loader exists yet. After renderer or UI source edits, regenerate the checked-in offline site with `npm run stage`; `npm run verify-site` intentionally rejects stale `Mobile/site` artifacts. The 1.5 × 1.5 km world bounds and six additional district names are planning contracts; only Lantern Row has placed content. Expanded movement, collision, navigation and district art must land incrementally before those regions are considered playable.

## Extended gameplay checks

Run `node tests/endurance.mjs` from this directory. It completes all three endings, returns to the bar, then runs 54,000 fixed steps per ending in Story mode with the detection setting at 0.25. It uses the movement, combat, collision and checkpoint code. Each route validates 180 snapshots and reloads 30 of them. The clock rolls back on death. These accelerated steps exercise state continuity and do not measure phone speed or memory.

## Browser checks

From `Mobile/`, after `npm ci` and `npm run verify-site`, use an isolated Python environment. These versions were used for the mobile review.

```sh
python3 -m pip install playwright==1.62.0 pillow==13.0.0
python3 -m playwright install --with-deps chromium webkit
python3 -B -u tests/browser_suite.py --gallery
```

The [mobile workflow](../.github/workflows/mobile-quality.yml) checks both engines, including the opening job, lifecycle, interrupted storage and offline behavior. It installs the published game at `e990d37` on a temporary origin and verifies its upgrade using the new staged files. Run the complete suite above for the dock battles, end-to-end WebKit journeys and all gallery views.

The suite serves the staged files with the actual release headers on a temporary loopback origin. It runs serially and saves screenshots and CSVs under `test-results/`. Use `--engines webkit` or `--engines chromium` for one engine. Select one or more groups with `--cases`.

| Group | Exercise |
| --- | --- |
| `layout hud` | Landscape insets, both hands, all action layers, compact screens, long labels, objective arrows and subtitles |
| `play` | Start, Halo, ammo, dialogue, settings, map, quicksave, manual slots, file transfer and IndexedDB recovery. Chromium also reopens offline. |
| `render` | Garden Span at both tiers, enemy health, AP and Lull spacing, nonblank frames and draw caps. `--gallery` adds seven WebKit views. |
| `lifecycle` | First frame, interruption, audio recovery, five in-place loads, graphics and audio context reuse. Chromium also dispatches simultaneous movement and fire while resizing. |
| `recovery` | Missing WebGL, blocked storage, rotation while loading, context loss, emergency export, damaged primary records and a second writer |
| `offline` | Cache completeness, interrupted upgrade, invalid responses, repaired installation and play after server shutdown |
| `finish roam` | Two WebKit runs from a new game to Clean Exit. One rewinds the last choice, one returns to Oyelaran. A pointer holds the stick. Taps and accessible button activation operate the menus and objective. |
| `endings` | Import a v1 dock file generated by walking the campaign in simulation. Use the HUD to complete Last Stand, rewind, then defend the uplink through all seven Hold the Line waves. |

For comparisons, check out a **trusted** older revision separately. Pass the path to its `Mobile/site/` directory. The upgrade test runs on a single temporary origin, changing versions while keeping browser storage. The draw probe records 14 rendered frames per view after two startup frames. It counts all passes before presentation. Recording tools run only in the test process.

```sh
python3 -B tests/upgrade_browser.py --previous-site /path/to/previous/Mobile/site
python3 -B tests/measure_browser.py --site /path/to/previous/Mobile/site --screens test-results/old
python3 -B tests/measure_browser.py --screens test-results/new
```

To test a running local Worker, start `npx wrangler@4.176.0 dev --local` from the repository root. Run these commands from `Mobile/`. Substitute the production origin after a successful deployment. Keep the outage fixture local.

```sh
python3 -B tests/verify_release.py --url http://127.0.0.1:8787/
python3 -B tests/browser_suite.py --url http://127.0.0.1:8787/ --cases play render
```

Use the [two-phone protocol](../Docs/MOBILE.md#device-protocol) to assess touch comfort, sustained performance, heat, battery and actual mobile browser compatibility. See the [quality review](../Docs/MOBILE_QUALITY.md) for limits and prior results.
