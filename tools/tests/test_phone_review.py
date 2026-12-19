"""Static study generation never writes to the project or requires a network."""

from contextlib import redirect_stdout
import csv
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from tools import harbor
from tools.harbor_tools import launcher, phone_perf, phone_review, touch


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
        with (run / "device-log.csv").open(encoding="utf-8-sig", newline="") as file:
            columns, *rows = csv.reader(file)
        self.assertIn("Galaxy S24 FE", columns)
        self.assertTrue(all(len(row) == len(columns) and not any(row[2:]) for row in rows))
        with self.assertRaisesRegex(ValueError, "at least one"):
            phone_perf.analyze(run / "frames.csv", memory=run / "memory.csv")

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
