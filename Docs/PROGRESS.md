# Progress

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
