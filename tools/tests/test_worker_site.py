"""Publish the mobile campaign only. The earlier control study stays reproducible in isolation."""

import base64
import hashlib
import json
import re
import unittest

from tools.harbor_tools import web_package, worker_site


class WorkerSiteTests(unittest.TestCase):
    def test_default_worker_and_future_pages_have_separate_roots(self):
        root = worker_site.SITE.parent
        source = (root / "wrangler.jsonc").read_text(encoding="utf-8")
        config = json.loads(re.sub(r"(?m)^\s*//.*$", "", source))
        self.assertEqual(config["name"], "glass-harbor")
        self.assertRegex(config["compatibility_date"], r"^\d{4}-\d{2}-\d{2}$")
        self.assertEqual(config["assets"], {"directory": "./Mobile/site", "binding": "ASSETS",
                                            "not_found_handling": "404-page",
                                            "run_worker_first": ["/api/*"]})
        self.assertEqual(config["main"], "./worker/chat.mjs")
        self.assertTrue((root / config["main"]).is_file())
        # Connected PRs run wrangler preview. They must share production's isolated asset root.
        self.assertEqual(config["previews"], {})
        self.assertFalse({"pages_build_output_dir", "build"} & config.keys())
        pages = json.loads((root / "wrangler.pages.jsonc").read_text(encoding="utf-8"))
        self.assertEqual(pages["pages_build_output_dir"], "./Packaged/Web/Pages")
        self.assertNotIn("assets", pages)

    def test_mobile_site_is_an_isolated_playable_export(self):
        base = worker_site.SITE.parent / "Mobile"
        public = base / "site"
        names = {"gh-192.png", "gh-512.png", "harbor.svg", "manifest.webmanifest", "sw.js",
                 "index.html", "404.html"}
        self.assertEqual({f.name for f in public.iterdir()}, names | {".assetsignore", "_headers"})
        rules = (public / ".assetsignore").read_text(encoding="utf-8").splitlines()
        self.assertEqual(rules[0], "*")
        self.assertEqual(set(rules[1:]), {"!" + name for name in names})
        html = (public / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="glass-harbor-game"', html)
        self.assertIn('id="world"', html)
        self.assertIn("Kettle & Static", html)
        self.assertIn("Play on your phone", html)
        self.assertIn("glass-harbor-mobile-v1", html)
        self.assertNotIn("Touch study", html)
        self.assertNotIn("Input preview", html)
        self.assertNotIn("window.harbor", html)
        self.assertNotIn('src="/src/', html)
        self.assertEqual(html.count("data:image/webp;base64,"), 2)
        self.assertLess(sum(f.stat().st_size for f in public.iterdir()), 5*1024*1024)
        manifest = json.loads((public / "manifest.webmanifest").read_text(encoding="utf-8"))
        self.assertEqual(manifest["orientation"], "landscape")
        self.assertEqual(manifest["display"], "standalone")
        self.assertEqual(manifest["start_url"], "./")
        for icon in manifest["icons"]:
            png = (public / icon["src"]).read_bytes()
            self.assertTrue(png.startswith(b"\x89PNG\r\n\x1a\n"))
        self.assertEqual((public / "404.html").read_bytes(), (base / "static/404.html").read_bytes())
        scripts = re.findall(r"<script\b[^>]*>(.*?)</script>", html, re.S)
        self.assertEqual(len(scripts), 1)

        def digest(data):
            return base64.b64encode(hashlib.sha256(data).digest()).decode("ascii")

        headers = (base / "static/_headers").read_text(encoding="utf-8")
        headers = headers.replace("__SCRIPT_HASH__", digest(scripts[0].encode()))
        self.assertIn("no-cache", headers)
        self.assertIn("script-src 'self' 'sha256-", headers)
        self.assertNotIn("'unsafe-inline'", headers.split("script-src", 1)[1].split(";")[0])
        self.assertEqual((public / "_headers").read_bytes(), headers.encode())
        sw_template = (base / "scripts" / "worker.js").read_text(encoding="utf-8")
        files = [(public / name).read_bytes() for name in
                 ("index.html", "manifest.webmanifest", "gh-192.png", "gh-512.png", "harbor.svg")]
        version = hashlib.sha256(b"".join(files) + sw_template.encode() + headers.encode()).hexdigest()[:16]
        hashes = json.dumps(["sha256-" + digest(f) for f in files], separators=(",", ":"))
        self.assertEqual((public / "sw.js").read_text(encoding="utf-8"),
                         sw_template.replace("__VERSION__", version).replace("__INTEGRITY__", hashes))

    def test_archived_study_assets_are_available_without_lfs_and_exclude_source(self):
        site = worker_site.SITE
        rules = (site / ".assetsignore").read_text(encoding="utf-8").splitlines()
        self.assertEqual(rules, ["*", "!index.html", "!404.html", "!lantern-row.webp"])
        art = (site / worker_site.ART).read_bytes()
        self.assertEqual(art[8:16], b"WEBPVP8L")
        self.assertEqual(hashlib.sha256(art).hexdigest(),
                         "336e69054f8674f413754b7f4f84871f9e61276fa6be004857fd2950eaa1ec43")
        self.assertTrue(web_package.inspect(site)["ok"])
        self.assertFalse(web_package.inspect(site, phone=True)["ok"])

    def test_tracked_study_matches_current_sources_and_includes_diagnostic(self):
        site = worker_site.SITE
        html = (site / "index.html").read_text(encoding="utf-8")
        self.assertIn('src="lantern-row.webp"', html)
        self.assertIn("Touch study", html)
        match = re.search(r'const checkModule = "([A-Za-z0-9+/=]+)"', html)
        self.assertIsNotNone(match)
        module = base64.b64decode(match[1], validate=True)
        self.assertTrue(module.startswith(b"\0asm\1\0\0\0"))
        self.assertIn(b"PhoneCheck", module)
        for name, expected in worker_site.render(match[1]).items():
            self.assertEqual((site / name).read_bytes(), expected,
                             "Refresh the tracked study with python3 -B -m tools.harbor_tools.worker_site")
