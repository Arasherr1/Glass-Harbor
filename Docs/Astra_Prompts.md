# Glass Harbor — راهنما و پک پرامپت برای Astra

## راهنمای استفاده

**ترتیب کار:**

1. فایل `GDD.md` را در پروژه به‌صورت `Docs/GDD.md` ذخیره کن.
2. پرامپت ۰ را یک‌بار به Astra بده و همان را به‌عنوان `AGENTS.md` در ریشه‌ی پروژه بگذار.
3. هر مرحله را با یک پرامپت جدا (۱ تا ۹) جلو ببر و بعد از هر مرحله خودت بازی را اجرا کن.
4. برای باگ و حس بازی از قالب فیدبک (پرامپت ۱۰) استفاده کن.

پرامپت‌ها را انگلیسی و مستقیم کپی کن، چون Astra با انگلیسی بهتر کار می‌کند.

**اصولی که پرامپت‌ها بر پایه‌ی آن‌ها نوشته شده‌اند** (از راهنمای رسمی OpenAI برای GPT-6.3 Astra و مقاله‌ی «ساخت بازی با Astra»):

- با تجربه‌ی بازیکن شروع کن، نه فهرست فناوری. محدودیت‌های مشخص بده (مثلاً «سیاره نباید یک مرحله‌ی جدا باشد»).
- معماری را به Astra بسپار. فناوری‌هایی مثل Blender یا Lumen «هدف» هستند، نه «الزام».
- قبل از ساخت، رفرنس بصری بساز، تأیید کن و ذخیره کن تا هر build را با آن‌ها بسنجی.
- قبل از گیم‌پلی، ابزار تست بساز (مپ‌های تست، دستورهای دیباگ، اسکرین‌شات و پرف خودکار) تا Astra خودش مشکل را بازتولید و بررسی کند.
- معیار تأیید مشخص کن، اجازه بده روش‌های مختلف را امتحان کند، و بخواه قبل از جایگزین‌کردن نتیجه با تو چک کند. اگر بخشی بلوکه شد، بقیه را تمام کند و دلیل را بگوید.
- پرامپت را کوتاه و متمرکز نگه دار. راهنمای OpenAI می‌گوید دستورهای کلی درباره‌ی سبک و فرمت را یکی‌یکی حذف کن و نتیجه را مقایسه کن.
- فیدبک مشخص بده: کجا، چه دیدی، چه انتظار داشتی.
- برای کارهای طولانی می‌توانی از حالت Persistent در Astra استفاده کنی (طبق گزارش‌ها از تنظیمات Codex فعال می‌شود).

**هشدارها:**

- دموهای دیده‌شده چند ساعته بوده‌اند. این پک یک «برش عمودی» می‌سازد، نه بازی کامل.
- مدل‌های سه‌بعدی تولیدشده با AI را قبل از انتشار تجاری از نظر لایسنس بررسی کن (در `ASSET_LOG.md` ثبت می‌شوند).
- دنیا، اسم‌ها و داستان GDD اصیل است. چیزی از Cyberpunk 2077 در آن کپی نشده و نباید از Astra بخواهی کپی کند.
- برای توسعه‌ی UE5 به کامپیوتر با GPU قوی (در حد RTX 3060 یا بالاتر) و فضای دیسک زیاد نیاز داری.

---

## Prompt 0 — Project brief and working agreement (also save as AGENTS.md)

```text
You are my lead game developer and technical artist. We are building “Glass Harbor”, a single-player first-person cyberpunk action-RPG vertical slice in Unreal Engine 5 for Windows. The full design is in Docs/GDD.md. Read it first and treat it as the source of truth.

Goal: a polished 60-90 minute vertical slice of one district that I can package and distribute as a Windows download.

How we work:
- You propose the architecture and tools. I set the experience and constraints. Technologies named in the GDD are targets, not requirements. Tell me if something else fits better.
- Work in small milestones. For each one: state the plan in a few lines, implement, verify it yourself (run it, capture screenshots, read logs, run tests), then report what changed, what you verified and what is still wrong.
- Check with me before substituting a different result than the one I asked for. If a blocker affects only part of a task, finish the rest and explain exactly what you could not do and why.
- If I challenge your work, judge it on the evidence: defend it if it holds, investigate if unsure, and fix the specific mistake if you were wrong.
- Send a short progress note at each milestone and whenever you change direction.
- Keep Docs/PROGRESS.md updated: done, next, known issues, decisions.

First task: connect to the Unreal project (propose how, for example an MCP server or editor scripting), confirm you can run the editor and capture a screenshot, then summarize your understanding of the GDD in 10 lines and list any ambiguities.
```

## Prompt 1 — Visual targets (before building)

```text
Before building anything, define the visual target. Using image generation, create concept references for the six shots below, following the art direction in GDD section 5. Iterate with me until I approve each one. Save approved images to Docs/Reference/ with a one-line description each, then write Docs/ART_TARGETS.md that turns each image into measurable targets (palette, light sources, fog density, reflection strength, prop density).
Shots: 1) rain-soaked Lantern Row street at night, eye level; 2) Kettle & Static noodle bar interior; 3) Stilt Market in the Drowned Tier; 4) first-person view along a rooftop skybridge with the city below; 5) the Salt Saints clinic interior; 6) first-person weapon and hands with the Halo HUD overlay.
Start with shot 1 only. Show me the options and wait for feedback.
```

## Prompt 2 — Test tooling (before gameplay)

```text
Build the tooling that lets you test the game yourself, before any gameplay. Deliver:
1. Named test maps (empty arena, combat arena, perf street, dialogue room) that can be launched from the command line.
2. Debug commands: teleport to named points, give weapon or implant, set quest state, spawn enemy type, toggle god mode, dump game state to JSON.
3. One-command screenshot capture for a given map and camera point, and a perf capture (average and 99th-percentile frame time, draw calls, game and GPU thread ms).
4. Automated tests (Unreal automation or functional tests) for player spawn, weapon fire, damage, save/load and quest state transitions.
Verify each by running it and show me the output. Document usage in Docs/TOOLS.md.
```

## Prompt 3 — Greybox of Lantern Row

```text
Build the Lantern Row greybox: a playable blockout of the district (street, rooftops and skybridges, flooded undercroft, noodle bar interior, cargo lift to the Drowned Tier) with simple geometry, correct scale and navmesh. No art yet. Goals: readable routes, three vertical layers connected in at least four ways, sightlines for combat, landmarks visible from anywhere. Place gameplay markers for every quest beat in GDD section 3. Verify by walking the main route with your test tools, capture overhead and eye-level screenshots, and list any dead ends or navmesh gaps you found and fixed.
```

## Prompt 4 — Player and gunplay

```text
Implement the first-person player controller and gunplay from GDD section 4 in the combat arena: walk, sprint, slide, mantle, crouch, interaction, Sparrow, Rattle, Bellows, Arc-blade, ammo, reload, recoil, hit feedback and health. It must feel responsive: input-to-action latency under 100 ms, no camera jitter, consistent hit registration. Keep every tunable number (speeds, damage, spread, recoil, time-to-kill) in data assets, not in code. Write tests for hit registration and damage. I will playtest and give feedback on feel. Tell me the three values you would tune first.
```

## Prompt 5 — Enemy AI

```text
Implement enemy AI for Scrapper, Guard and Warden Drone per GDD section 4: patrol, suspicious, alert, search, combat; cover use, flanking, shared alerts, losing the target. Add a debug overlay showing each enemy's state and perception cone. Build three combat encounters in the combat arena (open, cover-heavy, vertical) and a headless simulation test that runs each encounter 20 times with a scripted player and reports win rate, average time-to-kill and any stuck AI. Fix stuck or exploitable behaviour before reporting.
```

## Prompt 6 — Quests, dialogue and consequences

```text
Implement the quest, dialogue and consequence systems, then the main quest “Lullaby for a Dead Server” (GDD section 3). Requirements: data-driven quests and dialogue (no hard-coded story logic), four-option dialogue with skill checks and faction reputation, quest state saved and loaded, and a world-state layer that applies the three ending outcomes to Lantern Row (lighting, NPC barks, vendor stock, patrol density). Write all dialogue yourself in the tone of the GDD: short and sharp, max 20 words per line, with subtitles and placeholder audio hooks. Write a test that plays all three endings through the debug commands and asserts the world-state differences. Show me the dialogue for the first scene before writing the rest.
```

## Prompt 7 — Implants, quickhacks, skills

```text
Implement the implants (Halo, Spring, Arc), the three quickhacks with the Bandwidth resource, and the three skill trees with six perks each, per GDD section 4. Propose the perk lists first and wait for my approval, then implement. All numbers live in data assets. Add a clinic UI to buy and swap implants with scrip, and tests for resource spending, cooldowns and perk effects.
```

## Prompt 8 — Art pass (one block at a time)

```text
Art pass for Lantern Row, one block at a time, starting with the street outside Kettle & Static. Match the approved references in Docs/Reference/ and the targets in Docs/ART_TARGETS.md. Use Blender (Python) for props and kit pieces. Use generative 3D tools only for background props, and log the source and license of every generated asset in Docs/ASSET_LOG.md. After each block, capture the same camera angle as the reference, compare side by side, and tell me honestly what still differs. Keep each block inside the performance budget before moving on.
```

## Prompt 9 — Optimization and packaging

```text
Optimization and packaging. Using the perf capture tool, profile the three perf scenes, find the top five frame-time costs and fix them without lowering the approved look more than I agree to. Report before and after numbers (average and 99th-percentile frame time, draw calls, VRAM). Add graphics presets (Low, Medium, High) with upscaler options. Then produce a Windows Shipping build under 5 GB, install it into a clean folder, play all three endings with debug tools disabled, and list any crash or hitch. Write Docs/RELEASE_CHECKLIST.md.
```

## Prompt 10 — Playtest feedback template

```text
Feedback from playtest (build <date>):
Where: <map / location / quest step>
Observed: <what happened>
Expected: <what should happen, or the feel I want>
Repro: <steps, or “random”>
Priority: blocker / annoying / polish
Don't change: <things that already feel right>
Reproduce it with your tools first, tell me the cause, then fix it and re-run the same check.
```

## Prompt 11 — Repository and release pipeline (run right after Prompt 2)

```text
Set up version control and release tooling for the project.
1. Initialize Git using the .gitignore and .gitattributes from Docs/RepoKit/ (copy them from Repo_Setup.md). Confirm Git LFS is installed and make the first commit. Before any push, report the total size of the files that would go to Git LFS and warn me if it exceeds 8 GiB, because GitHub Free includes 10 GiB of LFS storage and 10 GiB of monthly bandwidth.
2. Create the site/ folder with a landing page and the GitHub Actions workflow that deploys it to Cloudflare Pages when site/ changes. Never read, print or commit my secrets. Tell me exactly which secrets and Cloudflare resources I must create myself.
3. Write tools/release.ps1 (Windows PowerShell) that builds a Shipping package, zips it as GlassHarbor-<version>-win64.zip, computes the SHA-256 hash, uploads the zip to the R2 bucket with rclone, and prints the download URL and hash for me to paste into site/index.html. Read credentials from environment variables or a local rclone.conf that is git-ignored.
4. Never commit build output, zips or credentials. Verify each step by running it (use a dry run for anything that uploads) and report what you verified.
```
