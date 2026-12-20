"""Real temporary files, sparse boundaries, and synthetic release inventories."""

from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from tools import harbor
from tools.harbor_tools import web_package as web

WASM = b"\0asm\1\0\0\0"
MIME = "/*.wasm\n  Content-Type: application/wasm\n"
STOCK = """/*
  Cross-Origin-Resource-Policy: same-origin
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cache-Control: no-cache
"""


class PackageTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.root = self.home / "pages"
        self.root.mkdir()
        self.headers = self.root / "_headers"
        (self.root / "index.html").write_bytes(b"<title>Glass Harbor</title>")
        self.r2 = self.home / "r2"
        self.r2.mkdir()

    def check(self, **options):
        return web.inspect(self.root, **options)

    def fail_on(self, message, **options):
        report = self.check(**options)
        self.assertFalse(report["ok"])
        self.assertIn(message, "\n".join(report["errors"]))

    def sparse(self, name, size, tree=None):
        with ((tree or self.root) / name).open("wb") as stream:
            stream.truncate(size)

    def plan(self, data):
        (self.r2 / "r2-plan.json").write_text(json.dumps(data), encoding="utf-8")

    def test_no_empty_or_nonexistent_package(self):
        with self.assertRaises(ValueError):
            web.inspect(self.home / "absent")
        with self.assertRaises(ValueError):
            web.inspect(self.root / "index.html")
        (self.root / "index.html").unlink()
        self.fail_on("empty payload")

    def test_pages_size_boundary_exact_and_one_over(self):
        self.sparse("bundle.bin", 25 * web.MIB)
        self.assertTrue(self.check()["ok"])
        self.sparse("bundle.bin", 25 * web.MIB + 1)
        self.fail_on("25 MiB")

    def test_file_limit_including_nested_and_control_files(self):
        self.headers.write_text(MIME)
        (self.root / "sub").mkdir()
        (self.root / "sub/a").touch()
        self.assertEqual(self.check()["pages"]["files"], 3)
        # Exercise the production thresholds without making Windows create 20,001 files.
        for count in (20_000, 20_001):
            with patch.object(web, "_walk", return_value=((f"p/{i}.bin", 1) for i in range(count))):
                self.assertEqual(self.check()["ok"], count == 20_000)

    def test_start_budget_all_static_payloads_except_control(self):
        self.headers.write_text(MIME)
        first = self.check()["initial_bytes"]
        for n in range(4):
            self.sparse(f"chunk{n}", 16 * web.MIB - (first if not n else 0))
        self.assertEqual(self.check()["initial_bytes"], 64 * web.MIB)
        self.assertTrue(self.check()["ok"])
        (self.root / "extra").write_bytes(b"x")
        self.fail_on("initial download")

    def test_direct_and_compressed_wasm(self):
        (self.root / "game").mkdir()
        (self.root / "game/app.wasm").write_bytes(WASM)
        self.fail_on("application/wasm")
        self.headers.write_text("/elsewhere/*.wasm\n  Content-Type: application/wasm")
        self.fail_on("game/app.wasm")
        self.headers.write_text("/game/:name.wasm\n  content-type: APPLICATION/WASM")
        self.assertTrue(self.check()["ok"])
        for ext, encoding in ((".br", "br"), (".gz", "gzip")):
            asset = self.root / ("game/app.wasm" + ext)
            asset.write_bytes(b"synthetic compressed body")
            self.headers.write_text(MIME + "/*.wasm" + ext + "\n  Content-Type: application/wasm\n")
            self.fail_on("Content-Encoding")
            with self.headers.open("a") as stream:
                stream.write("  Content-Encoding: " + encoding + "\n")
            self.assertTrue(self.check()["ok"])
            asset.unlink()

    def test_incorrect_mime_conflicts_and_removals(self):
        (self.root / "demo.wasm").write_bytes(WASM)
        for rule in (MIME.replace("application/wasm", "text/plain"),
                     MIME + "/*\n  Content-Type: text/plain", MIME + MIME,
                     MIME + "/*\n  ! Content-Type"):
            self.headers.write_text(rule)
            self.fail_on("application/wasm")
        self.headers.write_text("/*\n  Content-Type: text/plain\n/demo.wasm\n  ! Content-Type\n" + MIME)
        self.assertTrue(self.check()["ok"])

    def test_header_rules_count_paths_and_line_lengths_include_indent(self):
        pair = "/page{}\n  X-Test: ok\n  X-Version: 4\n"
        self.headers.write_text("# comment\n\n" + "".join(pair.format(i) for i in range(100)))
        self.assertEqual(self.check()["pages"]["rules"], 100)
        self.assertTrue(self.check()["ok"])
        with self.headers.open("a") as stream:
            stream.write(pair.format(101))
        self.fail_on("101 rules")
        self.headers.write_text("/*\n  X: " + "a" * 1995)
        self.assertTrue(self.check()["ok"])
        self.headers.write_text("/*\n  X: " + "a" * 1996)
        self.fail_on("2000 characters")

    def test_malformed_headers_fail_closed(self):
        for rule in (" /no-path", "/a*b*\n  X: 1", "/missing", "/a\n  NO_COLON", "/a/:x/:x\n  OK: x"):
            with self.subTest(rule=rule):
                self.headers.write_text(rule)
                self.assertFalse(self.check()["ok"])

    def test_refuse_range_dependent_pages_and_debug_files(self):
        for name in ("data.uCaS", "data.utoc", "pack.pak.br", "a.symbols", "_worker.js", ".env",
                     "game.js.symbols.br", "game.map.gz", "debug.pdb.br"):
            path = self.root / name
            path.write_bytes(b"x")
            self.fail_on(name)
            path.unlink()

    def test_symlinks_not_followed(self):
        try:
            (self.root / "sub").symlink_to(self.r2, target_is_directory=True)
        except OSError:
            self.skipTest("No symlink support")
        with self.assertRaisesRegex(ValueError, "symlinks"):
            self.check()

    def test_strict_loader_needs_isolation_and_wasm(self):
        self.fail_on("no startup Wasm", stock=True)
        (self.root / "game.wasm").write_bytes(WASM)
        (self.root / "sw.js").write_text("// local")
        self.headers.write_text(MIME)
        self.fail_on("cross-origin-opener-policy", stock=True)
        self.headers.write_text(STOCK + MIME)
        self.assertTrue(self.check(stock=True)["ok"])
        self.headers.write_text(STOCK.replace("/*", "/index.html") + MIME)
        self.fail_on("/sw.js", stock=True)

    def test_stock_checks_every_same_origin_file_and_cache_override(self):
        (self.root / "game.wasm").write_bytes(WASM)
        (self.root / "bootstrap.js").write_text("// loader")
        (self.root / "immutable").mkdir()
        (self.root / "immutable/icon.ab456cef.svg").write_text("<svg/>")
        long_cache = "  Cache-Control: public, max-age=31536000, immutable\n"
        self.headers.write_text(STOCK + MIME + "/bootstrap.js\n  ! Cross-Origin-Resource-Policy")
        self.fail_on("/bootstrap.js: require Cross-Origin-Resource-Policy", stock=True)
        self.headers.write_text(STOCK + MIME + "/bootstrap.js\n  ! Cache-Control")
        self.fail_on("/bootstrap.js: revalidate", stock=True)
        self.headers.write_text(STOCK + MIME + "/immutable/*\n" + long_cache)
        self.fail_on("reserve immutable", stock=True)
        self.headers.write_text(STOCK + MIME + "/immutable/*\n  ! Cache-Control\n" + long_cache)
        self.assertTrue(self.check(stock=True)["ok"])

    def test_stock_rejects_empty_entry_or_module(self):
        (self.root / "index.html").write_bytes(b"")
        (self.root / "game.wasm").touch()
        self.headers.write_text(STOCK + MIME)
        self.fail_on("empty index.html", stock=True)
        self.fail_on("empty startup Wasm", stock=True)

    def test_phone_stock_requires_isolation_on_both_paths_and_module_mime(self):
        (self.root / "game.wasm").write_bytes(WASM)
        (self.root / "phone.html").write_text("course")
        (self.root / "page.mjs").write_text("export default 1")
        self.headers.write_text(STOCK + MIME)
        self.fail_on("/page.mjs: require Content-Type", stock=True)
        headers = STOCK + MIME + "/*.mjs\n  Content-Type: text/javascript\n"
        for entry in ("/phone", "/phone.html"):
            self.headers.write_text(headers + entry + "\n  ! Cross-Origin-Embedder-Policy")
            self.fail_on(entry + ": require cross-origin-embedder-policy", stock=True)
        self.headers.write_text(headers)
        self.assertTrue(self.check(stock=True)["ok"])

    def test_phone_cli_requires_both_content_variants(self):
        self.headers.write_text(STOCK + MIME)
        (self.root / "game.wasm").write_bytes(WASM)
        self.fail_on("astc: no dedicated", phone=True)
        common = {"type": "application/octet-stream", "start_reads": 1, "session_reads": 1, "range": True}
        files = {"stock.ucas": {**common, "variant": "bc"}}
        self.sparse("stock.ucas", 100, self.r2)
        self.plan(files)
        self.assertTrue(self.check(stock=True, r2=self.r2)["ok"])
        self.fail_on("astc: no dedicated", phone=True, r2=self.r2)
        self.sparse("phone.utoc", 100, self.r2)
        files["phone.utoc"] = {**common, "variant": "astc"}
        self.plan(files)
        self.fail_on("astc: no dedicated", phone=True, r2=self.r2)
        files["phone.ucas"] = {**common, "variant": "astc"}
        self.sparse("phone.ucas", 100, self.r2)
        self.plan(files)
        output = io.StringIO()
        with redirect_stdout(output), self.assertRaisesRegex(RuntimeError, "preflight"):
            harbor.main(["web-check", str(self.root), "--r2", str(self.r2), "--phone"])
        data = json.loads(output.getvalue())
        self.assertFalse(data["ok"])
        self.assertIn("phone.html", str(data["errors"]))
        self.assertEqual(data["r2_staging"]["declared_texture_variants"], ["astc", "bc"])

    def test_split_variants_use_larger_startup_and_shared_payload(self):
        common = {"type": "application/wasm", "encoding": "br", "variant": "common",
                  "start_reads": 1, "session_reads": 1}
        data = {"type": "application/octet-stream", "start_reads": 6, "session_reads": 31, "range": True}
        self.plan({"core.wasm.br": common, "phone.ucas": {**data, "variant": "astc"},
                   "desktop.ucas": {**data, "variant": "bc"}})
        self.headers.write_text(STOCK)
        for name, mib in (("core.wasm.br", 26), ("phone.ucas", 36), ("desktop.ucas", 34)):
            self.sparse(name, mib * web.MIB, self.r2)
        report = self.check(r2=self.r2, stock=True)
        self.assertTrue(report["ok"], report)
        self.assertEqual(report["initial_bytes"], self.check()["initial_bytes"] + 62 * web.MIB)
        self.assertEqual(report["projected_sessions_per_month"], 250_000)
        self.sparse("desktop.ucas", 39 * web.MIB, self.r2)
        self.fail_on("bc: initial download", r2=self.r2)

    def test_r2_streamed_bytes_not_in_boot_but_reads_count(self):
        obj = {"variant": "common", "type": "application/octet-stream", "range": True,
               "start_reads": 0, "session_reads": 8}
        self.sparse("later.pak", 110 * web.MIB, self.r2)
        self.plan({"later.pak": obj})
        self.assertTrue(self.check(r2=self.r2)["ok"])
        self.plan({"later.pak": {**obj, "session_reads": 33}})
        self.fail_on("R2 reads", r2=self.r2)
        self.plan({"later.pak": {**obj, "session_reads": 9, "start_reads": 9}})
        self.fail_on("R2 reads", r2=self.r2)
        self.plan({"later.pak": {**obj, "range": False}})
        self.fail_on("206", r2=self.r2)

    def test_r2_rejects_missing_entries_bad_metadata_and_reused_root(self):
        self.sparse("game.wasm", 32, self.r2)
        entry = {"variant": "astc", "start_reads": 1, "session_reads": 1, "type": "text/plain"}
        with self.assertRaisesRegex(ValueError, "separate trees"):
            self.check(r2=self.home)
        with self.assertRaisesRegex(ValueError, "r2-plan"):
            self.check(r2=self.r2)
        self.plan({"game.wasm": entry})
        self.fail_on("application/wasm", r2=self.r2)
        self.plan({"typo.wasm": entry})
        self.fail_on("inventory mismatch", r2=self.r2)
        self.plan({"game.wasm": {**entry, "start_reads": True}})
        with self.assertRaisesRegex(ValueError, "start_reads"):
            self.check(r2=self.r2)

    def test_cli_reports_errors_and_exits_nonzero(self):
        (self.root / "game.wasm").write_bytes(WASM)
        out = io.StringIO()
        with redirect_stdout(out), self.assertRaises(RuntimeError):
            harbor.main(["web-check", str(self.root)])
        self.assertFalse(json.loads(out.getvalue())["ok"])
