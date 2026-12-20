# Glass Harbor

A courier takes a job to buy back a leased eye. Then the cargo starts talking.

**[Play Glass Harbor on your phone](https://glass-harbor.arasher1200.workers.dev/)**

Open in Chrome on Android or Safari on iPhone. Turn sideways and tap **Start game**. Head for the pink Kettle & Static sign on the right. Drag the stick to walk, swipe the street to look and tap **Use** when it lights up. Tap the gold objective to face the next turn.

Glass Harbor is a mobile-only, single-player action RPG. The first campaign, *Lullaby for a Dead Server*, takes Rook from Lantern Row to Meridian Dock. Use Halo to turn the environment against patrols, sneak past them or fight. The tide changes every six minutes. The people you help and the secrets you recover determine which endings you can reach.

[![First-person street view with Kettle & Static on the right and the walk and fire controls](Docs/Captures/Lantern-Row.png)](https://glass-harbor.arasher1200.workers.dev/)

*Lantern Row at high tide. This is the playable opening captured in a simulated phone browser.*

## Keep your progress

Open **Menu → Saves** for quicksave, three manual slots and file backup. Autosaves and checkpoint recovery stay in this browser on this device. Export a file before clearing storage, switching browsers or moving to an installed home-screen app. No login or backend is required.

## Run and verify

The playable client is [Mobile/](Mobile/README.md). The game uses TypeScript, Three.js, WebGL 2, Web Audio and the project's shared touch layout. The browser on a computer shows a link and QR code for the phone. The mobile game can also be exercised with browser mobile emulation.

From a clone with Node.js 22.18+ and Python 3.10+ installed, run the following.

```sh
cd Mobile
npm ci
npm test
npm run verify-site
npm run dev
```

For a content change, run `npm run stage` in `Mobile/` and commit the source and matching `Mobile/site/` together. Only this static directory is served. The [GitHub-connected Worker](Docs/WEB_RELEASE.md) builds from `main` with a blank build command and `npx wrangler deploy`, with no Cloudflare-side compiler, LFS checkout or R2 setup needed.

Run `python3 -B -m unittest discover -s tools/tests -v` from the repository root for the shared tooling and publication checks. With a C++17 compiler, `python3 -B tools/harbor.py local` also checks the earlier native code.

## Design and scope

- [Game design](Docs/GDD.md) and [brief](Docs/BRIEF.md)
- [Phone controls, budgets and physical-device tests](Docs/MOBILE.md)
- [Mobile quality review and release notes](Docs/MOBILE_QUALITY.md)
- [Build, verification and campaign coverage](Mobile/README.md)
- [Progress, known limits and decisions](Docs/PROGRESS.md)
- [Reference gallery](Docs/Reference/README.md), [art direction](Docs/ART_TARGETS.md) and [asset log](Docs/ASSET_LOG.md)

The owner switched to mobile exclusively on 20 December 2026. This browser campaign has a compact, stylized 3D district. Its size, density and playtime are below the full design targets. The Unreal sources, editor tools, old `site/` control study and [Quay validation course](Docs/PHONE_BUILD.md) remain for reference. None are served to players. Git LFS is only needed to download the reference PNGs and gameplay screenshot in a local clone.
