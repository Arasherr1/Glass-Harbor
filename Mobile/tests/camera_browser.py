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
        if self.engine == "webkit" and not getattr(self, "shim", False):
            # WebKit refuses pointer capture for untrusted script-dispatched pointers,
            # and the deck ignores a pointer it cannot capture. Real touches capture
            # normally (verified with trusted input); only the synthetic harness needs this.
            self.page.evaluate("()=>{if(!window.__ghCaptureShim){window.__ghCaptureShim=true;Element.prototype.setPointerCapture=function(){};Element.prototype.releasePointerCapture=function(){}}}")
            self.shim = True
        types = {"touchStart": "pointerdown", "touchMove": "pointermove", "touchEnd": "pointerup", "touchCancel": "pointercancel"}
        if kind == "touchStart":
            for pt in points:
                self.down = {k: v for k, v in getattr(self, "down", {}).items()}
                self.down[pt["id"]] = pt
        if points or kind not in ("touchEnd", "touchCancel"):
            targets = points
        elif kind == "touchEnd" and getattr(self, "ended", None):
            # CDP lifts every remaining touch when the list is empty; mirror that here.
            targets = [v for k, v in self.down.items() if k not in self.ended]
        else:
            targets = self.last
        if kind in ("touchEnd", "touchCancel"):
            for pt in targets:
                getattr(self, "down", {}).pop(pt["id"], None)
            if not points:
                self.ended = set()
        elif kind == "touchStart":
            self.ended = set()
        for pt in targets:
            if kind == "touchEnd" and points:
                self.ended = getattr(self, "ended", set()) | {pt["id"]}
            self.page.evaluate("""([type,id,x,y])=>{const t=document.elementFromPoint(x,y)||document.body;
              t.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:true,clientX:x,clientY:y,button:0,bubbles:true,cancelable:true}))}""",
              [types[kind], pt["id"], pt["x"], pt["y"]])
        self.last = targets or getattr(self, "last", [])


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
            dx = 150 * sign[0]
            if x + dx < 4 or x + dx > 840:
                dx = -dx
            drag(touch, x, y, dx)
            after = compass(page)
            ok = before != after
            if ok:
                sign[0] = -sign[0]
            results.append((name, (round(x), round(y)), ok))

        rect = lambda sel: page.evaluate("(s)=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}", sel)
        # GH-UI-002 layout: Gear/Halo replace the old Gear/Reload and Halo/Lull pairs.
        # Hidden optional shortcuts and the contextual Interact have no box; use their slots.
        def slot(sel, fallback):
            box = page.evaluate("(s)=>{const e=document.querySelector(s);if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return r.width?[r.left,r.top,r.right,r.bottom]:null}", sel)
            return box or fallback
        gear, scan, fire, jump, aim = [rect(".touch-" + k) for k in ("weapons", "scan", "fire", "jump", "aim")]
        use = slot(".touch-interact", jump)
        reload_ = slot(".touch-reload", scan)
        lull = slot(".touch-lull", scan)
        sprint = slot(".touch-sprint", None)
        crouch = rect(".touch-crouch")
        if sprint is None:
            sprint = [crouch[0] - (crouch[2] - crouch[0]) - 8, crouch[1], crouch[0] - 8, crouch[3]]
        # Free regions: centre, above the action buttons, top corners, gaps between buttons, rounded button corners.
        expect_look("centre", 400, 200)
        expect_look("above action buttons", (scan[0] + scan[2]) / 2, scan[1] - 60)
        expect_look("above action buttons, inner column", (lull[0] + lull[2]) / 2, lull[1] - 40)
        expect_look("top right corner strip", 820, 120)
        expect_look("top left", 30, 120)
        expect_look("left edge above sprint", 30, 170)
        expect_look("gap Gear/Halo", (gear[2] + reload_[0]) / 2, (gear[1] + gear[3]) / 2)
        expect_look("above Halo", (scan[0] + scan[2]) / 2, scan[1] - 20)
        expect_look("gap Aim/Fire", (aim[2] + fire[0]) / 2, (fire[1] + fire[3]) / 2)
        expect_look("gap Jump/Gear vertical", (gear[0] + gear[2]) / 2, (gear[3] + jump[1]) / 2)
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
