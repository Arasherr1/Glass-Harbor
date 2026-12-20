# Glass Harbor · Mobile quality review

This release keeps *Lullaby for a Dead Server*, the two tide states, the three outcomes and existing save files. It targets landscape phones in English. The production game runs in TypeScript, Three.js, WebGL 2 and Web Audio, with a static PWA on the [free Worker](WEB_RELEASE.md). The historical engine and desktop plans are archived.

## What a player will notice

- Shorter landscape screens have a compact status strip. AP or Shock rounds sit beside Lull charges, enemy health remains visible after shields drop, and the turn arrow stays in the usable view. Sprint and crouch survive a trip into Gear.
- The sight prioritizes a direct hit. A patrol can move around a crate to investigate a sound. Garden Span blocks shots through the deck. Guards telegraph a shot with directional sound. Steel footfalls, shelter and street rain have different mixes.
- Both approaches to Static Choir have readable lettering. The clinic has a case cradle, vitals display and cold-chain labels. Kettle & Static has bowls, lanterns and a night menu. The port has marked cargo and a planted rooftop. Civilians walk between shifts and bend their knees. The tide loads at the saved level.
- A failed or stale save can be exported before leaving. Check **Menu → Saves** for recovery messages. Keep a file backup when changing browser, adding a home-screen shortcut or clearing storage. The installed game can fall back to its last complete copy during a network interruption.

## What the owner supplied

The available gameplay evidence was five 1280 × 591 stills from the Galaxy S24 FE. There was no addressable video file to decode or extract. The IDs follow attachment order. No timestamps, frame pacing, input latency, enemy trajectories, collision sequence or cause of damage can be derived from these images.

| Still | Visible evidence | Reproduction and response |
| --- | --- | --- |
| F1 | Chrome toolbar above **Make more room** with fullscreen offered | A short emulated 780 × 304 viewport hit the old gate. The compact layout accepts a safe 500 × 264 CSS px after insets and gutters. Verify actual browser chrome and cutouts on the S24 FE. |
| F2 | Continue and a browser fullscreen instruction over the lower menu | Browser-owned notification. The game can now enter more short landscape views without fullscreen. Wait for the OS notice to clear when switching to immersive mode. |
| F3 | High tide, three Heat, AP overlapping Lull, reversed lettering, bright continuous pink rail | In the prior layout an AP label overlapped by about 19 × 16 CSS px. Separated the labels, fixed sign winding and UVs, and divided the illuminated rail into shorter runs. |
| F4 | Warden label and no discernible filled health segment while detected | The ordinary enemy bar had no background image. A shield or health gradient now fills it. Hit timing and visibility through cover were checked independently in simulation. |
| F5 | Signal restored, a figure behind the clinic counter and a sparse work surface | Added medical equipment and signage around the existing case, with a clear interaction area. The still does not establish how or why a restart happened. |

## Defects found independently

Severity describes impact if the fault occurs. A simulated failure identifies the recovery path exercised. It is not evidence that a particular phone experienced the failure.

| Impact | Reproduction or cause | Change and regression coverage |
| --- | --- | --- |
| High · progress | Partial state with a newer timestamp displaced a complete run. Damaged current data could replace the previous good copy. | Rank complete records first. Keep unreadable originals separately before replacement. Test damaged primary, previous record, local mirror, checkpoint-only recovery and intact exports. |
| High · progress | A paused tab at 40 seconds could save over a 193-second run. A newer IndexedDB transaction can exist without a new local copy. | Check the local value and compare the primary inside its write transaction. Retain the stale run for export. Cover queued writes and two real tabs, with the second tab writing an IndexedDB fixture. Other slots stay independent. |
| High · startup | A database read with no completion callback held Continue indefinitely. | Bound startup recovery to eight seconds. Leave affected slots read-only and allow in-memory play and export. Late replies cannot replace the session. |
| High · progress | Legal Spring landings and successive jumps above deck height failed validation. A lift could carry stale vertical motion. | Check support against map geometry, reset movement on arrival and retain the optional v1 `supportY` for tall landings. Preserve legacy position checks. Exercise restore, retry and travel at multiple heights. |
| High · availability | A mixed offline install could leave the active cache inconsistent. A stalled online radio prevented fallback. | Install five integrity-checked assets together. Include worker logic and headers in the cache key. A stalled navigation yields to an installed copy after eight seconds. Test truncated resources, portal, 503, pending transfer, repaired install and origin shutdown. |
| High · input | A resize could recreate an active stick, capture loss could leave a held action and switching decks could clear toggles. | Reposition captured elements, track each pointer through cancellation, retain toggles and reset on interruption. Test simultaneous move, fire, layer changes and a resize. |
| Medium · controls | A pending gyro permission could arrive after cancellation. Invalid times could cause jumps. | Ignore stale grants and invalid samples. Test both landscape signs, interrupted permissions and reset. Real sensor drift remains unmeasured. |
| Medium · combat | A guard offset by 0.86 m at 6 m could capture a shot aimed directly at a target 17 m away. | A centered body takes precedence, with the nearest direct hit providing cover. Retain existing assistance for off-center shots and the distinct melee and hack cones. |
| Medium · AI | A bridge crest admitted rays through the deck. A guard walked into cover and allies could alert incapacitated units. | Check deck crests in both directions. Investigating guards use a bounded route after lost progress. Suppress alerts to stunned, blinded, allied or defeated units. |
| Medium · motion | Repeated civilian routes jumped across the street and feet moved as rigid pieces. | Follow connected paths, animate knees, head turns and hit responses. Check stride continuity, near-detail caps, tide changes and pooled geometry. |
| Medium · HUD | At 516 × 280, large controls and the largest captions put the prompt over the speaker. | Reserve separate space for the action and spoken text. Very narrow prompts may truncate the location after the action. Test both hands, insets, label combinations and the four subtitle sizes. |
| Medium · sound | Interrupted audio could retain active voices or fail to restart after closure. | Stop transient voices on interruption, rebuild a closed graph on a gesture and avoid stacking concurrent warnings. Check graph reuse, suspension, closure and restart. A real phone call still needs testing. |
| Medium · imports | Finite but impossible enemy transforms and timers passed v1 validation. | Reject them, offer the intact checkpoint with a warning and refuse a file if neither part survives. |
| Build maintenance | The previous icon build dependency had audit findings, including a high-severity advisory. | Updated the development-only sharp package to 0.35.6 and retained the locked runtime dependencies. Check both the complete dependency tree and production subset. |

## Performance evidence

All graphics figures below come from software-rendered or asset-level checks. The prior build is [e990d37](https://github.com/Arasherr1/Glass-Harbor/commit/e990d3754a39f96b1bd538d7204883854d24de8a). The comparison holds the viewport, camera, v1 game state and tier fixed. Weather, animation and enemy movement can vary between samples.

| Static measure | Earlier | Updated |
| --- | ---: | ---: |
| HTML bytes | 2,515,823 | 2,544,959 |
| Gzip bytes, level 6 on the same machine | 1,548,694 | 1,559,469 |
| Seven public file bodies, uncompressed bytes | 2,539,317 | 2,569,552 |
| Distinct district geometries | 107 | 88 |
| District geometry and instance arrays, bytes | 14,187,100 | 9,594,952 |
| Base RGBA paint canvases | 33.25 MiB | 25.25 MiB |
| District geometry triangles before instancing | 129,276 | 140,404 |

The extra models increase geometry triangles by 8.6%. Reusing vertices and half-precision lighting attributes reduces the measured buffers by 32.4%. The measurement includes the port, people, actors attached to the world, cast and machinery. It excludes the weapon view, water, sky, rain, texture mipmaps, buffers owned by the browser or driver, audio and other tab allocations. Transfer totals on a first visit must also count offline installation, validation and HTTP overhead.

The [draw probe](../Mobile/tests/measure_browser.py) captures 14 rendered frames per viewpoint after two starting draws. It uses WebKit at 844 × 390 CSS px and device scale 2. Counts include mirror, world and weapon passes. Only the controlled frames can be compared. The first number in each pair is the previous build.

| View | Tier | Peak draws | Mean triangles per frame | Mean bufferSubData bytes per frame |
| --- | --- | ---: | ---: | ---: |
| Lantern Row | Medium | 147 → 115 | 180,578 → 137,263 | 48,640 → 9,835 |
| Kettle & Static | Medium | 118 → 102 | 183,190 → 124,990 | 48,640 → 6,453 |
| Stilt Market | Medium | 119 → 107 | 188,815 → 130,497 | 48,640 → 9,020 |
| Market service walk at low tide | Low | 115 → 89 | 113,999 → 110,089 | 48,640 → 5,732 |
| Salt Saints | Medium | 100 → 98 | 135,042 → 96,258 | 48,640 → 3,520 |
| Garden Span | Low | 76 → 82 | 75,186 → 78,796 | 38,912 → 5,472 |
| Garden Span | Medium | 80 → 84 | 112,641 → 84,767 | 48,640 → 5,578 |
| Roof | Medium | 110 → 103 | 176,178 → 124,153 | 48,640 → 3,292 |
| Meridian Dock | Medium | 52 → 50 | 60,851 → 40,156 | 49,334 → 2,712 |

Garden Span has more articulated parts and more calls at both tiers. The Low sample also submitted more triangles on average. Profile that encounter first on the S24 FE, especially during a fast turn that forces a fresh mirror. A reduction in the average bytes updated per frame cannot establish a frame-rate improvement on a phone.

Other changes include static terrain indexing, route reuse while stationary, two instanced pickup groups, culling that accounts for both camera views, near-detail caps, a shared sign atlas and partial instance buffer updates. Reflections omit small fittings and reuse a recent image while nearly still. Full geometry returns before the main view, even after a failed mirror pass. The frame scheduler uses actual presentation callback intervals. Timing tests exercise 60, 90 and 120 Hz input sequences.

## Verification and release checklist

Reproduce the checks with the [build and browser commands](../Mobile/README.md#browser-checks). The [deployment guide](WEB_RELEASE.md) describes the seven-file check and rollback.

| Check | Evidence |
| --- | --- |
| Baseline | 36 mobile tests and 133 shared tooling tests passed. All seven public file bodies matched the prior commit. |
| Clean build | Node 24.22.3, npm 11.19.1 and Python 3.12.14. A clean install, TypeScript check and release rebuild reproduced the staged files byte for byte. Both npm audits reported zero known vulnerabilities at verification time. |
| Logic | 85 Node tests and 134 shared Python tests passed. Coverage includes all three endings, replay, 39 reachable sites, side jobs, device interactions, movement, warnings, file validation, opt-in timing and touch data. |
| Browser exercises | The short tests check the controls in the compiled app. A separate fixture stresses combinations of HUD labels. The WebKit Clean Exit test starts at the title. Last Stand and Hold the Line use an imported save made at the dock by the simulation and use the game controls for combat. |
| Delivery | Compare the candidate HTML, CSP, worker hash and icons. Require clean automated runs, successful required checks, matching production files and a live mobile entry check. Record the exact deployment separately from the candidate. |
| Hardware | Pending. No phone, cellular modem, real call, heat measurement, hardware graphics trace or three-player comfort trial was available in this environment. |

**Rollback reference.** Prior to this change, `main` was `e990d3754a39f96b1bd538d7204883854d24de8a`, and the known good Cloudflare version was `39b5f656-0fd4-4f7c-a45e-17fa961f9ae1` at 100% traffic. The prior root HTML SHA-256 was `402ba272773fb02901f8b6da0d20f8fb0ea4be66eebba8f78d46602518cbe7f5`. Confirm the deployment history before any rollback. The new client preserves v1 files and accepts an optional map-checked support height for high chained jumps. Older clients can reject those positions. Retain file backups.

## Next work

1. Run [the two-phone protocol](MOBILE.md#device-protocol) on a Galaxy S24 FE with Chrome, then iPhone 15 Pro or newer with Safari. Capture Low and Medium separately, verify offline updates and compare thermal behavior over the full route. Record the exact handset, OS and browser.
2. Inspect frame reports against 30 FPS, p99 ≤40 ms and zero traversal intervals above 50 ms. Correlate the longest intervals with rapid turns, new districts, rain, combat and reflections. Use external whole-tab measurements and retain missing readings as unknown.
3. Run the three-player touch trial. Check narrow prompts, gesture cancellation, gyro permission, the reach of Fire while moving, incoming calls and returning to the correct checkpoint. Verify every main and optional outcome on hardware.
4. Use those results to prioritize tuning. The roughly 76 × 158 m district and the practiced campaign remain smaller than the long-term design. The [proposed perks](PERKS.md) still require a separate decision. No platform, language, campaign or paid-service expansion is included.
