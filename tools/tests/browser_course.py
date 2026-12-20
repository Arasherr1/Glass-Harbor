"""Optional end-to-end phone bridge checks. Emscripten 6.0.10, Playwright, no UE or GPU."""

import argparse
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools.harbor_tools.phone_course import CORE, install_companion
from tools.tests.browser_phone import readability

TEST_PAGE = """<!doctype html>
<html><head><meta charset="utf-8"><title>Wasm bridge test only</title></head>
<body><button id="loader">Start test driver</button>
<script type="module">
import make from './test.mjs'
const mod = await make()
const start = document.getElementById('loader')
window.step = (ms=30, draws=132, busy=22, target=1680, zone=0) =>
  mod._TestFrame(ms, draws, busy, target, zone)
start.onclick = () => {
  start.remove()
  document.body.style.backgroundColor = '#344b51'
  window.step()
}
window.ready = true
</script></body></html>"""


def prepare(folder, compiler, *, companion=True):
    compiler = shutil.which(compiler) or compiler
    version = subprocess.check_output([compiler, "--version"], text=True).splitlines()[0]
    if "6.0.10 " not in version:
        raise RuntimeError("Use the tested 6.0.10 Emscripten SDK for this diagnostic")
    print(version)
    subprocess.run([compiler, "-std=c++17", "-O2", "-Werror", "-Wall", "-Wextra",
                    "-sMEMORY64=2", "--no-entry", "-sENVIRONMENT=web", "-sMODULARIZE=1",
                    "-sEXPORT_ES6", "-sEXPORT_NAME=GHTest", "-I" + str(CORE),
                    str(Path(__file__).with_name("phone_wasm.cpp")), "-o", str(folder / "test.mjs")],
                   check=True)
    (folder / "index.html").write_text(TEST_PAGE, encoding="utf-8")
    if companion:
        install_companion(folder, texture_sets=("astc", "bc"))  # synthetic test-only capabilities
    print("Test-only Wasm bytes", (folder / "test.wasm").stat().st_size)


def responses(folder):
    types = {".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
             ".wasm": "application/wasm", ".html": "text/html"}
    assets = {}
    for file in folder.rglob("*"):
        if not file.is_file():
            continue
        url = "http://localhost/" + file.relative_to(folder).as_posix()
        body = file.read_bytes()
        if file.name == "page.mjs":
            # Inject the device probe only into the transient test response.
            body = body.replace(b"openCourse(await response.json())",
                                b"window.qa=openCourse(await response.json(),async()=>({texture:'astc'}))")
            body = body.replace(b"  return phone\n", b"  phone.fit = fit\n  return phone\n")
        assets[url] = (body, types[file.suffix])
    return assets


def run(browser, assets, screenshot=None):
    page = browser.new_page(is_mobile=True, has_touch=True, viewport={"width": 844, "height": 390})
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: print(message.text[:180]) if message.type == "error" else None)

    def respond(route):
        url = route.request.url
        if url.startswith("blob:http://localhost/"):
            route.continue_()
        elif url in assets:
            body, mime = assets[url]
            route.fulfill(body=body, content_type=mime, headers={
                "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp",
                "Cross-Origin-Resource-Policy": "same-origin"})
        else:
            route.abort()

    page.route("**/*", respond)
    page.goto("http://localhost/phone.html")
    tap = lambda css: page.locator(css).tap()

    def start():
        tap("#status button")
        child = page.frame_locator("iframe")
        child.locator("#loader").wait_for()
        page.wait_for_function("!!frames[0]?.ready")
        child.locator("#loader").tap()
        page.wait_for_function("qa.session.phase === 1")
        assert "high tide" in page.locator("#status").inner_text()
        assert page.evaluate("qa.touch.root.inert && qa.session.state === 'loading'")
        page.evaluate("() => {for(let i=0;i<8;i++) frames[0].step()}")
        assert "low tide" in page.locator("#status").inner_text()
        page.evaluate("() => {for(let i=0;i<16;i++) frames[0].step(30,132,22,1680,4)}")
        assert "5 pipeline" in page.locator("#status").inner_text()
        page.evaluate("() => {frames[0].step();frames[0].step()}")
        assert page.evaluate("qa.touch.root.inert && qa.session.state === 'loading'")
        step()
        page.wait_for_function("qa.session.state === 'running'")

    def step(ms=30, target=1680, zone=0):
        value = page.evaluate("args=>frames[0].step(...args)", [ms, 132, 22, target, zone])
        assert value == 1, value

    def manual(action):
        tap("#status button:nth-of-type(2)")
        page.locator(".gh-files [name=slot]").select_option("manual-1")
        page.once("dialog", lambda dlg: dlg.accept())
        tap(".gh-files [name=" + action + "]")
        page.wait_for_function("""document.querySelector('.gh-files[open] [role=status]')
                                .textContent.includes('Manual 1')""")
        tap(".gh-files [name=back]")

    def resume():
        tap("#status button:first-of-type")
        page.wait_for_function("qa.session.state==='running'")

    try:
        start()
        assert "12 / 96" in page.locator("#weapon").inner_text()
        tap(".touch-fire")
        step()
        assert "11 / 96" in page.locator("#weapon").inner_text()
        assert page.locator("#hint").inner_text() == "Hit"
        step()
        tap(".touch-reload")
        step()
        assert "12 / 95" in page.locator("#weapon").inner_text()
        for key in ("rattle", "bellows", "sparrow"):
            tap(".touch-weapons")
            tap(".touch-" + key)
            step()
            assert key.capitalize() in page.locator("#weapon").inner_text()
        for key, label in [("overload", "Overload"), ("blind", "Blind"), ("echo_ping", "Echo Ping")]:
            tap(".touch-scan")
            step()
            assert "Camera" in page.locator("#target").inner_text()
            tap(".touch-" + key)
            step()
            assert "Upload" in page.locator("#target").inner_text()
            page.evaluate("() => {for(let i=0;i<33;i++) frames[0].step()}")
            assert label == page.locator("#hint").inner_text()
        tap(".touch-interact")
        step(zone=1)
        assert page.evaluate("async () => !!await qa.bank.read('last-choice')")
        tap("#choice button:nth-child(2)")
        step()
        assert not page.locator("#choice").is_visible()
        tap(".touch-interact")
        step(zone=2)
        assert "Lap 1" in page.locator("#tide").inner_text()
        tap(".touch-menu")
        page.wait_for_function("qa.session.state==='paused'")
        step()
        tap("#options-button")
        page.locator("#tier").select_option("medium")
        page.locator("#left").check()
        if screenshot:
            page.screenshot(path=str(screenshot / "options.png"))
        tap("#record")
        tap("#back")
        resume()
        step(150000)
        page.evaluate("() => {for(let i=0;i<120;i++) frames[0].step()}")
        assert "High" in page.locator("#tide").inner_text()
        assert page.locator(".touch-menu").bounding_box()["x"] == 8
        tap(".touch-menu")
        step()
        tap("#options-button")
        assert "Medium" in page.locator("#report").inner_text()
        assert "Course warm-up" in page.locator("#report").inner_text()
        assert "Start tap to input" in page.locator("#report").inner_text()
        files = page.evaluate("""async () => await Promise.all(Array.from(document.querySelectorAll(
            '#files a'), async link => (await fetch(link.href)).text()))""")
        assert files[0].startswith("frame_ms,draw_calls\n30.000000,132\n")
        assert files[1].startswith("elapsed_s,tab_mib,wasm_mib\n0.030000,,")
        assert float(files[1].splitlines()[1].split(",")[2]) > 0
        tap("#back")
        await_bank = "() => qa.bank.queue"
        page.evaluate(await_bank)
        page.reload()
        start()
        assert "Lap 1" in page.locator("#tide").inner_text()
        assert "12 / 95" in page.locator("#weapon").inner_text()
        assert page.locator(".touch-menu").bounding_box()["x"] == 8
        if screenshot:
            page.screenshot(path=str(screenshot / "course.png"))
        tap(".touch-menu")
        manual("write")
        resume()
        # No engine frames while suspended. An explicit resume must discard the wall interval.
        step(400000)
        assert "High" in page.locator("#tide").inner_text()
        tap(".touch-interact")
        step(zone=2)
        assert "Lap 2" in page.locator("#tide").inner_text()
        tap(".touch-menu")
        manual("restore")
        resume()
        step(400000)
        assert "Lap 1" in page.locator("#tide").inner_text()
        assert "High" in page.locator("#tide").inner_text()
        tap(".touch-menu")
        tap("#status button:text('Switch to Low')")
        resume()
        step()
        tap(".touch-menu")
        tap("#options-button")
        assert "Low" in page.locator("#report").inner_text()
        assert page.locator("#tier").input_value() == "low"
        page.locator("#vision").select_option("tritanopia")
        page.locator("#uiScale").evaluate("e => {e.value=1.5; e.dispatchEvent(new Event('input'))}")
        assert page.locator('output[for=uiScale]').inner_text() == "150%"
        assert page.evaluate("document.querySelector('#settings').scrollWidth <= document.querySelector('#settings').clientWidth")
        tap("#back")
        resume()
        step()
        print("PASS", readability(page, course=True), "course HUD and subtitle layouts")
        assert not errors, errors
        print("PASS Wasm round trip, ammo, guns, hacks, dialogue, lap, freeze, tier, CSV, IndexedDB reload and manual restore")
    except Exception:
        print("State", page.evaluate("window.qa?.session?.state"), "errors", errors)
        print(page.locator("body").inner_text()[:260])
        if screenshot:
            page.screenshot(path=str(screenshot / "failure.png"))
        raise
    finally:
        page.close()


if __name__ == "__main__":
    from playwright.sync_api import sync_playwright
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--compiler", default="em++")
    parser.add_argument("--browser", choices=("chromium", "webkit", "both"), default="both")
    parser.add_argument("--executable", help="Path to system Chromium")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        prepare(Path(folder), args.compiler)
        replies = responses(Path(folder))
        for engine in ("chromium", "webkit"):
            if args.browser not in ("both", engine):
                continue
            captures = args.screenshots / engine if args.screenshots else None
            if captures:
                captures.mkdir(parents=True, exist_ok=True)
            with getattr(pw, engine).launch(headless=True, executable_path=(
                    args.executable if engine == "chromium" else None)) as instance:
                print(engine, instance.version)
                run(instance, replies, captures)
