"""Play from the menu to Clean Exit using the shipped controls in mobile WebKit.

WebKit's Playwright binding uses a pointer for the held stick and taps for
menus. The accessible action buttons also accept clicks. No development
interface, prefilled saves, simulation shortcuts or fixed frame rate.
"""
import argparse
import csv
from pathlib import Path

from playwright.sync_api import sync_playwright
from play_browser import IOS


def run(pw, args):
    errors = []
    screens = Path(args.screens)
    screens.mkdir(parents=True, exist_ok=True)
    browser = pw.webkit.launch()
    page = browser.new_page(viewport={"width": 844, "height": 390}, device_scale_factor=1,
                            is_mobile=True, has_touch=True, user_agent=IOS)
    page.set_default_timeout(120000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:300]) if m.type == "error" else None)

    def act(action):
        page.locator('[data-act="' + action + '"]:visible').first.tap()

    def touch(key):
        page.locator('.touch-' + key + ':visible').tap()

    def shot(name):
        page.screenshot(path=str(screens / (name + '.png')))
        print(name, page.locator("main").get_attribute("data-screen"), flush=True)

    def frames(n):
        page.evaluate("""n => new Promise(done => {
            function tick(){ if(--n<=0)done(true);else requestAnimationFrame(tick) }
            requestAnimationFrame(tick)
        })""", n)

    def go(place):
        page.locator('[data-screen=play]').wait_for()
        frames(3)
        shot(place+'-route')
        # GH-UI-002: Sprint is an optional shortcut; the keyboard binding still sprints.
        page.keyboard.down('Shift')
        page.keyboard.press('v')
        page.keyboard.up('Shift')
        frames(7)
        stick = page.locator(".touch-move").bounding_box()
        page.mouse.move(stick["x"] + stick["width"]/2, stick["y"] + 10)
        page.mouse.down()
        try:
            label = page.evaluate("""name => new Promise((done,fail)=>{
              let steps=0
              const prompt=document.querySelector('#prompt')
              function check(){
                if(steps++>1200||document.querySelector('main').dataset.screen!=='play'){
                  fail(Error('Lost route at '+name+' / '+document.querySelector('#remaining').textContent))
                  return
                }
                if(prompt.textContent.includes(name)){
                  document.querySelector('.touch-interact').click()
                  done(prompt.textContent)
                  return
                }
                // Keep tapping the objective to steer around turns. Never read
                // hidden game state or set coordinates during the walkthrough.
                if(steps%2===0){
                  window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyV',bubbles:true}))
                  window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyV',bubbles:true}))
                }
                requestAnimationFrame(check)
              }
              requestAnimationFrame(check)
            })""", place)
            print("Reached", label, flush=True)
        finally:
            page.mouse.up()
        page.locator('[data-screen=story]').wait_for()
        shot(place)

    try:
        page.goto(args.url)
        assert page.evaluate("typeof window.harbor") == "undefined"
        act('settings')
        page.locator('[data-setting=mode]').select_option('story')
        page.locator('[data-setting=graphics]').select_option('low')
        act('performance')
        act('start-report')
        act('back')
        act('back')
        act('start')
        page.locator('#clip:text-is("12")').wait_for()
        go('Kettle')
        act('cadet')
        act('truth')
        go('Cargo lift')
        act('ride')
        go('Market network')
        act('hack')
        go('Warden override')
        act('turn')
        go('Sealed case')
        act('hire')
        shot('Lull')
        act('open')
        go('Dock radio')
        if page.locator('[data-act="antenna"]').count():
            act('fight')
            # GH-UI-002: Calm is reached through the keyboard binding (Halo menu on touch).
            page.keyboard.press('6')
            touch('interact')
            shot('Clear line')
        act('pylon')
        go('Meridian uplink')
        assert page.locator('[data-act=free]').is_enabled()
        assert page.locator('[data-act=destroy]').is_enabled()
        act('deliver')
        go('Exit lift')
        assert page.locator('h2').inner_text().lower() == 'clean exit'
        if args.roam:
            act('roam')
            go('Kettle')
            assert 'new patrol' in page.locator('.quote').inner_text()
            act('stay')
        else:
            act('rewind')
            assert page.locator('[data-act=deliver]').is_enabled()
            act('back')
        touch('menu')
        act('settings')
        act('performance')
        act('stop-report')
        shot('Timing')
        with page.expect_download() as result:
            act("download-report")
        dest = screens / "frames.csv"
        result.value.save_as(str(dest))
        with dest.open(encoding='utf-8') as stream:
            data = list(csv.DictReader(stream))
        assert len(data) > 100
        assert all(float(row["frame_ms"]) > 0 and int(row["draw_calls"]) > 0 for row in data)
        print("Recorded", len(data), "intervals. Peak draw calls", max(int(row['draw_calls']) for row in data))
        assert not errors, errors
        print("Clean Exit,", "return to Oyelaran" if args.roam else "rewind", "and timing export passed", flush=True)
    except Exception:
        print("Browser errors", errors, flush=True)
        print(page.locator("main").inner_text()[:520], flush=True)
        shot('failure')
        raise
    finally:
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--roam', action='store_true', help="Play the epilogue instead of rewinding")
    parser.add_argument('--screens', default='test-results/campaign')
    parser.add_argument('--url', default='http://127.0.0.1:8787/')
    with sync_playwright() as play:
        run(play, parser.parse_args())
