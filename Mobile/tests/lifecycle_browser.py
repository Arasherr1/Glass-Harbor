"""Run a high-DPI phone session. Check the actual opening image, audio and save reuse.

This optional check needs Playwright and Pillow. The focus event approximates
an interruption. Use a real phone for the lock, call and OS eviction checks.
"""
import argparse
from io import BytesIO
from pathlib import Path
import shutil
import time

from PIL import Image
from playwright.sync_api import sync_playwright

from play_browser import ANDROID, IOS


def visible_street(png):
    # The HUD and the objective can render over an empty WebGL canvas.
    # Sample the street between the status strip and the subtitles. A blank
    # canvas was >95% black here. Allow ample space for lighting variations.
    with Image.open(BytesIO(png)) as image:
        w, h = image.size
        area = image.crop((w // 8, h // 4, w * 7 // 8, h * 7 // 10))
        hist = area.convert("L").histogram()
        black = sum(hist[:5]) / sum(hist)
        assert black < .4, f"Street {black:.1%} black on entry"
        return black


def run(pw, args):
    android = args.engine == "chromium"
    width, height, scale = (915, 412, 2.625) if android else (852, 393, 3)
    options = ({"executable_path": shutil.which("chromium"),
                "args": ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]} if android else {})
    browser = getattr(pw, args.engine).launch(**options)
    out = Path(args.screens)
    out.mkdir(parents=True, exist_ok=True)
    errors = []
    try:
        page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=scale,
                                has_touch=True, is_mobile=True, user_agent=ANDROID if android else IOS)
        page.set_default_timeout(240000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda msg: errors.append(msg.text[:240]) if msg.type == "error" else None)
        # Count the native contexts without altering rendering, time or save data.
        page.add_init_script("""{
            window.graphics = new Set()
            const get = HTMLCanvasElement.prototype.getContext
            HTMLCanvasElement.prototype.getContext = function(type,...rest){
                const context = get.call(this,type,...rest)
                if(type==='webgl2' && context)window.graphics.add(context)
                return context
            }
            window.sounds = []
            window.AudioContext = new Proxy(window.AudioContext,{construct(Target,args){
                const context = new Target(...args)
                window.sounds.push(context)
                return context
            }})
        }""")

        def wait(js):
            until = time.monotonic() + 90
            while not page.evaluate(js):
                if time.monotonic() > until:
                    raise AssertionError(js)
                page.wait_for_timeout(100)

        def scene(name):
            page.locator(f'main[data-screen="{name}"]').wait_for()

        def act(key):
            page.locator(f'[data-act="{key}"]:visible').first.tap()

        def touch(key):
            page.locator(f'.touch-{key}:visible').tap()

        def shot(key):
            return page.screenshot(path=str(out / f"{args.engine}-{key}.png"), scale="css")

        def clip(n):
            page.locator(f'#clip:text-is("{n}")').wait_for()

        def state():
            return page.evaluate("JSON.parse(localStorage.getItem('gh.mobile.run.v1')).state")

        response = page.goto(args.url)
        assert response.status == 200
        scene("title")
        assert page.evaluate("window.sounds.length === 0 && window.graphics.size === 0")
        assert page.evaluate("typeof window.harbor === 'undefined'")
        act("start")
        scene("play")
        clip(12)
        blank = visible_street(shot("lantern"))
        wait('window.sounds.length===1 && window.sounds[0].state==="running"')
        dims = page.locator("#world").evaluate("el => [el.width,el.height]")
        assert 0 < dims[0] <= 1280 and 0 < dims[1] <= 720
        print(args.engine, "first frame", dims, f"{blank:.1%} black", flush=True)

        if android:
            # Send real simultaneous contacts through Chromium's touch dispatcher.
            def point(key, x, y, finger):
                box = page.locator(f".touch-{key}:visible").bounding_box()
                return dict(id=finger, x=box["x"]+x*box["width"], y=box["y"]+y*box["height"])

            session = page.context.new_cdp_session(page)

            def dispatch(event, points):
                session.send("Input.dispatchTouchEvent", {"type": event, "touchPoints": points})

            stick = point("move", .5, .245, 1)
            fire = point("fire", .5, .5, 2)
            dispatch("touchStart", [stick])
            try:
                dispatch("touchStart", [stick, fire])
                page.evaluate("window.dispatchEvent(new Event('resize'))")
                assert page.locator(".touch-fire.pressed, .touch-move.pressed").count() == 2
                page.evaluate("""new Promise(ok => requestAnimationFrame(() =>
                    requestAnimationFrame(() => requestAnimationFrame(() => ok(true)))))""")
            finally:
                dispatch("touchCancel", [])
            wait("!document.querySelector('.gh-touch .pressed')")
            wait("Number(document.querySelector('#clip').textContent)<12")
        else:
            touch("fire")
            clip(11)

        page.evaluate("window.dispatchEvent(new Event('blur'))")
        scene("pause")
        wait('window.sounds[0].state==="suspended"')
        before = state()
        assert before["shots"] >= 1 and before["ammo"] < 12
        if android:
            assert before["z"] > .1
        print(args.engine, "paused with", before["shots"], "shots at", before["x"], before["z"], flush=True)
        act("saves")
        act("save-1")
        act("back")
        act("back")
        scene("play")
        wait('window.sounds[0].state==="running"')
        if not android:
            touch("fire")
            clip(10)
        for count in range(1, 6):
            touch("menu")
            act("saves")
            act("load-1")
            act("confirm")
            scene("play")
            clip(before["ammo"])
            if count in (1, 5):
                visible_street(shot("restore-" + str(count)))
            saved = state()
            assert saved["shots"] == before["shots"] and abs(before["z"] - saved["z"]) < .35
            assert page.evaluate("window.graphics.size === 1 && window.sounds.length === 1")
            print(args.engine, "restore", count, "with one graphics and one audio context", flush=True)
        touch("crouch")
        touch("aim")
        # GH-UI-002: hold Gear to open the Weapon Wheel, then close it.
        gear = page.locator(".touch-weapons").bounding_box()
        gx, gy = gear["x"] + gear["width"] / 2, gear["y"] + gear["height"] / 2
        page.mouse.move(gx, gy)
        page.mouse.down()
        page.locator('.radial[data-kind=gear]').wait_for()
        page.mouse.up()
        page.locator('.radial-close').tap()
        page.locator('.radial[hidden]').wait_for(state="attached")
        assert page.locator('.touch-crouch[aria-pressed=true]').count() == 1
        assert page.locator('.touch-aim[aria-pressed=true]').count() == 1
        touch("scan")
        assert page.locator('.touch-crouch[aria-pressed=true]').count() == 1
        shot("scan")
        page.set_viewport_size({"width": height, "height": width})
        page.locator("#gate:not([hidden])").wait_for()
        page.set_viewport_size({"width": width, "height": height})
        page.locator("#gate").wait_for(state="hidden")
        scene("pause")
        act("back")
        scene("play")
        clip(before["ammo"])
        assert page.locator('.gh-touch .latched, .gh-touch .pressed, #hud.thermal').count() == 0
        assert page.locator('.gh-touch[data-deck="play"]').count() == 1
        # Losing the audio device can also close, rather than suspend, a
        # context. Recover on the next gesture without reloading the scene.
        page.evaluate('window.sounds[0].close()')
        wait('window.sounds[0].state==="closed"')
        touch("fire")
        wait('window.sounds.length===2 && window.sounds[1].state==="running"')
        clip(before["ammo"]-1)
        assert page.evaluate("window.graphics.size === 1")
        touch("menu")
        assert not errors, errors
        print(args.engine, "touch, audio recreation, autosave, five manual restores and rotation passed", flush=True)
    finally:
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="webkit")
    parser.add_argument("--url", default="http://127.0.0.1:8787/")
    parser.add_argument("--screens", default="test-results/lifecycle")
    with sync_playwright() as play:
        run(play, parser.parse_args())
