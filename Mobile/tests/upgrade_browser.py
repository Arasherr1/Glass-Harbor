"""Install a previous release, save a shot and upgrade the same local origin.

Pass the previous Mobile/site directory from a trusted checkout. This test
copies only public files, never contacts production and uses a clean profile.
"""
import argparse
import json
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

from play_browser import ANDROID, IOS
from site_server import SITE, server


def publish(source, dest):
    for name in ('index.html', 'harbor.svg', 'gh-192.png', 'gh-512.png',
                 'manifest.webmanifest', '404.html', '_headers', 'sw.js'):
        shutil.copyfile(source / name, dest / name)
    return re.search(r'glass-harbor-[0-9a-f]{16}', (dest / 'sw.js').read_text(encoding="utf-8"))[0]


def wait_install(page, name):
    result = page.evaluate("""async name=>{
      const limit=performance.now()+180000
      while(performance.now()<limit){
        const keys=await caches.keys()
        if(navigator.serviceWorker.controller && keys.length===1 && keys[0]===name){
          const cache=await caches.open(name)
          if((await cache.keys()).length===5 && (await cache.match(location.href))?.ok)return true
        }
        await new Promise(resolve=>setTimeout(resolve,150))
      }
      return await caches.keys()
    }""", name)
    assert result is True, (name, result)


def exercise(pw, engine, previous, site):
    android = engine == 'chromium'
    options = ({"executable_path": shutil.which("chromium"),
                "args": ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]} if android else {})
    browser = getattr(pw, engine).launch(**options)
    errors = []
    try:
        page = browser.new_page(viewport={"width": 844, "height": 390}, device_scale_factor=1,
                                is_mobile=True, has_touch=True, user_agent=ANDROID if android else IOS)
        page.set_default_timeout(180000)
        page.on("pageerror", lambda error: errors.append(str(error)))

        def act(action):
            page.locator('[data-act="' + action + '"]:visible').first.tap()

        with TemporaryDirectory() as folder:
            path = Path(folder)
            old = publish(previous, path)
            with server(path) as url:
                page.goto(url)
                page.locator('[data-act=start]').wait_for()
                wait_install(page, old)
                act('start')
                page.locator('#clip:text-is("12")').wait_for()
                page.locator('.touch-fire').tap()
                page.locator('#clip:text-is("11")').wait_for()
                page.locator('.touch-menu').tap()
                act('saves')
                act('save-1')
                act('quick')
                with page.expect_download() as result:
                    act('export-1')
                original = json.loads(result.value.path().read_text())
                assert original['state']['ammo'] == 11 and original['state']['shots'] == 1
                print(engine, old, "manual, quick and auto populated", flush=True)
                new = publish(site, path)
                assert new != old, "Choose a previous version to exercise an upgrade"
                response = page.reload()
                assert response.ok and response.from_service_worker
                page.locator('[data-act=start]:has-text("Continue")').wait_for()
                wait_install(page, new)
                act('saves')
                for n in [0, 1, 4]:
                    with page.expect_download() as result:
                        act("export-" + str(n))
                    assert json.loads(result.value.path().read_text()) == original, n
                print(engine, new, "replaced prior worker, three exports preserved", flush=True)
            # Stop the origin so a fresh network response cannot mask a failed upgrade.
            response = page.reload()
            assert response.ok and response.from_service_worker
            page.locator('[data-act=start]:has-text("Continue")').tap()
            page.locator('#clip:text-is("11")').wait_for()
            page.locator('.touch-fire').tap()
            page.locator('#clip:text-is("10")').wait_for()
            page.locator('.touch-menu').tap()
            act('saves')
            with page.expect_download() as result:
                act('export-0')
            after = json.loads(result.value.path().read_text())
            assert after['state']['shots'] == 2
            with page.expect_download() as result:
                act('export-1')
            assert json.loads(result.value.path().read_text()) == original
            assert not errors, errors
            print(engine, "upgraded offline resume, fire and separate manual save passed", flush=True)
    finally:
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous-site", type=Path, required=True)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--engines", choices=["webkit", "chromium"], nargs="+", default=["chromium", "webkit"])
    args = parser.parse_args()
    with sync_playwright() as play:
        for engine in args.engines:
            exercise(play, engine, args.previous_site, args.site)
