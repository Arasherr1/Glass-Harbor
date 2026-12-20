"""Reproducible, locally verified ZIPs for source handoff and phone testing."""

import base64
import hashlib
import json
import re
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from . import phone_review
from .phone_course import ROOT
from .quay_stage import checked_run, sha256
from .web_package import MAX_ASSET
from .web_stage import COMMON_HEADERS


def archive(target, items):
    """Stream large payloads and check every stored byte before exposing the ZIP."""
    temporary = target.with_suffix(".zip.partial")
    if target.exists() or target.is_symlink() or temporary.exists() or temporary.is_symlink():
        raise ValueError("Use a fresh directory for the ZIP")
    digests = {}
    try:
        with ZipFile(temporary, "x") as z:
            for name, source in sorted(items.items()):
                if isinstance(source, bytes):
                    z.writestr(ZipInfo(name), source, compress_type=ZIP_DEFLATED)
                    digests[name] = hashlib.sha256(source).hexdigest()
                else:
                    digest = hashlib.sha256()
                    info = ZipInfo(name)
                    info.compress_type = ZIP_DEFLATED
                    with source.open("rb") as raw, z.open(info, "w", force_zip64=True) as dest:
                        for block in iter(lambda: raw.read(1024 * 1024), b""):
                            digest.update(block)
                            dest.write(block)
                    digests[name] = digest.hexdigest()
            sums = "".join(f"{h}  {name}\n" for name, h in digests.items()).encode()
            z.writestr(ZipInfo("SHA256SUMS.txt"), sums)
        with ZipFile(temporary) as z:
            if z.read("SHA256SUMS.txt") != sums:
                raise ValueError("Damaged ZIP checksum list")
            for name, expected in digests.items():
                h = hashlib.sha256()
                with z.open(name) as src:
                    for block in iter(lambda: src.read(1024 * 1024), b""):
                        h.update(block)
                if h.hexdigest() != expected:
                    raise ValueError(f"Damaged ZIP member: {name}")
        temporary.rename(target)
    finally:
        temporary.unlink(missing_ok=True)
    target.with_suffix(".zip.sha256").write_text(f"{sha256(target)}  {target.name}\n", encoding="utf-8")
    return target


def study_pages(run, html):
    """Stage only the generated study, never the checkout, QA records or an Unreal build."""
    return archive(run / "GlassHarbor-Touch-Study-Pages.zip", study_files(html))


def study_files(html):
    """Public site entries shared by Worker static assets and the Pages ZIP."""
    if not html or len(html) > MAX_ASSET:
        raise ValueError("Pages needs a nonempty study at most 25 MiB in size")
    headers = COMMON_HEADERS + """  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
  Referrer-Policy: no-referrer
"""
    # A top-level 404 prevents Pages from serving the study for missing game assets.
    missing = b"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Glass Harbor | Page unavailable</title>
<body style="background:#061921;color:#f4faf6;font:18px/1.5 system-ui;padding:5vw">
<h1>Page unavailable</h1><p>This site contains only the Glass Harbor touch study.</p>
<a style="color:#79ffdc" href="/">Open the touch study</a></body></html>
"""
    return {"index.html": html, "_headers": headers.encode("utf-8"), "404.html": missing}


def _worksheets(run):
    folder = run / "Worksheets"
    folder.mkdir()
    phone_review.worksheets(folder)
    return {"Worksheets/" + path.name: path for path in folder.glob("*.csv")}


def _checklist(*, require_art):
    """Single HTML file for phone file viewers that cannot load adjacent files."""
    art = "Reference/01-Lantern-Row.png"
    page = (ROOT / "Docs/QUAY_PHONE.html").read_text(encoding="utf-8")
    path = ROOT / "Docs" / art
    if page.count(art) != 1:
        raise ValueError("Check the image link in the first-lap guide")
    image = path.read_bytes() if path.is_file() and not path.is_symlink() else b""
    if image.startswith(b"\x89PNG\r\n\x1a\n"):
        page = page.replace(art, "data:image/png;base64," + base64.b64encode(image).decode("ascii"))
    elif require_art:
        raise ValueError("Run git lfs pull for the first-lap guide's approved reference image")
    else:
        # The QA course can build without LFS artwork. Avoid a broken image on the phone.
        page = re.sub(r'<img src="' + re.escape(art) + r'"[^>]*>', "", page)
        page = page.replace("Lantern Row concept art · ", "")
    return page.encode("utf-8")


def handoff(run):
    """Only committed project inputs. Local generated stages are intentionally out of scope."""
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=ROOT)

    if git("status", "--porcelain", "--untracked-files=no").strip():
        raise ValueError("Commit or set aside tracked edits before making a revision-labelled handoff")
    commit = git("rev-parse", "--verify", "HEAD").decode().strip()
    paths = git("ls-tree", "-rz", "--name-only", commit).decode().split("\0")
    items = {}
    for name in filter(None, paths):
        if name not in ("GlassHarbor.uproject", "README.md", "AGENTS.md", ".gitignore",
                        ".gitattributes", "wrangler.jsonc", "wrangler.pages.jsonc",
                        "site/index.html", "site/404.html", "site/_headers",
                        "site/.assetsignore", "site/lantern-row.webp") and not name.startswith(
                ("Source/", "Config/", "Content/", "Docs/", "Web/Phone/", "tools/", ".devcontainer/")):
            continue
        path = ROOT / name
        if (path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(ROOT)
                or path.name.startswith((".env", ".dev.vars"))
                or path.suffix.lower() in (".key", ".pem", ".pfx", ".zip", ".log", ".pdb", ".exe")):
            raise ValueError(f"Unexpected private or generated file in source kit: {name}")
        if path.suffix.lower() == ".png":
            pointer = git("show", f"{commit}:{name}")
            digest = re.search(rb"oid sha256:([0-9a-f]{64})", pointer)
            if digest and sha256(path) != digest.group(1).decode():
                raise ValueError(f"Missing or damaged artwork. Run git lfs pull for {name}")
        items[name] = path
    if not {"Docs/QUAY_PHONE.html", "Docs/Reference/01-Lantern-Row.png"} <= items.keys():
        raise ValueError("Commit the first-lap guide and artwork before making a handoff")
    checklist = run / f"GlassHarbor-Phone-Checklist-{commit[:7]}.html"
    checklist.write_bytes(_checklist(require_art=True))
    print("Standalone Galaxy S24 FE checklist:", checklist)
    items.update(_worksheets(run))
    items["START-HERE.txt"] = (
        "Glass Harbor | Quay for phones | Windows source kit\n"
        "This is source. It cannot start the game on a phone.\n"
        f"Revision {commit}\n\n"
        "Extract to a short path, e.g. C:\\GH. Follow Docs/PHONE_BUILD.md on Windows.\n"
        "Docs/QUAY_PHONE.html is the first-lap checklist for the Galaxy S24 FE.\n"
        "Install UE 5.9 with Wasm, VS C++ tools and the SDK specified by that engine.\n"
        "Set UE_ROOT and WASM_EMSDK_ROOT. For a Launcher install run from this folder:\n"
        "py -3 -B tools/harbor.py phone-build --install-type launcher --verify-sdk\n"
        "Review the exact engine revision and Wasm settings before cooking.\n"
        "py -3 -B tools/harbor.py phone-build --install-type launcher --cook --bundle\n\n"
        "See Docs/WEB_RELEASE.md for offline Cloudflare checks. Do not serve this source folder.\n"
        "Only a validated Shipping/Wasm stage on trusted HTTPS can launch the course.\n"
    ).encode()
    items["handoff.json"] = (json.dumps({"commit": commit, "kind": "source", "target": "UE 5.9 Wasm",
                                       "engine_verified": False, "cooked": False, "deployed": False,
                                       "device_verified": False}, indent=2) + "\n").encode()
    return archive(run / f"GlassHarbor-Quay-Source-{commit[:7]}.zip", items)


def bundle(run):
    folder, receipt = checked_run(run)
    items = {"Wasm/" + name: folder / name for name in receipt["files"]}
    items.update(_worksheets(run))
    items["START-HERE.txt"] = (
        "Glass Harbor | Quay | Local QA build\n"
        "Extract on a trusted workstation. Serve only the Wasm folder via HTTPS.\n"
        "Keep certificates and keys outside that folder. Use Epic's installed serve.py.\n"
        "Open /index.html?compat=1 in Chrome on the Galaxy S24 FE, then /phone.html\n"
        "in landscape. Tap Start and any engine prompts. Opening a local file will not work.\n"
        "Open Docs/QUAY_PHONE.html separately on your phone to follow the first lap.\n"
        "Follow Docs/PHONE_BUILD.md with the blank worksheets. This is a practice course.\n"
        "The build checks alone do not establish hardware compatibility or frame rate.\n"
    ).encode()
    for name in ("PHONE_BUILD.md", "MOBILE.md", "WEB_RELEASE.md"):
        items["Docs/" + name] = ROOT / "Docs" / name
    items["Docs/QUAY_PHONE.html"] = _checklist(require_art=False)
    info = {k: receipt[k] for k in ("map", "platform", "configuration", "engine", "sdk",
                                    "install_type", "source_revision")}
    info.update(device_verified=False, deployed=False)
    items["build.json"] = (json.dumps(info, indent=2) + "\n").encode()
    name = sha256(run / "quay-stage.json")[:12]
    return archive(run / f"GlassHarbor-Quay-QA-{name}.zip", items)
