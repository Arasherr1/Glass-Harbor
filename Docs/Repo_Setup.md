# Glass Harbor — کیت مخزن و انتشار (GitHub + Cloudflare)

هر بخش زیر یک فایل است. مسیرش را بالای بلوک نوشته‌ام. محتوا را در همان مسیر داخل پروژه بساز.

## ساختار پوشه

```text
glass-harbor/
├─ .gitignore
├─ .gitattributes
├─ .github/workflows/deploy-site.yml
├─ site/index.html              (صفحه‌ی معرفی، روی Cloudflare Pages)
├─ tools/release.ps1            (Astra می‌نویسد، پرامپت ۱۱)
├─ Docs/                        (GDD.md و بقیه)
├─ Config/  Content/  Source/  GlassHarbor.uproject
```

---

## ۱. `.gitignore`

```gitignore
# Unreal Engine: generated folders
Binaries/
DerivedDataCache/
Intermediate/
Saved/
Plugins/**/Binaries/
Plugins/**/Intermediate/

# IDE and generated project files
.vs/
.idea/
.vscode/
*.sln
*.suo
*.VC.db
*.opensdf
*.opendb
*.sdf
*.code-workspace
*.xcodeproj
*.xcworkspace

# Packaged builds and release artifacts (never commit these)
Packaged/
PackagedBuilds/
Release/
dist/
*.zip

# Secrets and local config
.env
*.pem
rclone.conf

# OS junk
.DS_Store
Thumbs.db
```

## ۲. `.gitattributes` (Git LFS)

قبل از اولین commit، یک‌بار `git lfs install` را اجرا کن.

```gitattributes
# Unreal Engine binary assets
*.uasset filter=lfs diff=lfs merge=lfs -text
*.umap   filter=lfs diff=lfs merge=lfs -text
*.ubulk  filter=lfs diff=lfs merge=lfs -text
*.uexp   filter=lfs diff=lfs merge=lfs -text
*.upk    filter=lfs diff=lfs merge=lfs -text

# Source art and 3D
*.blend  filter=lfs diff=lfs merge=lfs -text
*.fbx    filter=lfs diff=lfs merge=lfs -text
*.obj    filter=lfs diff=lfs merge=lfs -text
*.psd    filter=lfs diff=lfs merge=lfs -text
*.tga    filter=lfs diff=lfs merge=lfs -text
*.exr    filter=lfs diff=lfs merge=lfs -text
*.hdr    filter=lfs diff=lfs merge=lfs -text
*.png    filter=lfs diff=lfs merge=lfs -text
*.jpg    filter=lfs diff=lfs merge=lfs -text

# Audio and video
*.wav    filter=lfs diff=lfs merge=lfs -text
*.mp3    filter=lfs diff=lfs merge=lfs -text
*.ogg    filter=lfs diff=lfs merge=lfs -text
*.mp4    filter=lfs diff=lfs merge=lfs -text
```

یادآوری: پلن رایگان GitHub برای LFS فقط ۱۰ گیگ فضا و ۱۰ گیگ پهنای‌باند ماهانه دارد. هر نسخه‌ی جدید از یک فایل بزرگ، دوباره از فضا کم می‌کند. پیش از اولین push بررسی کن مجموع فایل‌های LFS چقدر است (`git lfs ls-files --size`).

## ۳. `.github/workflows/deploy-site.yml`

فقط وقتی پوشه‌ی `site/` عوض شود اجرا می‌شود. `lfs: false` یعنی فایل‌های LFS دانلود نمی‌شوند و از پهنای‌باند LFS مصرف نمی‌شود.

```yaml
name: Deploy site to Cloudflare Pages

on:
  push:
    branches: [main]
    paths: ["site/**"]
  workflow_dispatch:

jobs:
  deploy:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      deployments: write
    steps:
      - uses: actions/checkout@v4
        with:
          lfs: false
      - name: Deploy to Cloudflare Pages
        uses: cloudflare/wrangler-action@v4
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy site --project-name=glass-harbor
```

## ۴. `site/index.html` (صفحه‌ی معرفی)

بعد از هر انتشار، لینک و هش را عوض کن.

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Glass Harbor</title>
<style>
  :root { --bg:#07070d; --fg:#e8e8f0; --muted:#9a9ab0; --cyan:#19e3ff; --magenta:#ff2e93; }
  * { box-sizing: border-box; }
  body { margin:0; background:radial-gradient(1200px 600px at 20% -10%, #1a0f2e 0%, var(--bg) 60%);
         color:var(--fg); font:16px/1.6 system-ui, sans-serif; }
  main { max-width:720px; margin:0 auto; padding:64px 20px; }
  h1 { font-size:clamp(2.4rem, 8vw, 4rem); margin:0 0 8px; letter-spacing:.04em;
       text-shadow:0 0 18px var(--magenta), 0 0 40px var(--cyan); }
  p.tag { color:var(--muted); margin:0 0 32px; }
  a.btn { display:inline-block; padding:14px 28px; border:1px solid var(--cyan); color:var(--cyan);
          text-decoration:none; border-radius:6px; box-shadow:0 0 16px #19e3ff55; }
  a.btn:hover { background:#19e3ff22; }
  h2 { margin-top:48px; font-size:1.1rem; color:var(--magenta); }
  code { background:#14141f; padding:2px 6px; border-radius:4px; word-break:break-all; }
  ul { padding-left:1.2em; }
</style>
</head>
<body>
<main>
  <h1>GLASS HARBOR</h1>
  <p class="tag">A single-player cyberpunk action-RPG vertical slice. Rain, neon, and one very talkative crate.</p>

  <a class="btn" href="https://downloads.YOURDOMAIN.com/GlassHarbor-0.1.0-win64.zip">Download for Windows (v0.1.0)</a>

  <h2>SHA-256</h2>
  <p><code>PASTE_HASH_HERE</code></p>

  <h2>System requirements</h2>
  <ul>
    <li>Windows 10/11, 64-bit</li>
    <li>GPU: RTX 3060 class or better (target 1080p, 60 FPS)</li>
    <li>Free disk space: 10 GB</li>
  </ul>

  <h2>Notes</h2>
  <p>Early vertical slice. Expect rough edges. Extract the zip and run <code>GlassHarbor.exe</code>.</p>
</main>
</body>
</html>
```

## ۵. راه‌اندازی Cloudflare (یک‌بار)

1. پروژه‌ی Pages را بساز (از CLI): `npx wrangler pages project create glass-harbor --production-branch=main`
2. در داشبورد Cloudflare یک API Token با دسترسی **Cloudflare Pages — Edit** بساز.
3. در GitHub، در مخزن: Settings → Secrets and variables → Actions، دو secret بساز: `CLOUDFLARE_API_TOKEN` و `CLOUDFLARE_ACCOUNT_ID`.
4. در R2 یک bucket بساز (مثلاً `glass-harbor-builds`) و آن را به یک دامنه‌ی سفارشی وصل کن (مثلاً `downloads.yourdomain.com`). از آدرس `r2.dev` برای انتشار واقعی استفاده نکن، چون فقط برای تست است و محدودیت نرخ دارد.
5. در R2 یک API Token از نوع S3 (Access Key و Secret) برای آپلود بساز.

## ۶. آپلود بیلد روی R2 با rclone

برای فایل‌های چند گیگی از ابزار S3-سازگار مثل rclone استفاده کن، چون خودش آپلود چندبخشی (multipart) را انجام می‌دهد.

فایل `rclone.conf` (هرگز commit نکن):

```ini
[r2]
type = s3
provider = Cloudflare
access_key_id = YOUR_R2_ACCESS_KEY
secret_access_key = YOUR_R2_SECRET
endpoint = https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
acl = private
```

دستورها (PowerShell):

```powershell
rclone copy .\GlassHarbor-0.1.0-win64.zip r2:glass-harbor-builds --progress
Get-FileHash .\GlassHarbor-0.1.0-win64.zip -Algorithm SHA256
```

## ۷. چک‌لیست هر انتشار

1. بیلد Shipping بگیر و در یک پوشه‌ی تمیز تست کن (سه پایان، بدون ابزار دیباگ).
2. زیپ کن: `GlassHarbor-<version>-win64.zip`.
3. هش SHA-256 را حساب کن و فایل را روی R2 آپلود کن.
4. در `site/index.html` لینک و هش را عوض کن و روی `main` push کن. workflow خودش صفحه را deploy می‌کند.
5. لینک دانلود را از یک مرورگر جدید باز کن و فایل را دانلود و هش را مقایسه کن.
