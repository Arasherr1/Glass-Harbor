"""Compare a staged mobile release to a running Worker, without deploying."""
import argparse
import gzip
from hashlib import sha256
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from site_server import SITE

PUBLIC = {
    "": ("text/html",),
    "sw.js": ("text/javascript", "application/javascript"),
    "manifest.webmanifest": ("application/manifest+json", "application/json"),
    "gh-192.png": ("image/png",),
    "gh-512.png": ("image/png",),
    "harbor.svg": ("image/svg+xml",),
}
# These paths belong to this project. The Worker should serve only the game.
EXCLUDED = ("phone", "Docs/GDD.md", "src/main.ts", "Mobile/site/index.html", "_headers", ".assetsignore")


def verify(url, site=SITE):
    rules = (site / "_headers").read_text(encoding="utf-8").splitlines()
    if rules[0] != "/*":
        raise ValueError("Expected one global Worker response policy")
    policy = dict(line.strip().split(": ", 1) for line in rules[1:] if line.strip())
    for route in (*PUBLIC, *EXCLUDED):
        name = (route or "index.html") if route in PUBLIC else "404.html"
        expected = 404 if name == "404.html" else 200
        path = url.rstrip("/") + "/" + route
        request = Request(path, headers={"Accept-Encoding": "gzip", "User-Agent": "GlassHarborReleaseCheck/1.0"})
        try:
            response = urlopen(request, timeout=30)
        except HTTPError as e:
            response = e
        with response:
            if response.status != expected or response.url != path:
                raise ValueError(f"{path} expected HTTP {expected}, received {response.status} at {response.url}")
            mime = response.headers.get_content_type()
            if mime not in PUBLIC.get(route, PUBLIC[""]):
                raise ValueError(f"{path} unexpected type {mime}")
            data = response.read()
            if response.headers.get("Content-Encoding") == "gzip":
                data = gzip.decompress(data)
            digest = sha256(data).hexdigest()
            if data != (site / name).read_bytes():
                raise ValueError(f"{path} differs from {name} (received sha256 {digest})")
            for header, value in policy.items():
                if response.headers.get(header) != value:
                    raise ValueError(f"{path} mismatched {header} header")
            print(f"{route or '/'} {expected} {mime} {len(data)} bytes sha256 {digest}", flush=True)
    print(f"All seven public files match. Verified {len(policy)} headers and {len(EXCLUDED)} excluded paths.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8787/")
    parser.add_argument("--site", type=Path, default=SITE, help="Release directory to compare")
    args = parser.parse_args()
    verify(args.url, args.site)
