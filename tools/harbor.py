"""Glass Harbor test CLI. Run from the repository root with Python 3.10+."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import zlib

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from tools.harbor_tools.contracts import local_checks, local_script
from tools.harbor_tools.launcher import launch, new_run, write_json
from tools.harbor_tools.layouts import layouts
from tools.harbor_tools.perf import summarize
from tools.harbor_tools import phone_build, phone_perf, phone_review, touch
from tools.harbor_tools.plans import render
from tools.harbor_tools.web_package import inspect as inspect_package


def frame_count(text):
    count = int(text)
    if not 1 <= count <= 36000:
        raise argparse.ArgumentTypeError("frame count must be between 1 and 36000")
    return count


def capture_count(text):
    count = int(text)
    if count < 1:
        raise argparse.ArgumentTypeError("frame count must be positive")
    return count


def command(text):
    if (not text.strip() or len(text) > 256 or not text.isascii() or not text.isprintable()
            or ";" in text):
        raise argparse.ArgumentTypeError("supply one printable gh command per --cmd")
    return text.strip()


def profile_args(parser):
    parser.add_argument("--device-profile", choices=("desktop", "phone"), default="desktop")
    parser.add_argument("--tier", choices=tuple(phone_perf.PHONE_LIMITS), help="phone preset (default low)")
    parser.add_argument("--memory", type=Path, help="separate elapsed_s,tab_mib,wasm_mib CSV")


def parser_for(maps):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("list", help="list named points and cameras")
    sub.add_parser("plans", help="write scaled SVG plans from the test layouts")
    review = sub.add_parser("phone-review", help="write an offline control study and the shared touch JSON")
    review.add_argument("--wasm-check", action="store_true",
                        help="compile and embed the optional offline course logic check with em++")
    review.add_argument("--pages-zip", action="store_true",
                        help="also prepare a local Pages Direct Upload ZIP of the touch study only")
    course = sub.add_parser("phone-build", help="inspect UE or prepare a local, isolated Shipping course")
    course.add_argument("--engine-root", type=Path, default=os.environ.get("UE_ROOT"))
    course.add_argument("--install-type", choices=("launcher", "source"))
    course.add_argument("--source-revision", help="Full engine commit for a source build")
    course.add_argument("--course-config", type=Path,
                        help="local QA Config folder with DefaultEngine.ini and DefaultGame.ini for --cook or --prepare")
    mode = course.add_mutually_exclusive_group()
    mode.add_argument("--prepare", action="store_true", help="create an isolated source copy only")
    mode.add_argument("--verify-sdk", action="store_true", help="execute only the Turnkey SDK check")
    mode.add_argument("--cook", action="store_true", help="verify SDK, build editor and cook the local course")
    mode.add_argument("--handoff", action="store_true", help="write a Windows source kit from the current Git revision")
    course.add_argument("--bundle", action="store_true", help="also create a local playable test ZIP after --cook")
    mode.add_argument("--dry-run", action="store_true", help="print checks and planned commands without writing")
    local = sub.add_parser("local", help="compile and run fixture logic without Unreal")
    local.add_argument("map", nargs="?", choices=list(maps), help="default: test all maps")
    local.add_argument("--cmd", action="append", type=command,
                       help="run a custom script on the specified map, repeatable")
    summary = sub.add_parser("summarize", help="read a previously captured frames.csv")
    summary.add_argument("csv", type=Path)
    profile_args(summary)
    package = sub.add_parser("web-check", help="validate static output offline, without uploading")
    package.add_argument("pages", type=Path, help="Pages output directory")
    package.add_argument("--r2", type=Path, help="sibling R2 staging tree with a local r2-plan.json")
    package.add_argument("--stock", action="store_true", help="require stock UE 5.9 loader headers and Wasm")
    package.add_argument("--phone", action="store_true", help="require a complete staged Quay phone release")
    stage = sub.add_parser("web-stage", help="split a checked Quay cook into local Pages and R2 trees")
    stage.add_argument("run", type=Path, help="completed phone-build --cook output directory")
    stage.add_argument("--r2-origin", required=True, help="HTTPS asset origin with no path, credentials or query")
    stage.add_argument("--pages-origin", help="exact HTTPS game origin for a local R2 CORS policy draft")
    stage.add_argument("--output", type=Path, default=Path("Packaged/Web"), help="new parent for Pages and R2")
    stage.add_argument("--reads", type=Path, help="optional JSON of measured startup and session reads per logical path")
    for action, description in {
        "maps": "generate the four uncooked UE test levels",
        "play": "open an interactive test session",
        "run": "execute debug commands and dump state",
        "test": "run functional checks on all four maps in UE",
        "verify": "check all four maps, capture each entry and profile PerfStreet",
        "shot": "capture the selected camera to a PNG",
        "perf": "sample frame and RHI counters at a camera",
    }.items():
        subparser = sub.add_parser(action, help=description)
        subparser.add_argument("--engine-root", type=Path, default=os.environ.get("UE_ROOT"))
        subparser.add_argument("--skip-build", action="store_true", help="reuse existing editor binaries")
        subparser.add_argument("--fresh", action="store_true", help="create a new set of generated maps")
        subparser.add_argument("--dry-run", action="store_true", help="print commands without writing files")
        subparser.set_defaults(cmd=[], camera="Entry", warmup=120, frames=300)
        if action not in ("test", "verify", "maps"):
            choices = list(maps)
            if action == "perf":
                choices.extend(k for k in phone_perf.PHONE_SCENES if k not in maps)
            subparser.add_argument("map", choices=choices)
            subparser.add_argument("--cmd", action="append", type=command, help="one gh command, repeatable")
        if action in ("shot", "perf"):
            subparser.add_argument("camera", nargs="?", default="Entry")
        if action in ("shot", "perf", "verify"):
            subparser.add_argument("--warmup", type=frame_count, default=120)
        if action == "perf":
            profile_args(subparser)
            subparser.add_argument("--capture", type=Path, help="phone frame CSV, analyzed without an editor")
            subparser.add_argument("--frames", type=capture_count, default=None)
        if action == "verify":
            subparser.add_argument("--frames", type=frame_count, default=300)
    return parser


def phone_capture(options):
    scene = getattr(options, "map", None)
    tier = options.tier or "low"
    if scene:
        if scene not in phone_perf.PHONE_SCENES:
            raise ValueError("Phone capture scenes: " + ", ".join(phone_perf.PHONE_SCENES))
        if options.dry_run:
            print(json.dumps(phone_perf.contract(tier, scene), indent=2))
            return
        if options.cmd or options.fresh or options.camera != "Entry" or options.skip_build:
            raise ValueError("Phone analysis reads a recording and cannot execute editor options.")
        path = options.capture
    else:
        path = options.csv
    if not path:
        raise ValueError("Supply --capture frames.csv from the phone or use --dry-run for the CSV schema.")
    report = phone_perf.analyze(path, tier=tier, memory=options.memory, scene=scene,
                                expected=getattr(options, "frames", None))
    print(json.dumps(report, indent=2, allow_nan=False))
    if not report["complete"]:
        raise RuntimeError("Incomplete phone readings. See incomplete_counters above.")
    if not report["within_budget"]:
        raise RuntimeError("Phone budget exceeded. See over_budget above.")


def main(argv=None):
    maps = layouts()
    options = parser_for(maps).parse_args(argv)
    if options.action in ("perf", "summarize"):
        if options.device_profile == "phone":
            return phone_capture(options)
        if options.memory or options.tier or getattr(options, "capture", None):
            raise ValueError("Use --device-profile phone with --capture, --memory or --tier.")
        if options.action == "perf":
            if options.map not in maps:
                raise ValueError("Desktop perf requires a fixture map. Run the list command.")
            if options.frames and options.frames > 36_000:
                raise ValueError("Desktop frame count must be between 1 and 36000")
            options.frames = options.frames or 300
    if options.action == "phone-build":
        phone_build.launch(options)
    elif options.action == "list":
        for name, m in maps.items():
            print(f"{name}   points: {', '.join(m['points'])}   cameras: {', '.join(m['cameras'])}")
    elif options.action == "phone-review":
        folder = new_run()
        write_json(folder / "touch.json", touch.spec())
        phone_review.worksheets(folder)
        page = folder / "phone.html"
        html = phone_review.render(wasm_check=options.wasm_check).encode("utf-8")
        page.write_bytes(html)
        print(f"Offline control study (no Unreal runtime): {page}")
        if options.pages_zip:
            from tools.harbor_tools.phone_bundle import study_pages
            print("Pages ZIP (touch study only, no upload):", study_pages(folder, html))
    elif options.action == "plans":
        path = new_run() / "TestMaps.svg"
        path.write_text(render(maps), encoding="utf-8")
        print(path)
    elif options.action == "local":
        if options.cmd and not options.map:
            raise ValueError("Supply a map name for a local command script.")
        folder = new_run()
        if options.cmd:
            state = local_script(folder, options.map, maps[options.map], options.cmd)
            print("Local C++ state (standalone)")
            print(json.dumps(state, indent=2))
        else:
            selected = {options.map: maps[options.map]} if options.map else maps
            results = local_checks(folder, selected)
            write_json(folder / "local-tests.json", {"host": "standalone", "checks": results})
    elif options.action == "web-stage":
        from tools.harbor_tools.web_stage import stage_release
        report = stage_release(options.run, options.output, options.r2_origin, options.reads, options.pages_origin)
        print(json.dumps(report, indent=2))
        if not report["ok"]:
            raise RuntimeError("Package checks failed. No release directory was created.")
    elif options.action == "web-check":
        if options.phone and not options.pages.is_dir():
            raise RuntimeError(f"No phone release at {options.pages}. Run phone-build --cook on Windows UE 5.9 "
                               "and web-stage on that completed run. See Docs/WEB_RELEASE.md. No upload.")
        report = inspect_package(options.pages, r2=options.r2, stock=options.stock, phone=options.phone)
        print(json.dumps(report, indent=2))
        if not report["ok"]:
            raise RuntimeError("Static package preflight failed. See errors above.")
    elif options.action == "summarize":
        report = summarize(options.csv)
        print(json.dumps(report, indent=2))
        if not report["complete"]:
            raise RuntimeError("Incomplete performance counters")
    else:
        launch(options, maps)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, KeyError, IndexError, subprocess.SubprocessError, zlib.error) as error:
        sys.exit(f"Harbor test failed: {error}")
