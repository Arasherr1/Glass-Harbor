"""Run from the project root with python -B -m unittest discover -s tools/tests."""

from configparser import ConfigParser
import json
import os
from pathlib import Path
import runpy
import struct
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch
import zlib

from tools import editor_smoke as smoke


def png_fixture(width=1280, height=720, blank=False):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    raw = bytearray((1 + width * 4) * height)
    if not blank:
        raw[-3] = 128
    pixels = zlib.compress(raw)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) +
            chunk(b"IDAT", pixels) + chunk(b"IEND", b""))


class SmokeTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=smoke.ROOT, prefix="fixture with spaces ")
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.log = self.folder / "editor.log"
        self.image = self.folder / "viewport.png"
        self.log.write_text(f"LogPython: GlassHarbor smoke complete | {self.folder.name}\n")

    def test_project_wiring(self):
        project = json.loads(smoke.PROJECT.read_text())
        self.assertEqual([m["Name"] for m in project["Modules"] if m["Type"] == "Runtime"], ["GlassHarbor"])
        fixture = next(m for m in project["Modules"] if m["Name"] == "GlassHarborTests")
        self.assertEqual(fixture["Type"], "UncookedOnly")
        self.assertEqual(fixture["TargetAllowList"], ["Editor"])
        self.assertNotIn("GlassHarborTests", (smoke.ROOT / "Source/GlassHarbor.Target.cs").read_text())
        self.assertIn("GlassHarborTests", (smoke.ROOT / "Source/GlassHarborEditor.Target.cs").read_text())
        self.assertIn('DirectoriesToNeverCook=(Path="/Game/GH_TestMaps")',
                      (smoke.ROOT / "Config/DefaultGame.ini").read_text())
        for plugin in ("PythonScriptPlugin", "EditorScriptingUtilities"):
            settings = next(p for p in project["Plugins"] if p["Name"] == plugin)
            self.assertTrue(settings["Enabled"])
            self.assertIn("Editor", settings["TargetAllowList"])
        self.assertIn("EditorStartupMap=" + smoke.MAP, (smoke.ROOT / "Config/DefaultEngine.ini").read_text())

    def test_windows_commands(self):
        build, editor = smoke.commands(self.folder, self.folder, "win32")
        self.assertEqual(build[1:4], ["GlassHarborEditor", "Win64", "Development"])
        self.assertEqual(Path(editor[0]).name, "UnrealEditor-Cmd.exe")
        self.assertIn(f"-abslog={self.log}", editor)
        self.assertIn(f"-ExecutePythonScript={smoke.SCRIPT}", editor)
        self.assertIn(str(smoke.PROJECT), editor)
        self.assertNotIn("-nullrhi", editor)
        self.assertIn(f'-abslog="{self.log}"', smoke.editor_invocation(editor, "win32"))
        self.assertEqual(smoke.editor_invocation(editor, "linux"), editor)

    def test_game_title(self):
        config = ConfigParser()
        config.read(smoke.ROOT / "Config/DefaultGame.ini", encoding="utf-8")
        project = config["/Script/EngineSettings.GeneralProjectSettings"]
        self.assertEqual(project["ProjectName"], "Glass Harbor")
        self.assertRegex(project["ProjectDisplayedTitle"], r'^NSLOCTEXT\("[^"]+",\s*"[^"]+",\s*"Glass Harbor"\)$')

    def test_current_evidence(self):
        self.image.write_bytes(png_fixture())
        self.assertEqual(smoke.verify(self.folder), self.image)

    def test_old_log_cannot_pass(self):
        self.image.write_bytes(png_fixture())
        self.log.write_text("GlassHarbor smoke complete | run-previous")
        with self.assertRaisesRegex(RuntimeError, "did not confirm"):
            smoke.verify(self.folder)

    def test_missing_capture(self):
        with self.assertRaises(FileNotFoundError):
            smoke.verify(self.folder)

    def test_invalid_capture(self):
        png = png_fixture()
        for name, content in (("truncated", png[:-4]), ("size", png_fixture(640)),
                              ("empty", png[:33] + png[-12:]),
                              ("corrupt", png[:-1] + b"\0")):
            with self.subTest(name=name), self.assertRaises(RuntimeError):
                self.image.write_bytes(content)
                smoke.verify(self.folder)

    def test_flat_rgb_with_png_filters(self):
        # Two pixels of RGB(7,7,7) per row with each horizontal/vertical filter.
        for method, (a, b, c, d) in enumerate(((7, 7, 7, 7), (7, 0, 7, 0), (7, 7, 0, 0),
                                               (7, 4, 4, 0), (7, 0, 0, 0))):
            with self.subTest(filter=method):
                data = bytes([method] + [a]*3 + [b]*3 + [method] + [c]*3 + [d]*3)
                self.assertTrue(smoke.uniform_rgb(data, 2, 3))
                self.assertFalse(smoke.uniform_rgb(data[:-1] + b"\x22", 2, 3))
        self.image.write_bytes(png_fixture(1920, 1080, blank=True))
        with self.assertRaisesRegex(RuntimeError, "Blank viewport"):
            smoke.check_png(self.image, (1920, 1080))
        self.image.write_bytes(png_fixture(1920, 1080))
        smoke.check_png(self.image, (1920, 1080))

    def run_script(self, world=smoke.MAP):
        self.ue = Mock()
        self.ue.Paths.get_project_file_path.return_value = str(smoke.PROJECT)
        editor = self.ue.get_editor_subsystem.return_value
        editor.get_editor_world.return_value.get_path_name.return_value = world + ".World"
        env = dict(GLASS_HARBOR_SMOKE_MAP=smoke.MAP, GLASS_HARBOR_SMOKE_DIR=str(self.folder))
        with patch.dict(sys.modules, unreal=self.ue), patch.dict(os.environ, env):
            runpy.run_path(str(smoke.SCRIPT))

    def test_fallback_map_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "Unexpected map"):
            self.run_script("/Engine/Maps/Entry")
        self.ue.AutomationLibrary.take_high_res_screenshot.assert_not_called()

    def test_callback_waits_for_task_and_file(self):
        self.run_script()
        capture = self.ue.AutomationLibrary.take_high_res_screenshot
        capture.assert_called_once_with(1280, 720, self.image.as_posix(), delay=1.0)
        tick = self.ue.register_slate_post_tick_callback.call_args.args[0]
        alive = self.ue.EditorPythonScripting.set_keep_python_script_alive
        tick(0.1)
        alive.assert_called_once_with(True)
        self.image.write_bytes(png_fixture())
        capture.return_value.is_task_done.return_value = False
        tick(0.1)
        alive.assert_called_once_with(True)
        capture.return_value.is_task_done.return_value = True
        tick(0.1)
        self.ue.log.assert_called_with(f"GlassHarbor smoke complete | {self.folder.name}")
        alive.assert_called_with(False)
        self.ue.unregister_slate_post_tick_callback.assert_called_once()


if __name__ == "__main__":
    unittest.main()
