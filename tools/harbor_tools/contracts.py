"""One functional scenario and verifier shared by the local and UE5 hosts."""

import json
import math
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]


def scenario(layout):
    other = next(k for k in layout["points"] if k not in ("Start", "Target"))
    return [
        "gh dump", "gh give weapon Sparrow", "gh spawn Guard Target", "gh fire",
        "gh damage 27", "gh god on", "gh damage 88", "gh give implant Spring",
        "gh advance Lullaby Active", "gh save", "gh teleport " + other,
        "gh god toggle", "gh advance Lullaby Complete", "gh damage 73",
        "gh load", "gh quest DryDockDebt Failed", "gh dump",
    ]


def verify_scenario(name, layout, directory):
    script = scenario(layout)
    lines = (directory / "events.jsonl").read_text(encoding="utf-8-sig").splitlines()
    if len(lines) != len(script):
        raise RuntimeError(f"{name}: expected {len(script)} snapshots, received {len(lines)}")
    states = [json.loads(line) for line in lines]
    # The repeated dump is intentional. Select the first frame explicitly.
    after = dict(zip(script, states))
    initial = states[0]
    saved = after["gh save"]
    shot = after["gh fire"]
    warp = next(cmd for cmd in script if cmd.startswith("gh teleport "))
    expected = layout["points"][warp.split()[-1]]
    checks = {
        "player_spawn": (initial["map"] == name and initial["health"] == 100 and
                         math.dist(initial["pose"][:3], layout["points"]["Start"]) < 1),
        "weapon_fire": (after["gh give weapon Sparrow"]["weapons"]["Sparrow"] == 12 and
                        shot["equipped"] == "Sparrow" and shot["weapons"]["Sparrow"] == 11 and
                        shot["shots"] == 1 and shot["hits"] == 1 and
                        shot["enemies"][0]["type"] == "Guard"),
        "damage": (after["gh damage 27"]["health"] == 73 and
                   after["gh damage 88"]["god"] and after["gh damage 88"]["health"] == 73 and
                   not after["gh god toggle"]["god"] and after["gh damage 73"]["health"] == 0),
        "save_load": (saved["implants"] == ["Spring"] and (directory / "slot.txt").stat().st_size > 0
                      and math.dist(after[warp]["pose"][:3], expected) < 1
                      and saved == after["gh load"]),
        "quest_transitions": (initial["quests"]["Lullaby"] == "NotStarted" and
                              saved["quests"]["Lullaby"] == "Active" and
                              after["gh advance Lullaby Complete"]["quests"]["Lullaby"] == "Complete" and
                              after["gh load"]["quests"]["Lullaby"] == "Active" and
                              states[-1]["quests"]["DryDockDebt"] == "Failed"),
        "json_dump": json.loads((directory / "state.json").read_text(encoding="utf-8-sig")) == states[-1],
    }
    failed = [key for key, passed in checks.items() if not passed]
    if failed:
        raise RuntimeError(f"{name} failed: {', '.join(failed)}")
    return checks


def build_local_host(directory):
    private = ROOT / "Source/GlassHarborTests/Private"
    sources = [private / "FixtureSession.cpp", ROOT / "tools/tests/fixture_host.cpp"]
    exe = directory / ("fixture.exe" if sys.platform == "win32" else "fixture")
    if sys.platform == "win32" and shutil.which("cl"):
        cmd = ["cl", "/nologo", "/std:c++17", "/EHsc", "/W4", "/I" + str(private), "/Fe:" + str(exe)]
    else:
        compiler = shutil.which("g++") or shutil.which("clang++")
        if not compiler:
            raise RuntimeError("Local checks need g++, clang++ or a Visual Studio developer shell.")
        cmd = [compiler, "-std=c++17", "-Wall", "-Wextra", "-Wpedantic", "-Werror",
               "-fno-exceptions", "-fno-rtti", "-I", str(private), "-o", str(exe)]
    subprocess.run(cmd + list(map(str, sources)), cwd=directory, check=True)
    return exe


def write_scenario(directory, layout, commands):
    points = [f"{key} {x} {y} {z}" for key, (x, y, z) in layout["points"].items()]
    (directory / "points.txt").write_text("\n".join(points) + "\n", encoding="ascii")
    (directory / "commands.txt").write_text("\n".join(commands) + "\n", encoding="ascii")


def local_script(directory, name, layout, commands):
    exe = build_local_host(directory)
    write_scenario(directory, layout, commands)
    subprocess.run([str(exe), name], cwd=directory, check=True)
    return json.loads((directory / "state.json").read_text(encoding="utf-8"))


def local_checks(directory, layouts):
    exe = build_local_host(directory)
    results = {}
    for name, layout in layouts.items():
        run = directory / name
        run.mkdir()
        write_scenario(run, layout, scenario(layout))
        subprocess.run([str(exe), name], cwd=run, check=True)
        results[name] = verify_scenario(name, layout, run)
        print(f"Local C++ {name}: " + ", ".join(results[name]) + " PASS")
    return results
