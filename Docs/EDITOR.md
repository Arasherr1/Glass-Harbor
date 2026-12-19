# Check the UE5 editor connection

This project uses Unreal's [full-editor Python integration](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python). UnrealBuildTool compiles the C++ editor target, then Unreal Editor loads its stock template map and runs [capture_editor.py](../tools/capture_editor.py). The two scripting plugins are enabled for the Editor target only. The script runs locally and opens no network listener.

## Windows prerequisites

- Install the stable Unreal Engine 5 build you intend to test, including Engine Content, and a compatible Visual Studio C++ game development workload and Windows SDK.
- Use a GPU with a working graphics driver and an interactive Windows session. Close other editor instances of this project.
- Install Python 3.10 or newer for the launcher, plus Git and Git LFS. Run `git lfs install` once and `git lfs pull` after checkout if the reference image is still a text pointer.
- The project leaves `EngineAssociation` empty until the first validated build. Pass the engine installation directory containing `Engine` explicitly. No UE5 version has been certified yet.

From the repository root in PowerShell, set the path to your installation. The version in this example only illustrates the directory layout.

```powershell
$env:UE_ROOT = 'C:\Program Files\Epic Games\UE_5.6'
py -3 tools/editor_smoke.py --dry-run
py -3 tools/editor_smoke.py
```

The dry run only prints the commands. A normal run builds `GlassHarborEditor Win64 Development`, then launches `UnrealEditor-Cmd.exe` with a rendering viewport. Allow time for first-use shader compilation. Use `--skip-build` only when the matching editor binaries are already current. On a configured Linux editor workstation use `python3 tools/editor_smoke.py --engine-root /path/to/UnrealEngine` to check the Linux editor target.

## What to look for

Each real attempt creates a new `Saved/EditorSmoke/run-*` directory. Its contents stay outside Git.

| File | Check |
| --- | --- |
| `build.log` | Build succeeded for the installed editor version. Omitted with `--skip-build`. |
| `editor.log` | Look for `GlassHarbor smoke start` with the engine version and template world, then `GlassHarbor smoke complete` with the current directory name. |
| `viewport.png` | Open the 1280 × 720 image. Check that the template scene is recognizable, with visible geometry and lighting. Reject a blank frame or missing materials. |

The launcher checks process exit codes, log identity, PNG dimensions, checksums and scanline structure. It rejects solid-color frames. The in-editor script rejects the wrong project or map. An artist should still inspect the image. The template validates the rendering path only. Lantern Row does not exist in engine yet.

A missing executable usually means the path points inside the `Engine` subdirectory or to a different installation. For build errors, read `build.log` and check the toolchain against the installed UE version. If the editor opens without a capture, check `editor.log` for Python, map, shader or graphics errors. The capture task allows three minutes after shader preparation. The launcher allows 30 minutes for the editor process.

## Checks without Unreal

```powershell
py -3 -B -m unittest discover -s tools/tests -v
```

On Linux use `python3 -B -m unittest discover -s tools/tests -v`. The suite uses the Python standard library, recording doubles for Unreal's editor APIs and a C++17 compiler for standalone command tests when available. See the [test guide](TOOLS.md) for the boundaries of each check and the full UE verification command.
