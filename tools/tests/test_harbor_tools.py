"""No UE installation required. Editor API calls here use a recording test double."""

from contextlib import redirect_stdout
import io
import json
import os
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch
import xml.etree.ElementTree as ET

from tools import harbor
from tools.harbor_tools import launcher, layouts, perf, plans


class FolderTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=launcher.ROOT, prefix="tool test ")
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)


class LayoutTests(FolderTest):
    def test_plan_matches_map_data(self):
        catalog = layouts.layouts()
        svg = plans.render(catalog)
        self.assertEqual((launcher.ROOT / "Docs/TestMaps.svg").read_text(encoding="utf-8"), svg)
        root = ET.fromstring(svg)
        self.assertEqual(len(root.findall(".//{*}polygon")),
                         sum(len(m["cameras"])-1 for m in catalog.values()))
        for name in catalog:
            self.assertIn(name, root.itertext())

    def test_named_cameras_start_and_crowd(self):
        catalog = layouts.layouts()
        self.assertEqual(set(catalog), {"EmptyArena", "CombatArena", "PerfStreet", "DialogueRoom"})
        for data in catalog.values():
            self.assertIn("Entry", data["cameras"])
            self.assertIn("Overhead", data["cameras"])
            self.assertIn("Start", data["points"])
        self.assertEqual(sum(s["name"].startswith("Crowd_") for s in catalog["PerfStreet"]["shapes"]), 40)

    def test_geometry_errors_detected(self):
        data = layouts.empty_arena()
        layouts.block(data, "Blocker", (492, 0, 120), (70, 70, 200))
        with self.assertRaisesRegex(ValueError, "obstructed lane"):
            layouts.validate("Bad", data)
        data = layouts.dialogue_room()
        layouts.block(data, "Ceiling", (0, 0, 400), (1600, 1260, 20))
        with self.assertRaisesRegex(ValueError, "overhead view"):
            layouts.validate("Bad", data)
        data = layouts.combat_arena()
        data["cameras"]["Overhead"][2] = 1000
        with self.assertRaisesRegex(ValueError, "fit"):
            layouts.validate("Bad", data)

    def run_editor_double(self, occupied=False, save_ok=True):
        dest = self.folder / "a1b2"
        dest.mkdir()
        job = {"root": launcher.PREFIX + dest.name, "maps": layouts.layouts()}
        launcher.write_json(dest / "maps.json", job)
        ue = Mock()
        ue.Paths.get_project_file_path.return_value = str(launcher.PROJECT)
        ue.SystemLibrary.get_engine_version.return_value = "test-double"
        ue.EditorAssetLibrary.does_asset_exist.return_value = occupied
        layers = Mock()
        layers.save_current_level.return_value = save_ok
        actors = Mock()
        ue.get_editor_subsystem.side_effect = lambda t: layers if t is ue.LevelEditorSubsystem else actors
        ue.Vector.side_effect = lambda *xyz: tuple(xyz)
        ue.Name.side_effect = str
        with patch.dict(sys.modules, unreal=ue), patch.dict(os.environ, GLASS_HARBOR_MAP_RUN=str(dest)):
            runpy.run_path(str(launcher.GENERATOR))
        self.assertEqual(json.loads((dest/"generated.json").read_text())["maps"], list(job["maps"]))
        return ue, actors, layers

    def test_generator_emits_layout(self):
        ue, actors, levels = self.run_editor_double()
        calls = actors.spawn_actor_from_class.call_args_list
        catalog = layouts.layouts()
        self.assertEqual(levels.new_level.call_count, 4)
        self.assertEqual(levels.save_current_level.call_count, 4)
        for actor, expected in [
            (ue.PlayerStart, 4), (ue.DirectionalLight, 4),
            (ue.StaticMeshActor, sum(len(m["shapes"]) for m in catalog.values())),
            (ue.TargetPoint, sum(len(m["points"]) for m in catalog.values())),
            (ue.CameraActor, sum(len(m["cameras"]) for m in catalog.values())),
            (ue.PointLight, sum(len(m["lights"]) for m in catalog.values())),
        ]:
            self.assertEqual(sum(c.args[0] is actor for c in calls), expected)
        self.assertEqual([c.args[1] for c in calls if c.args[0] is ue.PlayerStart],
                         [tuple(m["points"]["Start"]) for m in catalog.values()])

    def test_generator_refuses_overwrite(self):
        with self.assertRaisesRegex(RuntimeError, "overwrite"):
            self.run_editor_double(occupied=True)

    def test_failed_save_never_reports_success(self):
        with self.assertRaisesRegex(RuntimeError, "Could not save"):
            self.run_editor_double(save_ok=False)
        self.assertFalse((self.folder/"a1b2/generated.json").exists())


class PerformanceTests(FolderTest):
    def read(self, rows, expected=None):
        path = self.folder/"frames.csv"
        path.write_text(",".join(perf.COLUMNS) + "\n" + "\n".join(rows))
        return perf.summarize(path, expected)

    def test_mean_p99_hitches(self):
        # Synthetic intervals in reverse order exercise the nearest-rank definition.
        result = self.read([f"{i},100,5,4,7.5" for i in range(100, 0, -1)], 100)
        self.assertEqual(result["metrics"]["frame_ms"], {"samples": 100, "mean": 50.5, "p99": 99})
        self.assertEqual(result["hitches_over_50ms"], 50)
        self.assertEqual(result["metrics"]["draw_calls"]["mean"], 100)
        self.assertTrue(result["complete"])

    def test_missing_counters_are_not_zero_measurements(self):
        report = self.read(["10,0,5,3,0", "11,70,6,3,0"])
        self.assertFalse(report["complete"])
        self.assertEqual(report["incomplete_counters"], ["draw_calls", "gpu_ms"])
        self.assertIsNone(report["metrics"]["gpu_ms"]["mean"])
        self.assertEqual(report["metrics"]["draw_calls"]["samples"], 1)

    def test_incomplete_and_invalid_rows(self):
        with self.assertRaisesRegex(ValueError, "Expected 2 frames"):
            self.read(["11,34,1,4,7"], 2)
        for row in ("", "0,20,4,6,7", "-1,20,4,6,7", "nan,20,4,6,7", "4,5.5,1,1,1",
                    "4,5,1,1,inf", "10,16,1", "10,12,3,4,5,6"):
            with self.subTest(row=row), self.assertRaises(ValueError):
                self.read([row])


class LaunchTests(FolderTest):
    def test_dry_run_no_process_or_files(self):
        output = io.StringIO()
        with (patch.object(launcher, "SAVED", self.folder), patch("subprocess.run") as command,
              redirect_stdout(output)):
            for args in (["test"], ["maps"], ["play", "EmptyArena"], ["run", "DialogueRoom"],
                         ["perf", "PerfStreet", "Quay"], ["shot", "CombatArena", "Upper"]):
                harbor.main([*args, "--engine-root", str(self.folder), "--dry-run"])
            command.assert_not_called()
        self.assertEqual(list(self.folder.iterdir()), [])
        for marker in ("-GHCamera=Quay", "GHCamera=Upper", "?game=" + launcher.MODE, "-ExecutePythonScript="):
            self.assertIn(marker, output.getvalue())

    def test_verification_plan(self):
        maps = layouts.layouts()
        options = harbor.parser_for(maps).parse_args(["verify"])
        plan = list(launcher.jobs(options, maps))
        self.assertEqual([map_id for map_id, action in plan if action == "test"], list(maps))
        self.assertEqual([map_id for map_id, action in plan if action == "shot"], list(maps))
        self.assertEqual(plan[-1], ("PerfStreet", "perf"))
        self.assertEqual(len(plan), 9)

    def test_verification_records_errors_and_continues(self):
        maps = layouts.layouts()
        options = harbor.parser_for(maps).parse_args(
            ["verify", "--engine-root", str(self.folder), "--skip-build"])
        cases = [RuntimeError("Missing pawn"), *([None] * 8)]
        with (patch.object(launcher, "SAVED", self.folder),
              patch.object(launcher, "engine_tools", return_value=([], Path(sys.executable))),
              patch.object(launcher, "ensure_maps", return_value={"engine": "test", "root": "/Game/Test"}),
              patch.object(launcher, "execute_job", side_effect=cases) as execute,
              redirect_stdout(io.StringIO()), patch("sys.stderr", io.StringIO()),
              self.assertRaisesRegex(RuntimeError, "EmptyArena/test")):
            launcher.launch(options, maps)
        self.assertEqual(execute.call_count, 9)
        report = json.loads(next(self.folder.glob("*/verification.json")).read_text())
        self.assertEqual(report["runs"][0]["status"], "failed")
        self.assertEqual(report["runs"][-1]["job"], "perf")
        self.assertEqual(len({item["id"] for item in report["runs"]}), 9)

    def test_map_key_follows_settings_and_engine(self):
        fixtures = layouts.layouts()
        key = launcher.map_key(self.folder, fixtures)
        fixtures["EmptyArena"]["points"]["Start"][0] += 1
        changed = launcher.map_key(self.folder, fixtures)
        self.assertNotEqual(key, changed)
        version = self.folder/"Engine/Build/Build.version"
        version.parent.mkdir(parents=True)
        version.write_text("different build")
        self.assertNotEqual(changed, launcher.map_key(self.folder, fixtures))

    def test_single_line_commands(self):
        for invalid in ("", "gh dump;gh fire", "gh dump\ngh fire", "x" * 257):
            with self.assertRaises(harbor.argparse.ArgumentTypeError):
                harbor.command(invalid)

    def test_invalid_camera_before_launch(self):
        with self.assertRaisesRegex(ValueError, "Unknown camera"):
            harbor.main(["shot", "EmptyArena", "Missing", "--dry-run", "--engine-root", str(self.folder)])

    def test_counter_and_shot_actions_require_rendering(self):
        for action in ("run", "shot", "perf", "play"):
            cmd = launcher.game_command("Editor", "/Game/Test", self.folder, "PerfStreet",
                                        action, "Entry", 20, 60)
            self.assertEqual("-nullrhi" in cmd, action == "run")
            self.assertEqual("-RenderOffscreen" in cmd, action in ("shot", "perf"))
            self.assertEqual("-unattended" in cmd, action != "play")

    def test_cache_rejects_missing_maps(self):
        with patch.object(launcher, "ROOT", self.folder):
            info = {"root": launcher.PREFIX+"abc", "maps": ["EmptyArena"]}
            dest = self.folder / "Content/GH_TestMaps/abc/EmptyArena.umap"
            dest.parent.mkdir(parents=True)
            self.assertFalse(launcher.map_digests(info, info["maps"]))
            dest.touch()
            self.assertFalse(launcher.map_digests(info, info["maps"]))
            dest.write_bytes(b"placeholder")
            fingerprints = launcher.map_digests(info, info["maps"])
            self.assertTrue(fingerprints)
            self.assertFalse(launcher.map_digests(info, ["CombatArena"]))
            dest.write_bytes(b"edited manually")
            self.assertNotEqual(launcher.map_digests(info, info["maps"]), fingerprints)

    def test_wrong_run_or_camera_output_rejected(self):
        (self.folder / "complete.txt").write_text("CombatArena shot Entry")
        with self.assertRaisesRegex(RuntimeError, "Unexpected completion"):
            launcher.check_run(self.folder, "perf", "CombatArena", 10)
        with self.assertRaisesRegex(RuntimeError, "Unexpected completion"):
            launcher.check_run(self.folder, "shot", "CombatArena", 10, "Upper")
        launcher.write_json(self.folder / "state.json", {"map": "EmptyArena", "schema": 1})
        with self.assertRaisesRegex(RuntimeError, "Wrong test map"):
            launcher.check_run(self.folder, "shot", "CombatArena", 10)
        launcher.write_json(self.folder / "state.json", {"map": "CombatArena", "schema": 1})
        with self.assertRaises(FileNotFoundError):
            launcher.check_run(self.folder, "shot", "CombatArena", 10)

    def test_incomplete_perf_has_diagnostics_and_fails(self):
        (self.folder / "complete.txt").write_text("PerfStreet perf Entry")
        launcher.write_json(self.folder / "state.json", {"map": "PerfStreet", "schema": 1})
        (self.folder / "frames.csv").write_text(",".join(perf.COLUMNS)+"\n11,70,6,3,0\n")
        with self.assertRaisesRegex(RuntimeError, "Unavailable"), redirect_stdout(io.StringIO()):
            launcher.check_run(self.folder, "perf", "PerfStreet", 1)
        self.assertFalse(json.loads((self.folder / "summary.json").read_text())["complete"])
