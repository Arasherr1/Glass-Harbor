# Glass Harbor

A courier takes a job to buy back their leased eye. Then the cargo starts talking.

Glass Harbor is a single-player first-person action RPG set in Halcyon Reach, a terraced port where the tide changes every six minutes. The planned Windows vertical slice spans one district and three endings.

**[Try the phone controls](https://glass-harbor.arasher1200.workers.dev/)** · Turn your phone sideways and tap **Halo → Ping**. This interactive study uses a still image of Lantern Row. The 3D Quay is still in development.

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

**Cloudflare and GitHub** · The [root Wrangler config](wrangler.jsonc) serves the [phone control study](site/) from the repository. Keep the root at `/`, leave the build command blank and use `npx wrangler deploy`. See [deployment settings and local checks](Docs/WEB_RELEASE.md#connected-github-project).

The playable **3D Quay** needs a separate [Windows UE 5.9 build](Docs/PHONE_BUILD.md) and [Pages and R2 staging](Docs/WEB_RELEASE.md#future-3d-game). Its planned entry is `/phone` on the game site.

To transfer a clean checkout to a Windows workstation, run `python3 -B tools/harbor.py phone-build --handoff`. The versioned source ZIP includes the LFS images, checked project files, instructions and blank worksheets. The optional [development container](.devcontainer/devcontainer.json) provides Linux tooling for offline checks.

Run `python -B tools/harbor.py phone-review` and open the printed `phone.html` in landscape. Try the approved controls on the Lantern Row still. The study includes a local device report. With Emscripten 6.0.10 active, add `--wasm-check` to embed a small C++ logic test. See [Galaxy S24 FE setup and device testing](Docs/MOBILE.md#control-study).

For an engine test, run `python -B tools/harbor.py phone-build --prepare` to create an isolated project copy. After verifying the installed SDK and platform settings, `--cook --bundle` builds the dual-texture course and creates the local QA ZIP. Unreal compilation, Shipping behavior and both physical phones remain unverified.

## Project documents

- [Game design document](Docs/GDD.md) · [Ten-line brief and open decisions](Docs/BRIEF.md)
- [Progress and next milestone](Docs/PROGRESS.md) · [Working agreement](AGENTS.md)
- [Test tools and output](Docs/TOOLS.md) · [Map plans](Docs/TestMaps.svg) · [Editor setup](Docs/EDITOR.md)
- [Web and phone decisions](Docs/MOBILE.md) · [UE test course](Docs/PHONE_BUILD.md) · [Browser adapter contract](Web/Phone/README.md)
- [Approved art and offline viewer](Docs/Reference/README.md) · [Art targets](Docs/ART_TARGETS.md) · [Asset log](Docs/ASSET_LOG.md)
- [Milestone prompts](Docs/Astra_Prompts.md) · [Repository and release plan](Docs/Repo_Setup.md)
