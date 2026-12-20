"""Offline Cloudflare layout for the phone course. No Cloudflare SDK, secrets or upload."""

import json
from pathlib import Path, PurePosixPath
import re
import shutil
import tempfile
from urllib.parse import quote, urlsplit

from .launcher import write_json
from .phone_course import MAP
from .quay_stage import (DATA, RECEIPT, SETS, checked_run, read_json, sha256, verify_companion,
                         verify_loader, wasm_digest)
from .web_package import CONTROL, MIME, RANGED, _kind, _private, inspect

COMMON_HEADERS = """/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin
  Cache-Control: no-cache
"""
HEADERS = COMMON_HEADERS + """/*.mjs
  Content-Type: text/javascript
/*.js
  Content-Type: text/javascript
/*.json
  Content-Type: application/json
"""
NOT_FOUND = "<!doctype html><title>Glass Harbor</title><h1>Game file unavailable</h1>\n"


def origin(value, option="--r2-origin"):
    url = urlsplit(value)
    if (not value.isascii() or url.scheme != "https" or url.path not in ("", "/")
            or not re.fullmatch(r"[a-zA-Z0-9.-]+", url.netloc) or url.query or url.fragment
            or value != "https://" + url.netloc + url.path or "." not in url.netloc
            or any(not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label)
                   for label in url.netloc.lower().split("."))):
        raise ValueError(f"{option} must be an HTTPS hostname without credentials, port, path, query or fragment")
    return "https://" + url.netloc.lower()


def cors_policy(pages):
    return [{"AllowedOrigins": [origin(pages, "--pages-origin")], "AllowedMethods": ["GET", "HEAD"],
             "AllowedHeaders": ["Range", "If-Range", "If-None-Match", "If-Modified-Since"],
             "ExposeHeaders": ["Content-Range", "Content-Length", "Accept-Ranges", "ETag"],
             "MaxAgeSeconds": 3600}]


def routes(receipt):
    """Map each unmodified UE path to exactly one destination. Only whole Wasm may use Brotli."""
    hashes = receipt["files"]
    if not isinstance(hashes, dict) or not isinstance(receipt["variants"], dict):
        raise ValueError("Invalid Quay file inventory")
    for name, digest in hashes.items():
        if (not name or not isinstance(digest, str) or not re.fullmatch("[0-9a-f]{64}", digest)
                or name.startswith("/") or any(p in ("", ".", "..") for p in name.split("/"))
                or re.search(r'[\x00-\x1f:?#%*\\]', name) or _private(name)
                or name in (*CONTROL, "r2-plan.json", RECEIPT)):
            raise ValueError(f"Invalid Quay file or digest: {name}")
    local, bulk = {}, {}
    for name in sorted(hashes):
        ext, coding = _kind(name)
        if coding:
            if str(PurePosixPath(name).with_suffix("")) not in hashes:
                raise ValueError(f"Missing uncompressed original for {name}")
            continue
        if ext not in (*RANGED, ".wasm"):
            local[name] = hashes[name]
            continue
        target = name
        if ext == ".wasm":
            for suffix in (".br", ".gz"):
                if name + suffix in hashes:
                    target += suffix
                    break
        key = "objects/" + hashes[target] + "/" + target
        variant = "common" if ext == ".wasm" else receipt["variants"].get(name)
        if variant not in ("common", *SETS):
            raise ValueError(f"Unknown texture set for {name}")
        obj = {"source": name, "variant": variant, "type": MIME[ext], "sha256": hashes[target],
               "cache_control": "public, max-age=31536000, immutable",
               "range": ext in RANGED, "encoding": _kind(target)[1]}
        bulk[key] = obj
    if not any(o["source"].endswith(".wasm") for o in bulk.values()):
        raise ValueError("Missing compiled Wasm in Quay inventory")
    data = {lane: {obj["sha256"] for obj in bulk.values() if obj["variant"] == lane
                   and obj["source"].lower().endswith(DATA)} for lane in SETS}
    if not all(data.values()) or data["bc"] & data["astc"]:
        raise ValueError("Quay requires distinct BC and ASTC payloads")
    return local, bulk


def redirects(host, bulk):
    lines = [f"/{quote(obj['source'])} {host}/{quote(key)} 302" for key, obj in bulk.items()]
    if len(lines) > 2000 or any(len(line) > 1000 for line in lines):
        raise ValueError("Pages redirect limits exceeded (2,000 static rules, 1,000 characters each)")
    return "\n".join(lines) + "\n"


def check_release(folder, files, r2):
    """Keep loader assets and both texture routes tied to the same Epic-checked cook."""
    verify_companion(folder)
    if r2 is None or r2.parent.resolve() != folder.parent.resolve():
        raise ValueError("Expected sibling Pages and R2 trees from web-stage")
    receipt = read_json(folder.parent / RECEIPT)
    if (receipt.get("configuration") != "Shipping" or receipt.get("map") != MAP
            or receipt.get("platform") != "Wasm" or receipt.get("epic_check") is not True
            or not isinstance(receipt.get("engine"), dict)
            or (receipt["engine"].get("MajorVersion"), receipt["engine"].get("MinorVersion")) != (5, 9)
            or not isinstance(receipt.get("files"), dict) or not isinstance(receipt.get("variants"), dict)
            or not isinstance(receipt.get("asset_origin"), str)):
        raise ValueError("Missing checked UE 5.9 Quay Shipping receipt")
    local, bulk = routes(receipt)
    host = origin(receipt["asset_origin"])
    if receipt.get("pages_origin"):
        policy = folder.parent / "r2-cors.json"
        if (policy.is_symlink() or not policy.is_file() or policy.stat().st_size > 8192
                or json.loads(policy.read_text(encoding="utf-8")) != cors_policy(receipt["pages_origin"])):
            raise ValueError("Missing or mismatched R2 CORS policy draft")
    if set(files) != set(local) | set(CONTROL) | {"404.html"}:
        raise ValueError("Missing or unexpected Pages files. Restage this cook.")
    for name, digest in local.items():
        if sha256(folder / name) != digest:
            raise ValueError(f"{name} does not match the checked Quay build")
    if (folder / "_redirects").read_text(encoding="utf-8") != redirects(host, bulk):
        raise ValueError("Broken or mismatched Pages to R2 redirects")
    if "404.html" not in local and (folder / "404.html").read_text(encoding="utf-8") != NOT_FOUND:
        raise ValueError("Unexpected fallback for missing game assets")
    verify_loader(folder, set(local) | {obj["source"] for obj in bulk.values()})
    plan = read_json(r2 / "r2-plan.json")
    if set(plan) != set(bulk):
        raise ValueError("Missing or unexpected objects in R2 plan for this cook")
    for key, required in bulk.items():
        obj = plan[key]
        if not isinstance(obj, dict) or any(obj.get(k) != v for k, v in required.items()):
            raise ValueError(f"{key}: R2 metadata differs from the cook")
        path = r2 / key
        if path.is_symlink() or not path.is_file() or sha256(path) != required["sha256"]:
            raise ValueError(f"{key}: absent or damaged R2 object")
        if required["type"] == "application/wasm":
            if obj.get("start_reads", 0) < 1 or wasm_digest(path) != receipt["files"][required["source"]]:
                raise ValueError("Startup Wasm does not match the validated engine module")
    return {"request_counts": receipt.get("request_counts", "unknown"),
            "cors_draft": bool(receipt.get("pages_origin"))}


def stage_release(run, output, r2_origin, reads=None, pages_origin=None):
    """Only expose a complete passing tree at the target. Preserve all existing packages."""
    host = origin(r2_origin)
    if pages_origin is not None:
        pages_origin = origin(pages_origin, "--pages-origin")
        if pages_origin == host:
            raise ValueError("Pages and R2 need distinct origins for this split")
    folder, receipt = checked_run(run)
    if output.exists() or output.is_symlink() or output.resolve().is_relative_to(run.resolve()):
        raise ValueError("Use a new --output directory outside the cook. Existing files are never replaced.")
    receipt["asset_origin"] = host
    receipt["pages_origin"] = pages_origin
    receipt["request_counts"] = "supplied" if reads else "one read per object, unmeasured"
    local, bulk = routes(receipt)
    counts = read_json(reads) if reads else {}
    if reads and set(counts) != {obj["source"] for obj in bulk.values()}:
        raise ValueError("Supply startup and session reads for each logical file in the R2 plan")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".quay-", dir=output.parent) as tmp:
        staging = Path(tmp) / "Web"
        pages, r2 = staging / "Pages", staging / "R2"
        pages.mkdir(parents=True)
        r2.mkdir()
        for name in local:
            (pages / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(folder / name, pages / name)
        for key, obj in bulk.items():
            logical = obj["source"]
            values = counts.get(logical, {"start_reads": 1, "session_reads": 1})
            if not isinstance(values, dict) or set(values) != {"start_reads", "session_reads"}:
                raise ValueError(f"{logical}: expected start_reads and session_reads")
            obj.update(values)
            (r2 / key).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(folder / key.split("/", 2)[2], r2 / key)
        write_json(staging / RECEIPT, receipt)
        if pages_origin:
            write_json(staging / "r2-cors.json", cors_policy(pages_origin))
        write_json(r2 / "r2-plan.json", bulk)
        (pages / "_headers").write_text(HEADERS, encoding="utf-8")
        (pages / "_redirects").write_text(redirects(host, bulk), encoding="utf-8")
        if "404.html" not in local:
            (pages / "404.html").write_text(NOT_FOUND, encoding="utf-8")
        result = inspect(pages, r2=r2, phone=True)
        if result["ok"]:
            write_json(staging / "web-check.json", result)
            staging.rename(output)
        return result
