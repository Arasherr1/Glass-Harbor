# Glass Harbor · Cloudflare

## Connected GitHub project

Open [Glass Harbor on Cloudflare](https://glass-harbor.arasher1200.workers.dev/) in Chrome on the Galaxy S24 FE. Turn the phone sideways and tap **Halo → Ping**, then **Menu → Device checks → Test Wasm logic**.

If the controls need more room, tap **Go full screen**. Use **Menu → Exit full screen** to return. On browsers without that button, hide the browser toolbar or reduce display zoom. The controls appear once at least 500 × 286 CSS pixels remain inside the safe area and margins.

The connected Worker serves the touch study at `/`. The page shows the approved Lantern Row still, interactive controls and an optional Wasm logic check. It contains no Unreal runtime or playable 3D level.

[Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) → **glass-harbor** → **Settings → Build** uses these [Workers Builds settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).

| Setting | Value |
| --- | --- |
| Repository | `Arasherr1/Glass-Harbor` |
| Production branch | `main` |
| Root directory | `/` |
| Build command | Leave empty |
| Deploy command | `npx wrangler deploy` |

Use the deployment for the **new commit**. Retrying an older revision can check out code that predates the fix. If the previous workaround was entered, clear the long build command and restore the default deploy command. Confirm the Worker name matches [wrangler.jsonc](../wrangler.jsonc). No new token, build variables, uploads, database or R2 bucket are needed for the study.

## Why the Git build failed

The 19 and 20 December logs show the default Workers command running in a source checkout. GitHub revision [855e2b2](https://github.com/Arasherr1/Glass-Harbor/commit/855e2b28afced18adecc019a7cd3fdef57cfd77c) lacked both a root Wrangler configuration and a ready site. Wrangler 4.176.0 reproduced the missing directory error. The same npm warning appeared in a passing dry run.

The default config now serves only [site/](../site) with [Worker static assets](https://developers.cloudflare.com/workers/static-assets/). It needs no compiler or Git LFS download during deployment. The entry page embeds the phone UI and the small diagnostic. A lossless WebP delivers the approved artwork. [The allowlist](../site/.assetsignore) limits public assets to that image, the entry and a 404 page. Headers enable browser isolation and revalidation. Missing paths, including `/phone`, return 404. The game will have its own deployment.

### Verify or refresh the study

A local check from the repository root uses the same configuration as Cloudflare. Neither command publishes.

```sh
npx wrangler@4.176.0 deploy --dry-run
npx wrangler@4.176.0 dev --local
```

Edit the [review template](../tools/harbor_tools/review/), the shared [phone modules](../Web/Phone/) or the [layout](../tools/harbor_tools/touch.py). With Emscripten 6.0.10 active, regenerate the tracked files locally, then test. Keep the current WebP when only the UI changes.

```sh
python3 -B -m tools.harbor_tools.worker_site
python3 -B -m unittest tools.tests.test_worker_site -v
python3 -B tools/harbor.py web-check site
```

The generic asset check verifies file limits. The game-specific check with `--phone` should reject the study. Keep source files, test records, credentials, configuration files and cooked packages outside `site/`. Git pushes to a connected branch may publish automatically.

For a separate, manual [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/#drag-and-drop), the optional command `python3 -B tools/harbor.py phone-review --pages-zip` creates a self-contained ZIP from the original Git LFS image. Add `--wasm-check` to include the diagnostic. This ZIP is unnecessary for the connected Worker.

## Future 3D game

The 3D Quay requires a Windows Unreal Engine 5.9 Shipping build with Wasm and WebGPU. Keep [wrangler.pages.jsonc](../wrangler.pages.jsonc) separate from the Worker. It selects only `Packaged/Web/Pages` after a verified cook. The eventual game entry is `/phone` on that Pages project. The same client targets Chrome on the Galaxy S24 FE and Safari on iPhone 15 Pro or newer with iOS 27. The cook, GPU rendering and real phone checks remain pending.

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
