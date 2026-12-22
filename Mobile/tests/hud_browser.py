"""Stress real production HUD styles independently of GPU throughput or story progress."""
import argparse
import itertools
import json
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright

from play_browser import ANDROID, IOS
from layout_browser import SIZES, METRICS, check

LAYERS = """() => {
  const measure = """ + METRICS + """
  // GH-UI-002: Gear and Halo no longer swap action layers; they open radial menus
  // (covered by adaptive_browser.py). The play deck is the only permanent layer.
  const deck=document.querySelector('.gh-touch').dataset.deck
  if(deck!=='play')throw Error('Unexpected layer '+deck)
  const visible=[...document.querySelectorAll('.gh-touch .touch')].filter(n=>!n.hidden&&n.getBoundingClientRect().width>0&&getComputedStyle(n).visibility!=='hidden').map(n=>n.dataset.action)
  for(const gone of ['sprint','reload','blade','lull'])
    if(visible.includes(gone))throw Error(gone+' is still a permanent control')
  return {play: measure()}
}"""


# Populate existing elements in the title page's inactive HUD. A separate
# rendering check exercises the live combat state with a version 1 save.
FIXTURE = """async ([left, insets]) => {
  const node = id => document.getElementById(id)
  node('hud').hidden=false
  node('hud').classList.toggle('handed',left)
  node('menu').hidden=true
  ;['top','right','bottom','left'].forEach((n,i) =>
    document.documentElement.style.setProperty('--'+n,insets[i]+'px'))
  window.dispatchEvent(new Event('resize'))
  if(!node('gate').hidden) throw Error('Unexpected safe-area gate')
  for(const [id,content] of Object.entries({
    hp:'100',bw:'100',plate:'+100',clip:'45',reserve:'/ 999',gunName:'Bellows',
    objective:'Cross Garden Span',remaining:'NE  ·  Dock radio  ·  120 m',
    tide:'↑ High tide · 3 heat',charges:'Lull  3/3',task:'Detected',cost:'+250 scrip',
    words:'Get to cover.',round:'Shock',prompt:'Hold Use · Talk · Kettle & Static'
  }))node(id).textContent=content
  node('caption').hidden=false
  node('caption').querySelector('strong').textContent='Oyelaran'
  await document.fonts.ready
  const failures=[]
  const rect=id=>{
    const range=document.createRange()
    range.selectNodeContents(node(id))
    return range.getBoundingClientRect()
  }
  const apart=(a,b,x,y)=>{
    const w=Math.min(x.right,y.right)-Math.max(x.left,y.left)
    const h=Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)
    if(w>.5&&h>.5)failures.push([a,b,w,h])
  }
  const prompt=node('prompt').getBoundingClientRect()
  const caption=node('caption').getBoundingClientRect()
  apart('prompt','caption',prompt,caption)
  apart('prompt','reticle',prompt,node('reticle').getBoundingClientRect())
  const lane=document.querySelector('.touch-look').getBoundingClientRect()
  for(const [name,box] of [['prompt',prompt],['caption',caption]]){
    if(!box.height||box.left<lane.left-.5||box.right>lane.right+.5||box.bottom>innerHeight-insets[2])
      failures.push([name,'outside input lane',box.x,box.y])
  }
  for(const round of ['AP','Shock']){
    node('round').textContent=round
    const labels=['gunName','clip','reserve','round','charges','hp','bw','plate','tide','task','cost']
    for(const [i,name] of labels.entries()){
      const box=rect(name)
      if(!box.width||box.left<insets[3]||box.right>innerWidth-insets[1])
        failures.push([name,'unsafe',box.left,box.right])
      for(const other of labels.slice(i+1))apart(name,other,box,rect(other))
      for(const other of document.querySelectorAll('#focus,.gh-touch button,.touch-move'))
        apart(name,other.dataset.action||'focus',box,other.getBoundingClientRect())
    }
  }
  return failures
}"""


def run(pw, args):
    android = args.engine == "chromium"
    config = {"executable_path": shutil.which("chromium")} if android else {}
    browser = getattr(pw, args.engine).launch(**config)
    out = Path(args.screens)
    out.mkdir(parents=True, exist_ok=True)
    errors = []
    count = 0
    try:
        variants = (("regular", 1, 1), ("large", 1.5, 3), ("compact", 1, 1),
                    ("regular", 1, 2), ("compact", .8, 0))
        for left, (size, scale, subs) in itertools.product((False, True), variants):
            page = browser.new_page(viewport={"width": 844, "height": 390}, device_scale_factor=1,
                                    user_agent=ANDROID if android else IOS, is_mobile=True,
                                    has_touch=True, service_workers="block")
            page.on("pageerror", lambda e: errors.append(str(e)))
            pref = {"leftHand": left, "size": size, "uiScale": scale, "subs": subs}
            page.add_init_script("localStorage.setItem('gh.mobile.controls.v1'," +
                                 json.dumps(json.dumps(pref)) + ")")
            page.goto(args.url)
            page.locator('[data-act="start"]').wait_for()
            for w, h, cuts in SIZES + [(516, 280, (0, 0, 0, 0))]:
                page.set_viewport_size({"width": w, "height": h})
                bad = page.evaluate(FIXTURE, [left, list(cuts)])
                key = f"{args.engine}-{w}x{h}-{size}-{'left' if left else 'right'}-{cuts[3]}-subs{subs}"
                if bad or w == 516 or w == 844:
                    page.screenshot(path=str(out / (key + ".png")))
                if bad:
                    errors.append((key, bad))
                assert page.locator('#caption').evaluate("e=>getComputedStyle(e).fontSize") == (
                    "16px", "19px", "22px", "26px")[subs]
                layers = page.evaluate(LAYERS)
                assert set(layers) == {"play"}
                for deck, controls in layers.items():
                    check(controls, w, h, cuts, left, size, deck)
                count += 1
            page.close()
        assert not errors, errors
        print(count, "layouts passed with AP, Shock, health, armor, Lull, heat, rewards and the adaptive play deck")
    finally:
        browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--engine', choices=['webkit', 'chromium'], default='webkit')
    parser.add_argument('--screens', default='test-results')
    parser.add_argument('--url', default='http://127.0.0.1:8787/')
    with sync_playwright() as play:
        run(play, parser.parse_args())
