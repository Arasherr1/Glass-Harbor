"""Local HTTP fixture for the exact Worker asset tree and response policy."""
import contextlib
import functools
import http.server
import json
from pathlib import Path
import threading
from urllib.parse import urlsplit


SITE = Path(__file__).resolve().parents[1] / "site"


class WorkerAssets(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        # A release upgrade can replace the files (including the CSP hash)
        # while retaining the same origin, IndexedDB and installed worker.
        lines = (Path(self.directory) / "_headers").read_text(encoding="utf-8").splitlines()
        assert lines[0] == "/*"
        for line in lines[1:]:
            if line.strip():
                self.send_header(*line.strip().split(": ", 1))
        super().end_headers()

    def _send_json(self, status, value):
        body = json.dumps(value, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        with contextlib.suppress(BrokenPipeError, ConnectionResetError):
            self.wfile.write(body)

    def do_POST(self):
        path = urlsplit(self.path).path
        if path == "/api/world/session":
            # This fixture serves staged static assets, not the Cloudflare
            # Worker or its Durable Object. Return JSON with no session
            # credential so the client stays unavailable and never invents
            # a local NPC population.
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_error(400)
                return
            if (length < 0 or length > 1024 or
                    not self.headers.get("Content-Type", "").lower().startswith("application/json")):
                self.send_error(400)
                return
            raw = self.rfile.read(length)
            try:
                payload = json.loads(raw)
            except (UnicodeDecodeError, json.JSONDecodeError):
                self.send_error(400)
                return
            if payload != {"districtId": "lantern-row"}:
                self.send_error(400)
                return
            self._send_json(200, {
                "protocolVersion": 1,
                "worldId": "glass-harbor",
                "districtId": "lantern-row",
                "npcSimulation": "not-enabled",
                "authorityReady": False
            })
            return

        if path == "/api/world/logout":
            # The static fixture never issues a session, but accept the
            # client's best-effort cleanup request without an HTTP 501.
            self.send_response(204)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        self.send_error(404)

    def do_GET(self):
        fixture = self.server.override.get(self.path)
        if callable(fixture):
            fixture = fixture()
        path = urlsplit(self.path).path
        if fixture:
            status, mime, body = fixture
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            with contextlib.suppress(BrokenPipeError, ConnectionResetError):
                self.end_headers()
                self.wfile.write(body)
        elif path in ("/_headers", "/.assetsignore") or not Path(self.translate_path(path)).exists():
            fallback = Path(self.directory) / "404.html"
            if not fallback.exists():
                self.send_error(404)
                return
            body = fallback.read_bytes()
            self.send_response(404)
            self.send_header("Content-Type", "text/html")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            # Fetch aborts the other requests in cache.addAll as soon as one
            # intentionally truncated resource fails its integrity check.
            with contextlib.suppress(BrokenPipeError, ConnectionResetError):
                super().do_GET()


@contextlib.contextmanager
def server(folder=SITE, override=None):
    handler = functools.partial(WorkerAssets, directory=str(folder))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as app:
        app.override = {} if override is None else override
        thread = threading.Thread(target=app.serve_forever, daemon=True)
        thread.start()
        try:
            yield "http://127.0.0.1:" + str(app.server_port) + "/"
        finally:
            app.shutdown()
            thread.join()
