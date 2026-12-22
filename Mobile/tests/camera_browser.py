"""GH-FIX-001: camera look must work on every free gameplay region.

Uses real touch sequences in Chromium (CDP) and pointer events in WebKit.
The compass letter in the objective strip reveals yaw changes.
"""
import argparse
from playwright.sync_api import sync_playwright

from play_browser import ANDROID, IOS


class Touch:
    def __init__(self, page, ctx, engine):
        self.page, self.engine = page, engine
        self.cdp = ctx.new_cdp_session(page) if engine == "chromium" else None
        self.next_id = 10

    def send(self, kind, points):
        if self.cdp:
            self.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})
            return
        types = {"touchStart": "pointerdown", "touchMove": "pointermove", "touchEnd": "pointerup", "touchCancel": "pointercancel"}
        for pt in points if kind != "touchEnd" or points else self.last:
            self.page.evaluate("""([type,id,x,y])=>{const t=document.elementFromPoint(x,y)||document.body;
              t.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:true,clientX:x,clientY:y,button:0,bubbles:true,cancelable:true}))}""",
              [types[kind], pt["id"], pt["x"], pt["y"]])
        self.last = points or getattr(self, "last", [])


def compass(page):
    return page.evaluate("document.getElementById('remaining').textContent.split('·')[0].trim()")


def drag(touch, x, y, dx, dy=0, steps=8):
    ident = touch.next_id
    touch.next_id += 1
    touch.send("touchStart", [{"x": x, "y": y, "id": ident}])
    for i in range(1, steps + 1):
        touch.send("touchMove", [{"x": x + dx * i / steps, "y": y + dy * i / steps, "id": ident}])
    touch.send("touchEnd", [])
    touch.page.wait_for_timeout(250)


def run(engine, url, left=False, size=None):
    results = []
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if engine == "chromium" else [])
        ctx = browser.new_context(viewport={"width": 844, "height": 390}, is_mobile=engine == "chromium", has_touch=True, user_agent=ANDROID if engine == "chromium" else IOS)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        page.wait_for_timeout(2500)
        page.tap("[data-act=start]")
        page.wait_for_timeout(3500)
        touch = Touch(page, ctx, engine)
        sign = [1]

        def expect_look(name, x, y):
            before = compass(page)
            dx = 100 * sign[0]
            if x + dx < 4 or x + dx > 840:
                dx = -dx
            drag(touch, x, y, dx)
            after = compass(page)
            ok = before != after
            if ok:
                sign[0] = -sign[0]
            results.append((name, (round(x), round(y)), ok))

        rect = lambda sel: page.evaluate("(s)=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}", sel)
        gear, reload_, scan, lull, fire, use, sprint, crouch = [rect(".touch-" + k) for k in ("weapons", "reload", "scan", "lull", "fire", "interact", "sprint", "crouch")]
        # Free regions: centre, above the action buttons, top corners, gaps between buttons, rounded button corners.
        expect_look("centre", 400, 200)
        expect_look("above action buttons", (scan[0] + scan[2]) / 2, scan[1] - 60)
        expect_look("above action buttons, inner column", (lull[0] + lull[2]) / 2, lull[1] - 40)
        expect_look("top right corner strip", 820, 120)
        expect_look("top left", 30, 120)
        expect_look("left edge above sprint", 30, 170)
        expect_look("gap Gear/Reload", (gear[2] + reload_[0]) / 2, (gear[1] + gear[3]) / 2)
        expect_look("gap Halo/Lull", (lull[2] + scan[0]) / 2, (lull[1] + lull[3]) / 2)
        expect_look("gap Use/Fire", (use[2] + fire[0]) / 2, (fire[1] + fire[3]) / 2)
        expect_look("gap Lull/Fire vertical", (lull[0] + lull[2]) / 2, (lull[3] + fire[1]) / 2)
        expect_look("gap Sprint/Crouch", (sprint[2] + crouch[0]) / 2, (sprint[1] + sprint[3]) / 2)
        expect_look("rounded corner of Gear", gear[0] + 2, gear[1] + 2)
        expect_look("bottom edge below look", 400, 386)

        # Buttons keep priority: dragging on Gear must not rotate.
        before = compass(page)
        drag(touch, (gear[0] + gear[2]) / 2, (gear[1] + gear[3]) / 2, 60)
        results.append(("drag on Gear keeps button priority", None, compass(page) == before))
        if page.evaluate("document.querySelector('.gh-touch').dataset.deck") != "play":
            page.tap(".touch-close")
            page.wait_for_timeout(200)

        # Simultaneous movement and free-space look.
        move = rect(".touch-move")
        mx, my = (move[0] + move[2]) / 2, (move[1] + move[3]) / 2
        dist_before = page.evaluate("document.getElementById('remaining').textContent.split('·').pop().trim()")
        touch.send("touchStart", [{"x": mx, "y": my, "id": 1}])
        touch.send("touchMove", [{"x": mx, "y": my - 30, "id": 1}])
        lx, ly = (scan[0] + scan[2]) / 2, scan[1] - 60
        touch.send("touchStart", [{"x": mx, "y": my - 30, "id": 1}, {"x": lx, "y": ly, "id": 2}])
        for i in range(1, 8):
            touch.send("touchMove", [{"x": mx, "y": my - 30, "id": 1}, {"x": lx + 24 * i * sign[0], "y": ly, "id": 2}])
        page.wait_for_timeout(600)
        after = compass(page)
        page.wait_for_timeout(1200)
        dist_after = page.evaluate("document.getElementById('remaining').textContent.split('·').pop().trim()")
        touch.send("touchEnd", [{"x": lx, "y": ly, "id": 2}])
        held = page.evaluate("document.querySelector('.touch-move').classList.contains('pressed')")
        touch.send("touchEnd", [])
        page.wait_for_timeout(200)
        released = not page.evaluate("document.querySelector('.touch-move').classList.contains('pressed')")
        results.append(("simultaneous stick + free-space look", None, before != after and dist_before != dist_after and held and released))

        # Cancellation releases a free-space look without sticking.
        touch.send("touchStart", [{"x": 700, "y": 120, "id": 5}])
        touch.send("touchCancel", [])
        page.wait_for_timeout(100)
        before = compass(page)
        expect_look("look after cancelled free-space touch", 690, 130)
        browser.close()
    failed = [r for r in results if not r[2]]
    for name, at, ok in results:
        print(("PASS" if ok else "FAIL"), engine, name, at if at else "")
    assert not errors, errors
    assert not failed, f"{len(failed)} camera checks failed"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", choices=("chromium", "webkit"), default="chromium")
    parser.add_argument("--url", default="http://localhost:5199/")
    parser.add_argument("--screens")
    args = parser.parse_args()
    run(args.engine, args.url)
    print("camera-" + args.engine, "passed")
