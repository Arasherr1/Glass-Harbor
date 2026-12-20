"""Serve the built mobile game, stop its origin and relaunch from the real cache."""
import argparse
import re
import shutil
import threading

from playwright.sync_api import sync_playwright
from play_browser import ANDROID, IOS
from site_server import SITE, server


def try_update(page):
    return page.evaluate("""async () => {
      const reg=await navigator.serviceWorker.getRegistration()
      const outcome=new Promise(resolve=>{
        reg.addEventListener('updatefound',()=>{
          const w=reg.installing
          const report=()=>{
            if(w.state==='redundant'||w.state==='activated'){
              resolve(w.state)
            }
          }
          w.addEventListener('statechange',report)
          report()
        },{once:true})
      })
      // Chromium can throttle a second request by a minute, before the
      // installer even starts. Subscribe first and time the two phases separately.
      const deadline=async (promise,ms,label)=>{
        let limit
        try{
          return await Promise.race([promise,new Promise((_,fail)=>{
            limit=setTimeout(()=>fail(Error(label+' timed out')),ms)
          })])
        }finally{clearTimeout(limit)}
      }
      await deadline(reg.update(),180000,'Update request')
      return deadline(outcome,60000,'Worker installation')
    }""")


def exercise(pw, engine):
    options = ({"executable_path": shutil.which("chromium"), "args": ["--use-angle=swiftshader",
               "--enable-unsafe-swiftshader"]} if engine == "chromium" else {})
    browser = getattr(pw, engine).launch(**options)
    try:
        page = browser.new_page(viewport={"width": 844, "height": 390}, device_scale_factor=1,
                                is_mobile=True, has_touch=True, user_agent=ANDROID if engine == "chromium" else IOS)
        page.set_default_timeout(120000)
        fixture = {}
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        with server(override=fixture) as url:
            page.goto(url)
            page.locator('[data-act="start"]').wait_for()
            assert page.evaluate("""async () => {
              const sw=navigator.serviceWorker
              if(sw.controller)return true
              return new Promise(resolve=>{
                const timer=setTimeout(()=>resolve(false),60000)
                sw.addEventListener('controllerchange',()=>{
                  clearTimeout(timer);resolve(!!sw.controller)
                },{once:true})
              })
            }"""), "Offline worker did not take control"
            assert page.evaluate("caches.match(location.href).then(r=>r?.ok)")
            old = page.evaluate("caches.keys()")
            assert len(old) == 1
            assert page.evaluate("caches.open('" + old[0] + "').then(c=>c.keys()).then(k=>k.length)") == 5
            print(engine, "cached", old, flush=True)
            # Captive portal and temporary outage must never replace the app.
            for status in (200, 503):
                fixture["/"] = status, "text/html", b"<title>Unavailable</title>"
                fallback = page.reload()
                assert fallback.ok and fallback.from_service_worker
                page.locator('[data-act="start"]').wait_for()
            fixture.clear()
            # A hung online connection must yield to the installed copy
            # before the fixture is permitted to complete its response.
            waiting, release = threading.Event(), threading.Event()

            def hang():
                waiting.set()
                release.wait(45)
                waiting.clear()
                return 503, "text/html", b"Late response"

            fixture['/'] = hang
            try:
                fallback = page.reload(wait_until='commit', timeout=35000)
                assert fallback.ok and fallback.from_service_worker and waiting.is_set()
            finally:
                release.set()
                fixture.clear()
            page.locator('[data-act="start"]').wait_for()
            print(engine, "opened cached game with a stalled online connection", flush=True)
            # Test atomic installation with the real engine's Fetch integrity
            # checks. Release N+1 is served with a truncated icon, then repaired.
            source = (SITE / "sw.js").read_bytes()
            updated = re.sub(rb"glass-harbor-[0-9a-f]{16}", b"glass-harbor-abcdef0123456789", source)
            assert source != updated
            fixture["/sw.js"] = 200, "text/javascript", updated
            fixture["/gh-192.png"] = 200, "image/png", b"truncated"
            result = try_update(page)
            assert result == "redundant", result
            assert page.evaluate("v=>caches.has(v)", old[0])
            # Make another navigation with the previous installation while
            # the game endpoint is unavailable. Let failed install jobs settle.
            fixture.clear()
            fixture["/"] = 503, "text/html", b"Unavailable"
            previous = page.reload()
            assert previous.ok and previous.from_service_worker
            page.locator('[data-act="start"]').wait_for()
            fixture.clear()
            fixture["/sw.js"] = 200, "text/javascript", updated
            result = try_update(page)
            assert result == "activated", result
            # Activation resolves after the old release has been removed.
            assert page.evaluate("caches.keys()") == ["glass-harbor-abcdef0123456789"]
            print(engine, "failed and repaired updates verified", flush=True)
        print("HTTP server shut down", flush=True)
        response = page.reload()
        assert response.ok and response.from_service_worker
        page.locator('[data-act="start"]').tap()
        page.locator('[data-screen="play"]').wait_for()
        page.locator('.touch-fire').tap()
        page.locator('#clip:text-is("11")').wait_for()
        assert not errors, errors
        print(engine, "reopened and fired without an origin server", flush=True)
    finally:
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", choices=["webkit", "chromium"], default="webkit")
    with sync_playwright() as play:
        exercise(play, parser.parse_args().engine)
