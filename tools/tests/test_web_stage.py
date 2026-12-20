"""Offline Quay cook, per-device route and artifact regression tests."""

from contextlib import redirect_stdout
import gzip
import io
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from tools import harbor
from tools.harbor_tools import phone_bundle, quay_stage, web_package, web_stage
from tools.harbor_tools.launcher import write_json
from tools.tests.quay_fixture import MODULE, raw_stage, finish

HOST = "https://assets.example.org"


class StageTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="Quay test ")
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        self.run_dir = self.base / "Engine output"
        self.stage = raw_stage(self.run_dir)
        self.output = self.base / "Web"
        self.pages = self.output / "Pages"
        self.r2 = self.output / "R2"
        self.plan = self.r2 / "r2-plan.json"

    def build(self, reads=None):
        finish(self.run_dir)
        return web_stage.stage_release(self.run_dir, self.output, HOST, reads)

    def inspect(self):
        return web_package.inspect(self.pages, r2=self.r2, phone=True)

    def test_cli_builds_separate_complete_trees(self):
        finish(self.run_dir)
        stdout = io.StringIO()
        with redirect_stdout(stdout):
            harbor.main(["web-stage", str(self.run_dir), "--r2-origin", HOST, "--output", str(self.output)])
        result = json.loads(stdout.getvalue())
        self.assertTrue(result["ok"])
        self.assertFalse(result["deployed"])
        self.assertFalse(result["device_verified"])
        self.assertFalse(result["delivery_verified"])
        self.assertIsNone(result["projected_sessions_per_month"])
        self.assertEqual(result["routes"]["astc"]["start_reads"], 3)
        self.assertFalse(list(self.pages.rglob("*.ucas")))
        self.assertFalse((self.pages / "r2-plan.json").exists())
        self.assertEqual((self.stage / "index.html").read_bytes(), (self.pages / "index.html").read_bytes())
        self.assertIn("/mobile/data.ucas https://", (self.pages / "_redirects").read_text())
        self.assertIn("404.html", {p.name for p in self.pages.iterdir()})
        for k, meta in quay_stage.read_json(self.plan).items():
            self.assertEqual((self.r2 / k).read_bytes(), (self.stage / meta["source"]).read_bytes())
            self.assertEqual(meta["sha256"], quay_stage.sha256(self.r2 / k))
        self.assertTrue(self.inspect()["ok"])

    def test_loader_must_use_resolvable_local_scripts(self):
        for line in ("<title>No script</title>", "<script src='gone.js'></script>",
                     '<script src="https://other.example/file.js"></script>'):
            (self.stage / "index.html").write_text(line)
            with self.subTest(line=line), self.assertRaisesRegex(ValueError, "loader|index.html|reference"):
                finish(self.run_dir)
            self.assertFalse((self.stage / "phone.html").exists())

    def test_reject_invalid_and_empty_modules_without_execution(self):
        for data in (b"", b"not a module", MODULE[:8], MODULE[:-1]):
            (self.stage / "game.wasm").write_bytes(data)
            with self.subTest(length=len(data)), self.assertRaisesRegex(ValueError, "empty|invalid Wasm"):
                finish(self.run_dir)

    def test_byte_identity_over_filename(self):
        (self.stage / "mobile/data.ucas").write_bytes(b"bc fixture")
        with self.assertRaisesRegex(ValueError, "distinct ASTC"):
            finish(self.run_dir)
        (self.stage / "mobile/data.ucas").write_bytes(b"unmatched")
        with self.assertRaisesRegex(ValueError, "either UAT"):
            finish(self.run_dir)
        (self.stage / "mobile/data.ucas").write_bytes(b"astc fixture")
        (self.stage / "desktop/game.ucas").unlink()
        with self.assertRaisesRegex(ValueError, "distinct BC"):
            finish(self.run_dir)

    def test_missing_engine_evidence_blocks_staging(self):
        with self.assertRaisesRegex(ValueError, "quay-stage"):
            web_stage.stage_release(self.run_dir, self.output, HOST)
        finish(self.run_dir)
        report = self.run_dir / "engine.json"
        write_json(report, {**quay_stage.read_json(report), "sdk_verified": False})
        with self.assertRaisesRegex(ValueError, "Shipping cook"):
            web_stage.stage_release(self.run_dir, self.output, HOST)
        self.assertFalse(self.output.exists())

    def test_stale_cook_and_source_only_tree_are_rejected(self):
        finish(self.run_dir)
        (self.stage / "mobile/data.ucas").write_bytes(b"altered")
        with self.assertRaisesRegex(ValueError, "changed"):
            web_stage.stage_release(self.run_dir, self.output, HOST)
        with self.assertRaisesRegex(ValueError, "changed"):
            phone_bundle.bundle(self.run_dir)
        self.assertFalse(self.output.exists())
        self.assertFalse(list(self.run_dir.glob("*.zip")))

    def test_private_files_never_copied(self):
        for name in ("cook.log", "engine.ini", "game.pdb", "x.key", ".dev.vars.staging",
                     "crash.symbols.br", "serve.py", "build.exe", ".env", "loader.map.gz"):
            f = self.stage / name
            f.write_text("private test")
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, "non-runtime"):
                finish(self.run_dir)
            f.unlink()
        self.assertFalse((self.run_dir / quay_stage.RECEIPT).exists())

    def test_no_clobber_or_recursion(self):
        finish(self.run_dir)
        self.output.mkdir()
        marker = self.output / "keep.txt"
        marker.write_text("previous")
        for path in (self.output, self.stage / "subdirectory", self.run_dir):
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "new --output"):
                web_stage.stage_release(self.run_dir, path, HOST)
        self.assertEqual(marker.read_text(), "previous")

    def test_endpoint_is_an_origin_and_never_a_command_or_key(self):
        for host in ("http://insecure.example", HOST + "?q=data", HOST + "/prefix", HOST + "#frag",
                     "https://user@host.example", "https://foo.example\n/redirect","//assets.example"):
            with self.subTest(host=host), self.assertRaisesRegex(ValueError, "HTTPS"):
                web_stage.origin(host)
        self.assertEqual(web_stage.origin(HOST + "/"), HOST)

    def test_budget_failure_never_exposes_partial_site(self):
        reads = self.base / "reads.json"
        names = ("game.wasm", "mobile/data.ucas", "desktop/game.ucas", "global.pak")
        write_json(reads, {k: {"start_reads": 1, "session_reads": 31 if k.startswith("mobile") else 1}
                           for k in names})
        result = self.build(reads)
        self.assertFalse(result["ok"])
        self.assertEqual(result["routes"]["astc"]["session_reads"], 33)
        self.assertIn("R2 reads", " ".join(result["errors"]))
        self.assertFalse(self.output.exists())
        self.assertFalse(list(self.base.glob(".quay-*")))

    def test_supplied_reads_must_cover_every_logical_asset(self):
        reads = self.base / "reads.json"
        write_json(reads, {"game.wasm": {"start_reads": 1, "session_reads": 1}})
        with self.assertRaisesRegex(ValueError, "each logical file"):
            self.build(reads)
        self.assertFalse(self.output.exists())

    def test_cors_draft_uses_the_game_origin_only_and_read_counts_round_trip(self):
        finish(self.run_dir)
        game = "https://game.example.org"
        reads = self.base / "requests.json"
        names = ("game.wasm", "mobile/data.ucas", "desktop/game.ucas", "global.pak")
        write_json(reads, {k: {"start_reads": 2, "session_reads": 5} for k in names})
        result = web_stage.stage_release(self.run_dir, self.output, HOST, reads, game)
        self.assertTrue(result["ok"])
        self.assertEqual(result["request_counts"], "supplied")
        self.assertEqual(result["routes"]["astc"]["session_reads"], 15)
        self.assertEqual(result["projected_sessions_per_month"], 8_000_000 // 15)
        self.assertEqual(result, self.inspect())
        path = self.output / "r2-cors.json"
        rule, = json.loads(path.read_text())
        self.assertEqual(rule["AllowedOrigins"], [game])
        self.assertEqual(rule["AllowedMethods"], ["GET", "HEAD"])
        self.assertIn("Range", rule["AllowedHeaders"])
        self.assertIn("Content-Range", rule["ExposeHeaders"])
        path.write_text('[{"AllowedOrigins":["*"]}]')
        self.assertIn("CORS", str(self.inspect()["errors"]))

    def test_invalid_asset_origin_or_redirect_rule_cannot_escape(self):
        with self.assertRaisesRegex(ValueError, "distinct origins"):
            web_stage.stage_release(self.run_dir, self.output, HOST, pages_origin=HOST)
        with self.assertRaisesRegex(ValueError, "redirect limits"):
            web_stage.redirects(HOST, {"x" * 1001: {"source": "game.wasm"}})
        with self.assertRaisesRegex(ValueError, "redirect limits"):
            web_stage.redirects(HOST, {str(i): {"source": str(i)} for i in range(2001)})

    def test_unprepared_checkout_has_actionable_failure(self):
        with self.assertRaisesRegex(RuntimeError, "phone-build --cook on Windows UE 5.9"):
            harbor.main(["web-check", str(self.pages), "--r2", str(self.r2), "--phone"])

    def test_compressed_wasm_must_decode_to_same_checked_module(self):
        (self.stage / "game.wasm.gz").write_bytes(gzip.compress(MODULE))
        (self.stage / "mobile/data.ucas.br").write_bytes(b"ignored compressed range")
        self.assertTrue(self.build()["ok"])
        data = quay_stage.read_json(self.plan)
        wasm, = [obj for obj in data.values() if obj["source"] == "game.wasm"]
        self.assertEqual(wasm["encoding"], "gzip")
        self.assertEqual(wasm["type"], "application/wasm")
        self.assertFalse(list(self.r2.rglob("*.ucas.br")))

    def test_wrong_brotli_fails_closed(self):
        (self.stage / "game.wasm.br").write_bytes(b"not brotli")
        result = self.build()
        self.assertFalse(result["ok"])
        self.assertFalse(self.output.exists())

    def test_detect_incomplete_and_modified_web_tree(self):
        self.assertTrue(self.build()["ok"])
        for name in ("phone.html", "phone/controls.mjs", "phone/controls.css", "phone/page.mjs",
                     "phone/manifest.json", "game.js", "sw.js", "_redirects", "404.html"):
            f = self.pages / name
            saved = f.read_bytes()
            f.unlink()
            with self.subTest(name=name):
                self.assertFalse(self.inspect()["ok"])
            f.write_bytes(saved)
        entry = self.pages / "_redirects"
        entry.write_text(entry.read_text().replace("mobile/data", "desktop/data"))
        self.assertIn("redirects", str(self.inspect()["errors"]))

    def test_reject_tampered_payload_and_wrong_lane(self):
        self.assertTrue(self.build()["ok"])
        data = quay_stage.read_json(self.plan)
        key, = [k for k, v in data.items() if v["variant"] == "astc"]
        data[key]["variant"] = "bc"
        write_json(self.plan, data)
        self.assertFalse(self.inspect()["ok"])
        data[key]["variant"] = "astc"
        write_json(self.plan, data)
        (self.r2 / key).write_bytes(b"same size xx")
        self.assertIn("damaged R2", str(self.inspect()["errors"]))

    def test_missing_or_single_texture_contract_rejected(self):
        self.assertTrue(self.build()["ok"])
        layout = self.pages / "phone/manifest.json"
        cfg = quay_stage.read_json(layout)
        for sets in (["bc"], [], ["astc", "bc", "test"]):
            write_json(layout, {**cfg, "textureSets": sets})
            self.assertIn("manifest.json", str(self.inspect()["errors"]))

    def test_bundle_requires_cook(self):
        with self.assertRaisesRegex(ValueError, "--cook"):
            harbor.main(["phone-build", "--prepare", "--bundle"])


class HandoffTests(unittest.TestCase):
    def test_qa_guide_works_without_lfs_but_source_kit_requires_art(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            docs = root / "Docs"
            (docs / "Reference").mkdir(parents=True)
            (docs / "QUAY_PHONE.html").write_bytes((phone_bundle.ROOT / "Docs/QUAY_PHONE.html").read_bytes())
            (docs / "Reference/01-Lantern-Row.png").write_bytes(b"version https://git-lfs.github.com/spec/v1")
            with patch.object(phone_bundle, "ROOT", root):
                page = phone_bundle._checklist(require_art=False)
                self.assertIn(b"Galaxy S24 FE", page)
                self.assertEqual(page.count(b'type="checkbox"'), 6)
                self.assertNotIn(b"<img", page)
                self.assertNotIn(b"concept art", page)
                with self.assertRaisesRegex(ValueError, "git lfs pull"):
                    phone_bundle._checklist(require_art=True)

    def test_kit_copies_only_committed_source_and_paths_are_portable(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "project"
            root.mkdir()
            def git(*args):
                subprocess.run(["git", *args], cwd=root, check=True, capture_output=True)
            git("init", "-q")
            (root / "README.md").write_text("fixture")
            (root / "Docs").mkdir()
            (root / "Docs/GDD.md").write_text("docs")
            (root / "Docs/QUAY_PHONE.html").write_text('<img src="Reference/01-Lantern-Row.png">')
            (root / "Docs/Reference").mkdir()
            (root / "Docs/Reference/01-Lantern-Row.png").write_bytes(b"\x89PNG\r\n\x1a\nfixture")
            git("add", "README.md", "Docs")
            git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.org", "commit", "-m", "fixture")
            (root / "Docs/debug.log").write_text("must stay private")
            with patch.object(phone_bundle, "ROOT", root):
                checksums = []
                for i in range(2):
                    out = root / str(i)
                    out.mkdir()
                    with redirect_stdout(io.StringIO()):
                        kit = phone_bundle.handoff(out)
                    form, = out.glob("*.html")
                    self.assertIn("data:image/png;base64,", form.read_text())
                    checksums.append(quay_stage.sha256(kit))
                    with ZipFile(kit) as z:
                        self.assertIn("Docs/GDD.md", z.namelist())
                        self.assertFalse(json.loads(z.read("handoff.json"))["cooked"])
                        self.assertNotIn("Docs/debug.log", z.namelist())
                        self.assertIn("SHA256SUMS.txt", z.namelist())
                    self.assertIn(checksums[-1], kit.with_suffix(".zip.sha256").read_text())
                self.assertEqual(checksums[0], checksums[1])
                (root / "README.md").write_text("dirty")
                with self.assertRaisesRegex(ValueError, "tracked edits"):
                    phone_bundle.handoff(root)
