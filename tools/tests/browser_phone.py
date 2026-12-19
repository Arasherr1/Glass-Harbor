"""Optional Playwright checks for the static touch study and a stub UE adapter. No game or GPU."""

import argparse
from pathlib import Path
import sys

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools.harbor_tools import phone_review, touch

# Instrument only the in-memory test response. The deliverable contains no automation hooks.
HOOK = """
const events = []
const send = controls.send
controls.send = (...args) => { events.push(args); send(...args) }
window.study = { events, controls, frame, fit, settings, deck, sheet, boundsFor, spec,
  PhoneSession, SaveBank, readFile, exportFile, requestPersistence, capabilities, tierFor }
"""


def verify_geometry(page):
    """Compare every live DOM hit region to the Python geometry, including asymmetric insets."""
    total = 0
    for w, h in touch.VIEWPORTS:
        page.set_viewport_size({"width": w, "height": h})
        cases = []
        for cuts in touch.INSETS:
            for size in touch.SIZES:
                for deck in touch.DECKS:
                    for left in (False, True):
                        for rtl in (False, True):
                            args = dict(size=size, deck=deck, left=left, rtl=rtl)
                            solved = touch.layout(w, h, cuts, **args)
                            expected = {r.key: [r.x, r.y, r.w, r.h] for r in solved}
                            cases.append([cuts, args, expected])
        result = page.evaluate("""cases => {
          const { controls, frame, fit, settings, deck } = study
          for (const [cuts, state, expected] of cases) {
            ['t','r','b','l'].forEach((k,i) => frame.style.setProperty('--test-'+k, cuts[i]+'px'))
            Object.assign(settings, { left: state.left, rtl: state.rtl, size: state.size, subtitles: 3 })
            controls.deck = state.deck
            fit()
            if (deck.children.length !== Object.keys(expected).length) return 'Control count changed'
            for (const node of deck.children) {
              const key = node.dataset.action
              const actual = [node.offsetLeft,node.offsetTop,node.offsetWidth,node.offsetHeight]
              if (JSON.stringify(expected[key]) !== JSON.stringify(actual)) return {cuts,state,key,actual,expected}
              if (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1)
                return {cuts,state,key,overflow:[node.scrollWidth,node.clientWidth,node.scrollHeight,node.clientHeight]}
            }
          }
          return null
        }""", cases)
        if result:
            raise AssertionError((w, h, result))
        total += len(cases)
    return total


def tap(page, css):
    page.locator(css).tap()


def touch_flow(page):
    page.set_viewport_size({"width": 844, "height": 390})
    page.reload()
    page.locator(".touch-menu").wait_for()
    for key in ("scan", "echo_ping", "weapons", "ammo", "shock", "lull", "murmur", "menu"):
        tap(page, ".touch-" + key)
    tap(page, "[data-go=fit]")
    page.locator("[data-option=left]").check()
    page.locator("[data-option=size]").select_option("large")
    page.locator("[data-option=subtitles]").select_option("3")
    tap(page, "[data-go=main]")
    tap(page, "[data-go=resume]")
    page.wait_for_function("study.sheet.hidden && study.controls.prefs.left")
    actions = page.evaluate("study.events.map(([name]) => name)")
    assert actions.count("pause") == 1, actions
    for item in ("halo_scan", "echo_ping", "shock", "murmur"):
        assert item in actions, actions
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator("#gate").wait_for()
    assert "sideways" in page.locator("#gate").inner_text()
    page.set_viewport_size({"width": 844, "height": 390})
    page.locator("#gate").wait_for(state="hidden")
    page.wait_for_function("study.controls.prefs.size === 'large'")
    page.evaluate("study.controls.release()")
    page.reload()
    page.wait_for_function("study.controls.prefs.left && study.controls.prefs.subtitles === 3")
    # Reproduce safe-area changes that arrive after the viewport has settled.
    page.set_viewport_size({"width": 640, "height": 360})
    page.wait_for_function("study.deck.clientHeight === 360")
    page.evaluate("""() => {
        for (const edge of ['l','r']) study.frame.style.setProperty('--test-' + edge, '59px')
        study.frame.style.setProperty('--test-b', '24px')
    }""")
    page.wait_for_function("""() =>
        study.deck.querySelector('.touch-menu')?.offsetLeft === 67 &&
        study.deck.querySelector('.touch-reload')?.getBoundingClientRect().bottom === 328""")
    tap(page, ".touch-scan")
    assert page.locator(".touch-overload small").inner_text() == "20"
    assert page.locator(".touch-blind small").inner_text() == "15"
    assert page.locator(".touch-echo_ping small").inner_text() == "10"
    tap(page, ".touch-close")
    page.evaluate("study.frame.removeAttribute('style')")
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_function("study.deck.querySelector('.touch-menu')?.offsetLeft === 8")


def multitouch(page):
    session = page.context.new_cdp_session(page)
    page.evaluate("study.events.length = 0")

    def point(key, identifier):
        box = page.locator(".touch-" + key).bounding_box()
        return {"id": identifier, "x": box["x"] + box["width"]/2, "y": box["y"] + box["height"]/2}

    def send(event, *points):
        session.send("Input.dispatchTouchEvent", {"type": "touch" + event, "touchPoints": list(points)})

    move, fire = point("move", 1), point("fire", 2)
    send("Start", move)
    move["y"] -= 30
    send("Move", move)
    send("Start", move, fire)
    fire["x"] -= 22
    send("Move", move, fire)
    page.wait_for_function("study.controls.active.size === 2")
    send("End")
    page.wait_for_function("study.controls.active.size === 0")
    actions = [a[:2] for a in page.evaluate("study.events")]
    for pair in (["fire", "start"], ["look", "move"], ["move", "end"], ["fire", "end"]):
        assert pair in actions, actions
    send("Start", point("move", 3))
    move["id"] = 3
    send("Move", move)
    # DOM pointerIds need not equal the touch identifiers supplied to Chromium.
    stick = page.evaluate("[...study.controls.active.keys()][0]")
    send("Start", move, point("scan", 4))
    send("End", point("scan", 4))
    page.wait_for_function("study.controls.deck === 'scan'")
    active = page.evaluate("[...study.controls.active].map(([id, p]) => [id, p.key])")
    assert active == [[stick, "move"]], active
    send("Cancel")
    page.wait_for_function("study.controls.active.size === 0")
    tap(page, ".touch-close")
    send("Start", point("fire", 5))
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    assert page.evaluate("study.controls.active.size === 0 && study.events.at(-1)[1] === 'end'")
    send("Cancel")
    session.detach()


def run(engine, executable=None):
    from playwright.sync_api import sync_playwright
    page_html = phone_review.render().replace("</script>", HOOK + "</script>")
    with sync_playwright() as pw:
        with getattr(pw, engine).launch(headless=True, executable_path=executable) as browser:
            page = browser.new_page(is_mobile=True, has_touch=True, viewport={"width": 844, "height": 390})
            page.set_default_timeout(20000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            def local_only(route):
                if route.request.url == "http://localhost/phone.html":
                    route.fulfill(body=page_html, content_type="text/html")
                elif route.request.url.startswith("blob:http://localhost/"):
                    # WebKit routes local backup object URLs through this handler.
                    route.continue_()
                else:
                    route.abort()

            page.route("**/*", local_only)
            modules = {"http://localhost/" + path.name: path.read_bytes()
                       for path in phone_review.WEB.glob("*.mjs")}
            for url in modules:
                page.route(url,
                           lambda route, request: route.fulfill(body=modules[request.url], content_type="text/javascript"))
            page.goto("http://localhost/phone.html")
            page.wait_for_function("!!window.study")
            print(f"{engine}: {verify_geometry(page)} layouts match the Python model")
            touch_flow(page)
            print(f"{engine}: touch layers, menu, rotation, late insets, hack costs and settings reload passed")
            if engine == "chromium":
                multitouch(page)
                print("chromium: simultaneous move/fire/look, scan on second touch, cancellation and blur passed")
            checks = Path(__file__).with_name("phone_client.mjs").read_text(encoding="utf-8")
            print(f"{engine}: " + page.evaluate("async () => (\n" + checks + "\n)(study)"))
            if errors:
                raise AssertionError(errors)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "webkit"), required=True)
    parser.add_argument("--executable")
    args = parser.parse_args()
    run(args.browser, args.executable)
