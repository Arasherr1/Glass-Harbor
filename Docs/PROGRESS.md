# Progress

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

## 19 December 2026 · Prompt 12W phone preparation

### Done

- Read the owner's web decision above. Added [GDD section 12](GDD.md#12-web-and-phone) and the [phone plan](MOBILE.md) with the current Epic evidence, free hosting limits, art differences, acceptance proposals and a device protocol for the owner's Galaxy S24 FE. The Windows targets and seven approved PNGs are unchanged.
- Added an offline [control study](MOBILE.md#control-study) on the Lantern Row still. It exports the layout data and blank device, frame and memory worksheets. The [browser companion](../Web/Phone/README.md) handles touch events, recovery cards, pausing and local saves through a project-owned adapter contract. It has no connection to an installed Unreal runtime yet.
- Added [offline package and recording checks](TOOLS.md#phone-and-web-checks-without-unreal). The phone profile reports frame times, draw calls, whole-tab and Wasm peaks, growth, a ten-minute traverse and separate first and fifteenth minutes. Missing counters prevent a pass.

### Local evidence

- **78 tests passed** on Linux, including all 40 earlier tests, 7 touch tests, 3 study tests, 11 phone performance tests and 17 package tests. The standalone C++ host passed six checks on each of four layouts.
- Chromium and WebKit each matched 1,200 layout combinations. Tested rotation, late safe-area changes, the save dialog, IndexedDB, backup import and export, and simulated interruptions and GPU failures. Chromium also exercised simultaneous movement, steering and firing. These are desktop test engines, synthetic touch and a simulated game adapter.
- The [package check](MOBILE.md#check-a-package) accepted a synthetic 20,000-file tree and rejected 20,001 files, a file one byte above 25 MiB and an over-budget cold start. The real check exited 1 because `Packaged/Web/Pages` is absent. No release has passed. No deployment took place.

### Decisions and next checks

1. Await separate owner approval for [touch, reduced phone visuals and a 30 FPS phone target](MOBILE.md#owner-review). All three remain proposals. Preserve the PC criteria.
2. The owner has no exact UE 5.9 build installed. [Record the build and SDK](MOBILE.md#pin-the-engine-before-cooking), recheck every issue for that revision and verify the stock loader. The current guide requires isolation even with single-thread defaults. Verify the actual headers and raw R2 ranges. Prompt 11W and `WEB_RELEASE.md` are missing, so the 64 MiB startup and 8/32 R2 read limits are provisional.
3. Connect gameplay input, serialization, UI, telemetry and a real map. Cook Shipping for BC and ASTC and inspect the two local staging trees. This host has no Unreal, GPU or phone. WebGPU game rendering, frame rate, memory, heat, cache, saves under real interruptions and touch comfort remain unverified. The owner will [test on hardware](MOBILE.md#device-protocol).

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
