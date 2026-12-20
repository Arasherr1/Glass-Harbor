"""Compile a self-contained touch study. No UE content or scripts are executed."""

import base64
import csv
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

from .touch import spec
from .phone_perf import BASIC, MEMORY
from .phone_build import SDK
from .phone_course import CORE

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "Web/Phone"
STUDY = Path(__file__).with_name("review")


DEVICES = ("Galaxy S24 FE", "iPhone 15 Pro or newer")
TRIAL = {
    "Build": ["Date, revision and engine patch / CL", "Source or Launcher, SDK and browser profile",
              "Cook and asset hashes, renderer, tier, orientation", "Trace IDs and local log paths"],
    "Device": ["Model, OS and browser versions", "WebGPU adapter, compatibility result and texture set",
               "CSS viewport, DPR, safe insets T/R/B/L and refresh rate",
               "Battery %, power mode, brightness, room and case temperatures at start"],
    "Cold Wi-Fi": ["Connection and speed", "Tap to control (s)", "Initial transfer (bytes)",
                   "Boot GET/HEAD/range count and shader warm-up (s)", "Second load (s, bytes, reads)"],
    "Cold cellular": ["Connection and speed", "Tap to control (s)", "Initial transfer (bytes)",
                      "Boot GET/HEAD/range count and shader warm-up (s)", "Second load (s, bytes, reads)"],
    "Performance": ["10 min average FPS and 1% low FPS", "p99 (ms), hitches above 50 ms, peak draws",
                    "Peak whole tab (MiB) and measurement source", "Peak Wasm linear memory (MiB)",
                    "Peak JS heap (MiB, diagnostic only)", "Peak resident textures (MiB)",
                    "Growth since warm-up and after five transitions (MiB)",
                    "Frame and memory CSV paths", "R2 session requests and transfer per variant",
                    "First minute vs minute 15 FPS, thermal state, case temperature and battery %",
                    "30 min peak / growth and end-of-run battery %"],
    "Gameplay": ["Both tides, gate safety and route access", "Street, six threats and all three layers",
                 "Weapon switch, all hacks, blade, Lull and dialogue", "Visual deltas by shot and tier"],
    "Stability": ["Portrait entry, rotation during load, rotation in play", "App switch / lock / unlock",
                  "Incoming call, audio and explicit resume", "Killed tab and last restored checkpoint",
                  "Storage persistence, three slots, quicksave, export / reimport",
                  "Any startup or recovery messages observed", "Loads 1–5 peaks, retained memory and outcome"],
    "Comfort": ["Insets in both orientations, text, subtitles and HUD", "Left-handed and RTL fit",
                "Tester A • dominant hand, misses, reach, fatigue, comfort 1–5",
                "Tester B • dominant hand, misses, reach, fatigue, comfort 1–5",
                "Tester C • dominant hand, misses, reach, fatigue, comfort 1–5"],
    "Outcome": ["Pass / fail / incomplete per device", "First failing step, evidence and known gaps"],
}


def worksheets(folder):
    """Write empty entry fields only. Never seed apparent measurements."""
    with (folder / "device-log.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        out = csv.writer(stream)
        out.writerow(["Phase", "Record", *DEVICES, "Notes or evidence path"])
        for phase, prompts in TRIAL.items():
            for prompt in prompts:
                out.writerow([phase, prompt] + [""] * (len(DEVICES) + 1))
    for name, columns in (("frames", BASIC), ("memory", ("elapsed_s",) + MEMORY)):
        (folder / (name + ".csv")).write_text(",".join(columns) + "\n", encoding="utf-8")


def compile_check():
    """A small standalone course-logic check. No engine, renderer or remote service."""
    # On Windows the compiler entry point is normally em++.bat.
    compiler = shutil.which("em++") or "em++"
    version = subprocess.check_output([compiler, "--version"], text=True).splitlines()[0]
    if SDK not in version.split():
        raise RuntimeError(f"Use Emscripten {SDK} for the optional offline test")
    with tempfile.TemporaryDirectory(prefix="gh-test-") as directory:
        target = Path(directory) / "check.wasm"
        subprocess.run([compiler, "-std=c++17", "-O2", "-Werror", "-Wall", "-Wextra", "-sMEMORY64=2",
                        "-sSTANDALONE_WASM", "--no-entry", "-fno-exceptions", "-fno-rtti",
                        "-sEXPORTED_FUNCTIONS=_PhoneCheck", "-sINITIAL_MEMORY=2MB", "-I" + str(CORE),
                        str(ROOT / "tools/tests/phone_check.cpp"), "-o", str(target)], check=True)
        return base64.b64encode(target.read_bytes()).decode("ascii")


def render(*, wasm_check=False):
    image = (ROOT / "Docs/Reference/01-Lantern-Row.png").read_bytes()
    if not image.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Use git lfs pull for the approved Lantern Row image")
    source = "data:image/png;base64," + base64.b64encode(image).decode("ascii")
    return study_html(source, compile_check() if wasm_check else None)


def study_html(art_source, check):
    """The downloaded study and the GitHub-connected site share all controls and behavior."""
    script = "\n".join((WEB / name).read_text(encoding="utf-8")
                       for name in ("controls.mjs", "saves.mjs", "session.mjs", "motion.mjs"))
    page = (STUDY / "index.html").read_text(encoding="utf-8")
    return (page.replace("/*CONTROL_STYLE*/", (WEB / "controls.css").read_text(encoding="utf-8"))
            .replace("/*REVIEW_STYLE*/", (STUDY / "review.css").read_text(encoding="utf-8"))
            .replace("ART_SOURCE", art_source)
            .replace("/*MODULES*/", script)
            .replace("/*CHECK*/", json.dumps(check))
            .replace("/*SPEC*/", json.dumps(spec(), separators=(",", ":")))
            .replace("/*APP*/", (STUDY / "review.mjs").read_text(encoding="utf-8")))
