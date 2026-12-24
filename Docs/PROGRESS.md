## 24 December 2026 · Server-authoritative citizen AI · Phase 2 server agent migration

**Objective.** Move the existing 40-citizen utility simulation to the district Durable Object while keeping the phone renderer presentation-only.

**Implemented on `feat/server-authoritative-citizen-ai-phase2`.**
- Reused the existing 40 named identities, seed, personality traits, needs, schedules, routines, social bonding, bounded memory and movement engine from `Mobile/src/sim/citizens.ts`; the shared `awake` predicate is isolated so the Worker does not import the whole campaign/encounter runtime.
- Added restorable PRNG state and `City.runtimeState()/resume()` so Durable Object reconstruction restores each agent record and the deterministic decision stream. This was applied on top of current `main` to preserve the newer citizen movement and crowd-spacing fixes.
- Added `worker/citizen-runtime.mjs`: creates 40 separate `citizen_###` / `agent_###` rows, restores individual memories/social bonds, advances the existing utility AI from server time, and commits agent rows plus district cursor in one SQLite `transactionSync`.
- Connected `CitizenDistrict` snapshots and heartbeat-driven server simulation. The client sends only bounded `x/z/high` player presence; per-socket movement checks reject impossible teleports; server state is advanced and persisted before full `WORLD_DELTA` frames are published.
- Added `Mobile/src/net/citizen-world.ts`: session issuance, versioned WebSocket, 40-agent snapshot validation, one-second presence heartbeats, reconnect backoff/session renewal, and visual-only interpolation.
- Replaced `Mobile/src/render/crowd.ts` local `City` ownership with a read-only snapshot renderer. On loss of connection the crowd keeps its last received snapshot and does not create local behavior decisions.
- Added network state messaging in `Mobile/src/main.ts`.
- Added runtime tests for the 40-record seed, stable IDs, memory/relationship persistence, server clock/revisions and bounded player presence.

**Current authority boundary.** The district Durable Object is now the source of citizen positions/goals/activities and persistent citizen state in the Phase 2 implementation. The browser renderer reads snapshots only and interpolates transforms. No client message can set an NPC position, goal, memory or relationship.

**Not yet complete.** This implementation still needs a pinned Node 22.18+ run of the full Mobile suite and a Workers Preview integration test. Workers AI cognitive reasoning, citizen-specific conversations and validated player interaction consequences are not yet implemented. The client heartbeat currently sends player position/tide only; gunfire, drone alerts, public incidents and dialogue events are not yet in the server perception pipeline. The existing playable Lantern Row is the only populated district. Character face/body/clothing diversity upgrades, physical-device performance acceptance and all final release criteria remain outstanding.

**Validation.** Source and focused test files are present. The earlier 11 focused Phase 1 Node tests passed in a temporary isolated harness. Phase 2 runtime tests, complete project tests/typecheck/build, DO hibernation and restart integration, browser network interruption, Workers Preview, and physical devices have not been run here; no pass is claimed.

**Next.** Run the full project checks at the repository's required Node version; validate the 40-agent session/snapshot/heartbeat/delta/persistence lifecycle in an isolated Workers Preview; then implement event-driven Workers AI reasoning and schema-validated player interactions. Keep production untouched and the PR in draft status until verification succeeds.

---

## 24 December 2026 · Server-authoritative citizen AI · Phase 1 backend foundation

**Objective.** Add the first online district service boundary without moving any citizen behavior to the client or claiming an AI population exists before Phase 2.

**Implemented on `feat/server-authoritative-citizen-ai-main-sync`.**
- Added `worker/citizen-district.mjs`: SQLite-backed `CitizenDistrict` Durable Object with schema tables for district metadata, revocable sessions, independent citizen agent payloads, relationship edges, memories, perception/world events and reasoning jobs. WebSocket Hibernation is used; connection metadata is attached to each socket and durable state remains in SQLite.
- Added `worker/world-protocol.mjs`: strict district/session/cookie/message validation, protocol version 1 constants, bounded frames and same-origin checks.
- Added `worker/world-router.mjs`: Worker routes for session creation, WebSocket connection and logout; routes only the currently playable Lantern Row district to a deterministic district shard. Session bodies are streamed with a hard byte bound and issuance fails closed when its rate-limit binding is absent.
- Updated `worker/chat.mjs`: exports the Durable Object and routes `/api/world/*` separately while retaining existing `/api/chat` behavior and static asset delivery.
- Updated `wrangler.jsonc`: SQLite Durable Object class migration, district binding and dedicated session-issuance rate limit (20/min/IP).
- Added `Mobile/tests/citizen-protocol.test.mjs` and `Mobile/tests/world-router.test.mjs`: protocol/district/cookie/origin tests, explicit rejection of client-supplied NPC state writes, bounded body handling and rate-limit tests.
- Updated `Docs/CITIZEN_AI_ARCHITECTURE.md` with the Phase 1 implementation and remaining gaps.

**Security and correctness boundary.** Session credentials are random, stored as SHA-256 hashes, returned through Secure/HttpOnly/SameSite=Strict cookies and expire after 12 hours. Origin is checked, the district is allowlisted, client messages are versioned/strict and sequenced, all inbound WebSocket frames (including invalid/replayed frames) consume a bounded per-session budget, and the current protocol accepts no client-originated NPC writes. Server snapshots explicitly report `npcSimulation: not-enabled` and `authorityReady: false`; Phase 1 does not fake a living city.

**Validation.** Twelve focused Node tests passed in a temporary isolated harness using the Phase 1 protocol/router and test sources. This is not the repository's full Mobile suite. No full project build, TypeScript check, local Wrangler preview, Cloudflare integration, browser integration, physical phone test or deployed Worker test is claimed. Cloudflare Durable Object SQLite and Hibernation API details were checked against current documentation.

**Compatibility.** Existing `/api/chat`, Workers AI binding, static `Mobile/site` delivery, campaign code, local saves and PWA assets are unchanged. Main's newer renderer and staged-content changes were retained by basing this work on current `main`.

**Known limitations.** The client does not yet create a session or connect to the socket. The existing `City` still locally advances the 40 citizens until Phase 2 removes that runtime dependency. The DO database is ready to store agents but is not yet seeded; no authoritative simulation tick or Workers AI reasoning queue is active. Session cookies currently represent one world session per browser origin.

**Next.** Verify in an isolated Workers Preview: run the repository's full Node tests, TypeScript/build/site verification, session issuance and cookie scope, WebSocket heartbeat/replay/rate limits, hibernation/reconnect and SQLite persistence. Then Phase 2 migrates the 40 named agents and removes local citizen advancement from the mobile runtime. No production deployment or merge is authorized by this change.

---

## 24 December 2026 · Server-authoritative citizen AI · Phase 0 audit

**Objective.** Audit the active Glass Harbor repository and deployed Cloudflare Worker before migrating the existing human population to online server authority.

**Repository and deployment verified.** Active repository: `Arasherr1/Glass-Harbor`. Active client: `Mobile/`. Deployed Worker: `glass-harbor`. The live Worker source was retrieved through the Cloudflare API and matches the repository's optional chat/static-asset implementation.

**Baseline findings.**
- The 40 named civilians are built in `Mobile/src/sim/citizens.ts` from a fixed seed and campaign clock. The existing local `City` has needs, seven traits, routines, bounded memories, relationship scores and event reactions, but it is not a server agent registry and citizens are not independently persisted.
- `Mobile/src/render/crowd.ts` owns a local `City` and advances/follows it before producing render state. The renderer and citizen behavior are coupled on the client.
- `worker/chat.mjs` provides optional conversational output for six named characters through Workers AI. It does not update authoritative citizen state or persist citizen memory.
- `wrangler.jsonc` binds `ASSETS`, `AI` and `CHAT_LIMIT`. The deployed architecture inspection found no Durable Object, district WebSocket or citizen persistence service. No D1, R2 or external service was found in the deployed Worker topology.
- Existing campaign saves, versioned migration, local IndexedDB recovery, offline assets and phone performance budgets are established compatibility surfaces. Citizen memory is not currently part of those saves.
- The current world registry names seven districts, but only Lantern Row has placed bounds; the other districts are planned entries, not playable populated areas.

**Files changed in this phase.**
- `AGENTS.md` — replaced the obsolete no-backend/no-online-citizen requirement with the owner-approved online citizen AI boundary while preserving local campaign saves and offline asset installation.
- `Docs/CITIZEN_AI_ARCHITECTURE.md` — records the actual baseline, authority invariants, district-shard Durable Object topology, per-agent data model, SQLite proposal, protocol, safety controls, migration sequence and evidence-based acceptance gate.

**Cloudflare design decision.** Use a district/simulation-shard Durable Object with SQLite-backed agent records and hibernatable WebSocket sessions. Do not allocate one permanently active object per pedestrian. Keep Workers AI inference event-driven and budgeted; retain the last validated goal on the server when inference is unavailable. See the architecture document's Cloudflare references for current lifecycle, WebSocket, limits and AI guidance.

**Production safety.** Read-only inspection only. No production Worker script, binding, Durable Object namespace, database, rate limit, route or deployment was modified. Changes are confined to `feat/server-authoritative-citizen-ai`.

**Validation.** Repository source and deployed Worker were inspected. No runtime code was changed in Phase 0. Automated tests, local builds, browser tests, preview deployment and physical-device checks have not been run for this documentation-only change.

**Known issues.** The 40 citizens remain locally simulated until Phase 2. The new Worker/Durable Object preview environment does not yet exist. The old mobile README and GDD still contain local-first/offline wording that must be reconciled as the client migration lands. There is no demonstrated server authority, durable individual memory, reconnect snapshot or live citizen WebSocket yet.

**Next.** Phase 1: add the district Durable Object, SQLite migrations, secure session handshake, versioned WebSocket snapshot/status protocol and preview-only integration tests. Do not deploy to production or claim server-authoritative citizens until the tests demonstrate the server as the only source of citizen decisions.

---

## 23 December 2026 · Open-world expansion · save migration foundation

**Done.** Added `sim/migrate.ts`: a versioned optional `world` block (`WORLD_SAVE_VERSION = 1`) carrying district, position, clock, tide stage, weather, discoveries, faction influence and quest flags. `snapshot()` writes it into every saved State (state, checkpoint and dock replay); `restore()` migrates legacy v1 saves in memory, anchored on their v1 position, without rewriting any v1 field. `validState` now accepts a player position outside the compact district only when the block carries that same position, and compact saves keep the original district envelope for player and drones exactly. The block is derived from the v1 position/clock at every snapshot and re-anchored each tick and on `arrive()`, so live, saved and restored states round-trip field for field. Damaged blocks fall back per field; no save is lost because a weather label is unreadable. Existing save keys, the v1 export shape and the offline allowlist are unchanged, and the running game does not act on the block yet.

**Tests.** Passed: 127 Node tests (120 baseline + 7 new migration tests covering legacy loads, block write/restore, expanded-position agreement, damaged-block tolerance and out-of-world rejection), `tsc --noEmit`, the endurance walkthrough for all three endings (54,000 ticks each, 0 retries), `npm run stage` and `npm run verify-site`. Not run: browser suites, WebKit, Python tooling tests and any physical phone.

**Next.** With migration in place, the first new district can be placed: expand Lantern Row and add one adjacent district through connected streets, per the Phase 2 plan. Chunk-backed rendering of a Lantern Row section remains the parallel rendering track. New district placement still needs an owner decision, including how a Ward Nine district relates to the existing Ward Nine annex.



## 23 December 2026 · Open-world expansion · chunk streaming state machine

**Done.** Completed the `WorldManager` streaming states in `sim/world.ts`: the nearest `MAX_ACTIVE_CHUNKS` (3) chunks inside their streaming radius are active, the next `MAX_QUEUED_CHUNKS` (2) are queued, and the rest are dormant. `activate()` now only promotes queued chunks — dormant or unknown IDs are refused — and a new bounded `promote()` fills free active slots with the nearest in-radius queued chunks, replacing the previous blanket promotion of every queued chunk in `Game` (constructor and tick), which would have defeated the active bound. A chunk carrying persistent story content that has been streamed in demotes to queued instead of dormant when the player walks away, so named characters cannot pop out; never-streamed persistent chunks stay dormant. Non-persistent chunks (the Dry Dock and Ward Nine annexes) still evict, and a queued request that goes stale is cancelled by `update()` before `activate()` can complete it. Budgets are clamped to non-negative integers, so no caller can create an unbounded queue. Chunk IDs, save shape and coordinates are unchanged.

**Tests.** Passed: 134 Node tests (127 baseline + 3 new streaming tests and one corrected eviction expectation: bounded queueing behind the active set, promotion only from queued with stale activations refused, persistent demotion to queued with annex eviction, queue/active bounds swept along the quay, bounded promotion, no resurrection of retained far chunks, and stale-request cancellation), `tsc --noEmit`, the endurance walkthrough for all three endings (54,000 ticks each, 0 retries), `npm run stage` and `npm run verify-site`. Not run: browser suites, WebKit, Python tooling tests and any physical phone.

**Known limits.** This is still a state machine, not asset streaming: the Three.js scene builds the full Lantern Row render tree at startup, `promote()` is synchronous, and there is no per-chunk geometry/texture eviction or memory accounting yet. Queue bounds hold for the seven-chunk pilot; retention means the resident set can exceed the queue bound once persistent chunks have been visited, which is intentional and bounded by the chunk registry.

**Next.** Phase 2 district placement: extend Lantern Row west from the Dry Dock toward the Drowned Tier, or place the first adjacent district — both need an owner decision on how a Ward Nine district relates to the existing Ward Nine annex. In parallel, chunk-backed rendering of one Lantern Row section remains the rendering track.



## 23 December 2026 · Open-world expansion · Phase 1 world foundation

**Done.** Fixed the pilot's missing coverage: the Dry Dock and Ward Nine annexes now have chunks (seven in total). Added `sim/places.ts`: a 1.5 × 1.5 km world-bounds contract, a seven-district registry (only Lantern Row is placed; the others are names without map positions), a place registry derived from the authored sites, and a grid spatial index. The running game does not read `places.ts` yet, and existing coordinates are unchanged.

**Browser baseline.** The `layout` and `hud` checks had failed on `main` since the Use caption became tappable, because it covers the centre of the camera area. The test now allows exactly that overlap. A camera drag that starts on the caption presses Use instead of turning; this is left as an owner design question.

**Tests.** Passed: 105 Node tests in the files that run without `three` (with a local stub), 134 Python tests, a type check of `places.ts` and `world.ts`, and all nine Chromium browser cases against the previously staged site. Not run: the `crowd`, `geometry` and `render` Node tests (no `three` here), WebKit, endurance, upgrade, the full project type check, `verify-site`, and any physical phone.

**Release note.** `world.ts` is bundled, so `Mobile/site` must be rebuilt before merging. The new `Stage Mobile site` workflow does this on any non-`main` branch, commits the result and requests the release checks, so no computer is needed.

**Save constraint (tested).** Version 1 clients accept an extra top-level block but reject a player position outside the walkable campaign or an unknown pin. Expanded positions and place IDs therefore need a separate optional block, and save migration has to land before the first new district.

**Next.** Chunk-backed rendering of one Lantern Row section (review the closed PR #15 first), then the save extension block. New district placement needs an owner decision, including how a Ward Nine district relates to the existing Ward Nine annex.



## 23 December 2026 · Open-world expansion · Phase 1 Lantern Row streaming pilot

**Done.** Added a typed `WorldManager` and five Lantern Row chunk definitions for the existing metre-based world. The manager registers district, layer, bounds, streaming radius, priority, budget, navigation/collision references and persistent IDs, and activates or evicts content in a bounded set of three nearby chunks. `Game` updates the manager each tick without adding fields to the v1 save shape.

**Tests.** Added and passed four focused world tests covering chunk validation, bounded activation/eviction, edge-distance handling and `Game` integration. The targeted navigation and save suites passed 25 tests, including existing route, tide, v1 save and checkpoint behavior.

**Known issues.** This is an activation pilot, not asset streaming: the existing Three.js scene still constructs the full Lantern Row render tree at startup. The city still spans the compact 76 × 158 m footprint, the GDD's 400 × 400 m expansion is not yet implemented, and no district bundle or memory eviction exists. Hardware measurements remain pending.

**Next.** Convert one authored Lantern Row section to a real chunk-backed render section, with warm registration, priority loading, stale unload protection and render-resource eviction; preserve the five existing public save keys and offline asset allowlist.

## 23 December 2026 · Open-world expansion · Phase 0 architecture audit

**Audit outcome.** The active production client is `Mobile/` (TypeScript, Three.js/WebGL 2, Web Audio and a local PWA). The Unreal project and root `site/` are historical. The existing Cloudflare Worker serves the allowlisted `Mobile/site/`; `worker/chat.mjs` is optional and the game remains local-first. No runtime, save, deployment or service changes were made for this audit.

**Architecture map.**

- `Mobile/src/main.ts` owns browser lifecycle, touch/UI transitions, save orchestration and the animation loop. `sim/game.ts` advances movement, combat, hacks, tide and encounter state. The player uses metres with `x` east/west, `z` north/south; rendering negates `z` and derives deck height from `layout.ts`.
- `sim/layout.ts` is the authored world authority: named sites, collision blocks, floors, barriers, three side annexes, a tide-flooded service walk and a 0.5 m navigation grid (164 × 325 cells). `ui/chart.ts` draws the same fixed layout and routes through that planner. The playable footprint is about 76 × 158 m, not the proposed metropolitan scale.
- `render/view.ts` creates one persistent Three.js scene. `render/port.ts` synchronously constructs the skyline, six quay sections and three annexes at view creation; `Visibility` and distance checks cull drawing, but do not stream or release district assets. Shared geometry, materials, instancing, reflection cadence and Low/Medium caps are established patterns worth retaining.
- `sim/citizens.ts` simulates 40 named civilian identities with needs, utility-driven schedules, relationships, memories and reactions to danger; `render/crowd.ts` limits detailed pedestrian rendering to 12/20 by tier. Citizens are rebuilt from a fixed seed and elapsed game time, not persisted individually. Four named contacts are separately authored in `render/characters.ts`; hostile AI, tactics and machine interactions live in `sim/encounters.ts`, `sim/tactics.ts` and `sim/devices.ts`.
- `sim/campaign.ts`, `data.ts`, `contacts.ts` and `state.ts` implement the main campaign, four optional jobs, Echoes, choices, faction reputation and rewards. These are authored and data-driven in places, but share a monolithic validated campaign state; there is no district quest graph, territory system or general world-event director. Civilians already emit transient local reactions to noise, combat, help and tide changes.
- Tide is a saved high/low boolean with a six-minute cycle, authored console changes and one important floodable route; there is no fluid simulation. Civilians have an eight-minute compressed day and schedules, but there is no environmental day/night clock. Rain and wet reflections are presentation effects, not a changing weather system.
- `storage.ts` uses `Web/Phone/saves.mjs` for durable IndexedDB revisions and synchronous local recovery. `gh.mobile.run.v1` and `gh.mobile.controls.v1`, autosave, quicksave, three manual slots, last-choice replay, checkpoint recovery and JSON export/import are established compatibility surfaces. `inspectSlot`/`validState` validate the v1 shape; there is no general world-save migration framework. Existing damaged-save, interrupted-write, stale-tab and older-revision coverage is extensive and must remain in place.
- `scripts/art.mjs`, Vite and `scripts/offline.mjs` produce a self-contained client and integrity-checked offline worker; `scripts/stage.mjs` publishes a seven-file allowlist. The production path requires no R2, account, game backend or remote district downloads. `Mobile/README.md`, mobile browser tests, shared Python tests and the physical-phone protocol define verification.

**Expansion risks.** The fixed world bounds, site-key unions, collision map, BFS arrays and save validator all encode the current compact district. Appending content without revising these contracts would reject valid expanded saves or make routes unreachable. Rendering visibility is not memory eviction: the whole procedural world is currently constructed synchronously. NPC state is regenerated rather than persistently registered, and the current data model cannot express durable per-location/faction consequences. Phone Low/Medium software-renderer evidence exists, but actual device frame-time, memory, heat and battery acceptance remains unverified; it is not safe to budget a metropolitan scene from desktop browser emulation.

**Proposed architecture and sequence.** Keep the mobile client, touch UX, local-authoritative saves and static Worker. First define typed district/chunk/layer manifests and stable world IDs, with navigation, collision, environment and spawn data owned by each chunk; keep critical characters and persistent world-state outside disposable render objects. Convert the existing Lantern Row scene into the first streamed pilot before adding new districts. Use bounded priority loading, stale-request cancellation, shared asset caches and explicit memory budgets, and only evict chunks once simulation, collision and player transitions are safe. Add districts incrementally and measure on target phones before increasing active radius or considering remote bundles. Add time, weather, events, quest and faction persistence as small independent systems behind validated save migrations, not by growing `State` unchecked.

**Done.** Repository instructions and the GDD, brief, mobile/phone guidance, progress history, active client, renderer, simulation, save/storage, build/staging and Wrangler configuration have been inspected. Existing routing, NPC simulation, tide, quest, rendering, offline and save systems were inventoried rather than assumed missing.

**Next.** Phase 1 should reconcile the new open-world target with the current GDD (which still labels open world out of scope), establish world/chunk ID and coordinate contracts plus measurable phone budgets, and build a no-content-loss Lantern Row streaming prototype with migration/upgrade tests. Then expand through connected authored areas in measured increments. No hardware acceptance is claimed.

## 20 December 2026 · Mobile production upgrade

**Scope.** English only. Keep the existing first-person campaign, both phone tiers, landscape touch, offline saves and free static Worker. No additional platforms or unapproved perks. Baseline [e990d37](https://github.com/Arasherr1/Glass-Harbor/commit/e990d3754a39f96b1bd538d7204883854d24de8a) matched all seven public files on Worker version 5. Its 36 mobile tests and 133 tooling tests passed.

**Save safety.** Reproduced a Spring landing that rejected the next save and a damaged browser copy that hid an intact IndexedDB run. Recovery now ranks complete revisions before partial data, preserves failed records, tracks durable writes separately from in-memory progress and accepts reachable cargo tops. Seven additional tests pass. The v1 keys and backup format remain unchanged.

**Encounters.** Garden Span blocks low shots through its ramp. Guards that lose a direct route now take a short detour around cover. The navigation grid reuses static terrain, with gates and tide evaluated for each route. All 49 mobile tests pass, including the six new encounter and sightline cases.

**Timing and navigation.** The frame report now holds 60,000 intervals. It can cover a half hour at 30 FPS. Resolution responds to sustained missed frames over 40 ms, recovering one step after ten stable seconds. A stationary runner reuses their route until a gate, tide or target changes. All 52 mobile tests pass, including timing simulations at 60, 90 and 120 Hz. WebKit also recovered the older intact IndexedDB copy when both current revisions were damaged.

**Phone HUD and touch.** AP and Shock share a spaced row with Lull. Enemy health fills use an explicit color. The compact campaign status row accommodates 500 × 264 safe CSS pixels after insets and gutters, retaining the regular 112 px stick, 64 px Fire and 48 px minimum hit size. The older study keeps its previous gate. Crouch and other toggles survive equipment changes. Browser-bar resizes retain touch captures. Width, height, inset, handedness and control-size stress checks passed 60 layouts per engine in Chromium and WebKit. Chromium delivered simultaneous stick movement and gunfire through a resize. Both engines restored the same save five times, reused one graphics context and one audio context and recovered from a simulated interruption.

**Offline release.** One version covers all five cached files, worker logic and response headers. The generated script policy approves only the compiled inline module and same-origin scripts. Tests in Chromium and WebKit rejected a truncated update, loaded the prior app during an outage, installed the repaired version, then fired a shot after the server stopped. The updated build dependency resolved the audit findings.

**Targeting.** A guard 0.86 m to one side at 6 m could steal a centered shot at 17 m. Firearms now prefer bodies directly under the reticle. Aligned enemies still provide cover. Two new tests cover target order, assist strength and ally safety. All 20 encounter, mission and machinery tests passed.

**Crowd and rendering.** The crowd walks connected lanes and six vendors now walk between shifts when the tide changes. Near figures bend knees and plant boots. Signs face both approaches, the skybridge carries segmented edge lights, and nearby characters track the player. Two instanced pickup groups replace individual caches and Echoes. A reflection pass can reuse a recent view while the camera is nearly still. Seven new tests passed. Nine WebKit views showed 62–115 Medium peak draws and 80–91 Low at this stage. Lantern Row fell from 147 to 115 and the dock went from 52 to 62. These are software-renderer counters.

**Sound.** Only a running, enabled audio context can schedule sound. Interruptions clear short-lived voices. A closed context rebuilds on a gesture. Warning tones pan toward charging enemies and simultaneous alerts share a cue. Shelter filters rain and footsteps change on steel. Three unit tests passed. Both browser engines reused one graph over five restores and rebuilt sound after an explicit close while keeping the original WebGL context.

**Chained jumps.** Starting a second jump from a crate can reach surfaces above the initial deck limit. Four reproduced landing heights (2.8, 2.9, 3.1 and 3.9 m) now survive during movement, save, restore, retry and lift travel. A v1 state can include optional `supportY` only for a higher support. The height must match the map. Unannotated saves retain their original checks. All 31 targeted save, campaign and navigation tests passed.

**Motion aiming.** A pending permission request is cancelled by a reset or newer request. Non-finite sensor timestamps are ignored. All three simulated tests pass, including opposite landscape directions. Both phones still need sensor and permission checks.

**District art.** The Salt Saints counter, Kettle & Static, service walk, freight and roof now carry original local detail. Repacking the sign canvas reduced its base RGBA data from 24 to 16 MiB. WebKit checked nine saved views, at both tide heights, with 82–93 Low and 62–115 Medium draws. All six renderer tests passed, including clearance around the sealed case. The new browser suite serves the staged Worker headers and game on a private test origin.

**Small screens.** A 516 × 280 landscape layout with large controls and 26 px subtitles put the prompt over the speaker. A single compact action line now clears subtitles. The action comes before the location name, which can truncate on narrow layouts. Turn arrows sit inside the look area and enemy markers respect cutouts. Both engines passed 60 layout checks each with overlapping combat, objective and interaction states.

**Renderer storage.** The district mesh check counts 9,594,952 bytes of unique typed arrays, down from 14,187,100. Base RGBA paint surfaces measured 25.25 MiB, down from 33.25. Both counts exclude the rest of the tab. Smooth shapes now share identical positions and normals. Flat faces retain separate lighting. Frustum culling includes the reflection and the mirror omits fine fittings using the same index buffers. Restores snap to the saved tide. Twelve geometry and render tests passed, including a simulated draw failure. The main view regains its full detail even on error.

**Multiple tabs and imports.** A second tab could replace a 193-second run with an older 40-second run on blur. The current slot is checked in local storage and again within the IndexedDB write. On conflict the stale run stays available for file export. Chromium and WebKit confirmed that a reload recovered the newer run. Validation now rejects enemy coordinates and animation values outside the supported range. A stalled database stops blocking startup after eight seconds. Unread slots stay protected. All fourteen save tests pass.

**Offline reliability.** The installed game now handles a network that claims to be online but stops delivering bytes. An eight-second fallback only cancels the connection when a cached copy is available. Three transfer tests passed. With the prior production version installed, both Chromium and WebKit preserved autosave, quicksave and manual slot 1 through a local upgrade and fired offline without changing the manual file. Repeat the upgrade on the final staged bytes.

**Automated checks.** A clean checkout reproduced the staged release. All 85 mobile tests, 134 shared Python checks and 24 historical C++ assertions passed. Both npm audits returned zero known vulnerabilities. Wrangler's dry run succeeded. Its local runtime served seven matching files with all nine expected headers and returned the correct 404 page on six excluded paths. Chromium passed the expanded 100-layout HUD check across all five control layers. The [quality review](MOBILE_QUALITY.md) records evidence from the supplied stills, the defects found independently and the phone checks that remain.

**Next.** Complete both browser runs and verify the connected Worker at the released commit. Hardware acceptance is pending.

## 20 December 2026 · Mobile only · Lullaby for a Dead Server

**Owner decision.** Glass Harbor is exclusively for phones. The release supports landscape touch in Android Chrome and iPhone Safari. A computer displays a handoff link and QR code. This supersedes every earlier PC, dual-platform and Windows release plan below. The owner retained the Galaxy S24 FE and an iPhone 15 Pro or newer for the [physical test](MOBILE.md#device-protocol).

### Release verification

- [Workers Builds](https://github.com/Arasherr1/Glass-Harbor/runs/156230552964) published the [mobile campaign](https://github.com/Arasherr1/Glass-Harbor/commit/85237350678545db7b4241bd937a45e32ed5a8a0) through the existing connection on `main`. At 13:29 UTC all traffic was routed to it. The public root, offline worker, manifest, icons and 404 page matched the tracked release. The desktop QR code decoded to the public root.
- On the public site, simulated Android Chrome and iPhone Safari sessions passed portrait recovery, title, guide and offline cache checks. WebKit restored a manual save five times, reusing one graphics context and one audio context. Focus loss paused the game, saved a fired shot and suspended audio. A tap resumed sound. Hardware checks remain open.
- The WebKit walkthrough through Clean Exit and the return to Oyelaran recorded 471 Low frame intervals with a 163-draw peak. That run averaged 2.4 FPS on the headless software renderer during automated testing. The sampled machine has no phone GPU. This does not establish playability at 30 FPS on either phone.
- A WebKit run at three device pixels per CSS pixel revealed a black first frame behind the HUD. The loader now polls for completion and submits the image again when it reveals the controls. In the same test, the share of black pixels in the center of the first frame dropped from 95% to below 1%. The regular rendering resolution and pedestrian counts are unchanged. The [README image](Captures/Lantern-Row.png) is the opening gameplay frame.

### Playable campaign

- The [Worker root](https://glass-harbor.arasher1200.workers.dev/) now targets [Mobile/site](../Mobile/site) through the connected GitHub repository. The original touch study, Quay and Unreal project remain in the repository for reference. No PC release, backend, credentials, R2 objects or paid hosting are needed.
- I chose TypeScript, Three.js and WebGL 2 for the mobile game. The port has collision, animated characters, moving patrols, a changing tide, lifts and vertical routes. Players can talk, sneak, hack or fight. The three backgrounds affect conversations. Each dock choice leads to its own encounter and changes the district after the ending.
- The [game guide](../Mobile/README.md) covers the opening, jobs, equipment, ten Echoes, Lull, three endings, replay and saves. Local storage includes a recovery copy, IndexedDB revisions, manual slots and file transfer. The home-screen app can reopen offline after the game has been cached.
- I kept the approved 112 px stick, 64 px Fire and regular 48 px minimum targets. Low and Medium have 960 × 540 and 1280 × 720 ceilings, 12 and 20 detailed pedestrians respectively and 40 identities. The goal is 30 FPS, p99 at most 40 ms and no traversal frame above 50 ms.

### Verification and limits

- 36 JavaScript tests passed covering the loading sequence, mobile simulation, navigation, saves, device gate, encounters, optional jobs and all three endings. The repository's 133 Python tests and 24 standalone C++ checks passed. The native checks cover the historical code.
- The [high-density browser check](../Mobile/tests/lifecycle_browser.py) pressed the stick and Fire simultaneously in Chromium. Rook moved 2.59 m and fired three shots. All five manual reloads restored the saved state using one WebGL context and one audio context. Both hands passed the WebKit layout check at five simulated viewport sizes including cutouts.
- A fresh checkout rebuilt the tracked Worker assets byte for byte. Local Wrangler served all seven public files with their expected content, and 17 private or missing routes returned the custom 404. A Chromium walkthrough covered movement, shooting, Halo, equipment, optional dialogue, manual saves, file import, left-handed controls, IndexedDB recovery and offline restart. A separate WebKit test reopened and fired after the server shut down.
- A slow startup exposed an uninitialized HUD. The game now fills it before revealing the controls and pauses after an interruption while loading. WebKit verified both changes. A WebKit recovery test blocked storage and 3D initialization, forced a WebGL context loss and exported an emergency save. An initial WebKit walkthrough completed Clean Exit and rewound the final choice. Its Low trace recorded 448 intervals and peaked at 163 draw calls. With software rendering and screenshots it ran at about 4.3 FPS, far below the goal. This is a functional test. Actual mobile timing, memory, heat, audio interruptions and touch comfort have no hardware measurements yet.
- The release contains a stylized district of about 76 × 158 m. The 400 × 400 m district and 60–90 minute main story remain [design targets](GDD.md#12-web-and-phone). A practiced route is shorter. More complex movement, AI, full art fidelity, and the 18-perk design remain open. The owner has since confirmed an English-only release. See the [current coverage](../Mobile/README.md#campaign-coverage).

### Next

Verify the live game on both phones, collect the frame export and externally measured peak memory, and test saves, interruptions and control reach. Expand the district and campaign against measured results. The [18 proposed perks](PERKS.md) require owner approval under GDD section 4.8 before implementation.

---

**Historical log.** Earlier decisions and results below describe the build at the time of each entry. The release instructions above and the [current mobile guide](MOBILE.md) take precedence.

## 19 December 2026 · UE 5.9 web target viability (owner decision)

### Decision

**APPROVED by the project owner.** The Unreal Engine 5.9 web target (WebAssembly and WebGPU) is viable and approved as the lighter release target. Prompt 12W (phone playability) may proceed.

### Hosting model

- The web build runs on the player's own device (WebAssembly and WebGPU in the browser), on desktop and on phones. There is no GPU server, no Pixel Streaming, no cloud rendering and no backend.
- Cloudflare only serves static files on the free plan: Pages for the site and loader, R2 for large files. Pages documents 25 MiB per file and 20,000 files per site, so large content is split or served from R2.
- Saves stay on the device.

### Basis and limits

- Epic ships the web as an experimental platform in UE 5.9. This is a decision to proceed, not a measured result.
- Nothing is verified on hardware yet. The current host has no UE install, no GPU and no phone. No web cook, browser run or phone test exists.
- `EngineAssociation` is still empty and no exact UE 5.9 build is recorded. Record the build, and whether it is a Launcher or source build, before the first web cook. Check the release notes and known issues for that exact build.

### Scope

Windows PC stays the primary target. The approved PC art targets and the GDD scope are unchanged. Phones are a lower-quality tier. Touch scope, any visual downgrade and the frame-rate target each need a separate owner approval with before and after numbers.

## 19 December 2026 · Prompt 12W follow-up decisions

The owner separately **approved all three** [phone requirements](MOBILE.md#owner-review).

- Landscape touch joins keyboard, mouse and gamepad. Use a 112 px stick, 64 px Fire and 48 px minimum targets.
- Phone Low targets up to 960 × 540 and 12 full-detail people. Phone Medium targets up to 1280 × 720 and 20. Keep all 40 gameplay identities. PC stays at 1080p with the original art targets.
- Phones target 30 FPS, p99 at most 40 ms and no traversal frames over 50 ms. Recommended PC stays at 60 FPS with p99 below 25 ms.

The owner reduced physical testing to the Galaxy S24 FE and an iPhone 15 Pro or newer. Test startup failures through browser fixtures. The approvals set targets and do not establish hardware results.

## 20 December 2026 · GitHub-connected Cloudflare Worker

- The owner confirmed the Cloudflare GitHub connection and requested a launchable repository. The [Worker](WEB_RELEASE.md#connected-github-project) reads only the tracked `site/` directory at `/` with the default `npx wrangler deploy` command and no build command. This replaces the manual command workaround for the study. The 3D game's Pages configuration moved to `wrangler.pages.jsonc`.
- A local Wrangler 4.176.0 dry run found the site. The Worker served the study, the isolated browser headers and a pixel-identical lossless copy of the Lantern Row concept. Sixteen missing or private paths returned 404. Chromium and WebKit exercised portrait recovery, five landscape sizes, Halo, a hack, a weapon change, the menu and the embedded Wasm diagnostic.
- 130 unit tests and 24 standalone C++ checks passed. The new checks separate Worker and Pages targets, detect stale study output, and verify the web artwork is present even without Git LFS.
- [Workers Builds](https://github.com/Arasherr1/Glass-Harbor/runs/156136946377) published `fdce779` to the [live phone study](https://glass-harbor.arasher1200.workers.dev/). Cloudflare routed 100% of traffic to that version. The page and artwork matched GitHub byte for byte. Both browsers passed live touch and Wasm checks and retained the left-handed layout after a reload.
- The first portrait visit showed landscape readouts behind the rotation prompt. The revised prompt hides the readouts and any open menu until the phone turns sideways. Chromium and WebKit each passed eight simulated layouts, including cutouts and enlarged text.
- [The portrait update](https://github.com/Arasherr1/Glass-Harbor/runs/156140129039) passed both live browser checks. In the 780 × 304 test with a 10 px bottom inset, the browser left 278 px for controls. The study now offers full screen on tap where supported. Chromium entered and exited full screen and WebKit showed toolbar guidance. Both restored controls at 286 usable pixels without shrinking the targets.
- The study uses a still image. A Windows UE 5.9 Shipping cook and physical tests on the Galaxy S24 FE and iPhone remain pending.

## 20 December 2026 · Cloudflare build f2a42a81

- Reproduced the missing static directory with Wrangler 4.176.0 on GitHub `main` at `855e2b2`. The Worker had no build step. The checkout contains no compiled Unreal client. The npm warning also appeared in a passing dry run.
- Added two optional touch study paths. The original dashboard workaround worked with the earlier GitHub revision. The local `phone-review --pages-zip` option creates an isolated Pages Direct Upload archive, including a real 404 and headers. Neither path creates a playable 3D release. The Windows, web and phone targets are unchanged.
- Tested the Worker commands on fresh checkouts of `855e2b2` and `a99f790`. Both dry runs read only the study entry. Chromium and WebKit passed the touch flow on five landscape sizes after portrait in local Workers and Pages. The Pages diagnostic passed, and both servers returned 404 for ten missing or private paths. The ordinary web limits check accepted the ZIP contents and the Quay release check rejected them. 127 unit tests and 24 standalone C++ checks passed.
- No remote changes or deployment. A real Cloudflare run, Windows UE 5.9 Shipping cook and both hardware tests are still pending. Keep automatic build triggers in mind before pushing to the connected repository.

## 20 December 2026 · Codespaces and short landscape screens

- GitHub returned no existing Codespaces for this account. Creating one for `Arasherr1/Glass-Harbor` failed with HTTP 403. GitHub identified `codespaces=write` as the required permission. The local Linux run passed 124 tests, 24 standalone C++ checks and the embedded Wasm diagnostic. No remote workspace, push or deployment resulted.
- In the offline touch study the health strip overlapped Sprint and Crouch with large controls near the minimum height. Moved the strip up 12 CSS pixels and adjusted the tide and feedback spacing. Control sizes, subtitle sizes, phone budgets, PC visuals and game scope remain unchanged.
- Chromium and WebKit each reproduced the overlap in nine of ten short viewport cases. After the fix, both passed all 240 layout combinations per browser in that check. Added [minimum-size and asymmetric cutout cases](MOBILE.md#approved-touch-layout) to the study and course HUD regression tests.
- These tests use simulated screens. Windows UE 5.9 packaging, WebGPU rendering and real Galaxy S24 FE and iPhone measurements remain open.

## 19 December 2026 · Phone Quay build and Cloudflare staging

### Done

- Preserved the 3D Unreal target for the Galaxy S24 FE. The Git checkout has no cooked site for the automatic Workers command. Added a Pages-only output path, a [release checklist](WEB_RELEASE.md), a [first-lap guide](QUAY_PHONE.html) and a source handoff for a Windows UE 5.9 workstation. No change to Windows visuals or gameplay scope.
- Added a [Linux development container](../.devcontainer/devcontainer.json) and separate source and QA ZIPs. The QA ZIP requires a successful cook and keeps the standalone S24 FE checklist, release instructions and worksheets outside the web root. The phone page gets its texture choices from the actual output. The launcher checks Wasm, stock loader references, matching BC and ASTC data and the phone files.
- Added offline `web-stage` and strengthened `web-check --phone`. The previous phone check could pass without a phone page. The new check ties the Pages files, R2 objects and redirects to one checked cook, validates compressed Wasm and blocks damaged or incomplete packages.

### Verified here

- 124 unit tests passed on Linux. The container also passed six standalone C++ checks on each of four maps. The local image includes Python 3.10.12, GCC 11.4, Node 24.19, Emscripten 6.0.10 and Git LFS. Codespaces was unavailable to the connected integration.
- Chromium 156 and Linux WebKit 26.5 each passed 1,200 control layouts, 480 study and 480 course HUD layouts. Two loopback origins exercised the Start gate, compressed test Wasm, Fire, and raw 206 byte ranges. The four checklist screen sizes passed in both browsers. These used synthetic inputs and a test module.
- Wrangler 4.176.0 served `/phone`, JavaScript modules, isolation headers, a real 404 and the expected R2 redirects on a temporary local fixture. A Worker dry run refused the checkout. No Cloudflare deployment was performed.

### Pending

1. Superseded by the owner's 20 December decision to use the connected Worker for the static site. The cooked game still has a separate Pages and R2 release.
2. No Windows UE 5.9 machine, exact engine version, GPU or phone was connected. The live cook stopped at missing `UE_ROOT`. The actual release check failed because `Packaged/Web/Pages` does not exist. No playable build or verified phone link exists.
3. Follow the [build guide](PHONE_BUILD.md) on Windows, then verify the real loader, service worker, shader warm-up, CORS, texture selection, memory, timing and interruptions on the two phones. Keep release and hardware results separate from the fixture evidence.

## 19 December 2026 · Prompt 12W course and phone checks

### Implemented

- [Updated the device protocol](MOBILE.md#device-protocol) and worksheet for these two phones only. The [control study](MOBILE.md#control-study) adds optional gyro input, adjustable UI scale, marker colors, a local device report and an optional embedded Wasm diagnostic. Layouts, course snapshots and future story saves use separate formats.
- [Prepared the isolated Quay level](PHONE_BUILD.md) in source. The launcher inspects the installed build, checks Turnkey and plans a local dual-texture Shipping cook. The course has camera, movement, interaction, tide and crowd proxies. It leaves Windows settings and the approved PC art unchanged.
- [Added a browser bridge](../Web/Phone/README.md) for the course, a warm-up screen, touch HUD, save and restore, explicit resume, frame and Wasm recording, and a `PhoneQuay` profile. [Phone package checking](MOBILE.md#check-a-package) now requires separate BC and ASTC data in the R2 inventory and checks both URLs for a phone entry on Pages.

### Verified locally

- **100 local tests passed** including 16 build and preparation tests, 19 package tests and 12 phone capture tests. Tested Windows compiler path resolution with a fixture. The actual compiler here runs under Linux. The standalone C++ runner also passed six checks on each of four existing layouts. AddressSanitizer and UndefinedBehaviorSanitizer passed the course logic tests. The corrected clock made all 15 tide changes in 90 simulated minutes.
- Emscripten 6.0.10 compiled the shared C++ logic and a separate test-only browser driver with `MEMORY64=2`. Chromium 156 and Linux WebKit 26.5 each matched 1,200 control layouts, 480 study HUD cases and 480 course HUD cases. Fixed overlap at 150% UI scale. Verified both storage paths, manual restore, interrupted startup, synthetic GPU errors and an interruption without a paused game tick. These are desktop browser tests with synthetic inputs.
- The read-only inspection and attempted cook both stopped at the missing UE installation. Source preparation and the command plan succeeded. `web-check --phone` exited 1 on the missing release tree. The synthetic split package met 64 MiB for both routes at 8/32 planned reads, then failed at 68,157,511 BC bytes. The file and header boundary tests passed. No deployment took place.

### Next evidence

1. On a Windows UE 5.9 workstation, record the exact build, review the issue list, verify Turnkey, compile and generate the course, and inspect the actual dual Shipping stage. This Cloud machine has no installed engine, graphics device or phone. The UE binding, stock iframe and service worker, device callbacks, shader coverage, actual scaling and RHI counters are unverified.
2. Measure the course separately from the full game. Integrate the authored district, production save format, gameplay, effects and audio. Follow the two-device protocol for performance, whole-tab memory, heat, reloads, interruptions and comfort. No real phone performance or usability claim can be made.
3. Reconcile the provisional budgets with Prompt 11W and `Docs/WEB_RELEASE.md` when available. Check both local staging trees and verify real HTTP delivery before release. No further touch, phone visual-tier or timing approval is pending for these targets.

## 19 December 2026 · Prompt 12W initial phone preparation

### Done

- Read the owner's web decision above. Added [GDD section 12](GDD.md#12-web-and-phone) and the [phone plan](MOBILE.md) with the current Epic evidence, free hosting limits, art differences, acceptance proposals and a device protocol for the owner's Galaxy S24 FE. The Windows targets and seven approved PNGs are unchanged.
- Added an offline [control study](MOBILE.md#control-study) on the Lantern Row still. It exports the layout data and blank device, frame and memory worksheets. The [browser companion](../Web/Phone/README.md) handles touch events, recovery cards, pausing and local saves through a project-owned adapter contract. It has no connection to an installed Unreal runtime yet.
- Added [offline package and recording checks](TOOLS.md#phone-and-web-checks-without-unreal). The phone profile reports frame times, draw calls, whole-tab and Wasm peaks, growth, a ten-minute traverse and separate first and fifteenth minutes. Missing counters prevent a pass.

### Local evidence

- **78 tests passed** on Linux, including all 40 earlier tests, 7 touch tests, 3 study tests, 11 phone performance tests and 17 package tests. The standalone C++ host passed six checks on each of four layouts.
- Chromium and WebKit each matched 1,200 layout combinations. Tested rotation, late safe-area changes, the save dialog, IndexedDB, backup import and export, and simulated interruptions and GPU failures. Chromium also exercised simultaneous movement, steering and firing. These are desktop test engines, synthetic touch and a simulated game adapter.
- The [package check](MOBILE.md#check-a-package) accepted a synthetic 20,000-file tree and rejected 20,001 files, a file one byte above 25 MiB and an over-budget cold start. The real check exited 1 because `Packaged/Web/Pages` is absent. No release has passed. No deployment took place.

### Decisions and next checks

1. The three separate [phone approvals](MOBILE.md#owner-review) were received in the follow-up above. Preserve the PC criteria.
2. The owner has no exact UE 5.9 build installed. [Record the build and SDK](MOBILE.md#pin-the-engine-before-cooking), recheck every issue for that revision and verify the stock loader. The current guide requires isolation even with single-thread defaults. Verify the actual headers and raw R2 ranges. Prompt 11W and `WEB_RELEASE.md` are missing, so the 64 MiB startup and 8/32 R2 read limits are provisional.
3. The follow-up adds source and a test bridge for Quay. The production map, gameplay, BC and ASTC Shipping verification and [hardware results](MOBILE.md#device-protocol) remain outstanding.

## 19 December 2026 · Prompt 2 test tooling

### Done

- Added the [test launcher and usage guide](TOOLS.md), an uncooked editor module and a generator for [four test layouts](TestMaps.svg). The layouts have 15 teleport points and 11 camera positions. One command schedules four functional tests, four entry images and a performance capture.
- Added debug commands, per-run player slots, command snapshots and a shared C++ test session. The standalone run passed six checks on each layout. The CombatArena sequence hit the Guard once, left 11 Sparrow rounds and restored 73 health and an active quest after loading.
- Ran 40 local tests on Linux with Python 3.12 and GCC 14.2. The launcher integration check uses a standalone host and synthetic PNG and CSV inputs. AddressSanitizer and UndefinedBehaviorSanitizer found no issues across four additional standalone runs of 1,080 shots and 90 slot restores each.

### Decisions

Keep all commands, proxy meshes and test state in the editor target. Generate levels locally from source and exclude them from cooking. The four layouts exercise tooling before gameplay. The PerfStreet crowd and high tide are static proxies. Test loads are independent of future weapon tuning.

### Remaining checks

The full engine attempt stopped at the missing Linux UE build script. This host also lacks a GPU. No UE editor binary, saved level, real collision result, screenshot or performance sample has been verified. On the first equipped workstation run the [template check](EDITOR.md) and [nine-job verification](TOOLS.md#first-run-on-windows). Inspect the images and logs, record the exact UE version and address integration issues before the Lantern Row blockout.

## 19 December 2026 · Visual targets approved

- Six shots are approved. Shot 06 includes both [travel](Reference/06A-Halo.png) and [scan](Reference/06B-Halo.png). Seven original PNGs total 22,286,542 bytes in Git LFS. The [offline viewer](Reference/README.md) includes composition guides and local capture comparison.
- The [art targets](ART_TARGETS.md) distinguish the concept measurements from the proposed UE5 values. Keep the reticle on the aim point and use one set of persistent icons across both modes.
- The owner requested Prompt 2, test tooling before gameplay. The project still needs a UE5 installation and a working graphics device for live verification.

## 19 December 2026 · Salt Saints clinic shot 05

- The owner approved [B, double-height ambulance hall](Reference/05-Salt-Saints-Clinic.png). Five approved PNGs total 16,091,682 bytes in Git LFS.
- The approved view separates the case, Teo and the Warden. The curtain path, hazard, upper gallery and fallback access to the case still require playable validation.
- Next in the visual sequence is the first-person weapon, hands and Halo HUD. The [editor check](EDITOR.md) remains pending on a UE5 host.

## 19 December 2026 · Skybridge Vista shot 04

- The owner approved [B, garden and harbor panorama](Reference/04-Skybridge-Vista.png). Four approved PNGs total 13,066,367 bytes in Git LFS.
- Mapped landmarks from the 1610 × 977 original to a 16:9 view. The gate, clock and clinic fit. Check the drone near the top edge during the chase when the blockout exists.
- Next in the visual sequence is the Salt Saints clinic. The [editor check](EDITOR.md) still needs a rendering host.

## 19 December 2026 · Stilt Market shot 03

- The project owner approved [B, high tide](Reference/03-Stilt-Market.png). Recorded the [visual targets](ART_TARGETS.md) and [source](ASSET_LOG.md). Three approved PNGs total 9,798,945 bytes in Git LFS.
- The high-tide view establishes the market's walking lane, flooded shortcut, upper route and electrical hazard. A matched low-tide view still needs an in-engine check from the same camera.
- Next in the sequence is the first-person rooftop skybridge. UE5 and a rendering device are still unavailable on the current host.

## 19 December 2026 · Kettle & Static shot 02

- Confirmed **Glass Harbor** as the game name and explicitly set the Unreal window title. C++ continues to use the module name `GlassHarbor`. All nine local checks passed. Visual confirmation needs a UE5 host.
- The owner approved [B, wide room and open quay](Reference/02-Kettle-and-Static.png). Added the [art targets](ART_TARGETS.md) and [source record](ASSET_LOG.md). The sightline to the clock and the path past Varga still need a blockout check.
- Next in the visual sequence is Stilt Market, with low and high tide studies for review.

## 19 December 2026 · Project setup and Lantern Row shot 01

### Done

- Started from the existing GitHub README at `335fbd9`. Copied the three supplied documents into `Docs/`, extracted Prompt 0 into `AGENTS.md`, and applied the repository kit's Git ignore and LFS rules.
- Added a minimal C++ game module, Game and Editor targets, the UE5 descriptor and an [editor smoke check](EDITOR.md). The [ten-line brief](BRIEF.md) lists the design questions for review.
- The project owner approved **B, open quay** for [shot 01](Reference/README.md). Recorded the original concept, its [source](ASSET_LOG.md) and [measurable targets](ART_TARGETS.md). This is concept art.
- Verified the source documents against the attachments, inspected the project settings, ran eight local launcher and script tests, and checked the Git LFS pointer against the approved PNG. One LFS object totals 3,217,512 bytes.

### Blocked and unverified

The Linux workspace has no UE5 installation or GPU device. The live launch attempt stopped at the missing Linux build script. There is no C++ build, editor log or rendered screenshot yet. The optional Game Development Studio CLI (`game-dev`) is unavailable as well. No gameplay, benchmark, Windows package or deployment has been attempted.

### Next

1. On a UE5 workstation, run the [editor check](EDITOR.md), inspect the resulting template screenshot and log, and record the exact engine version.
2. On the next art pass, review options for shot 02, the interior of Kettle & Static. Keep the approved exterior orientation and sign. Continue with one reference at a time.
3. Follow the [prompt order](Astra_Prompts.md). Build the test maps and debug tools before gameplay. Schedule repository release tooling after Prompt 2.

### Decisions

Use native editor scripting for the first connection. Leave the engine association open until validation. Keep C++ responsible for core systems, use Blueprints for content integration, and keep tuning and narrative data separate. Keep the original design intact while the [open questions](BRIEF.md) are under review.

## 23 December 2026 · Open-world Phase 1 · chunk manifest validation

**Objective.** Harden the existing world-chunk registration boundary before it is connected to real renderer resources or expanded district content.

**Existing architecture reused.** WorldManager, WorldChunk, ChunkBudget, the seven authored Lantern Row chunks, existing bounded active/queued transitions, and the existing world.test.mjs suite. Coordinates, chunk IDs, save fields, renderer ownership and the mobile runtime are unchanged.

**Files modified.**
- `Mobile/src/sim/world.ts` — validate unknown chunk metadata before registration; require safe non-negative integer budgets, finite ordered bounds, known district/layer/state values, stable IDs, valid persistent IDs and unique persistent entries; reject duplicate chunk IDs at manager construction.
- `Mobile/tests/world.test.mjs` — add regression coverage for malformed IDs, inverted bounds, non-finite radius, negative memory budgets, duplicate persistent IDs and duplicate chunk identity.

**Implemented.** Invalid or duplicate chunk manifests now fail at the registry boundary instead of silently entering the streaming state machine. Existing valid authored chunks retain their IDs, bounds, priorities and state transitions.

**Tests.** Added one focused test. **Not executed in this environment**: Node tests, TypeScript check, build, staging, browser checks and physical-device tests. The test result is therefore pending; no pass is claimed.

**Performance impact.** Validation runs during manager construction, not each frame. No runtime traversal or rendering work was added. No hardware measurement was made.

**Known limitations.** This is metadata validation, not asset streaming. The renderer still constructs the existing scene synchronously; no async asset queue, cancellation token, GPU resource disposal, memory accounting, district collision bundle or new playable district is included.

**Next.** Run the focused and full Mobile checks in the project environment. Then define renderer-owned chunk resource handles and an async load/unload lifecycle for one existing Lantern Row section before adding new district geometry.

## 23 December 2026 · Open-world Phase 3 · district GPU resource residency pilot

**Objective.** Connect the existing world-chunk active set to the renderer and prove safe GPU geometry release/remount for authored Lantern Row section groups.

**Existing architecture reused.** `Game.world` and its bounded `WorldManager`; the authored `lantern-core`, `lantern-market`, `lantern-clinic`, `lantern-garden`, `lantern-dock`, Dry Dock and Ward Nine chunk IDs; `Port.sections`; shared Three.js materials; and the existing render test suite.

**Files modified.**
- `Mobile/src/render/port.ts` — section groups carry a chunk ID; only the global skyline is attached at construction; `syncChunks()` mounts groups for active chunks, detaches inactive groups, and disposes owned Mesh/Points geometries without disposing shared materials.
- `Mobile/src/render/view.ts` — syncs Port residency from the live `Game.world` active set before culling and drawing.
- `Mobile/tests/render.test.mjs` — verifies active mounting, eviction, Mesh and Points geometry disposal, safe remount, idempotence, global skyline retention and shared-material survival.
- `Mobile/README.md` — documents the actual residency boundary and remaining CPU-loading limitation.

**Implemented.** The renderer now follows the simulation's active chunk set. Inactive district groups are removed from the Three.js scene and their renderer-owned geometry buffers are disposed. Revisited groups can be mounted again; their BufferGeometry remains available for Three.js to re-upload. Shared materials, named characters outside the static section groups and the low-detail global skyline remain outside per-district disposal.

**Tests.** Regression coverage added. Full checks are pending on GitHub Actions; no local Node or browser result is claimed in this environment.

**Performance impact.** Inactive section geometry is no longer resident in the active Three.js scene and disposed GPU buffers can be reclaimed by the renderer. CPU-side authored geometry arrays remain allocated, startup still constructs every section synchronously, and no phone memory or frame-time measurement is available.

**Known limitations.** This is GPU resource residency, not asynchronous CPU asset loading, network bundle streaming, CPU-memory eviction or a fully streamed world. Collision/navigation and world content remain limited to the existing Lantern Row footprint. The skyline remains a global shared backdrop.

**Next.** Verify the renderer lifecycle with the full Node/browser suite, then refactor one district section into a deterministically reloadable chunk factory so CPU construction can also be deferred and evicted without changing visual content.

## 23 December 2026 · Open-world Phase 3 · deterministic CPU-lazy Dock Span

**Objective.** Prove a real CPU-side deferred construction and eviction cycle for one existing authored district chunk without changing its placement or save identity.

**Existing architecture reused.** `Port.sections`, the `lantern-dock` chunk ID, existing `quay()`/`dock()` builders, `Batch` geometry assembly, `WorldManager` activation and renderer-owned resource disposal.

**Files modified.**
- `Mobile/src/render/port.ts` — `SectionMesh` supports an optional deterministic builder; Dock Span construction is deferred until activation, runs under a seeded isolated PRNG, and releases the generated Group reference on eviction after GPU geometry disposal.
- `Mobile/src/render/view.ts` — visibility culling now safely skips section descriptors that are not yet constructed.
- `Mobile/tests/geometry.test.mjs` — budget audit includes lazily generated section content; adds a lifecycle test for not-built, build-on-activation, CPU reference drop, disposal and byte-identical deterministic revisit.
- `Mobile/README.md` — records exactly which chunk is CPU-lazy and which parts remain synchronous.

**Implemented.** The Dock Span is no longer constructed during Port startup. It is built when `lantern-dock` becomes active, mounted into the Three.js scene, and when evicted its GPU buffers are disposed and its Group reference is dropped. The retained factory recreates the exact same authored position arrays on revisit using its own deterministic random stream.

**Tests.** Added lifecycle and deterministic-rebuild assertions; full Node, type, build, staging, endurance and browser results are pending in CI. No pass is claimed until Actions reports completion.

**Build scheduling.** The initial synchronous-on-activation factory was replaced with a deterministic staged builder. Quay segments, qualifying props and dock assemblies yield at known construction boundaries; `syncChunks()` advances at most four steps per rendered frame. The complete Three.js Group is mounted only after the builder finishes. Leaving `lantern-dock` drops an unfinished generator and its CPU-side Batch arrays before any GPU geometry is created. The seeded random stream is restored between steps, so unrelated frame work cannot consume it.

**Tests.** The lifecycle regression now covers no startup build, no builder for unrelated chunks, multi-frame advancement, no partial Group mount, cancellation on exit, GPU disposal on completed eviction, CPU reference release, equal step count and byte-identical deterministic reconstruction. CI results are pending for this follow-up branch.

**Performance impact.** First activation no longer runs the entire Dock Span factory in one synchronous call; it advances at most four construction steps per rendered frame. A step is a bounded authored operation group, not a millisecond guarantee. No phone frame-time, heap or garbage-collection measurement has been made.

**Known limitations.** Only Dock Span uses staged CPU construction. Remaining Lantern Row sections still build synchronously at startup. No background worker, remote district bundle, full CPU-memory accounting or new playable district is included.

**Next.** Verify the staged builder across the full Node, browser, offline and installed-save upgrade suites. Then profile actual device frame times before deciding whether to convert another adjacent chunk or split any individual build step further.


## 24 December 2026 · Open-world Phase 3 · staged CPU-lazy Garden Span

**Objective.** Extend the tested CPU-lazy renderer lifecycle to the next adjacent authored chunk, while keeping partial work invisible and ensuring two nearby builders can make progress in the same frame.

**Files modified.**
- `Mobile/src/render/port.ts` — Garden Span now uses a dedicated seeded staged factory for quay segments, props, plants, canopy and garden structure; the chunk retains its existing `lantern-garden` identity and world bounds. The frame scheduler now distributes its four-step budget round-robin across active staged builders.
- `Mobile/tests/geometry.test.mjs` — adds coverage for zero-budget startup, unrelated chunks, two-builder fairness, cancellation on leaving, completion-only mounting, GPU disposal, CPU reference release and deterministic rebuild against the synchronous audit factory.
- `Mobile/README.md` — documents Garden and Dock staged loading and its fixed operation-count limit.

**Implemented.** Garden Span is no longer constructed during Port startup. It begins only when `lantern-garden` is active. Its builder yields after deterministic construction groups; the completed section mounts only after the generator finishes. The same per-frame budget is shared fairly with Dock Span, so an adjacent active section cannot monopolize all available build steps. Leaving Garden during construction releases its unfinished generator; evicting a completed section disposes its owned GPU geometry and releases the generated Group reference.

**Validation.** Full manual GitHub Actions release run `51463199093` completed successfully on staged commit `99e71f52b41f026bab7c41d73ff3b07c0df08093`. It passed 138 Node tests, TypeScript/build and checked-in site reproduction, all three campaign endings, publication-boundary checks, Chromium and WebKit mobile/browser suites, interruption and storage recovery, offline reloads, and installed-v1 upgrade/offline resume.

**Performance limits.** Four steps per rendered frame is an operation-count bound, not a millisecond deadline. Some individual steps include a group of authored operations (for example one planter and its plants). No physical-device frame-time, heap or garbage-collection measurement is available.

**Known limitations.** Garden and Dock are the only CPU-staged chunks. Remaining Lantern Row sections still construct synchronously at startup. There is no worker, remote district bundle, complete CPU-memory budget or additional playable district yet.

**Next.** Refine the Garden builder's individual work units before converting another adjacent chunk. Keep device frame-time and heap profiling as an explicit validation gap.


## 24 December 2026 · Open-world Phase 3.1 · granular Garden build work units

**Objective.** Reduce the largest synchronous bursts inside Garden's staged generator without changing its authored geometry, seed stream, offline assets or world/chunk identity.

**Implementation.** Split the Garden quay rails and spans, crate props, plant clusters, canopy clusters, lamps, banners and wires into smaller deterministic generator yields. Garden's yield work is capped at four Batch geometry writes, while the existing four-step scheduler and round-robin sharing between Garden and Dock remain unchanged. The synchronous helpers used by older sections drain the same generators, preserving their output order.

**Validation.** Added a renderer test that instruments Batch writes and rejects any Garden yield above four writes, while the existing geometry test continues to compare deterministic position arrays against the synchronous audit build. Full CI is pending for this follow-up. No physical-device frame-time or heap result is claimed.

**Limits.** The four-write yield cap is still an operation-count limit, not a millisecond deadline. Final Group/BufferGeometry packaging remains a synchronous completion step. Dock's existing build steps and other startup-built sections are not re-budgeted by this change.


## 24 December 2026 · Open-world Phase 4 hardening · private resident trust and bounded history

**Objective.** Harden the resident interaction baseline already present on `main` without replaying or replacing its newer implementation.

**Implementation on `feat/resident-interactions-main-sync`.**
- Kept anonymous player identities and per-player resident relationship edges, but moved private interaction consequences entirely out of shared citizen memory, citizen revision, global world events and the public world revision.
- Required a validated player heartbeat position no older than 2.5 seconds before any resident interaction is processed. Proximity continues to be checked against the resident's current server position and frightened/fleeing residents decline interaction.
- Added an additive SQLite migration for daily interaction accounting and interaction-log expiration. Per-player resident interactions are capped at 100 per UTC day; interaction history expires after 90 days.
- Added cleanup for expired interaction logs, player relationship rows and expired anonymous identities during session issuance.
- Preserved UUID idempotency and the existing global/per-resident cooldowns. A replay returns the prior result without incrementing trust or interaction counts.
- The current HUD reports stale presence and daily-limit failures. Existing Use-control priority and campaign save shape remain unchanged.

**Tests.** Updated runtime fixtures to assert per-player isolation, unchanged shared citizen memory/revision/event sequence/world revision, idempotent replay, distance and fear rejection, cooldowns, expired identities and daily quotas. Updated the router test to assert that the HttpOnly player cookie is forwarded to the Durable Object session issuer. Full CI is pending.

**Limits.** The five interaction intents exist in the protocol/runtime, but only greeting is exposed by the current in-game Use path. Replies remain authored deterministic text; free-text model dialogue, per-player world simulation, account-backed identity, more playable districts and physical-device acceptance remain incomplete.

**Next.** Run the full Node/type/build/staging/campaign/browser/offline CI suite against this clean main-based branch, then expose the additional resident conversation topics through a compact mobile conversation UI.

## 24 December 2026 · Mobile resident conversation panel

**Objective.** Expose all five already-validated resident interaction topics through a compact, phone-friendly choice panel without adding free-text or moving authority into the client.

**Implementation on `feat/mobile-resident-conversation-panel`.**
- The existing Use action still gives campaign devices and story interactions priority. If no campaign target is nearby and a server-synchronized resident is within 2.8 world units, Use opens a resident conversation panel.
- The panel exposes Say hello, Ask about the harbor, Ask about work, Thank them, and Challenge their view. It sends only the enumerated topic, citizen ID, sequence and request UUID through the existing WebSocket protocol.
- The client correlates responses to the exact interaction UUID and citizen, ignores late results for a different selected resident, disables the choices while a response is pending, and shows a recoverable message after an eight-second timeout.
- Server error responses now echo the request UUID/citizen ID so proximity, fear, cooldown, quota and stale-presence failures can be correlated and shown in the panel.
- Successful replies display the authored resident line and the server-returned per-player trust/rapport. The UI does not pretend values are zero before the server has supplied them.
- Resident names, replies and error text are HTML-escaped before rendering. No free-text input is added, and private relationship values remain browser-identity scoped.
- Added a focused mobile layout style and component tests for all five options, escaped server text, disabled pending state, and unknown relationship metrics.
- Fixed a missing comma in the existing HUD resident-error map that would have blocked TypeScript compilation.

**Compatibility.** Existing campaign devices, story conversations, campaign save schema, offline assets, and the server-authoritative district runtime are unchanged.

**Validation.** Full Mobile release checks (Node tests, audit, TypeScript/build, staging, campaign endurance, Chromium/WebKit, offline and installed-copy upgrade) are requested on the draft PR. Results are pending; no production deployment is claimed.

**Limits.** Replies remain authored deterministic text, not free-text LLM dialogue. The panel does not yet fetch full past conversation history or a per-player social-memory summary. Account-backed identity, independent per-player world simulation, additional playable districts and physical-device acceptance remain future work.

## 24 December 2026 · Mobile resident conversation choice panel

**Objective.** Expose the five validated resident conversation topics in a phone-friendly UI while keeping the WebSocket and Durable Object as the only authority for replies and relationship changes.

**Implementation on `feat/mobile-resident-conversation-panel`.**
- The existing Use control preserves campaign device/story priority. If no story target is near and a server-synchronized resident is within 2.8 world units, it opens a resident conversation panel.
- Five fixed topic choices are exposed: Say hello, Ask about the harbor, Ask about work, Thank them, and Challenge their view. The request contains only the citizen ID, enumerated topic, sequence and UUID; no free-text reply or relationship value is accepted from the client.
- Server replies are correlated by citizen and interaction UUID. Late results for a different resident are ignored. Choices are disabled while a response is pending, and an unanswered request recovers to a retryable state after nine seconds.
- Durable Object results echo request identity on both success and failure, so proximity, fear, cooldown, quota and stale-presence errors can be correlated to the active panel.
- Successful replies show the authored resident line and per-player trust/rapport. Unknown trust values remain marked unknown until the server returns them.
- Resident names, replies and errors are escaped before HTML rendering. Added responsive layout styles and component tests for all topics, escaping, pending state and unknown metrics.
- Fixed the missing comma in the current HUD interaction-error map that would have prevented the TypeScript check from compiling.

**Compatibility.** Campaign device/story actions keep priority. No campaign save format, offline asset cache, citizen simulation rules or server-side authority contract is changed.

**Validation.** The focused panel tests run through the existing `npm test` glob. The draft PR will request the complete Mobile release pipeline: Node tests/audit, type-check/build, staging, campaign endurance, Chromium/WebKit, offline recovery and installed-v1 upgrade. CI and preview results are pending; no production deployment is claimed.

**Remaining limits.** Replies remain authored deterministic text rather than free-text LLM dialogue. The panel does not yet fetch past conversation history or a social-memory summary. Account-backed identity, independent per-player world simulation, additional playable districts and physical-device acceptance remain future work.