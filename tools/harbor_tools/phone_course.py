"""Build only the non-rendering browser companion for the isolated UE validation course."""

import json
from pathlib import Path
import re
import shutil

from . import touch
from .layouts import block, perf_street

ROOT = Path(__file__).resolve().parents[2]
UI = ROOT / "Web/Phone"
CORE = ROOT / "Source/GlassHarbor/Phone"
TEMPLATE = Path(__file__).with_name("phone_ue")
MAP = "/Game/Phone/Quay"
MODE = "/Script/GlassHarbor.GHPhoneMode"
COMPANION_FILES = ("backups.mjs", "companion.mjs", "controls.css", "controls.mjs", "course.css",
                   "course.mjs", "motion.mjs", "page.mjs", "recording.mjs", "saves.mjs", "session.mjs")


def schema():
    data = {"inputs": [], "frame": [], "saved": []}
    for row in (CORE / "GHPhoneFields.inl").read_text(encoding="utf-8").splitlines():
        if not row or row.startswith("//"):
            continue
        match = re.fullmatch(r"GH_(INPUT|FRAME|SAVE)\(([A-Za-z]\w*)(?:, (.+))?\)", row)
        if not match:
            raise ValueError("Malformed phone contract line: " + row)
        kind, name, args = match.groups()
        if kind == "SAVE":
            default, minimum, maximum, integer = map(int, args.split(", "))
            if not minimum <= default <= maximum or integer not in (0, 1):
                raise ValueError("Malformed field range: " + row)
            data["saved"].append([name, minimum, maximum, integer])
        else:
            data["inputs" if kind == "INPUT" else "frame"].append(name)
    if any(not group for group in data.values()):
        raise ValueError("Empty phone schema")
    for group in data.values():
        names = [s if isinstance(s, str) else s[0] for s in group]
        if len(names) != len(set(names)):
            raise ValueError("Duplicate course field")
    return data


def manifest(texture_sets=()):
    """An uncooked source copy has no verified textures."""
    return {"wire": schema(), "controls": touch.spec(), "textureSets": sorted(texture_sets)}


def course_layout():
    """Rebuild the street as a cookable validation level, leaving editor fixtures alone."""
    level = perf_street()
    level["lights"] = []
    level["sun_shadows"] = False
    level["shapes"] = [s for s in level["shapes"] if s["name"] != "HighTideProxy"]
    # Leave room to pass the single camera pole on either side.
    block(level, "TidePlane", (0, 1050, -55), (8800, 1100, 20))
    block(level, "SafetyRail", (0, 475, 65), (8800, 25, 130))
    block(level, "Guard", (0, 475, 600), (8800, 30, 1200))
    block(level, "Camera", (-2200, -250, 158), (54, 68, 60), "Cube")
    block(level, "CameraPost", (-2200, -250, 65), (24, 24, 130), "Cylinder")
    # Conversation outside the spawn capsule. The return zone spans the end gate.
    level["points"]["Broker"] = [-3890, -460, 100]
    level["points"]["Return"] = [3880, -250, 110]
    for side in (-1, 1):
        block(level, "Gate_" + str(side), (3880, -250 + side * 228, 160), (30, 30, 320))
    block(level, "ReturnLintel", (3880, -250, 318), (30, 486, 22))
    for shape in level["shapes"]:
        name = shape["name"]
        if name.startswith("Head_"):
            shape.update(tags=["GH_Detail"], collision="NoCollision")
        if name == "TidePlane":
            shape.update(tags=["GH_Tide"], movable=True, collision="NoCollision")
        if name == "Camera":
            shape.update(tags=["GH_CameraTarget"])
        if name.startswith(("End_", "Side_")) or name == "Guard":
            shape["size"][2] = 1200
            shape["center"][2] = 600
            shape["hidden"] = True
    return level


def install_companion(wasm, *, texture_sets=()):
    """Add phone.html and modules to a new local QA stage. Never replace Epic's page."""
    wasm = Path(wasm)
    entry = wasm / "phone.html"
    folder = wasm / "phone"
    if not (wasm / "index.html").is_file():
        raise ValueError("The phone companion needs the original UE index.html")
    if entry.exists() or folder.exists() or entry.is_symlink() or folder.is_symlink():
        raise ValueError("The phone companion destination already exists")
    folder.mkdir()
    for name in COMPANION_FILES:
        shutil.copyfile(UI / name, folder / name)
    (folder / "manifest.json").write_text(json.dumps(manifest(texture_sets), separators=(",", ":")),
                                          encoding="utf-8")
    shutil.copyfile(UI / "course.html", entry)
    return entry
