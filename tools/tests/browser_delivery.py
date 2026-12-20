"""Optional two-origin rehearsal with the test driver. Loopback only, no real UE or R2."""

import argparse
from contextlib import contextmanager
import gzip
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import tempfile
from threading import Thread
from urllib.parse import unquote, urlsplit

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools.harbor_tools.quay_stage import read_json
from tools.harbor_tools.web_package import MIME, effective, parse_headers
from tools.harbor_tools.web_stage import stage_release
from tools.tests.browser_course import prepare
from tools.tests.quay_fixture import finish, raw_stage

HOST = "https://assets.example.org"


@contextmanager
def fixture_server(reply):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            code, headers, data = reply(unquote(urlsplit(self.path).path), self.headers)
            self.send_response(code)
            for key, value in headers.items():
                self.send_header(key, value)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield "http://127.0.0.1:" + str(server.server_port)
        finally:
            server.shutdown()
            thread.join()


def trial(browser, release):
    pages = release / "Pages"
    data = release / "R2"
    errors = []
    rules, _ = parse_headers((pages / "_headers").read_text(), errors)
    assert not errors, errors
    body = {"/" + p.relative_to(pages).as_posix(): p.read_bytes() for p in pages.rglob("*") if p.is_file()}
    redirects = {}
    for line in (pages / "_redirects").read_text().splitlines():
        name, address, status = line.split()
        assert status == "302" and address.startswith(HOST + "/")
        redirects[name] = address[len(HOST):]
    plan = read_json(data / "r2-plan.json")
    requests = []

    def static_site(path, _headers):
        if path in redirects:
            return 302, {"Location": bulk + redirects[path]}, b""
        actual = {"/phone": "/phone.html", "/": "/index.html"}.get(path, path)
        if actual not in body:
            return 404, {}, b""
        headers = {key: values[0] for key, values in effective(rules, path).items()}
        mime = {**MIME, ".html": "text/html", ".css": "text/css"}
        headers.setdefault("content-type", mime[Path(actual).suffix])
        return 200, headers, body[actual]

    def object_store(path, headers):
        key = path[1:]
        if key not in plan or headers.get("Origin") != site:
            return 403, {}, b""
        entry = plan[key]
        requests.append((entry["source"], headers.get("Range")))
        content = (data / key).read_bytes()
        attrs = {"Access-Control-Allow-Origin": site, "Access-Control-Expose-Headers": "Content-Range",
                 "Content-Type": entry["type"]}
        if entry["encoding"]:
            attrs["Content-Encoding"] = entry["encoding"]
        if entry["range"] and headers.get("Range") == "bytes=1-4":
            attrs["Content-Range"] = f"bytes 1-4/{len(content)}"
            return 206, attrs, content[1:5]
        return 200, attrs, content

    with fixture_server(static_site) as site, fixture_server(object_store) as bulk:
        page = browser.new_page(is_mobile=True, has_touch=True, viewport={"width": 915, "height": 412})
        page.set_default_timeout(12000)
        page.on("pageerror", lambda err: errors.append(str(err)))
        # Supply a feature hint only. The compiled fixture never requests a GPU device.
        page.add_init_script("""Object.defineProperty(navigator, 'gpu', {value:{
            requestAdapter: async () => ({features:new Set(['texture-compression-astc'])})}})""")
        try:
            page.goto(site + "/phone")
            page.locator("#status button").wait_for()
            assert page.evaluate("crossOriginIsolated"), "Missing browser isolation"
            assert requests == [], "Do not fetch engine payloads before Start"
            page.locator("#status button").tap()
            page.wait_for_function("!!frames[0]?.ready")
            page.frame_locator("iframe").locator("#loader").tap()
            page.wait_for_function("!!window.GlassHarborPhone")
            page.evaluate("() => {for(let i=0;i<30;i++) frames[0].step()}")
            page.locator(".touch-fire").tap()
            page.evaluate("frames[0].step()")
            assert "11 / 96" in page.locator("#weapon").inner_text()
            assert page.evaluate("GlassHarborPhone.options.texture") == "astc"
            assert requests == [("test.wasm", None)], requests
            for url, expected in [("/mobile/data.ucas", "stc "), ("/desktop/game.ucas", "c fi")]:
                result = page.evaluate("""async path => {
                  const r = await fetch(path,{headers:{Range:'bytes=1-4'}})
                  return [r.status,r.headers.get('content-range'),await r.text()]
                }""", url)
                assert result[0] == 206 and result[1].startswith("bytes 1-4/") and result[2] == expected, result
            assert not errors, errors
        finally:
            page.close()


if __name__ == "__main__":
    from playwright.sync_api import sync_playwright
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--compiler", default="em++")
    parser.add_argument("--executable", help="Path to system Chromium")
    parser.add_argument("--browser", choices=("chromium", "webkit", "both"), default="both")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        run, release = Path(tmp) / "Synthetic", Path(tmp) / "Output"
        stage = raw_stage(run)
        for filename in ("game.js", "game.wasm"):
            (stage / filename).unlink()
        prepare(stage, args.compiler, companion=False)
        (stage / "test.wasm.gz").write_bytes(gzip.compress((stage / "test.wasm").read_bytes()))
        finish(run)
        check = stage_release(run, release, HOST)
        assert check["ok"], check
        for engine in ("chromium", "webkit"):
            if args.browser in ("both", engine):
                with getattr(pw, engine).launch(headless=True, executable_path=(
                        args.executable if engine == "chromium" else None)) as instance:
                    trial(instance, release)
                    print(engine, instance.version, "PASS two local origins, compressed Wasm, touch Fire, raw 206")
