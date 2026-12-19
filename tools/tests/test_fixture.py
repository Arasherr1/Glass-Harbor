"""Compile the same command implementation used in UE and drive the local host."""

from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from tools import harbor
from tools.harbor_tools import contracts, launcher, perf
from tools.harbor_tools.layouts import layouts
from tools.tests.test_editor_smoke import png_fixture


@unittest.skipUnless(any(shutil.which(c) for c in ("g++", "clang++", "cl")), "C++17 compiler unavailable")
class FixtureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.maps = layouts()
        cls.temp = tempfile.TemporaryDirectory(prefix="harbor tests ", dir=contracts.ROOT)
        cls.addClassCleanup(cls.temp.cleanup)
        cls.exe = contracts.build_local_host(Path(cls.temp.name))

    def setUp(self):
        self.run_dir = Path(tempfile.mkdtemp(dir=self.temp.name))

    def drive(self, *commands, code=0, name="EmptyArena"):
        contracts.write_scenario(self.run_dir, self.maps[name], list(commands))
        result = subprocess.run([str(self.exe), name], cwd=self.run_dir, capture_output=True, text=True)
        self.assertEqual(result.returncode, code, result.stderr)
        if code:
            self.assertIn("Rejected", result.stderr)
        return json.loads((self.run_dir / "state.json").read_text())

    def test_four_functional_scenarios(self):
        for name, layout in self.maps.items():
            with self.subTest(map=name):
                self.drive(*contracts.scenario(layout), name=name)
                self.assertEqual(len(contracts.verify_scenario(name, layout, self.run_dir)), 6)

    def test_local_debug_script(self):
        output = io.StringIO()
        with (patch.object(contracts, "build_local_host", return_value=self.exe),
              patch.object(harbor, "new_run", return_value=self.run_dir),
              redirect_stdout(output)):
            harbor.main(["local", "CombatArena", "--cmd", "gh give weapon Rattle",
                         "--cmd", "gh spawn Guard Target", "--cmd", "gh fire", "--cmd", "gh dump"])
            with self.assertRaisesRegex(ValueError, "map name"):
                harbor.main(["local", "--cmd", "gh dump"])
        state = json.loads((self.run_dir / "state.json").read_text())
        self.assertIn("standalone", output.getvalue())
        self.assertEqual((state["weapons"]["Rattle"], state["hits"]), (23, 1))

    def test_verify_pipeline_with_standalone_host_and_synthetic_captures(self):
        """Exercise launch, per-job scripts and result validation without an editor."""
        saved = self.run_dir / "Saved"
        content = self.run_dir / "Content/GH_TestMaps"
        app = subprocess.run
        generated = []
        image = png_fixture(1920, 1080)

        def editor_double(args, **kwargs):
            flags = dict(arg[1:].split("=", 1) for arg in args if arg.startswith("-") and "=" in arg)
            if "ExecutePythonScript" in flags:
                run = Path(kwargs["env"]["GLASS_HARBOR_MAP_RUN"])
                source = json.loads((run / "maps.json").read_text())
                dest = content / run.name
                dest.mkdir(parents=True)
                generated.append(dest)
                for name in source["maps"]:
                    (dest / (name + ".umap")).write_text("map test double")
                launcher.write_json(run / "generated.json", {
                    "maps": list(source["maps"]), "root": source["root"], "engine": "test double"})
                return
            run = saved / flags["GHRunId"]
            name, action = flags["GHMap"], flags["GHAction"]
            self.assertIn(f"/{name}?game={launcher.MODE}", args[2])
            app([str(self.exe), name], cwd=run, check=True)
            marker = f"{name} {action}"
            if action in ("shot", "perf"):
                marker += " " + flags["GHCamera"]
            if action == "shot":
                (run / "viewport.png").write_bytes(image)
            if action == "perf":
                rows = ["8,110,3,3,4", "12,90,4,4,7"]
                self.assertEqual(int(flags["GHFrames"]), len(rows))
                (run / "frames.csv").write_text(",".join(perf.COLUMNS) + "\n" + "\n".join(rows))
            (run / "complete.txt").write_text(marker)

        options = ["--engine-root", str(self.run_dir), "--skip-build"]
        with (patch.object(launcher, "SAVED", saved), patch.object(launcher, "ROOT", self.run_dir),
              patch.object(launcher, "engine_tools", return_value=([], Path(sys.executable))),
              patch.object(launcher, "editor_invocation", side_effect=lambda args, platform: args),
              patch("subprocess.run", side_effect=editor_double), redirect_stdout(io.StringIO())):
            harbor.main(["verify", "--frames", "2", *options])
            report = json.loads(next(saved.glob("*/verification.json")).read_text())
            self.assertEqual(report["engine"], "test double")
            self.assertEqual(len(report["runs"]), 9)
            for item in report["runs"]:
                self.assertEqual(item["status"], "passed")
                job = saved / item["id"]
                self.assertTrue((job / "request.json").is_file())
                if item["job"] == "test":
                    self.assertTrue(all(item["checks"].values()))
                if item["job"] == "perf":
                    summary = json.loads((job / "summary.json").read_text())
                    self.assertEqual(summary["metrics"]["frame_ms"]["mean"], 10)
            harbor.main(["maps", *options])
            self.assertEqual(len(generated), 1)
            edited = generated[0] / "EmptyArena.umap"
            edited.write_text("manual edit")
            harbor.main(["maps", *options])
            self.assertEqual(len(generated), 2)
            self.assertEqual(edited.read_text(), "manual edit")

    def test_every_point(self):
        for name, layout in self.maps.items():
            for key, xyz in layout["points"].items():
                with self.subTest(map=name, point=key):
                    result = self.drive("gh teleport " + key, name=name)
                    self.assertEqual(result["pose"][:3], xyz)

    def test_all_equipment_and_enemies(self):
        weapons = {"Sparrow": 12, "Rattle": 24, "Bellows": 6, "Arc-blade": 0}
        implants = ["Halo", "Spring", "Arc"]
        enemies = ["Scrapper", "Torchbearer", "Guard", "Suppressor", "WardenDrone"]
        state = self.drive(
            *["give weapon " + w for w in weapons],
            *["give implant " + i for i in implants],
            *["spawn " + e + " Target" for e in enemies],
            "save", "load", "dump")
        self.assertEqual(state["weapons"], weapons)
        self.assertEqual(state["implants"], implants)
        self.assertEqual([e["type"] for e in state["enemies"]], enemies)

    def test_empty_gun_and_miss(self):
        state = self.drive("give weapon Bellows", *(["fire"] * 7), code=1)
        self.assertEqual((state["shots"], state["hits"], state["weapons"]["Bellows"]), (6, 0, 0))
        self.drive("give weapon Arc-blade", "fire", code=1)
        self.drive("give weapon Sparrow", "damage 100", "fire", code=1)

    def test_damage_limits_and_toggle(self):
        state = self.drive("god", "damage 999", "god off", "damage 101")
        self.assertEqual(state["health"], 0)
        self.assertFalse(state["god"])
        for invalid in ("-1", "0", "0.1", "11oops", "999999999999999"):
            self.assertEqual(self.drive("damage " + invalid, code=1)["health"], 100)

    def test_quest_edges_and_debug_override(self):
        state = self.drive("advance Lullaby Complete", code=1)
        self.assertEqual(state["quests"]["Lullaby"], "NotStarted")
        state = self.drive("advance Lullaby Active", "advance Lullaby Failed",
                           "advance Lullaby Active", code=1)
        self.assertEqual(state["quests"]["Lullaby"], "Failed")
        state = self.drive("quest Lullaby Complete", "quest Lullaby NotStarted")
        self.assertEqual(state["quests"]["Lullaby"], "NotStarted")

    def test_reject_unrecognized_input_without_modifying_state(self):
        initial = self.drive("dump")
        for cmd in ("god sometimes", "gh", "give vehicle Boat", "teleport Outside",
                    "spawn Guard Missing", "spawn Unknown Start", "give weapon Nope",
                    "give implant Fake", "quest Missing Active", "quest Lullaby Unknown",
                    "give weapon Rattle extra", "fire", "unknown", "load"):
            with self.subTest(cmd=cmd):
                self.assertEqual(self.drive(cmd, code=1), initial)

    def test_corrupt_and_wrong_map_slots_do_not_mutate(self):
        self.drive("give implant Spring", "damage 22", "save")
        path = self.run_dir / "slot.txt"
        slot = path.read_text()
        baseline = self.drive("damage 47")
        for invalid in ("", "wrong", slot[:20], slot+" tail", slot.replace(" 78 ", " 500 "),
                        slot.replace("GH_PLAYER_1", "GH_PLAYER_2"), slot.replace("EmptyArena", "PerfStreet")):
            path.write_text(invalid)
            self.assertEqual(self.drive("damage 47", "load", code=1), baseline)

    def test_missing_event_fails_verification(self):
        layout = self.maps["EmptyArena"]
        self.drive(*contracts.scenario(layout))
        (self.run_dir / "events.jsonl").write_text("{}\n")
        with self.assertRaisesRegex(RuntimeError, "snapshots"):
            contracts.verify_scenario("EmptyArena", layout, self.run_dir)
