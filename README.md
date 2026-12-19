# Glass Harbor

A courier takes a job to buy back their leased eye. Then the cargo starts talking.

Glass Harbor is a single-player first-person action RPG set in Halcyon Reach, a terraced port where the tide changes every six minutes. The planned Windows vertical slice spans one district and three endings.

[![Approved Lantern Row concept showing Kettle & Static and the tide tower](Docs/Reference/01-Lantern-Row.png)](Docs/ART_TARGETS.md)

*Lantern Row, approved concept 01. All six visual targets are approved. The test tools are in source. An Unreal build and in-engine screenshots are pending.*

## Getting started

Install Git LFS before cloning so the approved references download with the source.

```sh
git lfs install
git clone https://github.com/Arasherr1/Glass-Harbor.git
cd Glass-Harbor
```

Follow the [UE5 editor check](Docs/EDITOR.md) for prerequisites. With `UE_ROOT` set, run `py -3 tools/harbor.py verify` on Windows to generate four test levels, run functional checks, capture each entry view and profile PerfStreet. See the [test guide](Docs/TOOLS.md) for commands and validation status.

Without an engine, run `python tools/harbor.py local` with Python 3.10+ and a C++17 compiler. This tests the shared command and save logic on a standalone host. Use `python -B -m unittest discover -s tools/tests -v` for the full local suite.

## Phone controls and UE 5.9 testing

Run `python -B tools/harbor.py phone-review` and open the printed `phone.html` in landscape. Try the approved controls on the Lantern Row still. The study includes a local device report. With Emscripten 6.0.10 active, add `--wasm-check` to embed a small C++ logic test. See [Galaxy S24 FE setup and device testing](Docs/MOBILE.md#control-study).

For an engine test, run `python -B tools/harbor.py phone-build --prepare` to create an isolated project copy. Follow the [Quay course guide](Docs/PHONE_BUILD.md) on a pinned Windows UE 5.9 workstation to generate the level and cook both texture sets. The project includes source for the course. The editor, Shipping build and physical phones remain unverified.

## Project documents

- [Game design document](Docs/GDD.md) · [Ten-line brief and open decisions](Docs/BRIEF.md)
- [Progress and next milestone](Docs/PROGRESS.md) · [Working agreement](AGENTS.md)
- [Test tools and output](Docs/TOOLS.md) · [Map plans](Docs/TestMaps.svg) · [Editor setup](Docs/EDITOR.md)
- [Web and phone decisions](Docs/MOBILE.md) · [UE test course](Docs/PHONE_BUILD.md) · [Browser adapter contract](Web/Phone/README.md)
- [Approved art and offline viewer](Docs/Reference/README.md) · [Art targets](Docs/ART_TARGETS.md) · [Asset log](Docs/ASSET_LOG.md)
- [Milestone prompts](Docs/Astra_Prompts.md) · [Repository and release plan](Docs/Repo_Setup.md)
