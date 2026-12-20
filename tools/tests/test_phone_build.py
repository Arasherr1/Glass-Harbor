"""Cross-platform course preparation. Only the explicit native test invokes a compiler."""

from contextlib import redirect_stdout
import io
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

from tools import harbor
from tools.harbor_tools import launcher, phone_build as build, phone_course as course
from tools.tests.quay_fixture import MODULE, LOADER, raw_stage


class PhoneBuildTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="phone course ")
        self.addCleanup(tmp.cleanup)
        self.run_dir = Path(tmp.name)
        self.root = self.run_dir / "UE"
        self.engine = self.root / "Engine"
        self.version = self.engine / "Build/Build.version"

    def engine_tree(self, platform=sys.platform):
        plan = build.commands(self.root, self.run_dir, platform)
        for key in ("turnkey", "editor", "map", "check"):
            name = plan[key][int(key == "check")]
            path = Path(name)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.touch()
        self.version.parent.mkdir(parents=True, exist_ok=True)
        self.version.write_text(json.dumps(dict(MajorVersion=5, MinorVersion=9, PatchVersion=1,
                                               Changelist=451, CompatibleChangelist=390, Secret="omit")))
        docs = self.engine / "Platforms/Wasm/Docs"
        docs.mkdir(parents=True)
        (docs / "Issues.md").write_text("Test only\nUE-411884\nUE-411884 and UE-411671\n")

    def test_native_packet_verifier(self):
        cpp = Path(__file__).with_name("phone_native.cpp").resolve()
        out = self.run_dir / ("phone.exe" if os.name == "nt" else "phone")
        compiler = shutil.which("g++") or shutil.which("clang++")
        if os.name == "nt" and shutil.which("cl"):
            command = ["cl", "/nologo", "/std:c++17", "/W4", "/I" + str(course.CORE), "/Fe:" + str(out)]
        elif compiler:
            command = [compiler, "-std=c++17", "-Wall", "-Wextra", "-Werror", "-fno-rtti", "-fno-exceptions",
                       "-I", str(course.CORE), "-o", str(out)]
        else:
            self.skipTest("C++17 compiler required")
        subprocess.run([*command, str(cpp)], cwd=self.run_dir, check=True)
        log = subprocess.check_output([str(out)], cwd=self.run_dir, text=True)
        self.assertEqual(log.count(" PASS"), 4)
        self.assertIn("90 simulated minutes", log)

    def test_doctor_distinguishes_mentions_from_status(self):
        self.engine_tree()
        result = build.readiness(self.root, "launcher")
        self.assertEqual(result["blockers"], [])
        self.assertEqual(result["engine"]["PatchVersion"], 1)
        self.assertNotIn("Secret", result["engine"])
        self.assertFalse(result["sdk_verified"])
        self.assertEqual(result["issue_review"], "unverified")
        self.assertEqual(result["issue_mentions"]["UE-411884"], ["Issues.md:2", "Issues.md:3"])
        self.assertEqual(result["issue_mentions"]["UE-412029"], [])

    def test_missing_wrong_or_unpinned_engine(self):
        self.assertTrue(build.readiness(None, None)["blockers"])
        self.assertTrue(build.readiness(self.root, "launcher")["blockers"])
        self.engine_tree()
        self.assertTrue(build.readiness(self.root, "source")["blockers"])
        self.assertFalse(build.readiness(self.root, "source", "e" * 40)["blockers"])
        with self.assertRaises(ValueError):
            build.readiness(self.root, "source", "fake")
        meta = json.loads(self.version.read_text())
        self.version.write_text(json.dumps({**meta, "MinorVersion": 8}))
        self.assertIn("UE 5.9", str(build.readiness(self.root, "launcher")["blockers"]))
        self.version.write_text(json.dumps({**meta, "Changelist": 0}))
        self.assertTrue(build.readiness(self.root, "launcher")["blockers"])
        self.version.write_text("{}")
        self.assertTrue(build.readiness(self.root, "launcher")["blockers"])

    def test_sdk_valid_only_for_wasm_and_exact_version(self):
        good = "Turnkey: Wasm - (Status=Valid, Allowed_Sdk=6.0.10, Current_Sdk=6.0.10, Flags=1)"
        self.assertTrue(build.sdk_valid(good))
        for invalid in ("", good.replace("Wasm", "Win64"), good.replace("Valid", "Invalid"),
                        good.replace("Current_Sdk", "Other"), good.replace("6.0.10,", "6.0.100,"),
                        good + "\nWasm - (Status=Invalid, Current_Sdk=6.0.10)"):
            self.assertFalse(build.sdk_valid(invalid), invalid)

    def test_plan_builds_isolated_dual_shipping_only(self):
        for platform in ("win32", "linux"):
            plan = build.commands(self.root, self.run_dir, platform)
            self.assertEqual(list(plan), ["turnkey", "editor", "map", "astc", "shipping", "check"])
            self.assertIn("-cookflavor=ASTC", plan["astc"])
            self.assertEqual(Path(plan["shipping"][-1].split("=", 1)[1]), self.run_dir / "ASTC/Wasm_ASTC")
            for job in ("astc", "shipping"):
                self.assertIn("-clientconfig=Shipping", plan[job])
                self.assertIn("-map=/Game/Phone/Quay", plan[job])
                self.assertIn("-platform=Wasm", plan[job])
                self.assertNotIn("-deploy", plan[job])
            self.assertNotIn("deploy.py", str(plan))
            self.assertNotIn("GH_TestMaps", str(plan))
            self.assertNotIn(str(launcher.PROJECT), str(plan))

    def test_dry_run_and_missing_engine_do_not_launch_tools(self):
        with patch.object(build, "run_tool") as execute, patch.object(build, "new_run") as folder:
            with patch.dict(os.environ, {"UE_ROOT": str(self.root)}):
                output = io.StringIO()
                with redirect_stdout(output):
                    harbor.main(["phone-build", "--dry-run"])
                    with self.assertRaisesRegex(RuntimeError, "unavailable"):
                        harbor.main(["phone-build", "--install-type", "launcher"])
            self.assertIn("-WasmAddTextureSet=", output.getvalue())
            folder.assert_not_called()
            execute.assert_not_called()

    def test_project_is_disposable_and_contains_only_validation_settings(self):
        config = course.ROOT / "Config/DefaultEngine.ini"
        original = config.read_bytes()
        project = build.prepare(self.run_dir)
        qa = project.parent
        expected = (qa / "Config/DefaultEngine.ini").read_text()
        self.assertIn("GameDefaultMap=" + course.MAP, expected)
        self.assertIn("GlobalDefaultGameMode=" + course.MODE, expected)
        self.assertEqual(original, config.read_bytes())
        self.assertEqual((qa / "Source/GlassHarbor.Target.cs").read_bytes(),
                         (course.ROOT / "Source/GlassHarbor.Target.cs").read_bytes())
        self.assertFalse(list((qa / "Content").iterdir()))
        self.assertTrue((qa / "Source/GlassHarbor/GHPhoneMode.cpp").is_file())
        with self.assertRaises(FileExistsError):
            build.prepare(self.run_dir)

    def test_course_uses_all_crowd_ids_and_unchanged_street(self):
        layout = course.course_layout()
        shapes = layout["shapes"]
        names = {s["name"] for s in shapes}
        self.assertEqual(len(names), len(shapes))
        self.assertTrue(all("Crowd_" + str(i) in names for i in range(40)))
        heads = [s for s in shapes if "GH_Detail" in s.get("tags", [])]
        self.assertEqual(len(heads), 40)
        self.assertTrue(all(s["collision"] == "NoCollision" for s in heads))
        tide, = [s for s in shapes if "GH_Tide" in s.get("tags", [])]
        self.assertTrue(tide["movable"])
        self.assertIn("Camera", names)
        self.assertIn("HighTideProxy", {s["name"] for s in course.perf_street()["shapes"]})

    def test_generator_forbids_cookable_map_in_live_pc_checkout(self):
        project = build.prepare(self.run_dir)
        ue = Mock()
        ue.Paths.get_project_file_path.return_value = str(launcher.PROJECT)
        ue.SystemLibrary.get_engine_version.return_value = "recording-double"
        ue.EditorAssetLibrary.does_asset_exist.return_value = False
        levels, actors = Mock(), Mock()
        ue.get_editor_subsystem.side_effect = lambda t: levels if t is ue.LevelEditorSubsystem else actors
        ue.Vector.side_effect = lambda *xyz: tuple(xyz)
        ue.Name.side_effect = str
        with patch.dict(sys.modules, unreal=ue), patch.dict(os.environ, GLASS_HARBOR_MAP_RUN=str(self.run_dir)):
            with self.assertRaisesRegex(RuntimeError, "isolated"):
                runpy.run_path(str(launcher.GENERATOR))
            levels.new_level.assert_not_called()
            ue.Paths.get_project_file_path.return_value = str(project)
            runpy.run_path(str(launcher.GENERATOR))
        levels.new_level.assert_called_once_with(course.MAP, False)
        levels.save_current_level.assert_called_once()
        self.assertEqual(json.loads((self.run_dir / "generated.json").read_text())["maps"], ["Quay"])

    def test_stage_retains_epic_entry_and_excludes_study_and_tests(self):
        stage = self.run_dir
        with self.assertRaises(ValueError):
            course.install_companion(stage)
        (stage / "index.html").write_text("original")
        entry = course.install_companion(stage)
        self.assertEqual((stage / "index.html").read_text(), "original")
        self.assertIn("phone/page.mjs", entry.read_text(encoding="utf-8"))
        cfg = json.loads((stage / "phone/manifest.json").read_text())
        self.assertEqual(cfg["wire"], course.schema())
        self.assertEqual(len(cfg["wire"]["saved"]), 21)
        for bad in ("*.png", "test.mjs", "test.wasm", "review.mjs", "*.cpp"):
            self.assertFalse(list(stage.rglob(bad)))
        with self.assertRaisesRegex(ValueError, "already exists"):
            course.install_companion(stage)

    def test_preserve_unrelated_game_defaults_in_source_copy(self):
        ini = ("[/Script/EngineSettings.GameMapsSettings]\nGameDefaultMap=/Game/Old\n"
               "GlobalDefaultGameMode = OldMode\nEditorStartupMap=Entry\n"
               "[Other]\nGameDefaultMap=LeaveThisAlone\n")
        copy = build.course_settings(ini)
        self.assertNotIn("Old", copy)
        self.assertIn("EditorStartupMap=Entry\n[Other]\nGameDefaultMap=LeaveThisAlone", copy)
        self.assertEqual(copy.count(course.MAP), 1)
        self.assertEqual(copy.count(course.MODE), 1)
        self.assertEqual(copy, build.course_settings(copy))
        self.assertIn(course.MAP, build.course_settings(""))

    def test_second_pass_uses_only_two_editor_settings_files_and_reasserts_course(self):
        prior = self.run_dir / "previous"
        prior.mkdir()
        cfg = build.prepare(prior).parent / "Config"
        ini = cfg / "DefaultEngine.ini"
        original = ini.read_text().replace(course.MAP, "/Game/Test") + "\n[WasmTest]\nTestFlag=1\n"
        ini.write_text(original)
        (cfg / "Unrelated.ini").write_text("do not copy")
        with patch.object(launcher, "SAVED", self.run_dir / "jobs"), redirect_stdout(io.StringIO()):
            harbor.main(["phone-build", "--prepare", "--course-config", str(cfg)])
        new_run, = (self.run_dir / "jobs").iterdir()
        copy = new_run / "Project/Config"
        self.assertFalse((copy / "Unrelated.ini").exists())
        self.assertEqual((copy / "DefaultEngine.ini").read_text(), original.replace("/Game/Test", course.MAP))
        self.assertEqual(original, ini.read_text())
        for name in ("GlassHarbor.Target.cs", "GlassHarborEditor.Target.cs"):
            self.assertEqual((new_run / "Project/Source" / name).read_bytes(),
                             (course.ROOT / "Source" / name).read_bytes())

    def invoke(self, flag, omit=(), bundle=False):
        self.ran = []

        def record(name, args, run, root):
            self.ran.append(name)
            self.job = run
            if name in omit:
                return
            if name == "turnkey":
                version = "0.0.0" if "valid" in omit else build.SDK
                (run / "turnkey.log").write_text(f"Wasm - (Status=Valid, Current_Sdk={version})")
            if name == "map":
                (run / "generated.json").write_text(json.dumps({"root": "/Game/Phone/", "maps": ["Quay"]}))
                out = run / "Project/Content/Phone/Quay.umap"
                out.parent.mkdir()
                out.write_bytes(b"map fixture")
            if name == "astc":
                first = run / "ASTC/Wasm_ASTC/data.ucas"
                first.parent.mkdir(parents=True)
                first.write_bytes(b"astc fixture")
            if name == "shipping":
                out = raw_stage(run)
                if "final_astc" in omit:
                    (out / "mobile/data.ucas").unlink()
                if "module" in omit:
                    (out / "game.wasm").write_bytes(b"placeholder")

        with patch.object(launcher, "SAVED", self.run_dir / "jobs"), \
                patch.object(build, "run_tool", side_effect=record), redirect_stdout(io.StringIO()):
            args = ["phone-build", "--engine-root", str(self.root), "--install-type", "launcher", flag]
            harbor.main(args + (["--bundle"] if bundle else []))

    def test_sdk_only_does_not_require_editor_or_cook(self):
        self.engine_tree()
        plan = build.commands(self.root, self.run_dir)
        Path(plan["map"][0]).unlink()
        Path(plan["check"][1]).unlink()
        self.invoke("--verify-sdk")
        self.assertEqual(self.ran, ["turnkey"])
        self.assertFalse((self.job / "Project").exists())
        self.assertTrue(json.loads((self.job / "engine.json").read_text())["sdk_verified"])
        with self.assertRaisesRegex(RuntimeError, "Missing Engine"):
            self.invoke("--cook")
        self.assertEqual(self.ran, [])

    def test_wrong_sdk_prevents_game_build(self):
        self.engine_tree()
        with self.assertRaisesRegex(RuntimeError, "Turnkey"):
            self.invoke("--cook", {"valid"})
        self.assertEqual(self.ran, ["turnkey"])
        self.assertFalse((self.job / "Project").exists())
        self.assertFalse(json.loads((self.job / "engine.json").read_text())["sdk_verified"])

    def test_missing_output_prevents_success_even_for_zero_exit_codes(self):
        self.engine_tree()
        for step, problem in (("astc", "Wasm_ASTC"), ("shipping", "No staged")):
            with self.subTest(step=step), self.assertRaisesRegex(RuntimeError, problem):
                self.invoke("--cook", {step})
            if step == "astc":
                self.assertNotIn("shipping", self.ran)
            self.assertFalse((self.job / "Shipping/Wasm/phone.html").exists())

    def test_mock_cook_checks_original_first_and_reports_failed_raw_pages_preflight(self):
        self.engine_tree()
        self.invoke("--cook")
        self.assertEqual(self.ran, ["turnkey", "editor", "map", "astc", "shipping", "check"])
        self.assertEqual((self.job / "Shipping/Wasm/index.html").read_text(), LOADER)
        self.assertTrue((self.job / "Shipping/Wasm/phone.html").exists())
        manifest = json.loads((self.job / "Shipping/Wasm/phone/manifest.json").read_text())
        self.assertEqual(manifest["textureSets"], ["astc", "bc"])
        self.assertFalse(json.loads((self.job / "raw-stage-check.json").read_text())["ok"])

    def test_cook_requires_valid_wasm_and_distinct_archived_data(self):
        self.engine_tree()
        for omit, reason in (("module", "invalid Wasm"), ("final_astc", "distinct ASTC")):
            with self.subTest(omit=omit), self.assertRaisesRegex(ValueError, reason):
                self.invoke("--cook", {omit}, bundle=True)
            self.assertFalse((self.job / "quay-stage.json").exists())
            self.assertFalse(list(self.job.glob("*.zip")))

    def test_cook_then_offline_bundle(self):
        from zipfile import ZipFile
        self.engine_tree()
        self.invoke("--cook", bundle=True)
        only, = self.job.glob("GlassHarbor-Quay-QA-*.zip")
        with ZipFile(only) as z:
            self.assertEqual(z.read("Wasm/game.wasm"), MODULE)
            self.assertIn("Wasm/phone.html", z.namelist())
            self.assertIn("Docs/WEB_RELEASE.md", z.namelist())
            guide = z.read("Docs/QUAY_PHONE.html").decode("utf-8")
            self.assertIn("Galaxy S24 FE", guide)
            self.assertIn("Checklist only.", guide)
            self.assertNotIn("Reference/01-Lantern-Row.png", guide)
            self.assertFalse(any(name.startswith(("Wasm/Docs/", "Wasm/Worksheets/")) for name in z.namelist()))
            self.assertFalse(any(name.endswith((".log", ".ini", ".cpp", ".py", ".key")) for name in z.namelist()))
            self.assertFalse(json.loads(z.read("build.json"))["device_verified"])
