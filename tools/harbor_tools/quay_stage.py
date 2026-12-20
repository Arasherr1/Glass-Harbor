"""Confirm the contents of an isolated Quay cook before creating any bundles."""

import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from urllib.parse import unquote, urlsplit

from .launcher import write_json
from .phone_course import COMPANION_FILES, MAP, UI, install_companion, manifest
from .web_package import RANGED, _private, _unique, _walk

SETS = ("astc", "bc")
DATA = (".pak", ".ucas")
RECEIPT = "quay-stage.json"


def sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def node():
    """Use the matching SDK's Node if its environment has been activated."""
    for key in ("WASM_EMSDK_ROOT", "EMSDK"):
        if os.environ.get(key):
            base = Path(os.environ[key]) / "node"
            pattern = "*/bin/node" if os.name != "nt" else "*/bin/node.exe"
            matches = sorted(base.glob(pattern)) + sorted(base.glob("*/node.exe"))
            if matches:
                return str(matches[-1])
    exe = shutil.which("node")
    if not exe:
        raise RuntimeError("Activate the Emscripten SDK or put Node.js on PATH to validate Wasm")
    return exe


def wasm_digest(path):
    """Syntax, type and export validation. Executing the UE loader remains a device test."""
    if path.stat().st_size == 0:
        raise ValueError(f"{path.name}: empty Wasm module")
    check = subprocess.run([node(), str(Path(__file__).with_name("check_wasm.cjs")), str(path)],
                           capture_output=True, text=True, timeout=180)
    if check.returncode or not re.fullmatch("[a-f0-9]{64}", check.stdout):
        raise ValueError(f"{path.name}: invalid Wasm module. {check.stderr.strip()[:240]}")
    return check.stdout


def read_json(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 8 * 1024 * 1024:
        raise ValueError(f"Missing or invalid {path.name}")
    record = json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=_unique)
    if not isinstance(record, dict):
        raise ValueError(f"{path.name} must be a JSON object")
    return record


class Loader(HTMLParser):
    """Check directly linked assets. Runtime-generated requests require a network trace."""

    def __init__(self):
        super().__init__()
        self.references = []
        self.scripts = False
        self.in_script = False

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "base" and values.get("href") not in ("./", "/"):
            raise ValueError("Unsupported base path in UE loader")
        if tag == "script":
            self.in_script = values.get("type", "") in ("", "module", "text/javascript", "application/javascript")
            self.scripts |= bool(self.in_script and values.get("src"))
        if tag in ("script", "img", "source", "audio", "video", "iframe"):
            ref = values.get("src")
        elif tag == "link" and values.get("rel") in ("stylesheet", "preload", "modulepreload", "icon", "manifest"):
            ref = values.get("href")
        else:
            return
        if ref and not ref.startswith("data:"):
            url = urlsplit(ref)
            name = unquote(url.path).removeprefix("./").removeprefix("/")
            if url.netloc or url.scheme or ".." in name.split("/") or not name:
                raise ValueError(f"Unsupported engine reference in index.html: {name}")
            self.references.append(name)

    def handle_endtag(self, tag):
        if tag == "script":
            self.in_script = False

    def handle_data(self, data):
        if self.in_script and data.strip():
            self.scripts = True


def verify_loader(folder, available):
    if not (folder / "index.html").is_file():
        raise ValueError("Missing UE index.html")
    loader = Loader()
    loader.feed((folder / "index.html").read_text(encoding="utf-8-sig"))
    loader.close()
    if not loader.scripts:
        raise ValueError("index.html has no executable UE loader")
    missing = set(loader.references) - set(available)
    if missing:
        raise ValueError("Unresolved index.html references: " + ", ".join(sorted(missing)[:5]))


def verify_companion(folder):
    """Compare the actual shipping UI and the generated JS/C++ contract, including assets."""
    files = {"phone.html": UI / "course.html"}
    files.update({"phone/" + name: UI / name for name in COMPANION_FILES})
    for name, source in files.items():
        target = folder / name
        if (not target.is_file() or target.stat().st_size > 1024 * 1024
                or target.read_text(encoding="utf-8") != source.read_text(encoding="utf-8")):
            raise ValueError(f"Missing or stale Quay companion file: {name}")
    contract = read_json(folder / "phone/manifest.json")
    if contract != json.loads(json.dumps(manifest(SETS))):
        raise ValueError("phone/manifest.json does not match the Quay controls, wire schema or both texture sets")


def inventory(folder):
    """Hash only the serveable tree. Never include symbols, source, keys or command logs."""
    files = {}
    for name, size in sorted(_walk(folder)):
        if _private(name) or name in ("_headers", "_redirects", "r2-plan.json", RECEIPT):
            raise ValueError(f"{name}: remove non-runtime files from Shipping/Wasm")
        if not size:
            raise ValueError(f"{name}: empty Shipping file")
        files[name] = sha256(folder / name)
    return files


def classify(run, files):
    """Identify shipped data by bytes in each independent UAT stage, never by a path hint."""
    known = {}
    for lane, folder in (("astc", run / "ASTC/Wasm_ASTC"), ("bc", run / "BC")):
        for name, size in _walk(folder):
            if lane == "bc" and "wasm_astc" in name.lower().split("/"):
                continue
            ext = Path(name).suffix.lower()
            if ext in RANGED and size:
                known.setdefault((ext, sha256(folder / name)), set()).add(lane)
    lanes = {}
    for name, digest in files.items():
        ext = Path(name).suffix.lower()
        if ext not in RANGED:
            continue
        candidates = known.get((ext, digest), set())
        if not candidates:
            raise ValueError(f"{name}: data does not match either UAT staging directory")
        lanes[name] = next(iter(candidates)) if len(candidates) == 1 else "common"
    sets = {lane for name, lane in lanes.items() if Path(name).suffix.lower() in DATA}
    for lane in SETS:
        if lane not in sets:
            raise ValueError(f"Missing distinct {lane.upper()} .ucas or .pak in final Shipping/Wasm")
    return lanes


def finish_cook(run, report):
    """Called only after Turnkey, both cooks and Epic's original stage check succeed."""
    folder = run / "Shipping/Wasm"
    files = inventory(folder)
    modules = [name for name in files if name.lower().endswith(".wasm")]
    if not modules:
        raise ValueError("No staged .wasm file")
    for name in modules:
        if wasm_digest(folder / name) != files[name]:
            raise ValueError(f"{name}: Wasm changed during validation")
    verify_loader(folder, files)
    lanes = classify(run, files)
    entry = install_companion(folder, texture_sets=set(lanes.values()).intersection(SETS))
    verify_companion(folder)
    receipt = {"map": MAP, "platform": "Wasm", "configuration": "Shipping",
               "engine": report["engine"], "install_type": report["install_type"],
               "source_revision": report["source_revision"], "sdk": report["expected_emsdk"],
               "epic_check": True, "variants": lanes, "files": inventory(folder)}
    write_json(run / RECEIPT, receipt)
    return entry


def checked_run(run):
    """Reject source-only projects, stale assets and incomplete or mixed cook runs."""
    from .phone_build import SDK
    folder = run / "Shipping/Wasm"
    receipt = read_json(run / RECEIPT)
    report = read_json(run / "engine.json")
    engine = report.get("engine")
    if (receipt.get("map") != MAP or receipt.get("configuration") != "Shipping"
            or receipt.get("platform") != "Wasm" or receipt.get("epic_check") is not True
            or not isinstance(engine, dict) or engine.get("MajorVersion") != 5 or engine.get("MinorVersion") != 9
            or report.get("sdk_verified") is not True or receipt.get("sdk") != SDK
            or receipt.get("install_type") != report.get("install_type")
            or receipt.get("source_revision") != report.get("source_revision")
            or engine != receipt.get("engine") or report.get("blockers") != []):
        raise ValueError("Expected a completed UE 5.9 Quay Shipping cook with verified Turnkey and Epic stage check")
    files = inventory(folder)
    if files != receipt.get("files"):
        raise ValueError("Shipping files changed since the UE check. Rebuild the course.")
    if classify(run, files) != receipt.get("variants"):
        raise ValueError("BC or ASTC staging changed since the UE check")
    verify_loader(folder, files)
    verify_companion(folder)
    return folder, receipt
