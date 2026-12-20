# Asset log

## GH-REF-01 · Lantern Row, open quay

| Field | Record |
| --- | --- |
| File | [01-Lantern-Row.png](Reference/01-Lantern-Row.png), 1672 × 941 RGB, 3,217,512 bytes |
| Source | OpenAI image generation in this project conversation, 19 December 2026. Original text prompt based on GDD §5, no input images. |
| Decision | The project owner approved option B and authorized public project documentation. Option A was an unselected study and stays outside the repository. |
| Use | Environment concept for internal art comparison and public documentation. Excluded from game content. |
| Rights | Generated output under the applicable OpenAI service terms. No separate third-party asset license supplied. Review commercial rights and disclosure requirements before any use in a distributed game. |
| SHA-256 | `5f4b109e3e503202de2d85df2bf97543c7c331eeb995fb9400d35fb775f82335` |

The [public controls study](../site/lantern-row.webp) uses a lossless WebP copy, 2,411,000 bytes, tracked directly in Git so Workers Builds can use it with LFS disabled. The PNG and WebP both decode to the same 1672 × 941 RGB24 pixels, with SHA-256 `e498090e5dcc8cb3711ea2d7db277947ebe31464ee9b5ce1324646938acf3079`. The reference, framing and Windows art targets are unchanged.

The concept depicts an eye-level rainstorm on a pedestrian quay. Look along the open path to a clock tower with a luminous tide gauge, with a skybridge above, stairs to the flooded city on the left and warm food service on the right. See the [generation prompt](Reference/01-Lantern-Row.prompt.txt) and [art targets](ART_TARGETS.md).

## GH-REF-02 · Kettle & Static, wide interior

| Field | Record |
| --- | --- |
| File | [02-Kettle-and-Static.png](Reference/02-Kettle-and-Static.png), 1672 × 941 RGB, 3,177,459 bytes |
| Source | OpenAI image generation, 19 December 2026, using GH-REF-01 as the visual input. [Creative prompt](Reference/02-Kettle-and-Static.prompt.txt). |
| Decision | Owner approved option B, wide room and open quay. Option A remains a local study. |
| Use | [Art direction](ART_TARGETS.md) and public project documentation only. |
| Rights | Generated output under the applicable OpenAI service terms. No separate third-party license supplied. Review commercial rights and disclosure before distributed game use. |
| SHA-256 | `5f07ab9ae92621f8097cd236dff4957a89a2e4f2fa50edfa385a7b086d73796f` |

## GH-REF-03 · Stilt Market at high tide

| Field | Record |
| --- | --- |
| File | [03-Stilt-Market.png](Reference/03-Stilt-Market.png), 1672 × 941 RGB, 3,403,974 bytes |
| Source | OpenAI image generation, 19 December 2026, using GH-REF-01 as the visual input. [Generation prompt](Reference/03-Stilt-Market.prompt.txt). |
| Decision | Owner approved option B, high tide. The low-tide study remains outside the repository. |
| Use | [Environment reference](ART_TARGETS.md) and public project documentation. Excluded from game content. |
| Rights | Generated output under the applicable OpenAI service terms. No separate third-party license supplied. Review rights and disclosure before any use in a distributed game. |
| SHA-256 | `9f29575f29e2410821a688e80ba1d8f26a8ebbdd0ac2d7dd4dae41c4ec5802f1` |

## GH-REF-04 · Skybridge Vista

| Field | Record |
| --- | --- |
| File | [04-Skybridge-Vista.png](Reference/04-Skybridge-Vista.png), 1610 × 977 RGB, 3,267,422 bytes |
| Source | OpenAI image generation, 19 December 2026, using GH-REF-01 and GH-REF-03 as visual inputs. [Generation prompt](Reference/04-Skybridge-Vista.prompt.txt). |
| Decision | The project owner approved option B. The other study stays outside the repository. |
| Use | [Art direction](ART_TARGETS.md) and public project documentation. Excluded from game content. |
| Rights | Generated output under the applicable OpenAI service terms. No separate third-party license supplied. Review rights and disclosure before any use in a distributed game. |
| SHA-256 | `32d72d656db99eb03986d040976bc90b62db43625009ae091eba72a606292745` |

## GH-REF-05 · Salt Saints clinic

| Field | Record |
| --- | --- |
| File | [05-Salt-Saints-Clinic.png](Reference/05-Salt-Saints-Clinic.png), 1672 × 941 RGB, 3,025,315 bytes |
| Source | OpenAI image generation, 19 December 2026, using GH-REF-03 as the visual input. [Generation prompt](Reference/05-Salt-Saints-Clinic.prompt.txt). |
| Decision | The project owner approved option B. The other study stays outside the repository. |
| Use | [Art direction](ART_TARGETS.md) and public project documentation. Excluded from game content. |
| Rights | Generated output under the applicable OpenAI service terms. No separate third-party license supplied. Review rights and disclosure before any use in a distributed game. |
| SHA-256 | `234c41aae52a03713fa1a421f201efe49a6f8c10c5e78c70b57c3106d7089a62` |

## GH-REF-06A and GH-REF-06B · Halo

The project owner approved both states on 19 December 2026. OpenAI image generation used the approved skybridge for travel and the high-tide market for the scan. Both PNGs are 1672 × 941 RGB. They serve as visual references and public documentation only. Generated output is subject to the applicable OpenAI service terms. No separate third-party license was supplied. Review usage rights and any disclosure requirements before using this content in a distributed game.

| State | Source | Size in bytes | SHA-256 |
| --- | --- | --- | --- |
| [Travel](Reference/06A-Halo.png) | GH-REF-04 and [prompt](Reference/06A-Halo.prompt.txt) | 2,951,803 | `30abc9d19568b5f047387df454a2504a767bd481c74e613edb9f278f1ef7ef90` |
| [Scan](Reference/06B-Halo.png) | GH-REF-03 and [prompt](Reference/06B-Halo.prompt.txt) | 3,243,057 | `7696f2691ff144d84797def6d6fb32bc05fb05c3f65c4bc508c9f55cbfa59935` |

## Phone control study

The local [control study](MOBILE.md#control-study) embeds the unchanged GH-REF-01 still for layout review only. The touch icons are original inline vector paths in [controls.mjs](../Web/Phone/controls.mjs). The optional audio check synthesizes a short tone locally. These add no LFS objects, third-party assets or cooked content. The study and its sample dialogue are excluded from the game release.

## Mobile campaign · 20 December 2026

[Lantern Row at high tide](Captures/Lantern-Row.png) is a gameplay capture from the release client in software-rendered WebKit on 20 December 2026. The browser used an 852 × 393 CSS pixel viewport, device scale factor 3 and the regular right-handed layout. The screenshot is stored in Git LFS for the repository README. It is excluded from the Worker assets. SHA-256 `bc3a311905f39317028e9864816b16adc5cd79a2c8df5c08a003492b7f3d514a`.

| Source | Use | SHA-256 |
| --- | --- | --- |
| [Rook](../Mobile/art/rook.webp), 1860 × 846 WebP | Main menu, pause, rotation prompt and mobile handoff | `4e916fd599f085c12ddecd6dc17c36a1dac8826c3457cd9b635511ae8f5730e0` |
| [Contacts](../Mobile/art/contacts.webp), 1536 × 1024 WebP | Six portraits in reading order. Oyelaran, Pylon, Varga, Brine, Doc Teo and Lull | `40139a16580c2667323e3172e4241c4c7308c316ce33c1a15cf876ee1a8b5b54` |
| [QR](../Mobile/art/open-on-phone.svg) | Locally generated using the QR encoder in `qrcode-terminal` 0.12.0 for the [phone URL](https://glass-harbor.arasher1200.workers.dev/). No tracking or URL shortener. | `365a2b0c27c58a1407b61d990bcbbab21ca1efa883b79d215473bbad958a2c82` |

The two new paintings are OpenAI image generation outputs for Glass Harbor under the applicable service terms. They are encoded as WebP for distribution. The seven earlier concept files remain separate reference art. The playable world, characters in motion, icons, signs, particles, dialogue and sound are original work developed with Codex for this project. The renderer constructs geometry and textures in the browser. [Audio](../Mobile/src/audio.ts) synthesizes music, ambience and effects without recorded samples or cloned voices.

[The art build](../Mobile/scripts/art.mjs) embeds the license text from Three.js (MIT), Barlow, Barlow Condensed and IBM Plex Mono (SIL Open Font License) in the game. Find it under **Settings → Credits & licenses**. Versions are locked in [package-lock.json](../Mobile/package-lock.json). The game does not fetch third-party scripts, models, fonts or sound at runtime.

## GH-MOBILE · District, characters and ambience · 20 December 2026

- Original procedural art in [fittings.ts](../Mobile/src/render/fittings.ts), [labels.ts](../Mobile/src/render/labels.ts) and [port.ts](../Mobile/src/render/port.ts). Clinic screens, the case cradle, freight markings, night menu, lanterns, bowls and branches are part of existing street sections. The artwork stays inside the current district. No additional downloaded textures, photographed people or third-party models.
- The sign canvas now occupies 2048 × 2048 texels. The first eight gateway signs retain 1024 × 256 cells, sixteen secondary plates use 512 × 128 and eight painted labels use 512 × 256. The existing locally bundled Barlow Condensed face draws all lettering. The second pass reads correctly on approach from the back.
- [People](../Mobile/src/render/people.ts) and [characters](../Mobile/src/render/characters.ts) use shared procedural parts, body and equipment transforms, two-link legs and head tracking. They do not sample the concept images.
- [HarborAudio](../Mobile/src/audio.ts) generates the score, local ambience, metal and wet footfalls and directional warnings with Web Audio. No recordings or external sound packs were added. Existing font and portrait credits still apply.
