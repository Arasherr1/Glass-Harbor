"""Synthetic device recordings only. No installed engine or connected phone required."""

from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from tools import harbor
from tools.harbor_tools import phone_perf as phone


class PhonePerfTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.frames = self.root / "frames.csv"
        self.memory = self.root / "memory.csv"
        self.title = "frame_ms,draw_calls,tab_mib,wasm_mib\n"

    def sample(self, data, **kwargs):
        self.frames.write_text(self.title + data)
        return phone.analyze(self.frames, **kwargs)

    def test_isolated_quay_is_explicitly_marked_and_never_fills_missing_samples(self):
        self.frames.write_text("frame_ms,draw_calls\n30,\n")
        self.memory.write_text("elapsed_s,tab_mib,wasm_mib\n0.03,,5\n")
        text = io.StringIO()
        with redirect_stdout(text), self.assertRaisesRegex(RuntimeError, "Incomplete"):
            harbor.main(["perf", "PhoneQuay", "--device-profile", "phone", "--capture",
                         str(self.frames), "--memory", str(self.memory)])
        report = json.loads(text.getvalue())
        self.assertTrue(report["validation_course"])
        self.assertFalse(report["within_budget"])
        self.assertFalse(phone.contract("low", "PerfTraverse")["validation_course"])
        self.assertEqual(report["incomplete_counters"], ["draw_calls", "tab_mib"])

    def test_mobile_game_measures_tab_without_inventing_a_wasm_counter(self):
        self.frames.write_text("frame_ms,draw_calls\n30,150\n30,160\n")
        self.memory.write_text("elapsed_s,tab_mib\n0,916\n0.06,932\n")
        text = io.StringIO()
        with redirect_stdout(text):
            harbor.main(["perf", "MobileGame", "--device-profile", "phone", "--capture",
                         str(self.frames), "--memory", str(self.memory)])
        report = json.loads(text.getvalue())
        self.assertEqual(report["memory_csv"], "elapsed_s,tab_mib")
        self.assertNotIn("wasm_mib", report["limits"])
        self.assertNotIn("wasm_mib", report["metrics"])
        self.assertEqual(report["metrics"]["tab_mib"]["peak"], 932)
        self.assertTrue(report["within_budget"])
        self.assertFalse(report["ten_minute_window"])

    def test_mobile_game_preserves_failures_and_missing_data(self):
        self.frames.write_text("frame_ms,draw_calls\n50,214\n")
        result = phone.analyze(self.frames, scene="MobileGame")
        self.assertEqual(result["incomplete_counters"], ["tab_mib"])
        self.assertFalse(result["within_budget"])
        self.assertIn("draw_calls", result["over_budget"])
        self.frames.write_text("frame_ms,draw_calls,tab_mib\n30,180,1030\n")
        result = phone.analyze(self.frames, scene="MobileGame")
        self.assertEqual(result["over_budget"], ["tab_mib"])
        self.assertFalse(result["within_budget"])
        with self.assertRaisesRegex(ValueError, "expected"):
            phone.analyze(self.frames, scene="PhoneQuay")

    def timeline(self, times, growth=0):
        lines = ["elapsed_s,tab_mib,wasm_mib"]
        for t in times:
            lines.append(f"{t},{800 + (growth if t > 300 else 0)},480")
        self.memory.write_text("\n".join(lines))

    def test_tail_percentiles_and_mean_interval(self):
        report = self.sample("20,180,900,512\n" * 198 + "40,180,900,512\n50,200,1024,640\n")
        self.assertEqual(report["metrics"]["frame_ms"]["p99"], 20)
        self.assertEqual(report["metrics"]["tab_mib"]["peak"], 1024)
        self.assertEqual(report["metrics"]["draw_calls"]["peak"], 200)
        self.assertEqual(report["average_fps"], round(200_000 / 4050, 3))
        self.assertEqual(report["one_percent_low_fps"], round(1000 / 45, 3))
        self.assertTrue(report["within_budget"])
        self.assertFalse(report["ten_minute_window"])

    def test_failures_named_and_peak_draw_limit(self):
        r = self.sample("33,180,800,500\n" * 49 + "56,201,1025,641\n")
        self.assertEqual(r["hitches_over_50ms"], 1)
        self.assertEqual(set(r["over_budget"]), {"average_fps", "p99_frame_ms", "draw_calls",
                                                "tab_mib", "wasm_mib", "hitches_over_50ms"})
        self.assertTrue(r["complete"])
        self.assertFalse(r["within_budget"])

    def test_medium_is_a_different_plan(self):
        data = "30,300,1408,896\n"
        self.assertFalse(self.sample(data)["within_budget"])
        self.assertTrue(self.sample(data, tier="medium")["within_budget"])

    def test_never_infer_tab_memory_from_wasm_or_draws(self):
        report = self.sample("23,0,0,345\n25,90,,494\n")
        self.assertEqual(report["incomplete_counters"], ["draw_calls", "tab_mib"])
        self.assertIsNone(report["metrics"]["tab_mib"]["peak"])
        self.assertFalse(report["within_budget"])

    def test_missing_or_invalid_data(self):
        for data in ("", "-2,50,200,55", "0,50,120,55", "23,0.1,230,54", "inf,10,30,40",
                     "34,35,-5,1", "23,90,nan,15", "35,99,10", "1,2,3,4,5"):
            with self.subTest(row=data), self.assertRaises(ValueError):
                self.sample(data)
        with self.assertRaisesRegex(ValueError, "Expected 15"):
            self.sample("11,10,10,2", expected=15)
        with self.assertRaisesRegex(ValueError, "Choose combined"):
            self.sample("21,5,50,20", memory=self.memory)

    def test_long_recording_growth_baseline_and_threshold(self):
        self.frames.write_text("frame_ms,draw_calls\n" + "30,155\n" * 30_000)
        for delta in (64, 65):
            self.timeline(range(0, 901, 30), delta)
            report = phone.analyze(self.frames, memory=self.memory)
            self.assertEqual(report["growth_mib"]["tab_mib"], delta)
            self.assertEqual(report["within_budget"], delta == 64)
            self.assertTrue(report["fifteen_minute_window"])
            self.assertTrue(report["ten_minute_window"])

    def test_reject_reordered_or_unrelated_memory_and_missing_intervals(self):
        self.frames.write_text("frame_ms,draw_calls\n" + "30,155\n" * 20_000)
        for times in ([0, 10, 10], [0, 15, 10], [0, 655]):
            self.timeline(times)
            with self.assertRaises(ValueError):
                phone.analyze(self.frames, memory=self.memory)
        self.timeline([0, 180, 600])
        self.assertFalse(phone.analyze(self.frames, memory=self.memory)["complete"])

    def test_ten_minute_route_is_separate_from_thermal_extension(self):
        # 600 s at 50 FPS followed by 300 s at 25 FPS.
        self.frames.write_text("frame_ms,draw_calls\n" + "20,160\n" * 30000 + "40,140\n" * 7500)
        self.timeline(range(0, 901, 30))
        out = io.StringIO()
        with redirect_stdout(out):
            harbor.main(["perf", "PerfTraverse", "--device-profile", "phone",
                         "--capture", str(self.frames), "--memory", str(self.memory), "--frames", "37500"])
        report = json.loads(out.getvalue())
        self.assertEqual(report["windows"]["first_10_minutes"],
                         {"frames": 30000, "average_fps": 50, "one_percent_low_fps": 50})
        self.assertEqual(report["windows"]["minute_1"]["average_fps"], 50)
        self.assertEqual(report["windows"]["minute_15"]["average_fps"], 25)
        self.assertEqual(report["one_percent_low_fps"], 25)
        self.assertTrue(all(v is None for v in self.sample("25,100,800,400")["windows"].values()))
        with self.assertRaisesRegex(ValueError, "36000"):
            harbor.main(["perf", "PerfStreet", "--frames", "37500", "--dry-run"])

    def test_phone_analysis_does_not_launch_editor(self):
        self.sample("22,151,900,512\n")
        args = ["--device-profile", "phone", "--tier", "medium"]
        with patch.object(harbor, "launch") as launch:
            for cmd in (["summarize", str(self.frames)], ["perf", "PerfStreet", "--capture", str(self.frames)]):
                out = io.StringIO()
                with redirect_stdout(out):
                    harbor.main([*cmd, *args])
                self.assertTrue(json.loads(out.getvalue())["within_budget"])
            with self.assertRaisesRegex(ValueError, "--capture"):
                harbor.main(["perf", "PerfCombat", *args])
            with self.assertRaisesRegex(ValueError, "fixture map"):
                harbor.main(["perf", "PerfTraverse"])
            with self.assertRaisesRegex(ValueError, "--device-profile"):
                harbor.main(["perf", "PerfStreet", "--capture", str(self.frames)])
            launch.assert_not_called()

    def test_dry_run_schema(self):
        out = io.StringIO()
        with patch("subprocess.run") as run, redirect_stdout(out):
            harbor.main(["perf", "PerfTraverse", "--device-profile", "phone", "--dry-run"])
            run.assert_not_called()
        self.assertEqual(json.loads(out.getvalue()), phone.contract("low", "PerfTraverse"))

    def test_cli_nonzero_for_incomplete_or_failed(self):
        args = ["summarize", str(self.frames), "--device-profile", "phone"]
        for row in ("20,1,,40", "80,105,912,493"):
            self.frames.write_text(self.title + row)
            out = io.StringIO()
            with redirect_stdout(out), self.assertRaises(RuntimeError):
                harbor.main(args)
            self.assertFalse(json.loads(out.getvalue())["within_budget"])
