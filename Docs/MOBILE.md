# Glass Harbor on phones

**19 December 2026 • The owner approved the UE 5.9 web target, touch controls, both phone visual tiers and the phone timing goal.** See the [recorded decisions](PROGRESS.md). Windows remains the primary release. No game build has run on a phone. Memory, draw and transfer budgets are engineering limits to validate.

[Try the control study](#control-study) · [Build the Quay course](PHONE_BUILD.md) · [Check a package](#check-a-package) · [Record a device run](#device-protocol) · [Read a capture](#read-a-capture)

## State of the work

| Evidence | What it establishes |
| --- | --- |
| Python and standalone C++ tests | Layout geometry, offline package checks, performance arithmetic and existing editor tooling can be checked without Unreal. |
| Local Chromium and WebKit | The study, controls, IndexedDB, backup, gyro math and recovery tests passed. Emscripten 6.0.10 compiled the shared C++ code to Wasm. A deterministic test driver exercised the actual JS/C++ bridge and CSV export with synthetic world, GPU and timing inputs. |
| Ready for engine testing | The [isolated course](PHONE_BUILD.md) has an editor level recipe, UE character, game mode, input and save bindings, HUD, a local Shipping cook command and frame recorder. Only the source preparation and non-UE paths have run here. |
| Offline delivery test | The [local staging tool](WEB_RELEASE.md) separates Pages from R2. Chromium and WebKit tested an isolated page, a compressed Emscripten driver and raw 206 responses on two temporary loopback origins. Wrangler 4.176.0 served the synthetic phone page locally. |
| Unverified | The exact installed revision, Turnkey, engine compilation, level generation, Shipping cook, WebGPU rendering, game content, phone comfort and performance, and Cloudflare responses. No package or deployment exists. |

The game will run locally in a browser as UE 5.9 WebAssembly with WebGPU. Pages serves a static loader. R2 Standard serves bulk files and range requests. There is one player, no account and no backend. All rendering, memory, battery use and heat belong to the player's device. Desktop browsers run the same web release with keyboard, mouse and controller routing. Keep touch off on desktop unless explicitly selected. A static control study must never be presented as the game.

## What changes on the phone

The baseline comes from [GDD sections 2, 4, 5, 6, 7 and 9](GDD.md), the [brief](BRIEF.md) and the [six art targets](ART_TARGETS.md). A phone budget is a test hypothesis, never a performance result.

| Promise on Windows | Browser or phone constraint | Phone handling |
| --- | --- | --- |
| Two input families, remapping, dead zones, invert, adjustable aim assist and four hold or toggle actions | Thumbs cover the view. Two fingers cannot hold a stick and aim while tapping a third control. | Add a third input family for phones. Drag on Fire or Aim to steer. Offer latched aim and sprint. Preserve desktop bindings and controller prompts. |
| HUD, compass, minimap, in-world scan, 80–150% UI, four subtitle sizes and up to four dialogue options | A landscape phone can have only 360 CSS px of height before the notch and browser bars. | Reserve the center, use paged selectors, respect physical insets and reflow text independently of rendering scale. |
| Lumen, Nanite, virtual shadows, temporal upscaling, volumetric weather, heavy reflections | The web renderers have different features. Upscalers, HDR, refresh control and haptics depend on the browser and hardware. | Test mobile deferred on desktop web and mobile forward on phones. Do not offer ineffective toggles. Preserve the authored Windows targets. |
| GTX 1660 Ti or RTX 2060 minimum, RTX 3060 recommended, 16 GB RAM and SSD at both tiers | A WebGPU adapter can expose different texture and memory capabilities. A phone shares memory between the CPU, browser and graphics. | Inspect the adapter and measure the whole tab on each supported device. Never convert the Windows hardware tiers directly into phone requirements. |
| 1080p at 30–45 FPS on Low, 60 FPS on recommended Medium to High, p99 under 25 ms, no traversal hitch above 50 ms | A 30 FPS cap alone has a 33.33 ms frame interval. A warm phone may throttle. | Use the approved phone timing goal below. Record mean, tail, 1% lows, hitches and thermal drift. Preserve the PC thresholds. |
| Under 5 GB packaged, under 20 seconds to load, 40 people at Perf Street, six combatants at Perf Combat and three traversal layers | A cold browser download, Wasm heap and whole-tab working set are three different limits. | Stream cells, keep one persistent world, cap initial transfer, test both tides and keep all six threats. Record cold and warm time independently. No promise of 20 seconds on a phone. |
| Autosave, quicksave, three manual slots and a pre-choice checkpoint | Mobile OS eviction can terminate a tab without a final event. Browser data can disappear. | Persist snapshots while active, pause on interruptions, request storage persistence and offer local file backups. |

### Owner review

The owner approved all three choices separately on 19 December 2026. None changes encounter logic, the ending gates, the number of quests or the approved PC shots. The two physical test devices are the Galaxy S24 FE and an iPhone 15 Pro or newer.

| Decision | Existing PC target | Approved for phones |
| --- | --- | --- |
| Touch | Keyboard/mouse and gamepad | Landscape touch with 112 px stick, 64 px trigger, at least 48 px targets and separate gear, hack and Lull layers |
| Visual tier | 1920 × 1080, 40 people in Perf Street | Low up to 960 × 540 with 12 full crowd models, Medium up to 1280 × 720 with 20. Preserve all 40 gameplay identities. |
| Frame rate | Recommended 60 FPS, p99 below 25 ms | 30 FPS, mean at most 33⅓ ms, p99 at most 40 ms, zero traversal hitches over 50 ms |

## Epic evidence

Checked the [5.9 release notes][notes], [Wasm packaging guide][package], [5.9 release issue list][issues] and [Preview 1 issue list][preview] on **19 December 2026**. The owner has no build installed. All exact-build statuses remain open. None of the eight preview IDs in Prompt 12W had a public record with a resolution on Epic's individual issue pages. Absence from the release list does not establish a fix.

| Question | Current public evidence | Action before accepting a build |
| --- | --- | --- |
| Experimental web renderer | [Release notes][notes] specify Wasm, WebGPU, keyboard/mouse, controller, touch, desktop mobile deferred and phone mobile forward. Nanite, virtual shadow maps and hardware ray tracing are unsupported. | Confirm the selected renderer on each device. Test cooked conventional LODs, baked light and cheap reflections. |
| Browser floor | [Release notes][notes] give **Chromium 133 and iOS 27**. The browser also needs a working WebGPU adapter. | Use current stable Chrome on the S24 FE. Check the actual version and adapter. Treat iOS 26 as outside the supported matrix. |
| BC/DXT and ASTC | [Preview][preview] identifies Android and pre-15 Pro iPhones as BC risks. The [current guide][package] says most phones lack BC and confirms dual cooking. The model alone cannot prove support. | Retain BC, cook ASTC separately and package both. Inspect adapter features and the network trace. Do not download both variants on one cold start. Show a compatibility card if neither works. |
| [UE-411514][514], [UE-412029][029], [UE-412148][148] | Preview reports high memory and startup stalls or crashes with forced threading, especially iOS 26. The current guide describes single-threaded iPhone execution and the separate audio-thread issue. | Keep the engine's single-thread mode, preserve default page arguments and avoid forced workers. Test Shipping cold starts and audio on resumption. |
| [UE-411671][671] | Preview reports crashes above 2 GB. The current notes describe wasm64 lowered with `MEMORY64=2` and a 4 GB heap cap. Neither number is an available tab allowance. | Use Shipping, measure linear memory and tab memory separately, enforce the smaller proposed limits and reduce resident content first. |
| [UE-411884][884] | Preview reports broken image and touch transforms when rotating during load. | Require landscape before boot. Cancel an interrupted start and require a deliberate page reload. Pause and refit after a live rotation. |
| [UE-411710][710] | The preview failure is a second Lyra match after returning to its front end. Its applicability to Glass Harbor is unverified. | Stream in one world, measure repeated transitions and use a page restart for a heavyweight session reset. |
| [UE-411672][672] | Preview says calling Bink Media Player functions on Wasm can crash. | Exclude Bink assets and all Blueprint or C++ calls from the web path. Use static or in-engine sequences. Review references in the cooked build. |
| [UE-412037][037] | Preview warns that changing Wasm SIMD, SSE emulation or allocation options in Launcher targets can make object code incompatible. | Leave `Target.cs` unchanged. Verify defaults against the installed engine. |
| Additional risks | [Preview][preview] lists UE-412003 save loss on reload and UE-411439 black glossy surfaces near reflection captures. [5.9 release issues][issues] list UE-419831, invisible UI on iOS 26.0.1, and mention a fix in 5.9.1. | Verify the exact patch before claiming a fix. Test a cold reload, a killed tab, wet metal and every HUD control. Do not lower the iOS 27 floor. |

### Pin the engine before cooking

The [launch announcement][announcement] says source and C++ are required. The [packaging guide][package] also describes Launcher builds on Windows. This is already a C++ project. Pin a Windows engine with working Wasm support, verify its SDK and reconcile that discrepancy against the installed files. No engine association was guessed.

1. Record install type, engine version, patch, branch, changelist and compatible changelist from `Engine/Build/Build.version`. For a source checkout also record the revision. Capture the settings for Wasm and the actual compiler version. Keep local paths out of shared logs.
2. Read `Engine/Platforms/Wasm/Docs`, exact-version release notes, known issues and hotfix notes. Update every row above with the outcome for that revision and a source or reproduction.
3. On Windows use Visual Studio with the C++ workload, Git, Python 3 and the exact Emscripten SDK listed for that revision. The current guide requires **6.0.10** and an activated `EMSDK` or `WASM_EMSDK_ROOT` override. From the engine directory run `Engine\Build\BatchFiles\RunUAT.bat Turnkey -command=VerifySdk -platform=Wasm`. Expect `Status=Valid` and the matching SDK before cooking.
4. In Project Settings set the actual game default map, Click startup, both rendering tiers, phone compatibility handling and single-threaded defaults. Keep all stock compatibility checks. A Shipping URL map argument cannot substitute for the default map. The [course launcher](PHONE_BUILD.md) sets an isolated default map. The main project has no authored gameplay map yet. Its uncooked editor fixtures are separate.
5. Use the guide's `BuildCookRun -platform=Wasm -clientconfig=Shipping` workflow. Stage a base BC cook and a separate `-cookflavor=ASTC` cook. Package the base with `-WasmAddTextureSet=<ASTC stage>\Wasm_ASTC`. Verify the actual paths against the installed guide. Keep `Wasm-Debug`, symbols and deployment helpers out of the static trees.
6. Verify `?compat=1`, `?debug=1`, the default map and the `UE_RUN READY` or `UE_RUN ERROR` console signal locally. The loader's `?sw=0` disables its cache for a diagnostic run. Use a fresh browser profile for cold tests that should populate a warm cache.

After setting `UE_ROOT` to the folder containing `Engine`, run this read-only check in Windows PowerShell. Record the output locally along with the install type. A version string alone cannot establish SDK readiness or a resolved issue.

```powershell
Get-Content -Raw -LiteralPath (Join-Path $env:UE_ROOT 'Engine\Build\Build.version') |
    ConvertFrom-Json |
    Select-Object MajorVersion, MinorVersion, PatchVersion, Changelist, CompatibleChangelist, BranchName
Test-Path -LiteralPath (Join-Path $env:UE_ROOT 'Engine\Platforms\Wasm\Docs')
```

## Control study

From the checkout root run the following command with Python 3.10 or later and the approved PNGs present through Git LFS.

```sh
python3 -B tools/harbor.py phone-review
```

The printed `Saved/HarborTests/<id>/` folder contains a self-contained `phone.html`, `touch.json` and three CSV templates. Open the HTML in a browser, turn sideways and use Menu. It shows a **still** of Lantern Row with illustrative numbers and four sample dialogue choices. Move the stick, swipe, tap Halo and select a hack. The label at the top confirms the action. No gun fires, no enemy moves and no UE content loads. The study stores layout preferences locally and can export or import them.

1. In **Layout & text**, try mirroring, 80–150% UI scale, the three alternate marker palettes, high contrast, four subtitle sizes and right-to-left menus. The layout test uses English labels. The selected hand, button size and subtitle size are independent.
2. In **Device checks**, tap **Check WebGPU**, **Play a tone** and optionally **Enable gyro look**. Resume the image to check tilt feedback. Permission is per visit. Swipe remains available. Gyro listening alone does not prove the phone delivered samples.
3. To include **Test Wasm logic**, build the study with `python3 -B tools/harbor.py phone-review --wasm-check` while Emscripten 6.0.10 is active. This tiny embedded [diagnostic](../tools/tests/phone_check.cpp) checks the shared fire, scale, hack, restore, resume and tide logic. It cannot establish compatibility with UE, shaders, the 3D map or the loader.
4. Tap **Download device check** after the checks. `GlassHarbor-device.json` records the viewport, usable area, four insets, DPR, reported texture features or failure, isolation, selected layout and diagnostic results. Unrun checks stay null. The report contains no user-agent string, save data or sensor samples. Enter model, OS, browser version, sound heard and physical observations separately in `device-log.csv`.

For the Galaxy S24 FE, use normal Chrome. If a local file viewer blocks scripts or secure APIs, use the USB procedure below. This is local testing with no external publication.

1. On the computer, open a terminal in that generated folder only. Run `python3 -m http.server 8812 --bind 127.0.0.1` or `py -3 -m http.server 8812 --bind 127.0.0.1`. Do not serve the repository.
2. Connect the phone by USB. In Android Developer options enable USB debugging, authorize your own computer, then open [Chrome remote devices][chrome-debug] on the computer. Under **Port forwarding**, forward phone port `8812` to `localhost:8812`.
3. Open `http://localhost:8812/phone.html` in Chrome on the phone. Only loopback uses this local exception. A real phone build needs trusted HTTPS. Stop the local server, remove forwarding and turn off debugging after testing.

### Approved touch layout

The [layout source](../tools/harbor_tools/touch.py) produces the same data used by [the browser controls](../Web/Phone/controls.mjs). One input event carries an action, a phase and optional axes. The gameplay adapter must resolve contextual actions, cooldowns, skill checks, weapon state and resource costs. No action may grant a locked ability.

| Action | Touch mapping |
| --- | --- |
| Walk, move, look | Drag the movement stick. A small displacement walks. Swipe the open area to look. Normalize deltas by view height. Configure dead zone, sensitivity and vertical inversion. |
| Sprint, crouch and slide | Buttons above the stick. Sprint and crouch can each be held or toggled. Crouch during sprint requests a slide. The study starts with sprint, crouch and aim toggled by taps to leave both thumbs free for movement and steering. |
| Jump, mantle and Spring | Tap Jump. At an eligible ledge request mantle. Tap in air for double jump only with Spring unlocked. |
| Fire and aim | Press or hold Fire according to the weapon. Drag on Fire or Aim to steer while the other thumb moves. Aim supports hold and toggle. Tune assistance from 0–100%, initially 50% for the study. Combat tuning remains open. |
| Reload and ammo | Tap Reload. Open Gear then Ammo to select Standard, Shock or Armor-piercing. Never change ammo due to a missed drag. |
| Weapon selection | Gear opens direct choices for Sparrow, Rattle, Bellows and Arc-blade. Blade is also on the main layer. Hold Fire with the upgraded blade for a charged strike. |
| Use, stealth and traversal | Use requests contextual interaction, a takedown from behind, a lift, talking or pickup. Provide hold or toggle with clear cancellation. Preserve non-lethal choice if unlocked. |
| Halo and quickhacks | Tap Halo for the scan layer. Aim at a valid target and tap Surge for Overload (20), Blind (15) or Ping for Echo Ping (10). The study shows an example camera at 18 m and labels the three Bandwidth costs. Preserve 25 m range, sight, 1 s upload, interruption and Heat rules. Explain unavailable hacks with a shape and text. Support the tap assist. Back exits scan. |
| Halo upgrades and Lull | Zoom and Heat (thermal) respect lease tiers. Lull opens Route (Murmur), Calm (Lullaby) and Wake. Show charges and Sync locks. |
| Navigation and menu | Menu pauses. Provide Resume, journal, map with minimap and compass settings, saves and options. Put quicksave, load, three manual slots, export and import under Saves. Menu and dialogue are one-thumb lists with up to four answers and a fixed Back button. |
| Comfort | Preserve all rebindings. Offer hold or toggle for sprint, crouch, aim and interaction. Optional gyro is off until explicitly enabled. Reset deltas on resume. A denial leaves swipe look functional. Physical sensor direction and haptics still need hardware checks. |

**Fit.** Use CSS pixels. Subtract all four `env(safe-area-inset-*)` values plus 8 px on each edge. Require at least 500 × 286 usable and landscape. Otherwise show a rotation or expand prompt. Recompute on resize and after rotation. The active stick and look region can remain captured through a layer switch. Release held actions on cancellation, pausing or loss of focus. Never map a translated text direction to a change in handedness.

**Short-screen check.** Select large buttons and 150% UI scale. Check both hands with the browser toolbar visible. The health strip must clear Sprint and Crouch. At 780 × 304 with a 10 px bottom inset, the usable height is 278 px and the page should ask for more room. Increase the viewport height to 312 px with the same inset. The controls must return at exactly 286 usable pixels. Rotate to portrait and back and check again. These dimensions are simulated cases. Record the actual phone values separately.

| Preset | Movement stick | Fire | Other targets | Minimum separation |
| --- | --- | --- | --- | --- |
| Compact | 100 | 60 | 48 | 8 |
| Regular | 112 | 64 | 48 | 8 |
| Large | 128 | 72 | 56 | 8 |

Control centers stay within 180 px of their assigned lower corner along both axes except the central look surface and top menu. Opacity ranges from 50–100%. High contrast overrides translucency. Test 640 × 360, 844 × 390, 915 × 412 and 932 × 430 with the five synthetic inset sets, three sizes, five layers, two hands and both text directions. This yields 1,200 combinations. Check the real `visualViewport` on the phone too. The layout study supports RTL direction testing with English copy. Persian strings, shaping, wrapping and number order still need localization QA.

### HUD and accessible flow

- Keep a centered reticle. Health, Bandwidth and Lull charges move from the bottom left to above the stick. Weapon, loaded count and reserve move above the action thumb. Mirror these anchors with the selected hand. Use one live ammo source for both displays.
- Keep the compass and wave, arrow and Heat marks at the top. Scan adds brackets, target name and range, outside the silhouette. Reserve the lower middle for subtitles. Hide secondary hints before obscuring the aim point. Only draw Murmur chevrons while routing. No hover or external keyboard requirement.
- Floor compact icon labels at 12 px, HUD values at 14 px and menu or dialogue body at 16 px. Keep four subtitle sizes at 16, 19, 22 and 26 px with speaker name and configurable background opacity. Wrap to short lines, page dialogue and allow scrolling. Keep tap targets at least 48 px even at 80% UI. At 150% reflow the menu and collapse secondary labels instead of shrinking text.
- Preserve high contrast, alternate colors for all three color-vision modes, icon and shape cues for damage, alert direction and noise, the 70–110 FOV option, motion toggles, vibration scale where available, five mix controls, mono, Story, infinite Bandwidth and adjustable detection. These are integration requirements. The study exercises only the controls and preferences visible in its menu.
- A/B test the reference's PC HUD limits (25% left, 15% right and top 10%) against the new thumb zones. Preserve the PC layouts independently. Capture at 80%, 100% and 150%, both hands, all subtitle sizes, daylight and indoor brightness.

## Phone rendering budgets

These limits are for phone trials. [The budget data](../tools/harbor_tools/phone_perf.py) drives offline analysis. Nothing here changes Windows scalability.

| Cost | Phone Low | Phone Medium | How to check |
| --- | --- | --- | --- |
| Target cadence | 30 FPS | 30 FPS | Mean frame time ≤33⅓ ms, p99 ≤40 ms, count frames strictly above 50 ms. Allow none in traversal. |
| Internal resolution | 50–75% of the reference, up to 960 × 540 | 75–100%, up to 1280 × 720 | Fit a 1280 × 720 pixel envelope to the actual aspect, then apply the scale without stretching. Keep UI at display resolution. |
| Draw calls per frame, peak | 200 | 300 | Instrument the actual renderer. Count all passes. Preserve CPU time for input, AI and streaming. |
| Peak whole tab | 1,024 MiB | 1,408 MiB | Include browser overhead and resident graphics where observable. Report unattributed process or GPU memory separately. |
| Peak Wasm linear memory | 640 MiB | 896 MiB | Record the heap's byte length separately. This leaves 384 or 512 MiB of the proposed tab ceiling for other costs. |
| Resident textures | 128 MiB | 192 MiB | Includes both tide variants resident during transition. Budget inside the tab envelope. Avoid counting shared GPU resources twice. |
| Perf Street at high tide | 12 full people plus 28 simplified | 20 full people plus 20 simplified | Preserve 40 identities, gameplay occlusion, noise and interactions. Include nearby vendors and quest actors at full detail. |
| Lighting | Baked environment, emissive fixtures, no shadowed movable light | Same base with at most one local shadowed key if measured affordable | No dependency on Lumen, Nanite, VSM or ray tracing. Use tested probes or planar approximations, blob contact shadows and authored glints. |
| LOD and weather | Full geometry to 8 m, simplified to 22 m, then grouped silhouettes. One rain sheet. | Full to 14 m, simplified to 36 m, then grouped silhouettes. Two rain layers. | Promote actors in the aim cone and every interactive hazard before degrading scenery. Keep clock, signage and silhouettes legible. |
| Cold initial body bytes | ≤64 MiB | ≤64 MiB | Include the loader, Wasm, startup shaders, initial cell and one texture variant. Count encoded network bytes. |
| Sustained growth | ≤64 MiB | ≤64 MiB | Reject growth over the limit for either memory series on a matched loop. Check several runs for monotonic growth even under that limit. |

**Why these numbers.** At 16:9 the Low and Medium ceilings cover 25% and 44.4% of the pixels in 1080p. This targets bandwidth and fill cost. The smaller crowd, draw and texture limits reduce submission overhead and peak residency. They leave headroom below the reported memory cliff. Safety on each device remains unmeasured. Peak tab usage can fail before an advertised Wasm cap. Do not add tab, heap and texture readings together.

**Selection and thermal response.** Auto starts Low when hints are unavailable. The provisional selector tries Medium only with both ≥8 GiB device-memory hint and ≥8 reported logical processors. Both are coarse hints. First test the adapter, supported textures, viewport and Epic compatibility card. Expose Auto, Low and Medium plus a one-tap performance fallback to Low. Never infer model support from RAM. Keep manual choice across sessions, with an explicit recovery override after an out-of-memory error.

**Dynamic scale.** The course starts at the ceiling. Evaluate consecutive two-second windows after warm-up. Drop 5 percentage points after two windows above 33⅓ ms. Restore 5 points after ten on-time windows with mean estimated work below 30 ms. For this hint alone, subtract positive engine-reported [idle time](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FApp) shorter than the interval. Missing or unreliable idle data disables scale-up. The recording retains every full interval. Confirm that WebGPU honors `r.ScreenPercentage` and the requested cap. Measure actual internal pixels and GPU work independently. Never change FOV or HUD scale. If three late windows persist at the floor in Auto, select Low. If Low still fails, report measurements and tradeoffs for owner review.

**First load.** Show staged progress for capability checks, data transfer, deserialization and shader or PSO warm-up. Prepare only the selected compression set, both tide surfaces, combat effects, first-use weapons and Halo paths. Use the installed build's supported PSO precache or render a bounded hidden warm-up set before control. Do not promise a PC PSO cache works on WebGPU. Defer the rest by cell. Inspect the first two playable minutes separately for hitches.

**Course implementation.** The Quay uses eight hidden ticks for each water position, then waits for three consecutive quiet ticks from [`FShaderPipelineCache::NumPrecompilesRemaining`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/RenderCore/FShaderPipelineCache/NumPrecompilesRemaining). The clock and controls stay off during the test. The counter only covers the current pipeline cache work. A zero value cannot establish asset coverage, successful compilation or hitch-free play. The full game's effects and materials have yet to be cooked.

**Tides.** Keep the authored six-minute low and six-minute high phases. Stream deltas, prefetched before the switch, with shared geometry and pooled objects. Update waterline, tide HUD, route gates, NPC state, shock hazard and navigation together. Preserve scripted locks, sluice cooldown and a valid escape. Instrument both directions and check the peak with old and new resources present.

### Differences to check against the art targets

| Approved shot | Phone difference to verify | Must survive |
| --- | --- | --- |
| 01 Lantern Row | Cheaper wet highlights, fewer rain layers, distant people simplified | Open quay, bridge gap, tide gauge, left stairs and the pink bar sign to the right |
| 02 Kettle & Static | Baked kitchen light, simpler steam and stools | Oyelaran and Varga sightlines, Halo terminal, passable aisle |
| 03 Stilt Market | Fewer full crowd models, tileable wet surface and pooled wakes | High-tide lane, blocked flooded shortcut, upper route, sparking hazard and mint clinic symbol |
| 04 Skybridge | Grouped distant buildings and a simplified fog gradient | Garden gate, clock, lower harbor landmarks and visible pursuit drone |
| 05 Salt Saints | Baked shafts, simplified gallery props and fewer light sources | Double height, Teo, case, Warden states, curtains, cable hazard and upper exit |
| 06 travel and scan | Status moves above thumbs, fewer simultaneous prompts | Centered aim, readable ammo, stable icons, unobscured subtitles and a clear target outline |

Use the same camera anchors, aspect-aware crops, luminance, swatches and contrast method from [ART_TARGETS.md](ART_TARGETS.md). Record a PC baseline beside each device result, annotate deltas and obtain approval for any further exception. The original PNGs, measurements and PC acceptance criteria remain unchanged.

## Static hosting and transfer

Checked **19 December 2026**. The [local packaging guide](WEB_RELEASE.md) now covers the Quay test course. Prompt 11W remains unavailable. Reconcile the following project allowances with 11W before distribution. No Cloudflare account, DNS, billing, bucket or production origin was changed.

| Service | Published limits or behavior | Consequence |
| --- | --- | --- |
| [Pages Free][pages] | Up to 20,000 files per site, 25 MiB (26,214,400 bytes) per file | Keep the page, boot scripts, small assets and loader here. The scanner conservatively includes control files in the file count. |
| [Pages headers][headers] | 100 URL rules maximum, 2,000 characters per line including indentation. Multiple matches join values. | Use explicit paths or a single splat per pattern. One effective MIME rule per Wasm object. Avoid conflicting cache rules. |
| [Pages serving][serving] | A range request returns 200. Pages may apply gzip or Brotli. | Never place UE content needing raw 206 reads on Pages, even if a chunk fits. |
| [R2 Standard Free][pricing] | 10 GB-month storage, 1 million Class A and 10 million Class B operations per month. Egress is free. The free allotment applies only to Standard. | Include other versions, projects, writes and retries. These allowances do not automatically stop spending. No deployment until forecast and actual headroom fit. |
| [R2 limits][r2limits] | Object maximum 5 TiB less 5 GiB. Single request upload maximum 5 GiB less 5 MiB. | Keep starter objects far smaller. Prefer bounded independently addressable data, with the correct UE manifest and byte offsets. |
| [R2 delivery][r2public] | `r2.dev` is for testing, rate limited and unsuitable for production. | A production custom domain already under the owner's control and a zero-cost configuration must be confirmed in 11W. Never assume a new domain is free. |

### Transfer and request envelope

- Provisional **64 MiB** cold start per variant. Allocate 3 MiB to the shell, 28 MiB to whole-file compressed Wasm and 33 MiB to startup content and shaders. These are allocations. Actual file sizes remain unknown. Epic's example of a 26 MB compressed template module makes a Pages-only strategy risky. Check bytes explicitly. 64 MiB takes at least 21.5 s at 25 Mbit/s before overhead or compilation. Offer a clear download estimate and a tap to proceed on cellular.
- Stage the BC and ASTC sets separately. Count shared data plus the selected variant. Use the larger total. Keep the other set out of prefetch, including the service worker. Transfer optional environments only when approaching them.
- Reserve 2 GB-month storage and 2 million Class B operations for other use and variation. Plan within 8 billion staged bytes across active versions and 8 million reads. Keep total monthly writes plus other Class A requests below an internal 800,000 ceiling. Recheck the [pricing definitions][pricing] including peak daily storage, rounding, GET and HEAD.
- Count up to **8 Class B reads to start and 32 total per cold session** as a provisional design limit. The latter includes startup, GETs, HEADs, ranges, retries and transitions. If each reaches R2, 8,000,000 ÷ 32 = 250,000 sessions per month assuming no additional use of that reserved pool. Use the smaller of this allowance, 11W's eventual budget and available account headroom. Model worst-case origin reads from a trace. Cache hits, reloads and many small IoStore ranges can change that estimate substantially. This is no traffic guarantee.
- Do not attempt to meet limits by cutting a Wasm binary or an IoStore file into arbitrary pieces. The selected loader must support the exact object map. Treat JS bootstrap paths, hash manifests, service-worker interception and R2 origin support as an integration gate.

### Stock 5.9 loader requirements

The [current packaging guide, section 6][package] requires **cross-origin isolation even on its stock page**. This differs from the prompt's assumption that a single-threaded page never needs those headers. Keep threading off. Validate `crossOriginIsolated` and the actual loader on the installed revision before relaxing anything.

- Serve HTTPS. Apply `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` to the root, `index.html`, `sw.js` and both forms of any phone entry. Apply `Cross-Origin-Resource-Policy: same-origin` on same-origin files. Verify the cleaned Pages URL as well as the entry file.
- For cross-origin [R2 CORS][cors], use the exact Pages origin, GET and HEAD, allow Range and any required conditional request headers, expose Content-Range, Content-Length, Accept-Ranges and ETag. Check the real CORS response and any preflight. Fetch in CORS mode without credentials. Do not use opaque cross-origin requests. A Pages header file cannot set R2 metadata.
- [Wasm streaming][mime] needs `application/wasm`. Use `text/javascript` for JS, `application/json` for JSON and `application/octet-stream` for raw `.pak`, `.ucas` and `.utoc` objects. Prefer staged Brotli or gzip on **whole** module downloads when the loader supports them. Serve the original MIME and matching `Content-Encoding: br` or `gzip`. Check decoding exactly once. Keep manifests and fallbacks consistent.
- [R2 supports Range on GetObject][s3]. Request a small known span at the beginning and in the middle. Verify status **206**, exact Content-Range, length and bytes against the raw file. Repeat cold and warm. Prevent on-the-fly compression, transformed bodies or a compressed 206. Check [range behavior][range] on the configured domain. Pages' static 200 fallback is unsuitable for these reads.
- Follow Epic's `Cache-Control: no-cache` for the stock loader, service worker and engine-resolved files. Its download cache tracks file hashes. Revalidate mutable entry points. For **independent** immutable assets with content hashes in their filenames, plan `Cache-Control: public, max-age=31536000, immutable` on a distinct path. Never join that with a broad no-cache rule. Confirm path remapping, atomically changed manifests and rollback behavior with 11W. Do not manually rename referenced engine files or pin an outdated worker.

## Check a package

Run [the offline scanner](../tools/harbor_tools/web_package.py) against **separate local staging directories** from the repository root. No credentials or network are required. Replace the example paths with the actual output locations.

```sh
python3 -B tools/harbor.py web-check Packaged/Web/Pages
python3 -B tools/harbor.py web-check Packaged/Web/Pages --r2 Packaged/Web/R2 --stock
python3 -B tools/harbor.py web-check Packaged/Web/Pages --r2 Packaged/Web/R2 --phone
```

The first checks a static directory in isolation. The second adds bulk objects and stock loader checks. The third checks the complete output of [web-stage](WEB_RELEASE.md), including the companion, redirects and hashes. Exit 0 means only that the inspected local constraints passed. A nonzero exit or missing input blocks sign-off. No endpoint is contacted. Use a real trace for actual HTTP responses, isolation, CORS, cache behavior, engine imports, device texture selection and request counts.

- Every regular file counts toward the conservative Pages count. All payload bytes count toward first load except `_headers` and `_redirects`. Every Wasm file, including staged `.wasm.br` or `.wasm.gz`, needs an applicable `application/wasm` rule. Encoded variants need their matching encoding. Include explicit rules even if a provider infers a MIME type. Use site-relative URL rules. The scanner rejects absolute-host patterns because the local directory has no hostname. Never stage private config, symbols or symlinks.
- `--stock` checks entry, isolation and revalidation headers and the presence of a startup module on each texture path. The Pages example below reserves `/immutable/` for independent, content-hashed assets. The narrower rule first detaches the broader cache directive. The checker verifies the declared cache policy. Verify actual hash names and loader references separately. Add a dedicated encoding rule for compressed copies only if requested by the generated loader.
- `--phone` includes `--stock` and requires the checked cook receipt, both original and phone entries, current touch assets and a matching manifest. The launcher matches distinct BC and ASTC data to the staged `.ucas` or `.pak` by hash. The checker validates compressed Wasm against the original and verifies the logical object routes. A shared file or a table of contents alone cannot satisfy this staging policy. Confirm the real texture formats in the cook logs. Both modes check the module MIME for `.mjs` and the isolation rules for `/phone` and `/phone.html` when the latter is present.

```text
/*
  Cross-Origin-Resource-Policy: same-origin
  Cache-Control: no-cache
/
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
/index.html
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
/phone
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
/phone.html
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
/sw.js
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
/*.wasm
  Content-Type: application/wasm
/*.js
  Content-Type: text/javascript
/*.mjs
  Content-Type: text/javascript
/*.json
  Content-Type: application/json
/immutable/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
```

Keep `r2-plan.json` at the root of the R2 **local staging tree only**. Do not upload this inventory. Each key must match one local object, including its relative path. Only one compression form should be declared for each actually fetched whole object. Use `common`, `bc` or `astc`. A startup object is counted at its full staged byte size even if the browser might read a smaller range. Streamed objects have zero `start_reads`. Include all expected range requests and HEADs in `session_reads`. Verify the plan against a real network trace. The example below illustrates `--stock` accounting only. For `--phone`, use the generated plan including source paths, hashes and redirects.

```json
{
  "Game.wasm.br": {
    "variant": "common", "type": "application/wasm", "encoding": "br",
    "start_reads": 1, "session_reads": 1
  },
  "Game_ASTC.ucas": {
    "variant": "astc", "type": "application/octet-stream", "range": true,
    "start_reads": 4, "session_reads": 8
  },
  "Game_BC.ucas": {
    "variant": "bc", "type": "application/octet-stream", "range": true,
    "start_reads": 4, "session_reads": 8
  }
}
```

**Observed on 19 December.** The real output path was absent. The actual release has **no pass**. Temporary synthetic directories passed at exactly 20,000 files and failed at 20,001. A 26,214,401-byte file was rejected. A synthetic split package with 8 startup and 32 session reads per path had 63,963,207 initial ASTC bytes and 66,060,359 BC bytes. Both fitted. Increasing the BC route to 68,157,511 bytes failed the 67,108,864-byte limit. These are fixture sizes only.

## Storage, interruptions and recovery

The [phone companion](../Web/Phone/README.md) includes an adapter for the isolated Quay course. The paused **Save files** panel provides manual and quick writes, persistence, export from live memory or a stored slot, import to a manual slot and **Load on resume**. The course stores 21 bounded fields in a separate schema. The full game needs its own serializer. The control study backs up preferences only.

1. On a deliberate tap unlock audio. Before fetching heavy content require landscape, a usable safe area, HTTPS, WebGPU, a compatible non-fallback adapter, suitable texture features and the loader's required isolation. Use Epic's compatibility test for the remaining version and device requirements. A missing adapter, unsupported GPU or texture, missing isolation, OOM or device loss gets a readable DOM card outside the render canvas.
2. Keep a visible progress or recovery message. If loading is interrupted by rotation or a hidden tab, invalidate that boot and ask for an explicit reload in landscape. During play cancel captured inputs, stop audio, pause the simulation and snapshot on blur, hide, freeze, pagehide and interruption. Recompute safe areas and canvas coordinates, require a Resume tap and retry audio on that gesture. Report a denied audio resume without hiding the game.
3. Maintain a recent snapshot in memory. Commit active-play autosaves every 15 seconds and at quest transitions. Await the dedicated checkpoint before the irreversible choice. A browser can kill the page without any event. Restore the last committed record, offer recovery from another slot and avoid automatic reload loops. A hard kill or GPU process death can prevent an error card. On next open check for an interrupted startup and offer a Low retry.
4. Use origin-scoped IndexedDB and atomic writes for `auto`, `quick`, `manual-1`, `manual-2`, `manual-3` and `last-choice`. Ask for `navigator.storage.persist()` after a player action. Refusal, quota pressure and private mode must leave play possible, with an explicit backup warning. An unreadable autosave is protected from replacement. The study and the game have separate stores and file types.
5. Export a selected slot to a local, versioned JSON file. For import, reject oversize files, wrong format, malformed bytes, checksum failure and engine schema or state mismatch before confirmation. On confirmation retain the previous value in the same transaction. Check the backup by restoring into a spare slot before clearing browser data. The proposed 8 MiB decoded limit is per slot.
6. [WebKit storage policy][webkit] and [ITP][itp] describe eviction under pressure and a seven-day inactivity rule measured in **days of Safari use** without site interaction when tracking prevention applies. Home Screen apps have separate usage accounting. [Chrome on Android][persist] has no guaranteed retention period for best-effort data. Inactive origins can be evicted under storage pressure. [Browser policies][eviction] vary by version and mode. Users can clear data even after persistence is granted. Changing hostname, protocol, profile or browser can make saves inaccessible. Offer export before upgrades, testing and origin changes.

## Device protocol

**Real results come from the owner.** There are two physical phones in scope. Use the control study now, the [Quay rehearsal](PHONE_BUILD.md) after the first UE cook and the procedure below on the eventual **Shipping game**. Keep separate records for each. If either phone cannot start, record the reason and stop its game tests. Do not force GPU flags to make a device pass.

### Minimum matrix

| Priority | Device | Configuration and purpose |
| --- | --- | --- |
| 1 • owner has this | Samsung Galaxy S24 FE | Record actual Android, One UI, Chrome version, WebGPU adapter and ASTC/BC features. Use stable Chrome ≥133. Try Auto, Low and Medium. Do not infer eligibility from the model. |
| 2 • obtain or borrow | iPhone 15 Pro or newer | iOS 27 or later, current Safari. Check the selected texture set, both landscape directions, interruptions, cold and warm memory. |

**Compatibility checks.** Exercise absent WebGPU, unavailable or fallback adapters, missing texture sets and memory failures in automated browser tests. These checks need no additional handsets. Keep the player-facing error screens. The results cover the tested paths only. Desktop regression remains separate on Windows with current Chrome and Edge, checking BC selection, mobile deferred rendering, mouse, keyboard and controller navigation.

**Equipment.** Use a USB data cable, a development computer, the pinned Windows UE and SDK toolchain, Python 3.10+, the correct Shipping files and a trusted local HTTPS test origin or approved 11W test URL. For Android use [Chrome remote debugging][chrome-debug] and the Performance, Network, Application and Memory panels. For iPhone use a Mac with Safari's Develop menu and [Web Inspector][safari-debug] enabled on the iPhone. Use a thermometer at the same rear-case point on each run if available. A surface reading is not silicon temperature. Keep a stopwatch, fresh test browser profiles, Wi-Fi and a cellular connection with sufficient data. Use a consenting caller and three independent testers.

### Exact sequence per supported device and preset

1. **Identify the run.** Generate `device-log.csv`, `frames.csv` and `memory.csv` with `phone-review`. Make one copy per build and preset. Record engine build, cook identifier, OS, browser, GPU and features, orientation, viewport, device pixel ratio, insets, render scale and refresh rate. Photograph or record no personal data. Note brightness, case, room temperature, battery level, charging and power-saving state. Start cooled, unplugged, at fixed brightness, with unrelated tabs closed. Log separately if USB charging or inspection changes results.
2. **Check startup.** Open `?compat=1` first. Record adapter, renderer, texture support and any rejection reason. On missing GPU or WebGPU require an accessible card with recovery, working Back or Reload, no blank canvas and no large transfers. Confirm one texture set loads on supported phones. Open the real map with `?debug=1`. Record console startup and trace identifiers. Inspect a known byte range at both origins, verifying raw 206 bytes on R2, isolation, MIME, CORS and any whole-module encoding.
3. **Cold Wi-Fi.** Export any existing save and verify its backup. Use a fresh test profile or clear just this test origin, including HTTP cache, service worker and Cache Storage. Leave normal caching enabled for the measured visit. Start the timer at navigation. Tap Start immediately in landscape. Mark tap, first rendered frame, end of shader warm-up and first accepted movement. Record navigation-to-control, tap-to-control, bytes transferred per origin, requests including HEAD and range, failures and network speed.
4. **Second load.** Reload normally without clearing data or disabling cache. Repeat timings and byte counts. Inspect disk, memory, worker cache and 304 responses, verify the same version, and verify the local save. Repeat steps 3–4 with Wi-Fi off on mobile data. Do not measure a local USB-forwarded URL as cellular. If an external HTTPS route is unavailable, record cellular as untested. Never share HARs containing private headers or cookies.
5. **Memory.** On Android open `chrome://inspect/#devices` on the computer, choose Inspect for the phone tab and record Performance and Memory. On iOS select the page in Safari Develop, enable Timelines and Memory, and record the available page footprint. Log baseline, loading, shader warm-up, each district, tide switch, chase, dock and session end. Obtain synchronized browser or OS whole-tab readings and Wasm linear memory bytes from instrumentation. Convert bytes to MiB using 1,048,576. Sample at least every 30 seconds and at peaks. Capture extra peak readings even between intervals. A JS heap graph or a process shared with other tabs is **insufficient** for a whole-tab pass. Mark unavailable readings missing, record source and confidence, and preserve the trace.
6. **Ten-minute traverse.** Preload the same test save for each run. Start an uninterrupted frame trace when controls unlock, excluding warm-up. Spend minutes 0–2 on Lantern Row and Perf Street at high tide, 2–4 in the lower tier and clinic, 4–6 in the six-enemy encounter with scan, hacks and VFX, 6–8 crossing the skybridge and returning to market at the tide change, and 8–10 in the low route and back to the start. Use a reproducible QA route once available. Record the exact deviations or a scripted tide lock. Repeat with a low-tide start to exercise the inverse change. Check shortcut safety and capture the art comparisons. Export per-frame intervals and draw calls from the actual instrumentation. Record average FPS, 1% lows, p99 and every traversal frame over 50 ms.
7. **Thermal and long session.** Continue a matched loop to 15 minutes, then 30 minutes and one full 60–90 minute session. At 0, 5, 10, 15 and 30 minutes record battery, temperature or OS thermal warnings and actual scale. Compare FPS for minute 1 and minute 15 on the same route. Note throttling, dimming, input latency or crashes. Compare matched quiet memory windows after warm-up, after five transitions and at session end. Stop if the device issues a heat warning.
8. **Orientation.** On a fresh visit try portrait before starting. It must ask for landscape. Rotate during boot and again during shader warm-up. Require controlled cancellation or recovery with a reload, never displaced controls. After startup rotate both directions, pause, restore landscape and tap Resume. Verify stick center, reticle and touch-to-target alignment, including toolbar changes.
9. **Interruption.** While moving and holding Fire switch apps for 30 seconds, return and resume. Repeat while locking the phone for two minutes. Require paused AI and tide, silence, no stuck shots and no timer catch-up. Take an incoming call, end it and tap Resume. Verify audio plays once and the controls still respond. Repeat once with sound disabled.
10. **Saves.** Make a checkpoint, quicksave and three distinct manual saves. Kill the tab or close the browser without a graceful exit. Reopen the same origin and profile. Verify the last committed position, inventory, quest, tide and pre-choice checkpoint. Record lost seconds. Export, import into a spare slot, decline one overwrite and try a damaged copy. Confirm rejected imports leave a good slot intact. Repeat with persistence denied.
11. **Five loads.** Repeat the same transition five times within one session, counting each load and recording the peak and settled reading each time. Track frame hitches, corruption and termination. Exercise the real streamed transition path. Separately test five page restarts from a checkpoint for heavyweight reload recovery. Never count a fresh process as proof of stable same-tab memory.
12. **Three people.** Each tester tries both landscape directions, default and mirrored layouts, small and large targets, HUD at 80–150%, four subtitle sizes and a four-choice dialogue. Ask them to walk and turn, shoot while steering, reload, change guns, use blade, scan, use each hack, collect and save. Record misses, unreachable controls, accidental system gestures, notch or toolbar conflicts, fatigue and comfort from 1 to 5 using anonymous A/B/C identifiers. Test color-vision cues, muted play and long strings. Any missing required action, clipped critical text, invisible UI or crash blocks acceptance.

## Read a capture

The [phone profile](../tools/harbor_tools/phone_perf.py) analyzes supplied recordings. The [course recorder](../Web/Phone/recording.mjs) exports two CSV files. Its browser tests use synthetic input. A real UE trace and device measurements remain outstanding. Preserve the unmodified source trace beside each normalized CSV.

```sh
python3 -B tools/harbor.py perf PerfTraverse --device-profile phone --tier low --dry-run
python3 -B tools/harbor.py perf PerfTraverse --device-profile phone --tier low --capture frames.csv --memory memory.csv
python3 -B tools/harbor.py summarize combined.csv --device-profile phone --tier medium
```

- Use `PerfStreet`, `PerfCombat` or `PerfTraverse` for actual scenes. Label the practice level `PhoneQuay`. It sets `validation_course: true`. The phone profile defaults to Low. An explicit `--frames N` checks the row count. Desktop commands retain their existing behavior.
- Use `frame_ms,draw_calls` in chronological order and a separate `elapsed_s,tab_mib,wasm_mib` with timestamps from the same recording. Start near zero. Keep gaps including the start and end at most 60 seconds. Alternatively supply one `frame_ms,draw_calls,tab_mib,wasm_mib` row per frame. Do not combine both memory sources. Record JS heap, textures and thermal readings separately on the worksheet.
- The legacy five-column desktop format can supply interval and draw fields, but cannot substitute for tab or linear-memory readings. Missing, blank or zero hardware samples never produce a pass. Do not invent draw calls from FPS, infer tab usage from Wasm or interpolate missing readings.
- Average FPS is 1,000 divided by the mean frame interval in milliseconds. 1% low is 1,000 divided by the mean duration of the slowest ceiling of N/100 frames. P99 uses nearest rank. Report both draw and memory peaks. For recordings of at least ten minutes, compare memory medians during seconds 120–180 with the closing minute. Compare the same route phase manually as well.
- `windows.first_10_minutes` reports the traverse separately when a capture continues into the thermal test. Compare `minute_1` and `minute_15` alongside battery, case temperature and resolution. Frames belong to a window by completion time. Incomplete windows are null. A slowdown alone cannot establish thermal throttling.
- A nonzero exit flags malformed, incomplete or over-budget input. A short trace can meet the numeric limits for its own window. Require `ten_minute_window`, a separate thermal check at 15 minutes and longer soak evidence before acceptance. The report omits time spent loading only if the supplied recording does.

### Reproduce the local checks

```sh
python3 -B -m unittest discover -s tools/tests -v
python3 -B tools/harbor.py local
```

Optional browser checks require Python Playwright and its Chromium and WebKit binaries. They use in-memory responses or temporary loopback origins and require no game, GPU, credentials or deployment.

```sh
python3 -B tools/tests/browser_phone.py --browser chromium
python3 -B tools/tests/browser_phone.py --browser webkit
```

With Emscripten 6.0.10 active, add `--wasm-check` to each browser command to exercise the embedded diagnostic. The following checks compile a temporary test driver with `MEMORY64=2` and supply synthetic world data. The delivery test uses two local origins for the phone page and the simulated object store. Neither adds the driver to a real game stage.

```sh
python3 -B tools/tests/browser_course.py --browser both
python3 -B tools/tests/browser_delivery.py --browser both
```

Use `--executable <path>` with a compatible local Chromium if needed. Browser engine emulation cannot certify mobile hardware, an actual iOS WebKit version, downloads from a deployed origin or UE runtime support.

[notes]: https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-5-9-release-notes
[package]: https://dev.epicgames.com/documentation/en-us/unreal-engine/packaging-your-project-for-webassembly
[issues]: https://forums.unrealengine.com/t/unreal-engine-5-9-released/2880274/4
[preview]: https://forums.unrealengine.com/t/preview-2-unreal-engine-5-9-preview/2852840/3
[announcement]: https://www.unrealengine.com/en-US/news/unreal-engine-5-9-is-now-available
[514]: https://issues.unrealengine.com/issue/UE-411514
[029]: https://issues.unrealengine.com/issue/UE-412029
[148]: https://issues.unrealengine.com/issue/UE-412148
[671]: https://issues.unrealengine.com/issue/UE-411671
[884]: https://issues.unrealengine.com/issue/UE-411884
[710]: https://issues.unrealengine.com/issue/UE-411710
[672]: https://issues.unrealengine.com/issue/UE-411672
[037]: https://issues.unrealengine.com/issue/UE-412037
[pages]: https://developers.cloudflare.com/pages/platform/limits/
[headers]: https://developers.cloudflare.com/pages/configuration/headers/
[serving]: https://developers.cloudflare.com/pages/configuration/serving-pages/
[pricing]: https://developers.cloudflare.com/r2/pricing/
[r2limits]: https://developers.cloudflare.com/r2/platform/limits/
[r2public]: https://developers.cloudflare.com/r2/buckets/public-buckets/
[cors]: https://developers.cloudflare.com/r2/buckets/cors/
[s3]: https://developers.cloudflare.com/r2/api/s3/api/
[range]: https://developers.cloudflare.com/cache/reference/range-requests/
[mime]: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
[webkit]: https://webkit.org/blog/14403/updates-to-storage-policy/
[itp]: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
[persist]: https://web.dev/articles/persistent-storage
[eviction]: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
[chrome-debug]: https://developer.chrome.com/docs/devtools/remote-debugging/
[safari-debug]: https://webkit.org/web-inspector/enabling-web-inspector/
