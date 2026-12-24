"""Exercise the standalone mobile release through normal browser controls.

Run against a local Wrangler server. Requires Python Playwright plus Chromium
and/or WebKit. No app test interface, cookies or development server needed.
"""
import argparse
import json
import shutil
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ANDROID = ("Mozilla/5.0 (Linux; Android 16; SM-S721B) AppleWebKit/537.36 "
           "(KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36")
IOS = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 "
       "(KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1")


def run(pw, args):
    android = args.engine == "chromium"
    kwargs = {"headless": True}
    if android:
        kwargs["executable_path"] = args.chromium or shutil.which("chromium")
        kwargs["args"] = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    browser = getattr(pw, args.engine).launch(**kwargs)
    errors = []
    expected_offline = {"active": False}
    root = Path(args.screens)
    root.mkdir(parents=True, exist_ok=True)
    width, height = (915, 412) if android else (844, 390)
    ctx = browser.new_context(viewport={"width": height, "height": width}, device_scale_factor=1,
                              is_mobile=True, has_touch=True, user_agent=ANDROID if android else IOS)
    page = ctx.new_page()
    page.set_default_timeout(90000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    def on_console(message):
        if message.type != "error":
            return
        # Chromium reports the deliberate offline reload's failed API fetch as
        # a console resource error. That is the outage being tested, not an
        # application/runtime error.
        if expected_offline["active"] and "ERR_INTERNET_DISCONNECTED" in message.text:
            return
        errors.append(message.text[:300])

    page.on("console", on_console)

    def view(w, h):
        page.set_viewport_size({"width": w, "height": h})

    def scene(key):
        page.locator("main[data-screen=" + key + "]").wait_for()

    def shot(label):
        page.evaluate("document.fonts.ready")
        page.screenshot(path=str(root / (args.engine + "-" + label + ".png")))
        print("Captured", label, flush=True)

    def tap(act):
        page.locator('[data-act="' + act + '"]:visible').first.tap()

    def touch(key):
        page.locator('.touch-' + key + ':visible').tap()

    def observe(predicate):
        # The release CSP forbids the eval used by wait_for_function. Read
        # rendered DOM/storage through the browser without weakening the CSP.
        end = time.monotonic() + 90
        while not page.evaluate(predicate):
            if time.monotonic() > end:
                raise AssertionError("Condition not observed: " + predicate[:90])
            page.wait_for_timeout(80)

    def text(selector):
        return page.locator(selector).inner_text()

    def box(key):
        return page.locator('.touch-' + key).bounding_box()

    def hold_move():
        stick = box("move")
        x, y = stick['x'] + .62 * stick['width'], stick['y'] + .18 * stick['height']
        if android:
            session = ctx.new_cdp_session(page)
            point = {"id": 1, "x": x, "y": y}
            session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [point]})
            return lambda: session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        # Playwright's WebKit binding exposes taps but no multi-point drag.
        # An ordinary pointer can still drag the same rendered stick.
        page.mouse.move(x, y)
        page.mouse.down()
        return page.mouse.up

    try:
        page.goto(args.url)
        page.locator("#gate:not([hidden])").wait_for()
        assert "turn your phone" in text("#gate").lower()
        shot("rotate")
        view(width, height)
        page.locator("#gate").wait_for(state="hidden")
        scene("title")
        assert page.evaluate("typeof window.harbor") == "undefined"
        shot("title")
        tap("start")
        scene("play")
        page.locator('#clip:text-is("12")').wait_for()
        # The static asset fixture has no Worker session. This proves that the
        # client reports that state without starting a local AI simulation.
        observe('document.querySelector("#toast").textContent.includes("no local AI fallback")')
        # GH-UI-002: new profiles start with the Large control preset.
        assert box("move")['width'] == 128 and box("fire")['height'] == 72
        shot("lantern")
        touch("fire")
        observe('document.querySelector("#clip").textContent==="11"')
        touch("scan")
        shot("scan")
        # GH-UI-002: hold Halo for the Halo menu and choose Ping.
        halo = page.locator(".touch-scan").bounding_box()
        page.mouse.move(halo["x"] + halo["width"] / 2, halo["y"] + halo["height"] / 2)
        page.mouse.down()
        page.locator('.radial[data-kind=halo]').wait_for()
        page.mouse.up()
        # A real touch on the item. WebKit's locator.tap reports the radial root as
        # intercepting its own child, although elementFromPoint hits the Ping button.
        ping = page.locator('[data-radial=echo_ping]').bounding_box()
        page.touchscreen.tap(ping["x"] + ping["width"] / 2, ping["y"] + ping["height"] / 2)
        page.locator('.radial[hidden]').wait_for(state="attached")
        touch("weapons")
        observe('document.querySelector("#gunName").textContent==="Rattle"')
        # GH-UI-002: Sprint is an optional shortcut; enable it in Settings for this walk.
        touch("menu")
        tap("settings")
        tap("option-shortcutSprint")
        tap("back")
        tap("back")
        touch("sprint")
        end = hold_move()
        observe('document.querySelector("#prompt").textContent.includes("Kettle")')
        end()
        shot("approach")
        touch("interact")
        scene("story")
        shot("oyelaran")
        tap("cadet")
        tap("ask")
        assert 'Varga' in text('.quote')
        shot('cadet')
        tap("return")
        tap("truth")
        scene("play")
        observe('document.querySelector("#objective").textContent.includes("lift")')
        touch("menu")
        scene("pause")
        tap("map")
        shot("map")
        tap("back")
        tap("saves")
        tap("save-1")
        tap("quick")
        shot("saves")
        data = page.evaluate('JSON.parse(localStorage.getItem("gh.mobile.run.v1.1"))')
        s = data["state"]
        assert s["path"] == 2 and s["job"] and s["truth"]
        assert s['heard'] == ['bar'] and s['xp'] == 75
        assert s["weapon"] == "rattle" and s["hacks"] == 1 and s["shots"] == 1
        assert s["z"] > 6 and s["x"] > 2
        print("Walked", round(s["x"], 2), round(s["z"], 2), "job", s["job"], s["money"], flush=True)
        observe("""async () => {
          const db = await new Promise((resolve,reject)=>{
            const req=indexedDB.open('glass-harbor-mobile-v1-slots')
            req.onsuccess=()=>resolve(req.result)
            req.onerror=()=>reject(req.error)
          })
          try {
            const store=db.transaction('saves').objectStore('saves')
            const keys=await new Promise(resolve=>{const r=store.getAllKeys(); r.onsuccess=()=>resolve(r.result)})
            return ['quick','manual-1','auto','prior-auto'].every(key=>keys.includes(key))
          } finally { db.close() }
        }""")
        with tempfile.TemporaryDirectory() as directory:
            with page.expect_download(timeout=12000) as download:
                tap('export-1')
            dest = Path(directory) / "manual.json"
            download.value.save_as(str(dest))
            assert json.loads(dest.read_text())["state"] == s
            with page.expect_file_chooser() as chooser:
                tap("import")
            chooser.value.set_files(str(dest))
            scene("confirm")
            tap("confirm")
        scene("play")
        view(height, width)
        page.locator("#gate:not([hidden])").wait_for()
        view(width, height)
        page.locator("#gate").wait_for(state="hidden")
        scene("pause")
        tap("back")
        scene("play")
        touch("menu")
        tap("settings")
        tap("option-leftHand")
        tap("back")
        tap("back")
        scene("play")
        assert box("move")["x"] > width / 2
        # Verify restoration from IndexedDB alone and a fresh game document.
        page.evaluate("""() => {
            addEventListener("pagehide",()=>{
              for (const k of Object.keys(localStorage)) if(k.startsWith("gh.mobile.run"))localStorage.removeItem(k)
            })
        }""")
        page.reload()
        scene("title")
        observe('document.querySelector("[data-act=start]")?.textContent.includes("Continue")')
        tap("start")
        scene("play")
        observe('document.querySelector("#objective").textContent.includes("lift")')
        assert box("move")['x'] > width / 2
        shot("restored")
        touch("menu")
        if args.offline:
            observe("navigator.serviceWorker.controller !== null")
            expected_offline["active"] = True
            ctx.set_offline(True)
            page.reload()
            scene("title")
            tap("start")
            scene("play")
            observe('document.querySelector("#objective").textContent.includes("lift")')
            ctx.set_offline(False)
            expected_offline["active"] = False
            print("Offline relaunch passed", flush=True)
        assert not errors, errors
        print(args.engine, "passed", flush=True)
    except Exception:
        print("Errors:", errors, flush=True)
        print("Visible:", text("main")[:450], flush=True)
        shot("failure")
        raise
    finally:
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8787/")
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--chromium", help="Path to installed Chromium")
    parser.add_argument("--screens", default="test-results")
    parser.add_argument("--offline", action="store_true")
    with sync_playwright() as play:
        run(play, parser.parse_args())
