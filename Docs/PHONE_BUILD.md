# Archived Unreal phone course

The current [mobile-only game](../Mobile/README.md) builds with Node.js and Python. Its Cloudflare release does not use the old editor test course described below.

Use this procedure to try the **isolated Quay validation level** once a Windows UE 5.9 workstation is available. The files here are source. No Unreal build, render, physical device result or hosted game has been verified. The [control study](MOBILE.md#control-study) runs without an editor.

**Source handoff.** Run `python3 -B tools/harbor.py phone-build --handoff` from a clean Git revision with the reference PNGs present. The source ZIP includes a start guide, all project inputs, SHA-256 checksums and blank worksheets. The standalone phone checklist next to the ZIP has its artwork embedded. Extract the source to a short path on Windows. Start at step 1. The Shipping QA ZIP is a separate output that requires a completed cook.

## What the course tests

The [launcher](../tools/harbor_tools/phone_build.py) makes a fresh project under `Saved/HarborTests/<run>/Project`. It copies the runtime and editor modules, enables the course game mode only in that copy and sets `/Game/Phone/Quay` as its default map. The stock checkout, Windows defaults, `Target.cs` files, editor test maps and approved art remain unchanged.

The [level recipe](../tools/harbor_tools/phone_course.py) uses engine primitives on the Perf Street footprint. A character with a first-person camera can traverse an 88 m quay with a training camera, conversation trigger, tide plane and return gate. Forty bodies remain present. The phone mode requests 12 or 20 nearby head meshes to exercise detail selection. A single unshadowed key lights the course. This workload cannot stand in for animated pedestrians, the final lighting, six combatants or any of the approved shots.

The [shared C++ code](../Source/GlassHarbor/Phone/GHPhoneRun.h) covers interaction state, ammo, target checks, one-second hack uploads, Lull charge accounting, the tide clock, input cancellation, save limits and resolution decisions. The [Unreal binding](../tools/harbor_tools/phone_ue/GHPhoneMode.cpp) supplies the world samples, requests the frame cap and screen percentage, drives the character, updates the detail meshes and moves the tide plane. The camera is a training target. Hack results, ammunition choices and Lull events give practice feedback. They do not implement quest AI, damage effects or unlock progression. The real district, authored encounters, weapon models and story saves are separate work.

## 1. Check the workstation

1. Use Windows, a local UE 5.9 install with the Wasm platform and editor, Visual Studio with the Unreal C++ workload and matching SDK, Git LFS, Python 3.10+ and current Chrome or Edge. Use a short local checkout path to leave room for UAT output. Follow [Epic's Wasm guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/packaging-your-project-for-webassembly) for the installed revision.
2. The current guide specifies Emscripten **6.0.10**. Use the exact SDK if this also matches the installed platform. The activated `EMSDK` environment or a matching `WASM_EMSDK_ROOT` must be visible to both the shell and the editor. The latter takes precedence. Restart tools after changing it. Keep the SDK's Node.js installed for WebAssembly validation. A standalone `em++` version check alone cannot verify the UE toolchain.
3. Set `UE_ROOT` to the directory containing `Engine`. In PowerShell, from the project checkout, run the appropriate commands below. Replace example paths. Keep local engine, editor and browser logs private.

```powershell
$env:UE_ROOT = 'C:\Epic Games\UE_5.9'
$env:WASM_EMSDK_ROOT = 'C:\emsdk'
$EngineArgs = @('--install-type', 'launcher')
py -3 -B tools/harbor.py phone-build @EngineArgs
py -3 -B tools/harbor.py phone-build @EngineArgs --dry-run
py -3 -B tools/harbor.py phone-build @EngineArgs --verify-sdk
```

For a source install set `UE_ROOT` to that checkout. Replace the `$EngineArgs` line with these two lines before running the same checks.

```powershell
$Revision = git -C $env:UE_ROOT rev-parse HEAD
$EngineArgs = @('--install-type', 'source', '--source-revision', $Revision)
```

Inspection reads `Engine/Build/Build.version`, lists missing tools and reports references to the eleven tracked issues in local Wasm Markdown and text files. The SDK-only mode needs Turnkey and the platform. A full cook also needs the build script, editor executable and Epic's `check_stage.py`. The dry run only prints the command plan. A zero dry-run exit says nothing about availability.

Read `engine.json` and `turnkey.log` in the fresh output directory. Require a valid Wasm status and `Current_Sdk=6.0.10`. Compare the patch, compatible changelist, branch and exact revision with the [issue table](MOBILE.md#epic-evidence), installed documentation and hotfix notes. A line number in `issue_mentions` is a review aid. Verify each issue by a vendor resolution or a reproduction before marking it fixed. If the installed guide changes flags or SDK versions, align this launcher and its tests with that build first.

## 2. Prepare and cook

```powershell
py -3 -B tools/harbor.py phone-build --prepare
```

This command needs no Unreal installation. It prints a new project path and writes `maps.json` and `phone-contract.json` next to the project directory. No level exists until the editor generates it.

1. On the equipped workstation open the printed **copy** with the selected engine, build its editor module if prompted, then check Project Settings → Platforms → Wasm. Use **Click** startup, both renderer tiers, phone warning or allow with compatibility checks, and the default single-thread mode. Leave the default page arguments and SIMD and allocator settings unchanged. Do not use Bink. Keep the default map pointing to Quay even though the level has not been generated yet.
2. Save the project settings and close the editor. Set `$QAConfig` below to that copy's `Config` folder. This option copies only `DefaultEngine.ini` and `DefaultGame.ini` into a **new** scratch project. Examine the saved diff first. If this engine stores required settings in another file, check its platform guide before relying on them. When the defaults are already correct, omit `--course-config $QAConfig`.
3. Run the cook from the original repository. The command has no upload or deployment step.

```powershell
$QAConfig = 'C:\GH\Saved\HarborTests\<prepared-run>\Project\Config'
py -3 -B tools/harbor.py phone-build @EngineArgs --cook --bundle --course-config $QAConfig
```

The launcher runs Turnkey, builds `GlassHarborEditor`, invokes the isolated editor map generator, verifies a nonempty `Quay.umap` and stages ASTC with `-cookflavor=ASTC`. It then runs the base BC Shipping build with `-WasmAddTextureSet=<run>\ASTC\Wasm_ASTC`. Check UAT paths and texture metadata against the installed engine. Empty stages and missing Wasm fail the checks. Successful process exits alone cannot prove the variant actually selected by a browser.

Epic's `check_stage.py` runs on the original `Shipping/Wasm` directory. The launcher validates the engine module, checks direct links, compares the shipped content to the two UAT stages by hash, keeps `index.html` and installs `phone.html` plus its dependencies. The launcher writes `quay-stage.json` outside the web root. Preserve that receipt and both staging directories for [local Pages and R2 preparation](WEB_RELEASE.md).

With `--bundle`, a successful cook also creates `GlassHarbor-Quay-QA-<id>.zip`. Verify its adjacent checksum, extract it, and serve **only** the enclosed `Wasm` folder. The separate `Docs/QUAY_PHONE.html` checklist works offline on the phone. The QA archive keeps all guides and worksheets outside the web root. The [raw Pages report](MOBILE.md#check-a-package) may fail on the unsplit build because ranged data belongs on R2. Keep `Wasm-Debug`, symbols, logs, certificates and editor files outside every web root.

## 3. Test the local stage

Use Epic's server on the workstation after a successful cook. Replace the path with the latest **cook** output. Stop it with Ctrl+C when finished.

```powershell
$Stage = 'C:\GH\Saved\HarborTests\<cook-run>\Shipping\Wasm'
$Python = Join-Path $env:UE_ROOT 'Engine\Binaries\ThirdParty\Python3\Win64\python.exe'
$Server = Join-Path $env:UE_ROOT 'Engine\Platforms\Wasm\Build\Tools\web\serve.py'
& $Python $Server --root $Stage --port 8800
```

- On the workstation check `http://127.0.0.1:8800/index.html?compat=1` first. Then use `index.html?debug=1` and verify the actual `UE_RUN READY` or `UE_RUN ERROR` output. The desktop course uses the stock page, WASD or left stick, mouse or right stick, Space to jump, Shift to sprint, C to crouch, E to use, R to reload, mouse buttons to shoot and aim, and Q plus 1–3 to choose a hack. Use 1–4 to equip or answer. These are QA bindings only. The touch HUD, phone cap and phone save panel belong to the separate phone route.
- On the two test phones use the same local stage through an owner-trusted HTTPS origin. Stop the desktop server. Use Epic's TLS options with the workstation's trusted LAN address and a certificate valid for the hostname the phone opens. Keep the key outside the repository and every web root. On a private test network the command is `& $Python $Server --root $Stage --port 8800 --bind $LanAddress --tls-cert $CertFile --tls-key $KeyFile`. Set these last three variables to your LAN address and certificate paths first. Stop the server when testing ends. A phone's `127.0.0.1` refers to the phone itself.
- Check the stock `/index.html?compat=1` route on each phone. Open `/phone.html` in landscape on the same origin. Tap **Start** and, if displayed, confirm the original Epic warning and Click screen inside the frame. Inspect errors before changing any flags. The page checks a non-fallback WebGPU adapter, isolation and supported texture candidates. Epic's actual compatibility screen and network trace determine the selected renderer and texture set.
- The phone bridge expects a same-origin, main-thread UE runtime in the stock page frame. Confirm the frame can load, the worker is in scope, the game can read the parent and there is no full-screen or pointer-lock takeover. Verify the first state message reaches the parent. If the installed template uses a different execution model, resolve that integration before counting a phone pass. Keep the client-side architecture.

## 4. Run the Quay checks

Use the [Galaxy S24 FE checklist](QUAY_PHONE.html) to follow the first lap. Its tick boxes do not produce device measurements.

| Step | Expected result |
| --- | --- |
| Enter at high tide | Controls stay locked through the high and low water warm-up and return to the saved tide. One set of controls appears. The center mark stays aligned with the camera. |
| At the start, tap Use | Four choices appear. The pre-choice slot preserves the earlier state. Tap any answer and check that input returns. |
| Look straight along the quay | The camera is about 17 m ahead. Tap Fire once. Sparrow should read 11 / 96, then 12 / 95 after Reload. Check Gear, ammo choice, all three guns and Blade. |
| Tap Halo facing the camera | Check range, Heat and Zoom. Try Surge, Blind and Ping while maintaining line of sight for a second. Turn away during an upload and check interruption. Try the Lull actions and verify the charge readout. |
| Walk around the camera pole | Pass either side. Reach the two posts under the lintel at the far end. Tap Use within 2.4 m of the gate center. The lap increments and the pawn returns to the start. Repeat five times. These are same-world returns. The real five streamed transitions still need separate tests. |
| Play over 12 minutes | At six minutes the course plane lowers and the arrow changes. At twelve minutes it rises. Wait while paused and check that the timer did not jump. Route, encounter and pathfinding changes require the authored district. |
| Pause and open Save files | Save to a manual slot, choose Prepare export, then Download backup. Resume, make a change and pause. Choose the slot, Load on resume, confirm, Back and Resume. Import a backup to a spare slot. Reopen on the same origin and verify the autosave. |
| Pause and open Options & recording | Change layout, size, contrast, marker palette, UI scale, subtitles, FOV and tier. Test the optional gyro on sensor-equipped hardware and deny it once. Try Switch to Low from the paused screen after selecting Medium. |

The QA page exposes navigation-to-input, Start-to-input and warm-up time in seconds. These times include the player's response to any stock page prompt. The heap peak starts at the first received tick. Capture the earlier boot in the device tools.

## 5. Record and analyze

1. Choose a manual Low or Medium preset for a comparable run. Pause, open **Options & recording**, tap **Record on resume**, then Back and Resume. Stay in the foreground. The recorder excludes the suspension boundary and first positive interval. A pause, interruption or the 360,000-frame bound ends the run.
2. Pause and reopen **Options & recording**. Download **frames** and **memory** before replacing the capture or leaving the page. The CSVs contain measured tick intervals, available draw counts, and allocated Wasm heap size at roughly 30-second intervals, new peaks and the end. The debug driver uses synthetic inputs only.
3. Preserve the originals. In a working copy, add synchronized whole-tab measurements from the phone to `tab_mib` in MiB, including extra peaks. Check the trace if UE Shipping omits RHI draw counters. Leave unavailable fields blank. No estimate from JavaScript heap or FPS qualifies. Label all Quay runs distinctly.

```powershell
py -3 -B tools/harbor.py perf PhoneQuay --device-profile phone --tier low --capture frames.csv --memory memory.csv
py -3 -B tools/harbor.py web-check Packaged/Web/Pages --r2 Packaged/Web/R2 --phone
```

The analyzer marks Quay with `validation_course: true`. Missing counters or exceeded budgets fail the check. A good Quay result establishes only a local diagnostic. Verify the actual [game device protocol](MOBILE.md#device-protocol) on the Galaxy S24 FE and the iPhone 15 Pro or newer. No other phone is required.
