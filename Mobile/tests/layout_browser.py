"""Check rendered play controls with simulated cutouts and ordinary desktop routing."""
import argparse
import itertools
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright
from play_browser import ANDROID, IOS


# Logical viewport and test safe area (top, right, bottom, left) in CSS pixels.
SIZES = [
    (640, 360, (0, 0, 0, 0)),
    (844, 390, (0, 47, 21, 47)),
    (915, 412, (0, 0, 16, 36)),
    (932, 430, (0, 59, 21, 59)),
    (780, 312, (0, 0, 10, 0)),
    (780, 304, (0, 0, 10, 0)),
    (780, 290, (0, 0, 10, 0)),
    (640, 304, (6, 59, 18, 59)),
    (915, 412, (0, 36, 16, 0)),
]
METRICS = """() => Object.fromEntries(
    [...document.querySelectorAll('#status button,.gh-touch .touch')].filter(node=>!node.hidden&&node.getBoundingClientRect().width>0&&getComputedStyle(node).visibility!=='hidden').map(node=>{
        const {left,top,right,bottom,width,height}=node.getBoundingClientRect()
        const x=left+width/2,y=top+height/2
        const under=document.elementFromPoint(x,y)
        // The tappable "Use" caption sits over the middle of the camera area by design.
        const hit=node.contains(under)||(node.dataset.action==='look'&&!!under?.closest('#prompt'))
        return [node.dataset.action||node.dataset.act,{left,top,right,bottom,width,height,hit}]
    })
)"""


def check(controls, width, height, safe, left, size="regular", deck="play", default_large=False):
    t, r, b, l = safe
    expected = {"regular": (112, 64), "compact": (100, 60), "large": (128, 72)}
    # GH-UI-002: new profiles start with the Large control preset.
    assert controls["move"]["width"] == (expected["large"] if default_large else expected[size])[0]
    assert (controls["move"]["left"] > width / 2) == left
    if deck == "play":
        assert controls["fire"]["width"] == (expected["large"] if default_large else expected[size])[1]
    anchor = {"play": "fire", "weapons": "rattle", "ammo": "shock", "scan": "blind", "lull": "lullaby"}
    assert (controls[anchor[deck]]["left"] < width / 2) == left
    # GH-UI-002: Sprint is an optional shortcut, hidden in the default HUD.
    assert "look" in controls and "crouch" in controls
    if deck == "play":
        for key in ("fire", "aim", "jump", "weapons", "scan", "menu", "move"):
            assert key in controls, (key, sorted(controls))
    for name, box in controls.items():
        assert box["hit"], (name, box)
        assert min(box["width"], box["height"]) >= 47.99, (name, box)
        assert box["left"] >= l and box["right"] <= width-r, (name, box)
        assert box["top"] >= t and box["bottom"] <= height-b, (name, box)
    for a, c in itertools.combinations(controls, 2):
        # GH-UI-002: the ammo counter is a status-row reload control above the look
        # area (status sits over the touch layer), so it may overlap the look region.
        if "reload" in (a, c) and "look" in (a, c):
            continue
        x, y = controls[a], controls[c]
        for start, end in (("left", "right"), ("top", "bottom")):
            if max(x[start], y[start]) + .1 >= min(x[end], y[end]):
                break
        else:
            raise AssertionError((a, c, x, y))


def run(pw, args):
    android = args.engine == 'chromium'
    options = ({"executable_path": shutil.which("chromium"), "args": ["--use-angle=swiftshader",
               "--enable-unsafe-swiftshader"]} if android else {})
    browser = getattr(pw, args.engine).launch(**options)
    screens = Path(args.screens)
    screens.mkdir(parents=True, exist_ok=True)
    try:
        desktop = browser.new_page(viewport={"width": 1100, "height": 700})
        desktop.goto(args.url)
        desktop.locator('main[data-screen=handoff] img').wait_for()
        assert desktop.locator('#world, [data-act=start]').count() == 0
        assert desktop.locator('img').evaluate('node => node.naturalWidth > 0')
        desktop.screenshot(path=str(screens / (args.engine + '-handoff.png')))
        desktop.close()

        page = browser.new_page(viewport={"width": 844, "height": 390}, device_scale_factor=1,
                                is_mobile=True, has_touch=True, user_agent=ANDROID if android else IOS)
        errors = []
        page.set_default_timeout(120000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(args.url)
        page.locator('[data-act="start"]').tap()
        page.locator('#clip:text-is("12")').wait_for()

        def resize(w, h, insets):
            page.set_viewport_size({"width": w, "height": h})
            page.evaluate("""values => {
               ['top','right','bottom','left'].forEach((name,i)=>{
                 document.documentElement.style.setProperty('--'+name,values[i]+'px')
               })
               window.dispatchEvent(new Event('resize'))
            }""", list(insets))

        for left in (False, True):
            if left:
                page.locator('.touch-menu').tap()
                page.locator('[data-act=settings]').tap()
                page.locator('[data-act=option-leftHand]').tap()
                page.locator('[data-act=back]').tap()
                page.locator('[data-act=back]').tap()
                page.locator('#hud.handed').wait_for()
            for width, height, safe in SIZES:
                resize(width, height, safe)
                page.locator('.touch-move').wait_for()
                page.locator('#gate').wait_for(state='hidden')
                name = f"{args.engine}-{width}x{height}-inset{safe[3]}-{'left' if left else 'right'}"
                page.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))')
                page.screenshot(path=str(screens / (name + '.png')))
                controls = page.evaluate(METRICS)
                check(controls, width, height, safe, left, default_large=True)
                caption = page.locator('#caption').bounding_box()
                if caption:
                    assert caption['x'] >= controls['look']['left'] - .1
                    assert caption['x'] + caption['width'] <= controls['look']['right'] + .1
                print(name, len(controls), "regions OK", flush=True)
        resize(780, 289, (0, 0, 10, 0))
        page.locator('#gate:not([hidden])').wait_for()
        assert 'make more room' in page.locator('#gate').inner_text().lower()
        resize(780, 312, (0, 0, 10, 0))
        page.locator('[data-screen=pause]').wait_for()
        page.locator('[data-act=back]').tap()
        page.locator('.touch-fire').wait_for()
        assert not errors, errors
        print("Desktop handoff, both orientations of the controls and short-screen recovery passed")
    finally:
        browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--engine', choices=['webkit', 'chromium'], default='webkit')
    parser.add_argument('--screens', default='test-results')
    parser.add_argument('--url', default='http://127.0.0.1:8787/')
    with sync_playwright() as play:
        run(play, parser.parse_args())
