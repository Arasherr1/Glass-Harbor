"""Build GlassHarborEditor, start a rendered UE5 session and verify its evidence."""

import argparse
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import zlib


ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "GlassHarbor.uproject"
SCRIPT = ROOT / "tools" / "capture_editor.py"
MAP = "/Engine/Maps/Templates/Template_Default"


def commands(engine_root, run_dir, platform):
    engine = engine_root / "Engine"
    if platform == "win32":
        target = "Win64"
        builder = engine / "Build/BatchFiles/Build.bat"
        editor = engine / "Binaries/Win64/UnrealEditor-Cmd.exe"
    elif platform.startswith("linux"):
        target = "Linux"
        builder = engine / "Build/BatchFiles/Linux/Build.sh"
        editor = engine / "Binaries/Linux/UnrealEditor"
    else:
        raise RuntimeError(f"Unsupported editor host: {platform}")
    build = [str(builder), "GlassHarborEditor", target, "Development",
             f"-Project={PROJECT}", "-WaitMutex"]
    launch = [str(editor), str(PROJECT), MAP, f"-ExecutePythonScript={SCRIPT}",
              f"-abslog={run_dir / 'editor.log'}", "-unattended", "-nop4", "-nosplash", "-nosound"]
    return build, launch


def check_png(image):
    """Check the non-interlaced 8-bit RGB or RGBA image expected from UE."""
    data = image.read_bytes()
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise RuntimeError("Missing PNG signature")
    pos = 8
    compressed = bytearray()
    channels = None
    while pos + 12 <= len(data):
        size, kind = struct.unpack_from(">I4s", data, pos)
        end = pos + 8 + size
        if end + 4 > len(data):
            break
        chunk = data[pos + 8:end]
        if zlib.crc32(kind + chunk) != struct.unpack_from(">I", data, end)[0]:
            raise RuntimeError("PNG checksum mismatch")
        if kind == b"IHDR" and pos == 8 and size == 13:
            width, height, depth, color, *flags = struct.unpack(">IIBBBBB", chunk)
            channels = {2: 3, 6: 4}.get(color)
            if (width, height, depth) != (1280, 720, 8) or not channels or any(flags):
                raise RuntimeError("Expected a 1280 x 720 RGB or RGBA screenshot")
        elif kind == b"IDAT":
            compressed.extend(chunk)
        elif kind == b"IEND" and not size and channels and compressed:
            rows = zlib.decompress(compressed)
            stride = 1 + channels * width
            if len(rows) != stride * height or max(rows[::stride]) > 4:
                raise RuntimeError("Invalid PNG scanlines")
            return
        pos = end + 4
    raise RuntimeError("Incomplete PNG viewport capture")


def verify(run_dir):
    log = (run_dir / "editor.log").read_text(encoding="utf-8-sig", errors="replace")
    if f"GlassHarbor smoke complete | {run_dir.name}" not in log:
        raise RuntimeError("The editor did not confirm this capture. Inspect editor.log.")
    image = run_dir / "viewport.png"
    check_png(image)
    return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine-root", type=Path, default=os.environ.get("UE_ROOT"),
                        help="UE installation directory containing Engine/ (default: UE_ROOT)")
    parser.add_argument("--skip-build", action="store_true", help="Use an existing editor target")
    parser.add_argument("--dry-run", action="store_true", help="Print commands without launching UE")
    args = parser.parse_args()
    if not args.engine_root:
        parser.error("Provide --engine-root or set UE_ROOT to the UE5 installation directory")
    engine_root = args.engine_root.expanduser().resolve()
    parent = ROOT / "Saved" / "EditorSmoke"
    if args.dry_run:
        build, launch = commands(engine_root, parent / "dry-run", sys.platform)
        if not args.skip_build:
            print(subprocess.list2cmdline(build))
        print(subprocess.list2cmdline(launch))
        return
    parent.mkdir(parents=True, exist_ok=True)
    run_dir = Path(tempfile.mkdtemp(prefix="run-", dir=parent))
    print(f"Run directory: {run_dir}", flush=True)
    build, launch = commands(engine_root, run_dir, sys.platform)
    for executable in [launch[0]] if args.skip_build else [build[0], launch[0]]:
        if not Path(executable).is_file():
            raise FileNotFoundError(f"Missing Unreal Engine tool: {executable}")
    if not args.skip_build:
        with (run_dir / "build.log").open("wb") as output:
            subprocess.run(build, cwd=ROOT, check=True, stdout=output, stderr=subprocess.STDOUT)
    env = dict(os.environ, GLASS_HARBOR_SMOKE_DIR=str(run_dir), GLASS_HARBOR_SMOKE_MAP=MAP)
    subprocess.run(launch, cwd=ROOT, env=env, check=True, timeout=1800)
    print(f"Editor capture: {verify(run_dir)}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, subprocess.SubprocessError, zlib.error) as error:
        sys.exit(f"Editor smoke check failed: {error}")
