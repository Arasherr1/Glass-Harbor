# Glass Harbor · Cloudflare

## Connected GitHub project

**[Play Glass Harbor](https://glass-harbor.arasher1200.workers.dev/)** in Chrome on Android or Safari on iPhone. Turn the phone sideways and tap **Start game**. Walk toward Kettle & Static, then tap **Use**. Computers show a QR code pointing to this same address.

The active release is exclusively mobile. Its TypeScript and Three.js client renders in WebGL 2 and plays synthesized sound after a tap. Saves stay on the device. The root path `/` serves the campaign. Other routes such as `/phone`, `/Docs/GDD.md` and `/src/main.ts` should return 404. No game server, Unreal installation, account system, external CDN, Pages site or R2 request is required.

[Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) → **glass-harbor** → **Settings → Build** uses these [Workers Builds settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).

| Setting | Value |
| --- | --- |
| Repository | `Arasherr1/Glass-Harbor` |
| Production branch | `main` |
| Root directory | `/` |
| Build command | Leave empty |
| Deploy command | `npx wrangler deploy` |
| Non-production command | `npx wrangler preview` |

Cloudflare runs [Workers Previews](https://developers.cloudflare.com/workers/previews/configuration/) on connected pull requests. Keep the empty `previews` block in `wrangler.jsonc`. It enables the command and shares the top-level asset directory and compatibility date. Preview links have separate origins and browser storage. Test with a disposable save or a file export. Keep playing on the production address to use existing device saves.

The [root Wrangler configuration](../wrangler.jsonc) publishes **only** [Mobile/site/](../Mobile/site). The [asset allowlist](../Mobile/site/.assetsignore) exposes seven files. The entry contains the game, title and character art, fonts, sound code and licenses. The remaining files are the offline worker, home-screen manifest, three icons and the 404 document. The [header template](../Mobile/static/_headers) is compiled with the hash of the inline game module. The [generated policy](../Mobile/site/_headers) applies at the edge. Rebuild the HTML, worker and policy together. There is no need for secrets in the repository or for a server-side build. The main document is under 3 MiB uncompressed.

### Prepare and verify a release

From the repository root use Node.js 22.18 or newer and Python 3.10 or newer. Keep `Mobile/site` and its source in one commit. `npm run stage` refreshes the public assets locally. For a clean checkout without edits, omit the stage step to verify the committed bytes independently.

```sh
cd Mobile
npm ci
npm test
npm run stage
npm run verify-site
cd ..
python3 -B -m unittest discover -s tools/tests -v
npx wrangler@4.176.0 deploy --dry-run
npx wrangler@4.176.0 dev --local
```

These commands stay local. See the [browser walkthroughs](../Mobile/README.md#browser-checks) for controls, layout, storage and loss of connectivity. Pushing to `main` triggers Workers Builds. Check the new commit's Cloudflare status and confirm the served HTML and `sw.js` hashes against the staged files. Retrying an earlier build checks out that earlier revision.

Run these read-only checks after local Wrangler starts. After merging, repeat with `https://glass-harbor.arasher1200.workers.dev/` in place of the loopback URL. Use a fresh test profile and wait for the Workers Builds check on the merged commit before comparing.

```sh
python3 -B Mobile/tests/verify_release.py --url http://127.0.0.1:8787/
python3 -B Mobile/tests/browser_suite.py --url http://127.0.0.1:8787/ --cases play render
```

The first command compares every public file byte for byte, tests six excluded routes and checks all nine response headers. The second runs the actual game through both browser engines. The [full suite](../Mobile/README.md#browser-checks) also tests interruptions, upgrades and campaign outcomes.

### Rollback

1. Before merging, record the deployed Worker version ID, its traffic percentage, the current `main` commit and its `Mobile/site` hashes. Retain that exact asset tree. Verify the candidate against the prior release with `upgrade_browser.py`.
2. For a critical regression, select **Workers & Pages → glass-harbor → Deployments**, locate the recorded good version and roll it back to 100% of traffic. Verify the active ID and compare the restored bytes with `verify_release.py --site /path/to/previous/Mobile/site --url https://glass-harbor.arasher1200.workers.dev/`. Check mobile entry, save export and offline restart.
3. Reconcile `main` with a corrective or revert pull request and repeat all required checks. The next merge can replace a dashboard rollback. Keep the HTML, policy and offline worker matched. Never clear player storage to roll back a build. If a previous client rejects a newer position, retain an exported copy and test with an intact prior checkpoint.

### Updates and offline play

Keep the first load online. If allowed, the browser installs [the service worker](../Mobile/scripts/worker.js) and caches just the root game page, manifest and icons on this origin. Online navigation asks the network for the latest release. The cache version covers all five asset bodies, the worker template and the generated response policy. Installation checks the assets together using Fetch integrity before it replaces the previous version. A captive portal, HTTP failure or stalled connection can fall back to the retained game. After eight seconds a slow request yields only if a cached copy exists. An evicted installation can still finish its network download. After updating GitHub, reopen the same root URL while online. If the game is open, save before reloading. An offline launch requires a successful prior installation and retained site storage. Export important saves from **Menu → Saves** before deleting site data or moving to the installed home-screen app. A complete build needs no account or R2 transfer budget.

### Why the earlier build failed

The [earlier revision](https://github.com/Arasherr1/Glass-Harbor/commit/855e2b28afced18adecc019a7cd3fdef57cfd77c) lacked a root configuration and a ready static directory. Wrangler 4.176.0 reproduced the error. A root config originally served the control study. The old [site/](../site) and its `python3 -B -m tools.harbor_tools.worker_site` generator remain isolated historical fixtures. Running that command does not update the playable campaign.

---

## Archived Unreal packaging research

The rest of this document records the experimental Unreal 5.9 Shipping path. Its old `/phone` entry, Windows requirements, Pages/R2 plan, budget and unpublished status apply only to that experiment. [wrangler.pages.jsonc](../wrangler.pages.jsonc) remains separate from the active Worker.

## From a Windows build to a local package

Follow [the Quay build guide](PHONE_BUILD.md) first. Record the exact engine patch and changelist and compare the installed documentation with the [known issues](MOBILE.md#epic-evidence). Run the guided Shipping cook with `--bundle`. Keep the entire resulting run, including `BC`, `ASTC`, `Shipping/Wasm`, `engine.json` and `quay-stage.json`, in one private folder.

Use Python 3.10+ and the Node runtime included in the activated Emscripten SDK. Replace the example hosts with the exact Pages and R2 hostnames for a real candidate. The example domains do not serve a game. The second command should run only if the first succeeds.

```powershell
$Run = 'C:\GH\Saved\HarborTests\<completed-cook>'
py -3 -B tools/harbor.py web-stage $Run --pages-origin https://game.example.org --r2-origin https://assets.example.org
if ($LASTEXITCODE -ne 0) { throw 'Staging failed' }
py -3 -B tools/harbor.py web-check Packaged/Web/Pages --r2 Packaged/Web/R2 --phone
```

`web-stage` requires a new output directory. To keep several candidates, use `--output Packaged/Candidate2` and pass its two subdirectories to `web-check`. A failed build leaves any existing candidate in place. Evaluate exit codes and the report for the current build.

| Local output | Purpose |
| --- | --- |
| `Pages/` | Stock UE entry, phone page, touch controls, isolation headers, redirects and a fallback 404 page. The phone entry is `/phone.html` on the local UE server and `/phone` on Pages. |
| `R2/objects/` | Actual payloads under content hashes. Preserve the `objects/` prefix. Set MIME type, encoding and cache policy from the inventory for each object. Never compress ranged files. |
| `R2/r2-plan.json` | Local-only inventory for BC, ASTC and common requests. Keep this file outside the public bucket. |
| `quay-stage.json`, `web-check.json` | Local-only cook evidence, expected file hashes, budget estimates and status. |
| `r2-cors.json` | Optional local policy draft for `--pages-origin`. Review before use. It allows only that origin, GET, HEAD and the relevant request and response headers. |

The packaging command matches shipped data to UAT stages by SHA-256. If the installed engine rewrites payloads or changes its layout, inspect the original logs and Epic's packaging metadata before adapting the classifier. A mismatch blocks staging. Keep stock `index.html` unchanged. The phone manifest receives its candidate texture sets from verified files. Epic's runtime selects the format. Confirm one texture set on each cold start through its network trace.

## Free plan and delivery gates

- [Pages](https://developers.cloudflare.com/pages/platform/limits/) allows 25 MiB per file and 20,000 files on Free. [Static redirects](https://developers.cloudflare.com/pages/configuration/redirects/) allow 2,000 rules up to 1,000 characters per line. Recheck before release.
- [Pages returns 200 for ranges](https://developers.cloudflare.com/pages/configuration/serving-pages/). Each logical Wasm and bulk data URL gets a 302 redirect to its exact object on R2. For whole Wasm the tool prefers a matching Brotli copy, then gzip, then raw bytes. It compiles the decoded module for validation without executing it. Ranged .pak, .utoc and .ucas files use the original bytes.
- The [delivery limits](MOBILE.md#check-a-package) remain provisional. The tool counts the full initial object size per route and starts with one read per object. This is an unmeasured lower bound on requests. It suppresses a monthly projection until the supplied counts are available. Run a fresh stage with `--reads requests.json` for updated counts. The JSON must cover every logical `source` in the inventory. Each value has integral `start_reads` and `session_reads`, including ranges, retries and HEADs. A streamed object may have zero startup reads. Require at most 64 MiB and 8 initial reads per texture route, 32 reads per session, and adequate actual free account headroom.
- An offline pass proves only the checked files and declared budgets. Confirm the [R2 origin](https://developers.cloudflare.com/r2/buckets/public-buckets/) can run within the owner's existing free setup. A rate-limited development hostname is unsuitable for production. No new paid domain or service is assumed.
- Before release verify trusted HTTPS, [CORS](https://developers.cloudflare.com/r2/buckets/cors/), service worker scope, header isolation on both entries, correct content types, 206 byte ranges at two offsets and no cross-origin fallback. Check actual startup downloads, adapter, first input, thermal behavior, restore and performance with the [device protocol](MOBILE.md#device-protocol). Keep the 30 FPS goal, p99 at most 40 ms and zero traversal frames over 50 ms. Quay results are specific to its simple practice geometry.
- Keep the Windows target, seven approved art references and authored game scope intact. If a budget fails, record the measured delta before suggesting a change. A separate owner decision is required for any deployment.

## Rehearse without Unreal

In a clean Git checkout, the [development container](../.devcontainer/devcontainer.json) includes Python, C++17, Git LFS, Node and the 6.0.10 diagnostic SDK. No Codespace, account token or external web service is required for the tests. The browser check additionally uses Playwright with Chromium and WebKit.

```sh
python3 -B -m unittest discover -s tools/tests -v
python3 -B tools/harbor.py local
python3 -B tools/tests/browser_delivery.py --browser both
```

The optional browser test creates two temporary loopback origins. A tiny Emscripten driver and synthetic GPU feature hint exercise the phone page, Wasm decoding, the Fire button and raw range responses. The fixtures never leave the temporary folder. Real Unreal, the GPU, Cloudflare delivery and device measurements remain separate tests.
