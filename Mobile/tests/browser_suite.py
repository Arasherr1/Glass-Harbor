"""Run the phone browser checks serially against the staged Worker files."""
import argparse
from contextlib import nullcontext
from pathlib import Path
import subprocess
import sys
import time

from site_server import server, SITE

MOBILE = Path(__file__).resolve().parents[1]
ENGINES = ("chromium", "webkit")
CASES = ("layout", "camera", "adaptive", "hud", "play", "render", "lifecycle", "recovery", "offline", "finish", "roam", "endings")


def suite(args):
    if args.url and 'offline' in args.cases:
        raise SystemExit("The outage fixture needs a local origin. Select other cases with --cases.")
    failed = []
    count = 0
    with (nullcontext(args.url) if args.url else server()) as url:
        for case in args.cases:
            ending = case in ("finish", "roam")
            for engine in args.engines:
                if ending and engine != "webkit":
                    continue  # Full-route touch harness uses WebKit.
                name = case + "-" + engine
                cmd = [sys.executable, "-B", "-u", "tests/" + ("finish" if ending else case) + "_browser.py"]
                if not ending:
                    cmd += ["--engine", engine]
                if case != "offline":
                    cmd += ["--url", url, "--screens", str(args.screens.resolve() / name)]
                if case == "play" and engine == "chromium":
                    cmd.append("--offline")
                if case == "render" and args.gallery and engine == "webkit":
                    cmd.append("--gallery")
                if case == "roam":
                    cmd.append("--roam")
                start = time.monotonic()
                print(f"\nRunning {name}", flush=True)
                code = subprocess.run(cmd, cwd=MOBILE).returncode
                count += 1
                if code:
                    failed.append(name)
                print(name, "FAILED" if code else "passed", f"({time.monotonic()-start:.1f}s)", flush=True)
    if not count:
        raise SystemExit("No applicable cases for that engine.")
    print(f"{count-len(failed)} of {count} browser runs passed")
    if failed:
        raise SystemExit("Failed runs: " + ", ".join(failed))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cases", choices=CASES, nargs="+", default=CASES)
    parser.add_argument("--engines", choices=ENGINES, nargs="+", default=ENGINES)
    parser.add_argument("--screens", type=Path, default=MOBILE / "test-results")
    parser.add_argument("--url", help="Test an existing HTTPS deployment instead of " + str(SITE))
    parser.add_argument("--gallery", action="store_true", help="Capture all nine WebKit views during render")
    suite(parser.parse_args())
