"""Offline UE 5.9 readiness and an isolated BC + ASTC Shipping course. No deployment."""

import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

from tools.editor_smoke import editor_invocation, engine_tools
from .launcher import GENERATOR, new_run, write_json
from .phone_course import ROOT, MAP, MODE, TEMPLATE, course_layout, manifest
from .quay_stage import finish_cook
from .web_package import inspect

SDK = "6.0.10"
ISSUES = ("UE-411514", "UE-412029", "UE-412148", "UE-411671", "UE-411884", "UE-411710",
          "UE-411672", "UE-412037", "UE-412003", "UE-411439", "UE-419831")


def readiness(root, kind, revision=None, platform=sys.platform, *, sdk_only=False):
    """Read local metadata only. An installed document mention never proves a fix."""
    problems = []
    report = {"install_type": kind, "source_revision": revision, "engine": None,
              "expected_emsdk": SDK, "sdk_verified": False, "docs_checked": 0,
              "issue_mentions": {key: [] for key in ISSUES}, "issue_review": "unverified",
              "blockers": problems}
    if kind not in ("source", "launcher"):
        problems.append("Specify --install-type source or launcher for the installed engine")
    if kind == "source" and not revision:
        problems.append("Record the exact source commit with --source-revision")
    if revision is not None and (kind != "source" or not re.fullmatch("[0-9a-fA-F]{40}", revision)):
        raise ValueError("--source-revision needs the source checkout's full 40-digit commit")
    if not root:
        problems.append("No UE_ROOT or --engine-root supplied")
        return report
    base = Path(root) / "Engine"
    version = base / "Build/Build.version"
    fields = ("MajorVersion", "MinorVersion", "PatchVersion", "Changelist", "CompatibleChangelist")
    if version.is_file():
        raw = json.loads(version.read_text(encoding="utf-8-sig"))
        if not isinstance(raw, dict) or any(type(raw.get(k)) is not int or raw[k] < 0 for k in fields):
            problems.append("Missing or invalid version or changelist in Engine/Build/Build.version")
        else:
            report["engine"] = {k: raw[k] for k in fields}
            report["branch_name"] = raw.get("BranchName")  # local report only
            if (raw["MajorVersion"], raw["MinorVersion"]) != (5, 9):
                problems.append("This course targets UE 5.9")
            if kind == "launcher" and not raw["Changelist"]:
                problems.append("Launcher build lacks an exact changelist")
    else:
        problems.append("Missing Engine/Build/Build.version")
    docs = base / "Platforms/Wasm/Docs"
    if docs.is_dir():
        for filename in sorted(docs.rglob("*")):
            if (filename.suffix.lower() not in (".md", ".txt") or not filename.is_file()
                    or filename.is_symlink() or filename.stat().st_size > 4 * 1024 * 1024):
                continue
            report["docs_checked"] += 1
            for n, line in enumerate(filename.read_text(encoding="utf-8-sig", errors="replace").splitlines(), 1):
                for key in set(re.findall(r"\bUE-\d+\b", line)).intersection(ISSUES):
                    report["issue_mentions"][key].append(
                        filename.relative_to(docs).as_posix() + ":" + str(n))
    elif not (base / "Platforms/Wasm").is_dir():
        problems.append("Wasm platform files are absent")
    tools = [uat_path(root, platform)]
    if not sdk_only:
        build, editor = engine_tools(Path(root), platform)
        tools.extend((Path(build[0]), editor, base / "Platforms/Wasm/Build/Tools/deploy/check_stage.py"))
    for item in tools:
        if not item.is_file():
            problems.append("Missing Engine/" + item.relative_to(base).as_posix())
    return report


def uat_path(root, platform):
    return Path(root) / "Engine/Build/BatchFiles" / ("RunUAT.bat" if platform == "win32" else "RunUAT.sh")


def sdk_valid(log):
    """Require both facts on a Wasm status line. Ignore success messages for other platforms."""
    rows = [s for s in log.splitlines() if re.search(r"\bWasm\b", s, re.I)
            and re.search(r"\bStatus\s*=", s, re.I)]
    return bool(rows and re.search(r"\bStatus\s*=\s*Valid\b", rows[-1], re.I)
                and re.search(r"\bCurrent_Sdk\s*=\s*" + re.escape(SDK) + r"(?=[,\s)]|$)", rows[-1], re.I))


def course_settings(original):
    """Override the two game entry settings only in the QA copy of GameMapsSettings."""
    heading = "[/Script/EngineSettings.GameMapsSettings]"
    section = False
    configured = False
    lines = []
    for line in original.splitlines():
        if line.strip().startswith("["):
            section = line.strip().casefold() == heading.casefold()
        if section and re.match(r"(?i)^\s*(?:GameDefaultMap|GlobalDefaultGameMode)\s*=", line):
            continue
        lines.append(line)
        if section and line.strip().casefold() == heading.casefold() and not configured:
            lines.extend((f"GameDefaultMap={MAP}", f"GlobalDefaultGameMode={MODE}"))
            configured = True
    if not configured:
        lines.extend((heading, f"GameDefaultMap={MAP}", f"GlobalDefaultGameMode={MODE}"))
    return "\n".join(lines) + "\n"


def prepare(run, config=None):
    """Construct a disposable source copy. No PC configuration or .umap is overwritten."""
    run = Path(run)
    project = run / "Project"
    project.mkdir()
    (project / "Config").mkdir()
    (project / "Content").mkdir()
    shutil.copyfile(ROOT / "GlassHarbor.uproject", project / "GlassHarbor.uproject")
    config = Path(config) if config else ROOT / "Config"
    # Only bring the two project settings files from the installed Editor.
    # Source, build rules and the map recipe always come from this checkout.
    for name in ("DefaultGame.ini", "DefaultEngine.ini"):
        shutil.copyfile(config / name, project / "Config" / name)
    source = project / "Source"
    shutil.copytree(ROOT / "Source", source, ignore=shutil.ignore_patterns("Binaries", "Intermediate"))
    # QA-only pawn and game mode. The original Windows module rules are unchanged.
    module = source / "GlassHarbor"
    for name in ("GHPhoneMode.h", "GHPhoneMode.cpp"):
        shutil.copyfile(TEMPLATE / name, module / name)
    build = module / "GlassHarbor.Build.cs"
    rules = build.read_text(encoding="utf-8")
    marker = '"Core", "CoreUObject", "Engine"'
    if rules.count(marker) != 1:
        raise RuntimeError("Check the current module rules before adding the course dependencies")
    build.write_text(rules.replace(marker, marker + ', "InputCore", "RHI", "RenderCore"'), encoding="utf-8")
    cfg = project / "Config/DefaultEngine.ini"
    cfg.write_text(course_settings(cfg.read_text(encoding="utf-8-sig")), encoding="utf-8")
    write_json(run / "maps.json", {"root": "/Game/Phone/", "maps": {"Quay": course_layout()}})
    write_json(run / "phone-contract.json", manifest())
    return project / "GlassHarbor.uproject"


def commands(root, run, platform=sys.platform):
    root, run = Path(root), Path(run)
    game = run / "Project/GlassHarbor.uproject"
    builder, editor = engine_tools(root, platform)
    uat = str(uat_path(root, platform))
    host = "Win64" if platform == "win32" else "Linux"
    python = root / f"Engine/Binaries/ThirdParty/Python3/{host}"
    python /= "python.exe" if platform == "win32" else "bin/python3"
    check = root / "Engine/Platforms/Wasm/Build/Tools/deploy/check_stage.py"
    archive = run / "Shipping"
    astc = run / "ASTC"
    common = [uat, "BuildCookRun", f"-project={game}", "-platform=Wasm", "-clientconfig=Shipping",
              "-build", "-cook", "-stage", "-pak", "-iostore", f"-map={MAP}", "-nop4", "-unattended"]
    return {
        "turnkey": [uat, "Turnkey", "-command=VerifySdk", "-platform=Wasm"],
        "editor": [builder[0], "GlassHarborEditor", host, "Development", f"-Project={game}", "-WaitMutex"],
        "map": [str(editor), str(game), "/Engine/Maps/Entry", f"-ExecutePythonScript={GENERATOR}",
                f"-abslog={run / 'map-editor.log'}", "-unattended", "-nosplash", "-nop4", "-nosound", "-nullrhi"],
        "astc": common + ["-cookflavor=ASTC", f"-stagingdirectory={astc}"],
        "shipping": common + ["-package", "-archive", f"-archivedirectory={archive}",
                              f"-stagingdirectory={run / 'BC'}", f"-WasmAddTextureSet={astc / 'Wasm_ASTC'}"],
        "check": [str(python) if python.is_file() else sys.executable, str(check), str(archive / "Wasm")],
    }


def run_tool(name, args, run, root):
    log = run / f"{name}.log"
    print(f"Running {name}. Local log {log}", flush=True)
    env = dict(os.environ, GLASS_HARBOR_MAP_RUN=str(run))
    call = editor_invocation(args, sys.platform) if name == "map" else args
    with log.open("wb") as stream:
        subprocess.run(call, cwd=root, env=env, check=True, stdout=stream, stderr=subprocess.STDOUT)


def launch(options):
    if options.bundle and not options.cook:
        raise ValueError("--bundle requires --cook. Use --handoff for a source-only ZIP.")
    if options.course_config and not (options.cook or options.prepare):
        raise ValueError("--course-config goes with --prepare or --cook")
    if options.handoff:
        from .phone_bundle import handoff
        print("Windows source kit only (no Unreal build):", handoff(new_run()))
        return
    root = options.engine_root.resolve() if options.engine_root else None
    report = readiness(root, options.install_type, options.source_revision, sdk_only=options.verify_sdk)
    if options.dry_run:
        base = root or Path("UE_ROOT")
        plan = commands(base, Path("NEW_RUN"))
        print(json.dumps({"inspection": report, "local_commands_only": plan,
                          "course": MAP, "deploy": False}, indent=2))
        return
    if not (options.cook or options.prepare or options.verify_sdk):
        print(json.dumps(report, indent=2))
        if report["blockers"]:
            raise RuntimeError("Phone build inputs unavailable. See blockers above.")
        return

    run = new_run()
    if options.prepare:
        project = prepare(run, options.course_config)
        print("Prepared source only. Engine execution is still required.")
        print(project)
        return
    write_json(run / "engine.json", report)
    if report["blockers"]:
        raise RuntimeError("Cannot run UE tools. " + ". ".join(report["blockers"]))
    plan = commands(root, run)
    run_tool("turnkey", plan["turnkey"], run, root)
    report["sdk_verified"] = sdk_valid((run / "turnkey.log").read_text(encoding="utf-8", errors="replace"))
    write_json(run / "engine.json", report)
    if not report["sdk_verified"]:
        raise RuntimeError("Turnkey did not confirm Status=Valid and Current_Sdk=" + SDK + " for Wasm")
    if options.verify_sdk:
        print("Wasm SDK verified. Review exact-build issues in the installed documentation.")
        return
    project = prepare(run, options.course_config)
    for name in ("editor", "map", "astc", "shipping", "check"):
        run_tool(name, plan[name], run, root)
        if name == "map":
            generated = json.loads((run / "generated.json").read_text(encoding="utf-8"))
            if (generated.get("maps") != ["Quay"] or generated.get("root") != "/Game/Phone/"
                    or not (project.parent / "Content/Phone/Quay.umap").stat().st_size):
                raise RuntimeError("The isolated Quay level was not generated")
        if name == "astc":
            if not any(f.is_file() and f.stat().st_size for f in (run / "ASTC/Wasm_ASTC").rglob("*")):
                raise RuntimeError("Missing Wasm_ASTC data. Check this engine's texture set support.")
    stage = run / "Shipping/Wasm"
    if not any(f.stat().st_size for f in stage.rglob("*.wasm") if f.is_file()):
        raise RuntimeError("No staged .wasm file")
    entry = finish_cook(run, report)
    # This raw stock stage is for local testing. The release will require a Pages/R2 split.
    limits = inspect(stage, stock=True)
    write_json(run / "raw-stage-check.json", limits)
    print("Local course entry", entry)
    print("Raw stage meets Pages constraints:", limits["ok"])
    if options.bundle:
        from .phone_bundle import bundle
        print("Local Quay QA ZIP:", bundle(run))
    print("Inspect the selected texture set and HTTP traces on both devices. No upload was performed.")
