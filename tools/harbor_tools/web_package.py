"""Read-only preflight for a Pages directory and optional local R2 staging inventory.

No Cloudflare client, credentials, network requests or build steps. The scanner
counts all Pages payloads conservatively and evaluates BC/ASTC routes separately.
"""

from dataclasses import dataclass, field
import json
import os
from pathlib import Path
import re

MIB = 1024 ** 2
MAX_ASSET = 25 * MIB
MAX_FILES = 20_000
MAX_RULES = 100
MAX_LINE = 2_000
INITIAL_BYTES = 64 * MIB
# Project planning reserves. Check against 11W and actual shared usage before release.
R2_START_READS = 8
R2_RUN_READS = 32
R2_MONTHLY_READS = 8_000_000
R2_STAGED_BYTES = 8_000_000_000
RANGED = (".ucas", ".utoc", ".pak")
CONTROL = ("_headers", "_redirects")
ENCODINGS = {".br": "br", ".gz": "gzip"}
MIME = {".wasm": "application/wasm", ".js": "text/javascript", ".mjs": "text/javascript",
        ".json": "application/json",
        **{ext: "application/octet-stream" for ext in RANGED}}


@dataclass
class Rule:
    pattern: re.Pattern
    entries: list = field(default_factory=list)


def _path_rule(pattern):
    """Match local paths using Pages' single splat and named segment syntax."""
    if (not pattern.startswith("/") or pattern.startswith("//") or pattern.count("*") > 1
            or any(c.isspace() or c in "?#\\" for c in pattern)):
        raise ValueError("use a site-relative path with at most one *")
    parts = re.split(r"(\*|:[A-Za-z][A-Za-z_0-9]*)", pattern)
    labels = [part for part in parts[1::2] if part.startswith(":")]
    if len(set(labels)) != len(labels):
        raise ValueError("a placeholder name occurs twice")
    expr = "".join((".*" if part == "*" else "[^/]+") if i % 2 else re.escape(part)
                   for i, part in enumerate(parts))
    return re.compile(expr)


def parse_headers(text, errors):
    rules = []
    current = None
    rule_count = 0
    for n, line in enumerate(text.splitlines(), 1):
        if len(line) > MAX_LINE:
            errors.append(f"_headers:{n}: over {MAX_LINE} characters including whitespace")
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if "\0" in line:
            errors.append(f"_headers:{n}: invalid null character")
            continue
        if not line[0].isspace():
            rule_count += 1
            current = None
            try:
                current = Rule(_path_rule(stripped))
                rules.append(current)
            except ValueError as exc:
                errors.append(f"_headers:{n}: {exc}")
            continue
        remove = stripped.startswith("! ")
        name, sep, value = stripped.partition(":")
        if remove:
            name = stripped[2:].strip()
        key = name.lower()
        if current is None or not re.fullmatch(r"[a-z0-9!#$%&'*+.^_`|~-]+", key) or (
                not remove and (not sep or not value.strip())):
            errors.append(f"_headers:{n}: invalid header or missing path")
            continue
        current.entries.append((key, None if remove else value.strip().lower()))
    if rule_count > MAX_RULES:
        errors.append(f"_headers: {rule_count} rules exceed {MAX_RULES}")
    if any(not rule.entries for rule in rules):
        errors.append("_headers: empty rule")
    return rules, rule_count


def effective(rules, route):
    result = {}
    for rule in rules:
        if rule.pattern.fullmatch(route):
            for name, value in rule.entries:
                if value is None:
                    result.pop(name, None)
                else:
                    # Pages joins repeated headers. Duplicated MIME types are invalid.
                    result.setdefault(name, []).append(value)
    return result


def _walk(folder):
    if folder.is_symlink() or not folder.is_dir():
        raise ValueError(f"Expected a real staging directory: {folder}")

    def fail(error):
        raise error

    for root, dirs, files in os.walk(folder, followlinks=False, onerror=fail):
        for name in sorted(dirs + files):
            path = Path(root) / name
            local = path.relative_to(folder).as_posix()
            if path.is_symlink():
                raise ValueError(f"{local}: symlinks are not permitted in a staging tree")
            if path.is_dir():
                continue
            if not path.is_file():
                raise ValueError(f"{local}: not a regular file")
            yield local, path.stat().st_size


def _kind(name):
    path = Path(name.lower())
    encoding = ENCODINGS.get(path.suffix)
    return (path.with_suffix("").suffix if encoding else path.suffix), encoding


def _private(name):
    normalized = name.lower()
    if Path(normalized).suffix in ENCODINGS:
        normalized = normalized.rsplit(".", 1)[0]
    parts = normalized.split("/")
    return (any(x in (".git", ".wrangler", "wasm-debug", "node_modules", "intermediate", "saved") for x in parts)
            or parts[-1].startswith(".env") or parts[-1] in ("rclone.conf", "_worker.js")
            or parts[-1].startswith(".dev.vars")
            or normalized.endswith((".symbols", ".pdb", ".pem", ".key", ".pfx", ".crt", ".uproject", ".map",
                                    ".log", ".ini", ".py", ".bat", ".ps1", ".sh", ".cpp", ".h", ".cs", ".exe")))


def _check_pages(folder, errors):
    files = dict(_walk(folder))
    if not files or not any(name not in CONTROL for name in files):
        errors.append("Pages: empty payload")
    if len(files) > MAX_FILES:
        errors.append(f"Pages: {len(files)} files exceed {MAX_FILES}")
    for name, size in files.items():
        if _private(name):
            errors.append(f"{name}: exclude private, debug or server files from Pages")
        if size > MAX_ASSET:
            errors.append(f"{name}: {size} bytes exceed the Pages 25 MiB limit")
    rules, count = [], 0
    if "_headers" in files and files["_headers"] <= MAX_ASSET:
        text = (folder / "_headers").read_text(encoding="utf-8-sig")
        rules, count = parse_headers(text, errors)
    wasm = 0
    for name in files:
        kind, encoding = _kind(name)
        if kind in RANGED:
            errors.append(f"{name}: Pages returns 200 for ranges, stage raw UE data on R2 for 206")
        if kind != ".wasm":
            continue
        wasm += 1
        headers = effective(rules, "/" + name)
        if headers.get("content-type") != ["application/wasm"]:
            errors.append(f"{name}: require exactly one matching Content-Type: application/wasm")
        wanted = [encoding] if encoding else []
        if headers.get("content-encoding", []) != wanted:
            errors.append(f"{name}: expected Content-Encoding {encoding or 'absent'}")
    payload = sum(n for name, n in files.items() if name not in CONTROL)
    return {"files": len(files), "rules": count, "wasm_objects": wasm, "payload_bytes": payload,
            "largest_bytes": max(files.values(), default=0)}, rules, files


def _unique(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"Duplicate JSON key {key}")
        obj[key] = value
    return obj


def _r2_plan(folder, routes, errors):
    """Read sizes from actual staged files, never a caller-supplied size estimate."""
    files = dict(_walk(folder))
    if "r2-plan.json" not in files or files.pop("r2-plan.json") > MIB:
        raise ValueError("R2 staging needs a local r2-plan.json of at most 1 MiB")
    cfg = json.loads((folder / "r2-plan.json").read_text(encoding="utf-8-sig"),
                     object_pairs_hook=_unique)
    if not isinstance(cfg, dict) or not cfg or not files:
        raise ValueError("r2-plan.json needs an object keyed by each staged object path")
    missing = sorted(set(files) ^ set(cfg))
    if missing:
        errors.append("R2 inventory mismatch: " + ", ".join(missing[:10]))
    variants = set()
    for name, size in files.items():
        if name not in cfg:
            continue
        obj = cfg[name]
        if _private(name) or size == 0:
            errors.append(f"{name}: private, debug or empty object in R2 staging")
        if not isinstance(obj, dict):
            raise ValueError(f"{name}: R2 object metadata must be a JSON object")
        kind, enc = _kind(name)
        lane = obj.get("variant")
        reads, total = obj.get("start_reads"), obj.get("session_reads")
        if lane not in ("common", "bc", "astc"):
            raise ValueError(f"{name}: expected variant common, bc or astc")
        if type(reads) is not int or type(total) is not int or not 0 <= reads <= total or total < 1:
            raise ValueError(f"{name}: expected 0 <= start_reads <= session_reads, session_reads >= 1")
        if obj.get("type") != MIME.get(kind, "application/octet-stream"):
            errors.append(f"{name}: expected Content-Type {MIME.get(kind, 'application/octet-stream')}")
        if obj.get("encoding") != enc or (kind in RANGED and enc):
            errors.append(f"{name}: invalid encoding, ranged objects require identity bytes")
        if kind in RANGED and obj.get("range") is not True:
            errors.append(f"{name}: require raw 206 byte ranges")
        if kind in (".ucas", ".pak") and lane != "common" and size:
            variants.add(lane)
        if obj.get("range") and enc:
            errors.append(f"{name}: do not compress byte ranges")
        # Count the entire encoded object the first time it appears, even for partial reads.
        for texture, route in routes.items():
            if lane in ("common", texture):
                route["start_reads"] += reads
                route["session_reads"] += total
                if reads:
                    route["initial_bytes"] += size
                    if kind == ".wasm":
                        route["wasm_objects"] += 1
    size = sum(files.values())
    if size > R2_STAGED_BYTES:
        errors.append(f"R2: {size} staged bytes exceed planning allowance {R2_STAGED_BYTES}")
    return {"files": len(files), "bytes": size, "declared_texture_variants": sorted(variants)}


def _stock_headers(files, rules, errors):
    """Check the entry URL and every same-origin payload, including worker dependencies."""
    if not files.get("index.html"):
        errors.append("Missing or empty index.html")
    entries = {"", "index.html", "sw.js"}
    # Pages redirects .html paths to their extensionless forms.
    if "phone.html" in files:
        entries.update(("phone", "phone.html"))
        if not files["phone.html"]:
            errors.append("Empty phone entry")
    for name in sorted(set(files) | (entries - {"sw.js"})):
        if name in CONTROL:
            continue
        route = "/" + name
        headers = effective(rules, route)
        if name in entries:
            for key, value in (("cross-origin-opener-policy", "same-origin"),
                               ("cross-origin-embedder-policy", "require-corp")):
                if headers.get(key) != [value]:
                    errors.append(f"{route}: require {key}: {value} for the stock loader")
        if headers.get("cross-origin-resource-policy") != ["same-origin"]:
            errors.append(f"{route}: require Cross-Origin-Resource-Policy: same-origin")
        cache = {directive.strip() for value in headers.get("cache-control", [])
                 for directive in value.split(",")}
        if "immutable" in cache:
            if (not name.startswith("immutable/") or "no-cache" in cache or "no-store" in cache
                    or not {"max-age=31536000", "public"} <= cache):
                errors.append(f"{route}: reserve immutable caching for independent versioned assets")
        elif "no-cache" not in cache:
            errors.append(f"{route}: revalidate engine files with Cache-Control: no-cache")
        if name and _kind(name)[0] == ".wasm" and not files[name]:
            errors.append(f"{route}: empty startup Wasm")
        if name and _kind(name)[0] == ".mjs" and headers.get("content-type") != ["text/javascript"]:
            errors.append(f"{route}: require Content-Type: text/javascript for ES modules")


def inspect(folder, *, r2=None, budget_bytes=INITIAL_BYTES, stock=False, phone=False):
    if type(budget_bytes) is not int or budget_bytes <= 0:
        raise ValueError("Initial download budget must be positive")
    folder = Path(folder)
    errors = []
    pages, rules, files = _check_pages(folder, errors)
    routes = {variant: {"initial_bytes": pages["payload_bytes"], "start_reads": 0,
                        "session_reads": 0, "wasm_objects": pages["wasm_objects"]}
              for variant in ("bc", "astc")}
    inventory = None
    details = {}
    if r2 is not None:
        r2 = Path(r2)
        p, q = folder.resolve(), r2.resolve()
        if p == q or p in q.parents or q in p.parents:
            raise ValueError("Stage R2 and Pages in separate trees")
        inventory = _r2_plan(r2, routes, errors)
    if phone:
        stock = True
        from .web_stage import check_release
        try:
            details = check_release(folder, files, r2)
        except (OSError, ValueError, RuntimeError) as exc:
            errors.append(str(exc))
        for lane in routes:
            if not inventory or lane not in inventory["declared_texture_variants"]:
                errors.append(f"{lane}: no dedicated .ucas or .pak payload in the R2 plan")
    if stock:
        _stock_headers(files, rules, errors)
    for variant, route in routes.items():
        if stock and not route["wasm_objects"]:
            errors.append(f"{variant}: no startup Wasm in the staged package")
        if route["initial_bytes"] > budget_bytes:
            errors.append(f"{variant}: initial download {route['initial_bytes']} bytes exceeds {budget_bytes}")
        if route["start_reads"] > R2_START_READS or route["session_reads"] > R2_RUN_READS:
            errors.append(f"{variant}: R2 reads exceed {R2_START_READS} startup or {R2_RUN_READS} session")
    worst = max(r["session_reads"] for r in routes.values())
    if phone:
        details.update(deployed=False, device_verified=False, delivery_verified=False)
        if details.get("request_counts") != "supplied" or errors:
            worst = 0
    scope = "offline phone package" if phone else "offline stock UE" if stock else "offline limits"
    return {"ok": not errors, "errors": errors, "scope": scope, **details,
            "pages": pages, "r2_staging": inventory, "routes": routes,
            "initial_bytes": max(r["initial_bytes"] for r in routes.values()),
            "budget_bytes": budget_bytes,
            "projected_sessions_per_month": R2_MONTHLY_READS // worst if worst else None}
