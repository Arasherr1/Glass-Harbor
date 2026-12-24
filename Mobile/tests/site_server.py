"""Local HTTP fixture for Worker assets and a deterministic online citizen world.

The test-only session/WebSocket endpoint exercises the real browser client against the
same versioned protocol. Production authentication, DO persistence and Workers AI remain
owned by the deployed Worker and are not replaced by this fixture.
"""
import base64
import contextlib
import functools
import hashlib
import http.server
import json
import secrets
import socket
import struct
import subprocess
import threading
import time
import uuid
from pathlib import Path
from urllib.parse import urlsplit


MOBILE = Path(__file__).resolve().parents[1]
SITE = MOBILE / "site"
WORLD_PROTOCOL = "glass-harbor.world.v1"
WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_WS_FRAME = 128 * 1024


@functools.lru_cache(maxsize=1)
def world_citizens():
    # Node 24 strips erasable TypeScript syntax, so this reuses the authored 40
    # identities/traits rather than maintaining a second browser-only catalog.
    result = subprocess.run(
        ["node", "--experimental-strip-types", "tests/world_fixture.mjs"],
        cwd=MOBILE, check=True, capture_output=True, text=True, timeout=20
    )
    citizens = json.loads(result.stdout)
    if not isinstance(citizens, list) or len(citizens) != 40:
        raise RuntimeError("World fixture must contain exactly 40 citizens")
    return citizens


def json_response(data, status=200):
    body = json.dumps(data, separators=(",", ":")).encode("utf-8")
    return status, "application/json; charset=utf-8", body


class WorkerAssets(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def end_headers(self):
        # Keep the staged release's security headers on static and fixture responses.
        lines = (Path(self.directory) / "_headers").read_text(encoding="utf-8").splitlines()
        assert lines[0] == "/*"
        for line in lines[1:]:
            if line.strip():
                self.send_header(*line.strip().split(": ", 1))
        super().end_headers()

    def _send_fixture(self, fixture, extra_headers=()):
        status, mime, body = fixture
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for name, value in extra_headers:
            self.send_header(name, value)
        self.end_headers()
        with contextlib.suppress(BrokenPipeError, ConnectionResetError):
            self.wfile.write(body)

    def do_POST(self):
        path = urlsplit(self.path).path
        try:
            length = int(self.headers.get("Content-Length", "0") or 0)
        except ValueError:
            length = 0
        if length > 2048:
            self._send_fixture(json_response({"error": "size"}, 413))
            return
        raw = self.rfile.read(length) if length else b""

        if path == "/api/world/session":
            try:
                body = json.loads(raw or b"{}")
            except (ValueError, UnicodeDecodeError):
                self._send_fixture(json_response({"error": "request"}, 400))
                return
            if not isinstance(body, dict) or body != {"districtId": "lantern-row"}:
                self._send_fixture(json_response({"error": "district"}, 400))
                return
            session_id = str(uuid.uuid4())
            ticket = secrets.token_hex(32)
            cookie = (
                f"gh_world_session={session_id}.{ticket}; Path=/api/world; "
                "Max-Age=43200; HttpOnly; SameSite=Strict"
            )
            self._send_fixture(json_response({
                "protocolVersion": 1,
                "worldId": "glass-harbor",
                "districtId": "lantern-row",
                "sessionId": session_id,
                "expiresAt": int(time.time() * 1000) + 12 * 60 * 60 * 1000,
                "npcSimulation": "running",
                "authorityReady": True,
                "activeAgents": 40
            }, 201), (("Set-Cookie", cookie),))
            return

        if path == "/api/world/logout":
            expired = "gh_world_session=; Path=/api/world; Max-Age=0; HttpOnly; SameSite=Strict"
            self._send_fixture(json_response({"ok": True}), (("Set-Cookie", expired),))
            return

        self.send_error(404)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/world/connect" and self.headers.get("Upgrade", "").lower() == "websocket":
            self._world_websocket()
            return

        fixture = self.server.override.get(self.path)
        if callable(fixture):
            fixture = fixture()
        if fixture:
            self._send_fixture(fixture)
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
            with contextlib.suppress(BrokenPipeError, ConnectionResetError):
                self.wfile.write(body)
        else:
            # Fetch aborts the other requests in cache.addAll as soon as one
            # intentionally truncated resource fails its integrity check.
            with contextlib.suppress(BrokenPipeError, ConnectionResetError):
                super().do_GET()

    def _send_ws_frame(self, opcode, payload=b""):
        size = len(payload)
        if size < 126:
            header = bytes((0x80 | opcode, size))
        elif size <= 0xFFFF:
            header = bytes((0x80 | opcode, 126)) + struct.pack("!H", size)
        else:
            header = bytes((0x80 | opcode, 127)) + struct.pack("!Q", size)
        self.connection.sendall(header + payload)

    def _world_snapshot(self):
        now = int(time.time() * 1000)
        return {
            "type": "WORLD_SNAPSHOT",
            "protocolVersion": 1,
            "worldId": "glass-harbor",
            "districtId": "lantern-row",
            "serverTime": now,
            "worldRevision": 0,
            "snapshotRevision": 0,
            "baseRevision": None,
            "simulationTime": 0,
            "citizens": world_citizens(),
            "npcSimulation": "running",
            "authorityReady": True
        }

    def _read_ws_frame(self, buffered):
        def read_exact(count):
            while len(buffered) < count:
                chunk = self.connection.recv(max(4096, count - len(buffered)))
                if not chunk:
                    return None
                buffered.extend(chunk)
            result = bytes(buffered[:count])
            del buffered[:count]
            return result

        header = read_exact(2)
        if header is None:
            return None, None
        first, second = header
        opcode = first & 0x0F
        masked = (second & 0x80) != 0
        length = second & 0x7F
        if length == 126:
            extended = read_exact(2)
            if extended is None:
                return None, None
            length = struct.unpack("!H", extended)[0]
        elif length == 127:
            extended = read_exact(8)
            if extended is None:
                return None, None
            length = struct.unpack("!Q", extended)[0]
        if length > MAX_WS_FRAME:
            return 8, b""
        mask = read_exact(4) if masked else None
        if masked and mask is None:
            return None, None
        payload = read_exact(length)
        if payload is None:
            return None, None
        if masked:
            payload = bytes(value ^ mask[index % 4] for index, value in enumerate(payload))
        return opcode, payload

    def _world_websocket(self):
        offered = [value.strip() for value in
                   self.headers.get("Sec-WebSocket-Protocol", "").split(",")]
        key = self.headers.get("Sec-WebSocket-Key")
        if WORLD_PROTOCOL not in offered or not key:
            self.send_error(426, "WebSocket protocol required")
            return

        accept = base64.b64encode(
            hashlib.sha1((key + WS_GUID).encode("ascii")).digest()
        ).decode("ascii")
        self.send_response(101, "Switching Protocols")
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", accept)
        self.send_header("Sec-WebSocket-Protocol", WORLD_PROTOCOL)
        self.end_headers()
        self.wfile.flush()
        self.close_connection = True

        try:
            initial = json.dumps(self._world_snapshot(), separators=(",", ":")).encode("utf-8")
            self._send_ws_frame(1, initial)
            self.connection.settimeout(1.0)
            buffered = bytearray()
            last_activity = time.monotonic()
            while time.monotonic() - last_activity < 30:
                try:
                    opcode, payload = self._read_ws_frame(buffered)
                except socket.timeout:
                    continue
                if opcode is None:
                    break
                last_activity = time.monotonic()
                if opcode == 8:
                    with contextlib.suppress(OSError):
                        self._send_ws_frame(8, payload[:125])
                    break
                if opcode == 9:
                    self._send_ws_frame(10, payload[:125])
                    continue
                if opcode != 1:
                    continue
                try:
                    message = json.loads(payload.decode("utf-8"))
                except (ValueError, UnicodeDecodeError):
                    continue
                if message.get("type") == "HEARTBEAT":
                    acknowledgement = {
                        "type": "HEARTBEAT_ACK",
                        "protocolVersion": 1,
                        "seq": message.get("seq", 0),
                        "serverTime": int(time.time() * 1000),
                        "worldRevision": 0,
                        "authorityReady": True
                    }
                    self._send_ws_frame(
                        1, json.dumps(acknowledgement, separators=(",", ":")).encode("utf-8")
                    )
                elif message.get("type") == "WORLD_STATUS_REQUEST":
                    status = {
                        "type": "WORLD_STATUS",
                        "protocolVersion": 1,
                        "worldId": "glass-harbor",
                        "districtId": "lantern-row",
                        "serverTime": int(time.time() * 1000),
                        "worldRevision": 0,
                        "npcSimulation": "running",
                        "authorityReady": True,
                        "activeAgents": 40
                    }
                    self._send_ws_frame(
                        1, json.dumps(status, separators=(",", ":")).encode("utf-8")
                    )
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass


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
