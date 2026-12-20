# Glass Harbor test tools

The [launcher](../tools/harbor.py) builds four small UE5 levels, runs a repeatable command sequence and checks the files from each process. Use these levels to test the tools before gameplay systems exist. They use stock geometry, a flying default pawn and stationary targets.

**Validation status · 19 December 2026** — The shared C++ command logic and Python checks ran on Linux. This machine lacks UE5 and a rendering device. The editor build, level saves, pawn and collision behavior in Unreal, viewport images and hardware timings still need a live run. See [observed output](#observed-output).

## First run on Windows

Use the [editor prerequisites](EDITOR.md) and start in the checkout root with the project closed. Set `UE_ROOT` to the folder **containing** `Engine`. Replace the example path with your installation. The UE version is open until the first validated build.

```powershell
$env:UE_ROOT = 'C:\Program Files\Epic Games\UE_5.6'
py -3 tools/harbor.py verify
```

This builds `GlassHarborEditor Win64 Development` once, generates or reuses the levels, then launches nine independent jobs. It runs a functional test in each level, captures each `Entry` view and profiles `PerfStreet Entry`. A failed job leaves a diagnostic in `verification.json`. The other jobs still run after an individual failure. Setup failures, such as a missing compiler, stop the run immediately.

On a Linux editor workstation, use `python3 tools/harbor.py verify --engine-root /path/to/UnrealEngine`. All engine actions accept `--engine-root`, `--dry-run` to print a launch plan without creating files, `--fresh` to generate new levels, and `--skip-build` to reuse current editor binaries. Run the [template viewport check](EDITOR.md) separately to diagnose editor startup or rendering.

## Phone and web checks without Unreal

These commands generate an offline control study, inspect a local staging tree or analyze recordings. No command here runs a game on a phone or uploads files. The Windows example above applies to the editor fixtures only. Use a pinned UE **5.9** installation for the eventual Wasm cook.

```sh
python3 -B tools/harbor.py phone-review
python3 -B tools/harbor.py phone-build --dry-run
python3 -B tools/harbor.py phone-build --prepare
python3 -B tools/harbor.py web-check Packaged/Web/Pages --r2 Packaged/Web/R2 --phone
python3 -B tools/harbor.py perf PerfTraverse --device-profile phone --tier low --dry-run
python3 -B tools/harbor.py perf PerfTraverse --device-profile phone --tier low --capture frames.csv --memory memory.csv
```

- `phone-review` needs the LFS copy of Lantern Row. It writes `phone.html`, `touch.json` and three empty CSV worksheets in a fresh ignored run folder. The optional `--wasm-check` compiles a small embedded diagnostic with Emscripten 6.0.10. See [how to test the study](MOBILE.md#control-study).
- `phone-build` with no mode inspects a supplied engine. `--dry-run` prints a plan, `--handoff` packages a committed source revision, and `--prepare` writes a disposable source project only. `--verify-sdk` and `--cook` require engine tools. Add `--bundle` to the cook for a private QA ZIP. Follow [the Quay guide](PHONE_BUILD.md).
- `web-stage` verifies a completed Quay cook and prepares the [Pages and R2 output](WEB_RELEASE.md) offline. The source handoff, development tools and control study cannot be used as release input.
- `web-check` needs a static directory. Use `--r2` for a distinct staged object tree with its local inventory. Add `--stock` for the Epic template checks or `--phone` for the complete Quay receipt, phone entry, BC and ASTC payloads and redirects. See [header rules and the inventory format](MOBILE.md#check-a-package).
- `perf --device-profile phone` needs actual captured intervals and draw calls, plus whole-tab and Wasm readings. The dry run only prints the contract. See [sample formats and pass criteria](MOBILE.md#read-a-capture). A missing measurement or a failed threshold gives a nonzero exit. Desktop is still the default.

## Maps and cameras

[![Plans for EmptyArena, CombatArena, PerfStreet and DialogueRoom](TestMaps.svg)](TestMaps.svg)

These are plan views generated directly from [layout data](../tools/harbor_tools/layouts.py). Each level has a clear firing lane from `Start` toward `Target`. Orange circles mark teleport points. Mint arrows mark the horizontal camera directions. `Overhead` is centered above the level.

| Level | Purpose | Teleport points | Cameras |
| --- | --- | --- | --- |
| `EmptyArena` | 30 × 22 m open floor for spawn and movement | Start, Target, Center | Entry, Overhead |
| `CombatArena` | 48 × 32 m, low and high cover, stairs and raised deck | Start, Target, Upper, Flank | Entry, Overhead, Upper |
| `PerfStreet` | 88 × 32 m boardwalk, ten stalls, 40 static figures and a high-tide slab | Start, Target, Market, Quay | Entry, Overhead, Quay |
| `DialogueRoom` | 16 × 12.6 m with a bar, stools, booth and terminal | Start, Target, Broker, Booth | Entry, Overhead, Counter |

```powershell
py -3 tools/harbor.py list
py -3 tools/harbor.py plans
py -3 tools/harbor.py maps
py -3 tools/harbor.py play EmptyArena
py -3 tools/harbor.py play CombatArena --cmd "gh teleport Upper"
py -3 tools/harbor.py play PerfStreet --cmd "gh teleport Quay"
py -3 tools/harbor.py play DialogueRoom --cmd "gh teleport Booth"
```

`list` prints names and `plans` writes an SVG. Both work without an engine. `maps` stops after level generation. The other engine commands generate the maps on demand. `play` opens a separate `-game` session. Use the default pawn's movement keys and mouse, open the Unreal console with the tilde key, and type a command below. Close that window to end the session.

The [editor script](../tools/harbor_tools/generate_maps.py) saves uncooked levels under `Content/GH_TestMaps/<id>/`. The directory is excluded from Git and cooking. The launcher checks the generator, layout data, engine location and build version, and the saved files' SHA-256 digests before reuse. A fresh generation gets a new directory. The source checkout contains the generation code. Binary levels appear after the first successful editor run.

## Debug commands

Use the identifiers shown here. In the console include `gh`. For `run`, `play`, `shot`, `perf` and `local <Map>`, pass one quoted `--cmd` per command. The script runs in order, one instruction per tick in Unreal.

```powershell
py -3 tools/harbor.py run CombatArena --cmd "gh give weapon Sparrow" --cmd "gh spawn Guard Target" --cmd "gh fire" --cmd "gh dump"
```

| Command | Effect in the test session |
| --- | --- |
| `gh teleport Upper` | Move to a named **point** on the current map and stop drift. |
| `gh give weapon Sparrow` | Grant, equip and refill a weapon. Test loads are Sparrow 12, Rattle 24, Bellows 6 and Arc-blade 0. |
| `gh give implant Halo` | Add Halo, Spring or Arc. Repeated grants leave one copy. |
| `gh spawn Guard Target` | Place a blocking proxy at a point. Types are Scrapper, Torchbearer, Guard, Suppressor and WardenDrone. Limit 64 per run. |
| `gh fire` | Spend one round and count a hit when a visibility trace toward the control rotation reaches a proxy within 100 m. Requires a live pawn with a loaded gun. |
| `gh damage 27` | Subtract a positive whole number from the player's 100 test health, clamped at zero. |
| `gh god` | Toggle damage immunity. Also accepts `on`, `off` or `toggle`. |
| `gh quest Lullaby Active` | Force the selected quest to any known state. |
| `gh advance Lullaby Complete` | Enforce NotStarted → Active → Complete or Failed. Terminal states reject further advances. |
| `gh save`, `gh load` | Write or restore the current run's player slot, including pose, health, immunity, weapons, ammo, shots, hits, implants and quests. Proxies remain in the world. |
| `gh dump` | Write `state.json` in the current run folder. Pose uses X, Y and Z in centimeters, then pitch and yaw in degrees. |

Quest IDs are `Lullaby`, `DryDockDebt`, `StaticChoir`, `LostLease` and `WardNineLullaby`. The test slot checks its schema, map and values before restoring. Commands affect the editor-only [test module](../Source/GlassHarborTests/GlassHarborTests.Build.cs). It is excluded from the game target. Production weapons, saves, implants, AI and quest logic belong to later milestones.

## Functional tests

```powershell
py -3 tools/harbor.py test
```

This starts four uncooked `-game -nullrhi` processes. Each uses the [same 17 commands and assertions](../tools/harbor_tools/contracts.py). The test reads the initial pawn position before teleporting, checks a Sparrow hit on a spawned Guard, applies damage with and without immunity, saves, changes position and quest state, reaches zero health and restores the slot. It compares the entire restored snapshot with the saved one, exercises a forced quest change and checks the final JSON.

A passing run requires all six checks on each map. In Unreal, the [game mode](../Source/GlassHarborTests/Private/GHFixtureGameMode.cpp) supplies the possessed pawn, marker lookup, mesh spawn and collision trace. It only runs in the dedicated test session. It leaves the normal editor and Play In Editor alone.

## Images and performance

```powershell
py -3 tools/harbor.py shot CombatArena Upper --cmd "gh spawn Guard Target"
py -3 tools/harbor.py shot DialogueRoom Counter
py -3 tools/harbor.py shot EmptyArena Overhead
py -3 tools/harbor.py perf PerfStreet Quay --warmup 120 --frames 300
```

The default camera is `Entry`. Both commands use a rendering device with a 1920 × 1080 offscreen viewport and VSync disabled. Warmup starts after the commands finish and the camera is selected. The default wait is 120 ticks, followed by one image or 300 sampled frames. Both counts accept 1–36,000. Allow shaders to finish and repeat a cold run before comparing timings.

- `shot` checks the active camera, completion record, PNG format, size, checksums and scanlines. It rejects solid-color images. Inspect the result for missing meshes, uncompiled materials and occlusion.
- `perf` buffers [timing and draw counters](../Source/GlassHarborTests/Private/GHFrameCapture.cpp) in memory until the window closes. `frames.csv` contains the wall interval between game ticks, primary GPU draw calls, game thread time, render thread time and GPU time. All times use milliseconds. GPU and render counters can arrive several frames late. Compare distributions across the same view and settings.
- [Summary calculations](../tools/harbor_tools/perf.py) report the arithmetic mean, sample count and nearest-rank p99 for each column. For 300 samples, p99 is the 297th value after sorting from smallest to largest. The report also counts intervals strictly above 50 ms. A missing or zero hardware counter marks the report incomplete and the command exits with an error. Malformed rows and partial frame windows fail validation.

To recheck an existing CSV, run `py -3 tools/harbor.py summarize "path/to/frames.csv"`. The [GDD](GDD.md) goal is p99 below 25 ms in the final performance scenes. A complete report means all requested readings were present. Static figures and a flat water proxy cannot establish the final game's performance.

## Where results go

Each invocation prints a setup directory under `Saved/HarborTests/<id>/`. Separate UE jobs get their own IDs under the same parent. The first directory contains `verification.json` linking the job IDs to their map, purpose and status. Generated outputs stay local.

| Evidence | Location and interpretation |
| --- | --- |
| Build and generation | `build.log` when compiling, `generate.log`, `maps.json` and `generated.json` when creating levels. Check the reported engine version and package directory. |
| Per UE job | `request.json`, `engine.log`, `commands.txt`, `events.jsonl` and `state.json`. Line N of the events file is the snapshot after command N. Use `gh dump` to refresh state after interactive input. |
| Completion | Automated jobs require `complete.txt` with the expected map, action and any selected camera. On a script failure inspect `failure.txt` if available and search `engine.log` for `LogHarborFixture`. |
| Tests and captures | `checks.json` for a passing functional test, `slot.txt` after save, `viewport.png` for an image or `frames.csv` and `summary.json` for performance. |

If startup fails, check the engine path and the first build error. If a marker is absent or a map is stale, retry with `--fresh`. If a counter is missing, inspect the rendering backend and GPU timing support in `engine.log`. A rendered run needs a working graphics driver. Noninteractive editor jobs have a 30-minute timeout each.

## Checks without Unreal

Use Python 3.10 or newer. The local C++ host needs a Visual Studio developer shell with `cl`, or a C++17 compiler named `g++` or `clang++`. The package tests also use Git and Node.js for a temporary source checkout and real WebAssembly validation. Use the SDK's Node or a current version on PATH. No Python package installation is required for the unit suite.

```powershell
py -3 -B -m unittest discover -s tools/tests -v
py -3 tools/harbor.py local
py -3 tools/harbor.py local CombatArena --cmd "gh give weapon Sparrow" --cmd "gh spawn Guard Target" --cmd "gh fire" --cmd "gh dump"
```

`local` builds the [shared command implementation](../Source/GlassHarborTests/Private/FixtureSession.cpp) with a [standalone host](../tools/tests/fixture_host.cpp). With no commands it runs the functional sequence and writes `local-tests.json` plus a folder for each selected map. With a map and commands it prints the resulting state. The host starts at the specified coordinates and approximates a clear +X firing lane. Saves use actual files. Unit tests use a recording double for Unreal Python calls and synthetic input for performance statistics. With no compiler, the unit suite skips the C++ cases and `local` reports an error.

### Observed output

Linux, GCC 14.2, standalone C++ host. These lines came from `python3 -B tools/harbor.py local`.

```text
Local C++ EmptyArena: player_spawn, weapon_fire, damage, save_load, quest_transitions, json_dump PASS
Local C++ CombatArena: player_spawn, weapon_fire, damage, save_load, quest_transitions, json_dump PASS
Local C++ PerfStreet: player_spawn, weapon_fire, damage, save_load, quest_transitions, json_dump PASS
Local C++ DialogueRoom: player_spawn, weapon_fire, damage, save_load, quest_transitions, json_dump PASS
```

The engine attempt stopped before compilation.

```text
$ python3 -B tools/harbor.py verify --engine-root /opt/UnrealEngine
Harbor test failed: Missing Unreal Engine tool: /opt/UnrealEngine/Engine/Build/BatchFiles/Linux/Build.sh
```
