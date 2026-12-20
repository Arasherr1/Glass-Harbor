"""The GitHub checkout must already contain a working, isolated control study."""

import base64
import hashlib
import json
import re
import unittest

from tools.harbor_tools import web_package, worker_site


class WorkerSiteTests(unittest.TestCase):
    def test_default_worker_and_future_pages_have_separate_roots(self):
        root = worker_site.SITE.parent
        config = json.loads((root / "wrangler.jsonc").read_text(encoding="utf-8"))
        self.assertEqual(config["name"], "glass-harbor")
        self.assertRegex(config["compatibility_date"], r"^\d{4}-\d{2}-\d{2}$")
        self.assertEqual(config["assets"], {"directory": "./site", "not_found_handling": "404-page"})
        self.assertFalse({"pages_build_output_dir", "build", "main"} & config.keys())
        pages = json.loads((root / "wrangler.pages.jsonc").read_text(encoding="utf-8"))
        self.assertEqual(pages["pages_build_output_dir"], "./Packaged/Web/Pages")
        self.assertNotIn("assets", pages)

    def test_assets_are_available_without_lfs_and_exclude_source(self):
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
