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
from tools.harbor_tools.plans import render


def frame_count(text):
    count = int(text)
    if not 1 <= count <= 36000:
        raise argparse.ArgumentTypeError("frame count must be between 1 and 36000")
    return count


def command(text):
    if (not text.strip() or len(text) > 256 or not text.isascii() or not text.isprintable()
            or ";" in text):
        raise argparse.ArgumentTypeError("supply one printable gh command per --cmd")
    return text.strip()


def parser_for(maps):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("list", help="list named points and cameras")
    sub.add_parser("plans", help="write scaled SVG plans from the test layouts")
    local = sub.add_parser("local", help="compile and run fixture logic without Unreal")
    local.add_argument("map", nargs="?", choices=list(maps), help="default: test all maps")
    local.add_argument("--cmd", action="append", type=command,
                       help="run a custom script on the specified map, repeatable")
    summary = sub.add_parser("summarize", help="read a previously captured frames.csv")
    summary.add_argument("csv", type=Path)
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
            subparser.add_argument("map", choices=list(maps))
            subparser.add_argument("--cmd", action="append", type=command, help="one gh command, repeatable")
        if action in ("shot", "perf"):
            subparser.add_argument("camera", nargs="?", default="Entry")
        if action in ("shot", "perf", "verify"):
            subparser.add_argument("--warmup", type=frame_count, default=120)
        if action in ("perf", "verify"):
            subparser.add_argument("--frames", type=frame_count, default=300)
    return parser


def main(argv=None):
    maps = layouts()
    options = parser_for(maps).parse_args(argv)
    if options.action == "list":
        for name, m in maps.items():
            print(f"{name}   points: {', '.join(m['points'])}   cameras: {', '.join(m['cameras'])}")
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
