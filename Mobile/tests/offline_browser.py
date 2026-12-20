"""Serve the built mobile game, stop its origin and relaunch from the real cache."""
import argparse
import contextlib
import functools
import http.server
import shutil
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright
from play_browser import ANDROID, IOS


@contextlib.contextmanager
def server():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler,
                                directory=str(Path(__file__).resolve().parents[1] / "site"))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as app:
        thread = threading.Thread(target=app.serve_forever, daemon=True)
        thread.start()
        try:
            yield "http://127.0.0.1:" + str(app.server_port) + "/"
        finally:
            app.shutdown()
            thread.join()


def exercise(pw, engine):
    options = ({"executable_path": shutil.which("chromium"), "args": ["--use-angle=swiftshader",
               "--enable-unsafe-swiftshader"]} if engine == "chromium" else {})
    browser = getattr(pw, engine).launch(**options)
    try:
        page = browser.new_page(viewport={"width": 844, "height": 390}, device_scale_factor=1,
                                is_mobile=True, has_touch=True, user_agent=ANDROID if engine == "chromium" else IOS)
        page.set_default_timeout(120000)
        with server() as url:
            page.goto(url)
            page.locator('[data-act="start"]').wait_for()
            page.evaluate("navigator.serviceWorker.ready")
            page.wait_for_function("navigator.serviceWorker.controller !== null")
            assert page.evaluate("caches.match(location.href).then(r=>r?.ok)")
            print(engine, "cached", page.evaluate("caches.keys()"), flush=True)
        print("HTTP server shut down", flush=True)
        response = page.reload()
        assert response.ok and response.from_service_worker
        page.locator('[data-act="start"]').tap()
        page.locator('[data-screen="play"]').wait_for()
        page.locator('.touch-fire').tap()
        page.locator('#clip:text-is("11")').wait_for()
        print(engine, "reopened and fired without an origin server", flush=True)
    finally:
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", choices=["webkit", "chromium"], default="webkit")
    with sync_playwright() as play:
        exercise(play, parser.parse_args().engine)
