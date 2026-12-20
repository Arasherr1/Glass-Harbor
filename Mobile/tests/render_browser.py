"""Exercise a v1 combat save through the production HUD and renderer.

--gallery adds the same seven district views used in the release comparison.
These samples check geometry, live labels and draw-call ceilings, never phone FPS.
"""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess

from playwright.sync_api import sync_playwright

from lifecycle_browser import visible_street
from play_browser import ANDROID, IOS

VIEWS = [
    ("span", "low", 0, 104.4, .45, .12), ("span", "high", 0, 104.4, .45, .12),
    ("clinic", "high", 1.75, 84.2, .11, -.03), ("row", "high", 0, 0, 0, -.025),
    ("kettle", "high", 2.6, 7.2, .55, -.025), ("market", "high", 2, 36, .16, .06),
    ("roof", "high", 15.4, 111.2, -1.75, -.02), ("dock", "high", 0, 129, .02, 0),
    ("market-low-tide", "low", -4.3, 37.5, .08, 0),
]


def saves():
    # Construct a legitimate save with the normal serializer. No debug API
    # or development mode is available on the release origin.
    return json.loads(subprocess.check_output(["node", "--input-type=module", "-e", """
      import {Game,fresh,validState} from './src/sim/game.ts'
      import {snapshot} from './src/sim/save.ts'
      const views=JSON.parse(process.argv[1])
      console.log(JSON.stringify(views.map(([name,quality,x,z,yaw,pitch])=>{
        const s={...fresh(),path:0,job:true,lifted:true,intel:'hack',cargo:true,doc:'spare',
          trust:true,truth:true,saints:true,received:true,prime:'destroyed',charges:3,
          time:127,tide:127,ammo:10,shots:2,x,z,yaw,pitch,heat:name==='span'?3:0,
          high:name!=='market-low-tide',contact:name==='dock'?'pylon':'',
          round:['span','clinic'].includes(name)?'piercing':'standard'}
        s.drones.find(d=>d.id===3).hp=0
        if(!validState(s))throw Error('Invalid '+name+' save')
        return snapshot(new Game(s))
      })))
    """, json.dumps(VIEWS)], cwd=Path(__file__).resolve().parents[1], text=True))


def saved_view(browser, android, tier, save):
    page = browser.new_page(viewport={"width": 844, "height": 390}, device_scale_factor=2,
                            is_mobile=True, has_touch=True, user_agent=ANDROID if android else IOS,
                            service_workers="block")
    errors = []
    page.set_default_timeout(180000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text[:380]) if msg.type == "error" else None)
    page.add_init_script("localStorage.setItem('gh.mobile.run.v1'," + json.dumps(json.dumps(save)) +
                         ");localStorage.setItem('gh.mobile.controls.v1'," +
                         json.dumps(json.dumps({"graphics": tier})) + ")")
    return page, errors


def run(pw, args):
    android = args.engine == 'chromium'
    options = ({"executable_path": shutil.which("chromium"),
                "args": ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]} if android else {})
    out = Path(args.screens)
    out.mkdir(parents=True, exist_ok=True)
    browser = getattr(pw, args.engine).launch(**options)
    try:
        for (name, tier, *_), save in zip(VIEWS if args.gallery else VIEWS[:2], saves()):
            key = name + "-" + tier
            print(args.engine, key, flush=True)
            page, errors = saved_view(browser, android, tier, save)
            assert page.goto(args.url).status == 200

            def act(action):
                page.locator('[data-act="' + action + '"]:visible').first.tap()

            for action in ('settings', 'performance', 'start-report', 'back', 'back', 'start'):
                act(action)
            page.locator('main[data-screen=play]').wait_for()
            data = page.evaluate("""async () => {
              await document.fonts.ready
              const el=id=>document.getElementById(id)
              const rect=id=>{
                const range=document.createRange()
                range.selectNodeContents(el(id))
                return range.getBoundingClientRect()
              }
              const a=rect('round'),b=rect('charges')
              return {width:el('world').width,height:el('world').height,
                objective:el('objective').textContent,round:el('round').textContent,
                lull:el('charges').textContent,gap:Math.max(a.left-b.right,b.left-a.right),
                bars:[...document.querySelectorAll('#markers .foe i')].map(i=>getComputedStyle(i).backgroundImage)}
            }""")
            low = tier == "low"
            assert 0 < data["width"] <= (960 if low else 1280), data
            assert 0 < data["height"] <= (540 if low else 720), data
            if name == 'span':
                assert data["objective"] == "Cross Garden Span", data
                assert data["round"] == "AP" and "3/3" in data["lull"], data
                assert data["gap"] >= 4, data
                assert data["bars"] and all("linear-gradient" in b for b in data["bars"]), data
            page.evaluate("""new Promise(done=>{
              let n=0
              function next(){if(++n<11)requestAnimationFrame(next);else done(true)}
              requestAnimationFrame(next)
            })""")
            visible_street(page.screenshot(path=str(out / (key+'.png')), scale='css'))
            page.locator('.touch-menu').tap()
            for action in ('settings', 'performance', 'stop-report'):
                act(action)
            summary = page.locator('#frame-summary').inner_text()
            report = re.search(r'(\d+) peak draw calls', summary)
            assert report and 0 < int(report[1]) <= (200 if low else 300), summary
            assert ("Phone Low" if low else "Phone Medium") in summary, summary
            assert not errors, errors
            print(data, "Peak draws", report[1], flush=True)
            page.close()
    finally:
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="webkit")
    parser.add_argument("--url", default="http://127.0.0.1:8787/")
    parser.add_argument("--screens", default="test-results/render")
    parser.add_argument("--gallery", action="store_true")
    with sync_playwright() as play:
        run(play, parser.parse_args())
