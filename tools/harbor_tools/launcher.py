"""Build the editor target and run uncooked fixtures in isolated UE processes."""

import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import uuid
import zlib

from tools.editor_smoke import PROJECT, ROOT, check_png, command_text, editor_invocation, engine_tools
from .contracts import scenario, verify_scenario, write_scenario
from .perf import summarize

SAVED = ROOT / "Saved" / "HarborTests"
GENERATOR = Path(__file__).with_name("generate_maps.py")
SIZE = (1920, 1080)
MODE = "/Script/GlassHarborTests.GHFixtureGameMode"
PREFIX = "/Game/GH_TestMaps/"


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def new_run(dry=False):
    folder = SAVED / uuid.uuid4().hex
    if not dry:
        folder.mkdir(parents=True)
        print(f"Output: {folder}", flush=True)
    return folder


def map_key(root, layouts):
    version = root / "Engine/Build/Build.version"
    digest = hashlib.sha256(GENERATOR.read_bytes())
    digest.update(str(root).encode())
    if version.is_file():
        digest.update(version.read_bytes())
    digest.update(json.dumps(layouts, sort_keys=True).encode())
    return digest.hexdigest()


def game_command(editor, maps, run, name, action, camera, warmup, frames):
    url = maps + "/" + name + "?game=" + MODE
    args = [str(editor), str(PROJECT), url, "-game", "-nop4", "-nosplash", "-nosound",
            f"-abslog={run / 'engine.log'}", f"-GHRunId={run.name}", f"-GHMap={name}",
            f"-GHAction={action}", f"-GHWarmup={warmup}", f"-GHFrames={frames}"]
    if action != "play":
        args += ["-unattended", "-NoScreenMessages"]
    if action == "run":
        args.append("-nullrhi")
    if action in ("shot", "perf"):
        args += [f"-GHCamera={camera}", "-RenderOffscreen", "-windowed", "-ForceRes",
                 f"-ResX={SIZE[0]}", f"-ResY={SIZE[1]}", "-NoVSync"]
    return args


def ensure_maps(editor, root, layouts, setup, fresh, dry):
    key = map_key(root, layouts)
    cache = SAVED / ("maps-" + key + ".json")
    if not fresh and not dry and cache.is_file():
        try:
            info = json.loads(cache.read_text(encoding="utf-8"))
            if (isinstance(info, dict) and isinstance(info.get("engine"), str)
                    and re.fullmatch(PREFIX + r"[a-f0-9]{32}", info["root"])
                    and info.get("sha256") and info["sha256"] == map_digests(info, layouts)):
                return info
        except (KeyError, OSError, TypeError, ValueError):
            pass
        print("Map cache out of date. Generating a new set.")
    # Never regenerate in place. Interrupted or edited fixture maps stay intact.
    package = PREFIX + setup.name
    args = [str(editor), str(PROJECT), "/Engine/Maps/Entry",
            f"-ExecutePythonScript={GENERATOR}", f"-abslog={setup / 'generate.log'}",
            "-unattended", "-nosplash", "-nop4", "-nosound", "-nullrhi"]
    if dry:
        print(f"GLASS_HARBOR_MAP_RUN={setup}")
        print(command_text(args, sys.platform))
        return {"root": package, "maps": list(layouts), "engine": "dry run"}
    write_json(setup / "maps.json", {"root": package, "maps": layouts})
    env = dict(os.environ, GLASS_HARBOR_MAP_RUN=str(setup))
    subprocess.run(editor_invocation(args, sys.platform), cwd=ROOT, env=env, check=True, timeout=1800)
    info = json.loads((setup / "generated.json").read_text(encoding="utf-8"))
    if info["root"] != package:
        raise RuntimeError("Map generation wrote to an unexpected package.")
    info["sha256"] = map_digests(info, layouts)
    if not info["sha256"]:
        raise RuntimeError("Map generation incomplete. Inspect generate.log.")
    write_json(cache, info)
    return info


def map_digests(info, layouts):
    if set(info["maps"]) != set(layouts):
        return {}
    folder = ROOT / "Content/GH_TestMaps" / info["root"].split("/")[-1]
    results = {}
    for name in layouts:
        path = folder / (name + ".umap")
        if not path.is_file() or not path.stat().st_size:
            return {}
        results[name] = hashlib.sha256(path.read_bytes()).hexdigest()
    return results


def check_run(run, action, name, frames, camera="Entry"):
    marker = (run / "complete.txt").read_text(encoding="utf-8-sig").strip()
    expected = f"{name} {action}" + (f" {camera}" if action in ("shot", "perf") else "")
    if marker != expected:
        raise RuntimeError(f"Unexpected completion record in {run}")
    state = json.loads((run / "state.json").read_text(encoding="utf-8-sig"))
    if state["map"] != name or state["schema"] != 1:
        raise RuntimeError("Wrong test map or snapshot version")
    if action == "shot":
        image = run / "viewport.png"
        check_png(image, SIZE)
        print(f"Capture: {image}")
    if action == "perf":
        report = summarize(run / "frames.csv", frames)
        write_json(run / "summary.json", report)
        print(json.dumps(report, indent=2))
        if not report["complete"]:
            raise RuntimeError("Unavailable RHI counters. See incomplete_counters in summary.json.")
    if action == "run":
        print(f"State: {run / 'state.json'}")


def jobs(options, layouts):
    if options.action in ("test", "verify"):
        for name in layouts:
            yield name, "test"
        if options.action == "verify":
            for name in layouts:
                yield name, "shot"
            yield "PerfStreet", "perf"
    elif options.action != "maps":
        yield options.map, options.action


def execute_job(options, layouts, editor, maps, name, job, run):
    action = "run" if job == "test" else job
    commands = scenario(layouts[name]) if job == "test" else (options.cmd or ["gh dump"])
    args = game_command(editor, maps["root"], run, name, action, options.camera,
                        options.warmup, options.frames)
    if options.dry_run:
        print(command_text(args, sys.platform))
        print("Commands: " + " | ".join(commands))
        return
    write_scenario(run, layouts[name], commands)
    write_json(run / "request.json", {"map": name, "maps": maps, "action": action,
                                     "camera": options.camera if action in ("shot", "perf") else None,
                                     "warmup": options.warmup, "frames": options.frames})
    subprocess.run(editor_invocation(args, sys.platform), cwd=ROOT, check=True,
                   timeout=None if action == "play" else 1800)
    if action == "play":
        if not (run / "state.json").is_file():
            raise RuntimeError("Missing initial state. Inspect engine.log for startup errors.")
        return
    check_run(run, action, name, options.frames, options.camera)
    if job == "test":
        checks = verify_scenario(name, layouts[name], run)
        write_json(run / "checks.json", checks)
        print(f"Unreal {name}: " + ", ".join(checks) + " PASS")
        return checks


def launch(options, layouts):
    if not options.engine_root:
        raise ValueError("Set UE_ROOT or supply --engine-root pointing to the directory containing Engine/.")
    root = options.engine_root.expanduser().resolve()
    build, editor = engine_tools(root, sys.platform)
    dry = options.dry_run
    action = options.action
    if action in ("shot", "perf") and options.camera not in layouts[options.map]["cameras"]:
        raise ValueError(f"Unknown camera for {options.map}. Run the list command for valid names.")
    if not dry:
        for tool in ([editor] if options.skip_build else [Path(build[0]), editor]):
            if not tool.is_file():
                raise FileNotFoundError(f"Missing Unreal Engine tool: {tool}")
    setup = new_run(dry)
    if not options.skip_build:
        if dry:
            print(subprocess.list2cmdline(build))
        else:
            with (setup / "build.log").open("wb") as log:
                subprocess.run(build, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, check=True)
    maps = ensure_maps(editor, root, layouts, setup, options.fresh, dry)
    print(f"Map folder: {maps['root']} ({maps['engine']})")
    if action == "maps":
        return
    report = {"engine": maps["engine"], "maps": maps["root"], "runs": []}
    failed = []
    for name, job in jobs(options, layouts):
        run = new_run(dry)
        item = {"map": name, "job": job, "id": run.name}
        try:
            checks = execute_job(options, layouts, editor, maps, name, job, run)
            if checks:
                item["checks"] = checks
            item["status"] = "passed"
        except (OSError, ValueError, RuntimeError, KeyError, IndexError,
                zlib.error, subprocess.SubprocessError) as error:
            item.update(status="failed", error=str(error))
            failed.append(f"{name}/{job}")
            print(f"{name}/{job}: {error}", file=sys.stderr)
        if not dry:
            report["runs"].append(item)
            write_json(setup / "verification.json", report)
    if failed:
        raise RuntimeError(f"{', '.join(failed)} failed. Inspect {setup / 'verification.json'}")
