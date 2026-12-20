"""Static study generation never writes to the project or requires a network."""

from contextlib import redirect_stdout
import csv
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from tools import harbor
from tools.harbor_tools import launcher, phone_bundle, phone_perf, phone_review, touch, web_package


class StudyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.row = self.folder / "Docs/Reference/01-Lantern-Row.png"
        self.row.parent.mkdir(parents=True)
        self.row.write_bytes(b"\x89PNG\r\n\x1a\nsynthetic")
        setup = patch.object(phone_review, "ROOT", self.folder)
        setup.start()
        self.addCleanup(setup.stop)

    def test_command_creates_only_a_local_study_and_empty_capture_sheets(self):
        runs = self.folder / "runs"
        with patch.object(launcher, "SAVED", runs), redirect_stdout(io.StringIO()):
            harbor.main(["phone-review"])
        run, = runs.iterdir()
        self.assertEqual({p.name for p in run.iterdir()},
                         {"touch.json", "phone.html", "frames.csv", "memory.csv", "device-log.csv"})
        data = json.loads((run / "touch.json").read_text())
        self.assertEqual(data, json.loads(json.dumps(touch.spec())))
        html = (run / "phone.html").read_text(encoding="utf-8")
        self.assertIn("data:image/png;base64", html)
        self.assertIn(json.dumps(data, separators=(",", ":")), html)
        self.assertNotIn("<script src=", html)
        self.assertNotIn("/*APP*/", html)
        self.assertIn("const checkModule = null", html)
        with (run / "device-log.csv").open(encoding="utf-8-sig", newline="") as file:
            columns, *rows = csv.reader(file)
        self.assertEqual(columns, ["Phase", "Record", "Galaxy S24 FE",
                                   "iPhone 15 Pro or newer", "Notes or evidence path"])
        self.assertTrue(all(len(row) == len(columns) and not any(row[2:]) for row in rows))
        with self.assertRaisesRegex(ValueError, "at least one"):
            phone_perf.analyze(run / "frames.csv", memory=run / "memory.csv")

    def test_standalone_diagnostic_is_opt_in(self):
        with patch.object(phone_review, "compile_check", return_value="dGVzdA==") as compile_module:
            phone_review.render()
            compile_module.assert_not_called()
            self.assertIn('const checkModule = "dGVzdA=="', phone_review.render(wasm_check=True))
            compile_module.assert_called_once()

    def test_pages_zip_has_root_entry_and_no_private_run_files(self):
        runs = self.folder / "runs"
        with patch.object(launcher, "SAVED", runs), redirect_stdout(io.StringIO()):
            harbor.main(["phone-review", "--pages-zip"])
        run, = runs.iterdir()
        package, = run.glob("*.zip")
        pages = self.folder / "extracted"
        with ZipFile(package) as site:
            self.assertCountEqual(site.namelist(), ["index.html", "_headers", "404.html", "SHA256SUMS.txt"])
            self.assertEqual(site.read("index.html"), (run / "phone.html").read_bytes())
            self.assertIn(b"Touch study", site.read("index.html"))
            self.assertIn(b'href="/"', site.read("404.html"))
            self.assertIn(b"Cross-Origin-Embedder-Policy: require-corp", site.read("_headers"))
            site.extractall(pages)
        self.assertEqual(package.with_suffix(".zip.sha256").read_text().split()[0],
                         hashlib.sha256(package.read_bytes()).hexdigest())
        self.assertTrue(web_package.inspect(pages)["ok"])
        self.assertFalse(web_package.inspect(pages, phone=True)["ok"])

    def test_pages_zip_can_include_the_offline_wasm_diagnostic(self):
        runs = self.folder / "runs"
        with patch.object(launcher, "SAVED", runs), redirect_stdout(io.StringIO()), \
                patch.object(phone_review, "compile_check", return_value="dGVzdA==") as compile_check:
            harbor.main(["phone-review", "--pages-zip", "--wasm-check"])
        compile_check.assert_called_once()
        with ZipFile(next(runs.glob("*/*.zip"))) as site:
            self.assertIn(b'const checkModule = "dGVzdA=="', site.read("index.html"))

    def test_pages_zip_rejects_empty_and_oversize_assets_before_writing(self):
        with patch.object(phone_bundle, "MAX_ASSET", 4):
            for value in (b"", b"12345"):
                with self.assertRaisesRegex(ValueError, "25 MiB"):
                    phone_bundle.study_pages(self.folder, value)
        self.assertFalse(list(self.folder.glob("*.zip*")))

    def test_wrong_sdk_never_compiles_the_optional_check(self):
        with patch("subprocess.check_output", return_value="em++ 6.0.100"), patch("subprocess.run") as invoke:
            with self.assertRaisesRegex(RuntimeError, "Emscripten"):
                phone_review.compile_check()
            invoke.assert_not_called()

    def test_optional_wasm_check_uses_resolved_windows_compiler_and_discards_output(self):
        compiler = r"C:\QA tools\emsdk\em++.bat"

        def compile_driver(args, check):
            self.assertTrue(check)
            self.assertEqual(args[0], compiler)
            self.assertIn("-sMEMORY64=2", args)
            self.assertIn("-sSTANDALONE_WASM", args)
            self.target = Path(args[-1])
            self.target.write_bytes(b"test")

        with patch("shutil.which", return_value=compiler), \
                patch("subprocess.check_output", return_value="emcc 6.0.10 (fixture)") as version, \
                patch("subprocess.run", side_effect=compile_driver):
            self.assertEqual(phone_review.compile_check(), "dGVzdA==")
        version.assert_called_once_with([compiler, "--version"], text=True)
        self.assertFalse(self.target.exists())

    def test_lfs_pointer_is_not_packaged_as_an_image(self):
        self.row.write_bytes(b"version https://git-lfs.github.com/spec/v1\n")
        with self.assertRaisesRegex(ValueError, "git lfs pull"):
            phone_review.render()

    def test_browser_controls_share_the_layout_and_legal_target_sizes(self):
        data = touch.spec()
        for size, layers in data["sizes"].items():
            for deck in layers:
                rects = touch.layout(526, 302, size=size, deck=deck)
                for i, a in enumerate(rects):
                    for b in rects[i+1:]:
                        self.assertGreaterEqual(max(a.x-b.right, b.x-a.right, a.y-b.bottom,
                                                    b.y-a.bottom), 8, (a, b))
