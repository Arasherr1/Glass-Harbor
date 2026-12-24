"""GH-UI-002: adaptive HUD, Weapon Wheel, Halo menu, reload counter, shortcuts and layout editor."""
import argparse
import json
from playwright.sync_api import sync_playwright

from play_browser import ANDROID, IOS


def run(engine, url):
    results = []

    def check(name, ok):
        results.append((name, bool(ok)))
        print(("PASS" if ok else "FAIL"), engine, name, flush=True)

    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if engine == "chromium" else [])
        ctx = browser.new_context(viewport={"width": 844, "height": 390}, is_mobile=engine == "chromium", has_touch=True,
                                  user_agent=ANDROID if engine == "chromium" else IOS)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        page.wait_for_timeout(2500)
        page.tap("[data-act=start]")
        page.wait_for_timeout(3500)

        visible = page.evaluate("""[...document.querySelectorAll('.gh-touch .touch')]
            .filter(n=>!n.hidden&&n.getBoundingClientRect().width>0&&getComputedStyle(n).visibility!=='hidden')
            .map(n=>n.dataset.action).sort()""")
        check("default HUD has only essential controls " + ",".join(visible),
              set(visible) <= {"move", "look", "crouch", "fire", "aim", "jump", "weapons", "scan", "menu"}
              and {"move", "fire", "aim", "jump", "weapons", "scan", "menu", "crouch"} <= set(visible))
        check("health and objective are not buttons",
              page.evaluate("!document.querySelector('.vitals').matches('button') && !document.querySelector('#focus').matches('button')"))

        gun = lambda: page.evaluate("document.getElementById('gunName').textContent")
        clip = lambda: int(page.evaluate("document.getElementById('clip').textContent") or 0)
        radial = lambda: page.evaluate("document.querySelector('.radial').hidden ? null : document.querySelector('.radial').dataset.kind")

        def centre(sel):
            b = page.locator(sel).bounding_box()
            return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2

        def hold(sel, ms=650):
            x, y = centre(sel)
            page.mouse.move(x, y)
            page.mouse.down()
            # Keep the pointer held until the long-press recognizer has
            # actually opened the requested menu; fixed sleeps can race a
            # busy Chromium frame and release before the 380 ms timer fires.
            kind = "gear" if "weapons" in sel else "halo"
            page.locator(f'.radial[data-kind="{kind}"]:not([hidden])').wait_for(
                state="visible", timeout=5000
            )
            page.wait_for_timeout(max(0, ms - 380))
            page.mouse.up()
            page.wait_for_timeout(300)

        def touch_tap(sel):
            x, y = centre(sel)
            page.touchscreen.tap(x, y)
            page.wait_for_timeout(300)

        # Gear tap quick-switches.
        before = gun()
        page.tap(".touch-weapons")
        page.wait_for_timeout(400)
        check("Gear tap quick-switches weapon " + before + " -> " + gun(), gun() != before and radial() is None)

        # Long press opens the Weapon Wheel; releasing without a drag keeps it open and changes nothing.
        before = gun()
        hold(".touch-weapons")
        check("Gear long press opens Weapon Wheel", radial() == "gear")
        check("release without drag keeps weapon", gun() == before)
        items = page.evaluate("[...document.querySelectorAll('.radial-item')].map(e=>e.dataset.radial)")
        check("wheel lists equipment " + ",".join(items), {"sparrow", "rattle", "bellows", "arc_blade"} <= set(items))
        sizes = page.evaluate("[...document.querySelectorAll('.radial [data-radial]')].map(e=>{const r=e.getBoundingClientRect();return Math.min(r.width,r.height)})")
        check("wheel targets at least 48 px", sizes and min(sizes) >= 47.5)
        # Ammunition selection inside the wheel.
        touch_tap("[data-radial='round:shock']")
        check("ammo selection in wheel", radial() == "gear" and "SHOCK" in page.evaluate("document.querySelector('#round').textContent.toUpperCase()") or
              page.evaluate("document.querySelector(\"[data-radial='round:shock']\")?.classList.contains('active')"))
        touch_tap("[data-radial=bellows]")
        check("tap selection equips Bellows and closes", gun() == "Bellows" and radial() is None)

        # Close button closes without changing equipment.
        hold(".touch-weapons")
        touch_tap(".radial-close")
        check("close keeps Bellows", gun() == "Bellows" and radial() is None)

        # Drag selection from the opening long press.
        x, y = centre(".touch-weapons")
        page.mouse.move(x, y)
        page.mouse.down()
        page.wait_for_timeout(650)
        target = centre("[data-radial=arc_blade]")
        page.mouse.move(*target, steps=8)
        page.mouse.up()
        page.wait_for_timeout(300)
        check("drag and release selects Arc-blade", "BLADE" in gun().upper() and radial() is None)

        # Back to a gun, empty the magazine and reload from the ammo counter.
        hold(".touch-weapons")
        touch_tap("[data-radial=sparrow]")
        check("Sparrow equipped", gun() == "Sparrow")
        for _ in range(3):
            page.tap(".touch-fire")
            page.wait_for_timeout(300)
        spent = clip()
        page.locator(".gun").tap()
        page.wait_for_timeout(1600)
        check("tap ammo counter reloads " + str(spent) + " -> " + str(clip()), spent < 12 and clip() == 12)

        # Halo menu.
        hold(".touch-scan")
        check("Halo long press opens Halo menu", radial() == "halo")
        halo = page.evaluate("[...document.querySelectorAll('.radial-item')].map(e=>e.dataset.radial)")
        check("Halo menu lists scan and hacks " + ",".join(halo), {"halo_scan", "echo_ping", "blind", "overload"} <= set(halo))
        check("locked Lull abilities are not exposed early", not ({ "murmur", "lullaby", "wake" } & set(halo)))
        bw = lambda: int(page.evaluate("document.getElementById('bw').textContent"))
        before_bw = bw()
        touch_tap("[data-radial=echo_ping]")
        page.wait_for_timeout(400)
        check("Ping from Halo menu spends Bandwidth " + str(before_bw) + " -> " + str(bw()), bw() < before_bw and radial() is None)

        # Optional shortcuts.
        page.tap(".touch-menu")
        page.tap("[data-act=settings]")
        page.locator("[data-act=option-shortcutSprint]").tap()
        page.locator("[data-act=option-shortcutReload]").tap()
        page.tap("[data-act=back]")
        page.tap("[data-act=back]")
        page.wait_for_timeout(600)
        check("Sprint and Reload shortcuts appear when enabled",
              page.locator(".touch-sprint").is_visible() and page.locator("[data-shortcut=reload]").is_visible())

        # Layout editor: drag Jump, save, reload, and confirm persistence.
        page.tap(".touch-menu")
        page.tap("[data-act=settings]")
        page.locator("[data-act=layout-editor]").scroll_into_view_if_needed()
        page.tap("[data-act=layout-editor]")
        page.wait_for_timeout(600)
        check("layout editor opens", page.locator(".layout-editor").is_visible())
        x, y = centre(".touch-jump")
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x - 140, y, steps=8)
        page.mouse.up()
        page.wait_for_timeout(300)
        moved = centre(".touch-jump")[0]
        check("editor drag moves Jump", abs(moved - (x - 140)) < 3)
        page.tap("[data-edit=save]")
        page.wait_for_timeout(400)
        stored = json.loads(page.evaluate("localStorage.getItem('gh.mobile.controls.v1')") or "{}")
        check("layout saved", "jump" in stored.get("hudLayout", {}))
        page.reload()
        page.wait_for_timeout(2500)
        page.tap("[data-act=start]")
        page.wait_for_timeout(3500)
        check("layout persists after reload", abs(centre(".touch-jump")[0] - moved) < 3)
        check("shortcuts persist after reload", page.locator(".touch-sprint").is_visible())
        browser.close()
    assert not errors, errors
    failed = [n for n, ok in results if not ok]
    assert not failed, f"{len(failed)} adaptive HUD checks failed: {failed}"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", choices=("chromium", "webkit"), default="chromium")
    parser.add_argument("--url", default="http://localhost:5198/")
    parser.add_argument("--screens")
    args = parser.parse_args()
    run(args.engine, args.url)
    print("adaptive-" + args.engine, "passed")
