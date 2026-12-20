"""Local HTTP fixture for the exact Worker asset tree and response policy."""
import contextlib
import functools
import http.server
from pathlib import Path
import threading


SITE = Path(__file__).resolve().parents[1] / "site"


class WorkerAssets(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        for key, value in self.server.policy.items():
            self.send_header(key, value)
        super().end_headers()

    def do_GET(self):
        fixture = self.server.override.get(self.path)
        if fixture:
            status, mime, body = fixture
            self.send_response(status)
            self.send_header("Content-Type", mime)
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
    policy = (folder / "_headers").read_text(encoding="utf-8").splitlines()
    assert policy[0] == "/*"
    handler = functools.partial(WorkerAssets, directory=str(folder))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as app:
        app.override = {} if override is None else override
        app.policy = dict(line.strip().split(": ", 1) for line in policy[1:] if line.strip())
        thread = threading.Thread(target=app.serve_forever, daemon=True)
        thread.start()
        try:
            yield "http://127.0.0.1:" + str(app.server_port) + "/"
        finally:
            app.shutdown()
            thread.join()
