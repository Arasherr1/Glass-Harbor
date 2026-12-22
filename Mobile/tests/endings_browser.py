"""Use a normal v1 dock import to play Last Stand and Hold the Line.

helpers.dock() walks from Lantern Row and makes the choices in the simulation.
The browser imports that save through Save files. Combat reads only the visible
HUD and uses the shipped controls. No test hooks, altered timers or game globals.
"""
import argparse
import csv
import json
from pathlib import Path
import shutil
import subprocess

from playwright.sync_api import sync_playwright
from play_browser import ANDROID, IOS


def dock_file():
    return subprocess.check_output(["node", "--input-type=module", "-e", """
      import {dock} from './tests/helpers.mjs'
      import {snapshot} from './src/sim/save.ts'
      console.log(JSON.stringify(snapshot(dock())))
    """], cwd=Path(__file__).resolve().parents[1])


def run(pw, args):
    android = args.engine == 'chromium'
    options = ({"executable_path": shutil.which("chromium"),
                "args": ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]} if android else {})
    out = Path(args.screens)
    out.mkdir(parents=True, exist_ok=True)
    browser = getattr(pw, args.engine).launch(**options)
    errors = []
    page = browser.new_page(viewport={"width": 640, "height": 360}, device_scale_factor=1,
                            is_mobile=True, has_touch=True, user_agent=ANDROID if android else IOS)
    page.set_default_timeout(150000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda m: errors.append(m.text[:380]) if m.type == "error" else None)

    def act(action):
        page.locator('[data-act="' + action + '"]:visible').first.tap()

    def shot(name):
        page.screenshot(path=str(out / (name + '.png')))

    try:
        # Use the supported Story difficulty, detection and assist options.
        prefs = {"story": True, "assistStrength": 1, "detection": .25, "graphics": "low"}
        page.add_init_script("localStorage.setItem('gh.mobile.controls.v1'," + json.dumps(json.dumps(prefs)) + ")")
        assert page.goto(args.url).status == 200
        assert page.evaluate("typeof window.harbor") == "undefined"
        for action in ("settings", "performance", "start-report", "back", "back", "saves"):
            act(action)
        with page.expect_file_chooser() as chooser:
            act("import")
        chooser.value.set_files({"name": "dock.json", "mimeType": "application/json", "buffer": dock_file()})
        act("confirm")
        page.locator('#prompt:text-matches("Meridian uplink")').wait_for()
        page.locator('.touch-interact').tap()
        for choice, title in (("destroy", "Last Stand"), ("free", "Hold the Line")):
            act(choice)
            page.locator('[data-screen="play"]').wait_for()
            page.locator('.touch-crouch').tap()
            print(args.engine, "started", title, flush=True)
            # The objective button aims at the active Tidewatch threat. During
            # the defence, use Calm on incoming pairs and heal below 45 HP.
            played = page.evaluate("""choice => new Promise((resolve, reject) => {
              const el=s=>document.querySelector(s), tap=s=>el(s).click()
              // GH-UI-002: the objective strip and health bar are no longer buttons and Lull
              // lives in the Halo menu, so the test player uses the existing keyboard bindings.
              const key=code=>{
                window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}))
                window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}))
              }
              const defence=choice==='free'
              let count=0, calms=0, shots=0, next=120
              function frame(){
                if(el('main').dataset.screen!=='play')return resolve({count,calms,shots})
                if(++count>23000)return reject(Error('Dock timeout '+el('#objective').textContent))
                if(!defence)key('KeyV')
                if(Number(el('#hp').textContent)<45)key('KeyH')
                const clock=el('#objective').textContent.match(/([0-9]+)s$/)
                if(defence&&clock&&Number(clock[1])<=next&&calms<3){
                  key('Digit6')
                  calms++;next-=36
                }
                if(el('#reticle').classList.contains('locked')){
                  tap('.touch-fire')
                  shots++
                }
                requestAnimationFrame(frame)
              }
              requestAnimationFrame(frame)
            })""", choice)
            page.locator('[data-screen="story"]').wait_for()
            shot(choice)
            assert page.locator('h2').inner_text().lower() == title.lower(), page.locator('main').inner_text()
            saved = page.evaluate("JSON.parse(localStorage.getItem('gh.mobile.run.v1'))")
            assert saved['state']['complete'] and saved['finished']
            assert saved['state']['ending'] == choice and saved['dock']['ending'] is None
            assert played['shots'] > 0 and saved['state']['shots'] > 0
            if choice == 'free':
                assert saved['state']['wave'] == 7 and saved['state']['phase'] >= 120
            print(title, played, "HP", saved['state']['hp'], "shots", saved['state']['shots'], flush=True)
            act('rewind')
            page.locator('[data-act=deliver]').wait_for()
        act('back')
        page.locator('.touch-menu').tap()
        for action in ("settings", "performance", "stop-report"):
            act(action)
        with page.expect_download() as result:
            act("download-report")
        dest = out / "frames.csv"
        result.value.save_as(str(dest))
        with dest.open(encoding="utf-8") as stream:
            samples = list(csv.DictReader(stream))
        assert len(samples) >= 950, len(samples)
        peak = max(int(row["draw_calls"]) for row in samples)
        assert 0 < peak <= 200, peak
        assert not errors, errors
        print("Both dock replays passed.", len(samples), "intervals, peak Low draw calls", peak, flush=True)
    except Exception:
        print(errors, page.locator("main").inner_text()[:600], flush=True)
        shot("failure")
        raise
    finally:
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", choices=["webkit", "chromium"], default="webkit")
    parser.add_argument("--url", default="http://127.0.0.1:8787/")
    parser.add_argument("--screens", default="test-results/endings")
    with sync_playwright() as play:
        run(play, parser.parse_args())
