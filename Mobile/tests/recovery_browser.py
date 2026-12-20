"""Exercise mobile recovery UI using controlled browser failures, without a device farm."""
import argparse
import json
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright
from play_browser import IOS, ANDROID


def run(pw, args):
    android = args.engine == 'chromium'
    flags = ({"executable_path": shutil.which("chromium"),
              "args": ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]} if android else {})
    browser = getattr(pw, args.engine).launch(**flags)
    screenshots = Path(args.screens)
    screenshots.mkdir(parents=True, exist_ok=True)
    errors = []

    def start(init):
        context = browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=1,
                                      is_mobile=True, has_touch=True, user_agent=ANDROID if android else IOS)
        context.set_default_timeout(150000)
        tab = context.new_page()
        tab.on("pageerror", lambda e: errors.append(str(e)))
        tab.add_init_script(init)
        tab.goto(args.url)
        tab.locator('[data-act=start]').wait_for()
        return tab

    def shot(name):
        page.screenshot(path=str(screenshots / (args.engine + '-' + name + '.png')))
        print(name, flush=True)

    try:
        # Reject WebGL at initial load. Leave normal 2D UI canvas access alone.
        page = start("""{
            const context=HTMLCanvasElement.prototype.getContext
            HTMLCanvasElement.prototype.getContext=function(t,...rest){
                return t==='webgl2'?null:context.call(this,t,...rest)
            }
        }""")
        page.locator('[data-act=start]').tap()
        page.locator('[data-screen=failed]').wait_for()
        assert "could not start 3D graphics" in page.locator('main').inner_text()
        shot('missing-webgl')
        page.locator('[data-act=saves]').tap()
        page.locator('[data-act=import]').wait_for()
        page.locator('[data-act=back]').tap()
        page.locator('[data-act=reopen]').tap()
        page.locator('[data-screen=title]').wait_for()
        assert page.evaluate("JSON.parse(localStorage.getItem('gh.mobile.controls.v1')).graphics") == 'low'
        page.context.close()

        # Simulate a restricted browsing mode. Both storage APIs may reject.
        page = start("""{
            for(const key of ['indexedDB','localStorage']){
              Object.defineProperty(window,key,{configurable:true,get(){throw new DOMException('Blocked','SecurityError')}})
            }
        }""")
        page.locator('#toast:not([hidden])').wait_for()
        assert "Export" in page.locator('#toast').inner_text()
        # A rapid orientation change can finish before the shader warm-up.
        # At the first observable play state the HUD should already be usable.
        page.evaluate("""() => {
          const root=document.querySelector('main')
          const observer=new MutationObserver(()=>{
            if(root.dataset.screen==='loading')window.dispatchEvent(new Event('orientationchange'))
            if(root.dataset.screen==='play'){
              window.firstHud=['#clip','#hp','#objective'].map(s=>root.querySelector(s).textContent)
              observer.disconnect()
            }
          })
          observer.observe(root,{attributes:true,attributeFilter:['data-screen']})
        }""")
        page.locator('[data-act=start]').tap()
        page.locator('[data-screen=pause]').wait_for()
        page.locator('[data-act=back]').tap()
        page.locator('#clip:text-is("12")').wait_for()
        assert page.evaluate('window.firstHud') == ['12', '100', 'Meet Oyelaran']
        print("Rotation during load and first HUD passed.", flush=True)
        page.locator('.touch-fire').tap()
        page.locator('#clip:text-is("11")').wait_for()
        # Exercise an actual browser context loss if exposed by this driver.
        # Use a lifecycle event fixture only on drivers without the extension.
        source = page.evaluate("""()=>{
          const node=document.querySelector('#world')
          const ext=node.getContext('webgl2').getExtension('WEBGL_lose_context')
          if(ext){ext.loseContext();return 'WEBGL_lose_context'}
          node.dispatchEvent(new Event('webglcontextlost',{cancelable:true}))
          return 'synthetic event'
        }""")
        page.locator('[data-screen=failed]').wait_for()
        assert 'Graphics memory' in page.locator('main').inner_text()
        shot('lost-context')
        page.locator('[data-act=saves]').tap()
        with page.expect_download() as result:
            page.locator('[data-act=export-0]').tap()
        assert result.value.suggested_filename == 'glass-harbor-autosave.json'
        assert json.loads(result.value.path().read_text())['state']['shots'] == 1
        assert not errors, errors
        print('Missing GPU, blocked storage, context loss and emergency export passed.', source, flush=True)
        # Reopen in a clean origin store. Both current copies have valid
        # checkpoints but invalid live progress. The older complete run wins.
        run = json.loads(result.value.path().read_text())
        page.context.close()
        page = start("void 0")
        page.evaluate("""async original => {
          const db = await new Promise((ok,fail)=>{
            const r=indexedDB.open('glass-harbor-mobile-v1-slots')
            r.onsuccess=()=>ok(r.result)
            r.onerror=()=>fail(r.error)
          })
          const before={...original,savedAt:101}
          const damaged={...original,savedAt:102,state:{...original.state,ammo:-1}}
          localStorage.setItem('gh.mobile.run.v1',JSON.stringify(damaged))
          const tx=db.transaction('saves','readwrite')
          const put=(key,value)=>tx.objectStore('saves').put(new TextEncoder().encode(JSON.stringify(value)),key)
          put('auto',damaged)
          put('prior-auto',before)
          await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)})
          db.close()
        }""", run)
        page.reload()
        page.locator('[data-act=start]:has-text("Continue")').wait_for()
        page.locator('[data-act=saves]').tap()
        assert "Recovered" in page.locator('.saves').inner_text()
        assert page.evaluate("JSON.parse(localStorage.getItem('gh.mobile.run.v1')).state.shots") == 1
        assert page.evaluate("JSON.parse(localStorage.getItem('gh.mobile.run.v1.unreadable')).state.ammo") == -1
        page.locator('[data-act=back]').tap()
        page.locator('[data-act=start]').tap()
        page.locator('#clip:text-is("11")').wait_for()
        page.locator('.touch-menu').tap()
        page.locator('[data-act=saves]').tap()
        page.locator('[data-act=export-0]').wait_for()
        # The next status is committed synchronously when a mirror succeeds.
        # Wait for the asynchronous IDB transaction as well.
        saved = page.evaluate("""async () => {
          const db=await new Promise((ok,fail)=>{
            const r=indexedDB.open('glass-harbor-mobile-v1-slots')
            r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)
          })
          try{
            for(let i=0;i<120;i++){
              const tx=db.transaction('saves','readonly')
              const store=tx.objectStore('saves')
              const keys=store.getAllKeys(),current=store.get('auto'),prior=store.get('prior-auto')
              await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)})
              if(keys.result.some(key=>key.startsWith('unreadable-auto-'))){
                return [current,prior].map(r=>JSON.parse(new TextDecoder().decode(r.result)).state.ammo)
              }
              await new Promise(ok=>setTimeout(ok,40))
            }
          }finally{db.close()}
        }""")
        assert saved == [11,11], saved
        assert not errors, errors
        print('Damaged mirror and IndexedDB primary recovered. Prior save and damaged bytes retained.', flush=True)
        # Another tab can advance the IndexedDB copy even when its local
        # storage quota is exhausted. The paused tab must never rotate that
        # save away on resume. Exercise the actual transaction and export UI.
        other = page.context.new_page()
        other.on("pageerror", lambda e: errors.append(str(e)))
        other.goto(args.url)
        other.locator('[data-act=start]:has-text("Continue")').wait_for()
        other.evaluate("""async () => {
          const db=await new Promise((ok,fail)=>{
            const r=indexedDB.open('glass-harbor-mobile-v1-slots')
            r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)
          })
          const newer=JSON.parse(localStorage.getItem('gh.mobile.run.v1'))
          newer.state.time+=180;newer.state.shots=4;newer.state.ammo=8;newer.savedAt=Date.now()
          const tx=db.transaction('saves','readwrite')
          tx.objectStore('saves').put(new TextEncoder().encode(JSON.stringify(newer)),'auto')
          await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)})
          db.close()
        }""")
        other.close()
        page.bring_to_front()
        page.locator('[data-act=back]').tap()
        page.locator('[data-act=back]').tap()
        page.locator('.touch-fire').tap()
        page.locator('#clip:text-is("10")').wait_for()
        page.locator('.touch-menu').tap()
        page.locator('[data-act=saves]').tap()
        page.locator('.saves').get_by_text('Other tab saved', exact=False).first.wait_for()
        with page.expect_download() as result:
            page.locator('[data-act=export-0]').tap()
        assert json.loads(result.value.path().read_text())['state']['ammo'] == 10
        assert page.evaluate("JSON.parse(localStorage.getItem('gh.mobile.run.v1')).state.ammo") == 8
        page.reload()
        page.locator('[data-act=start]:has-text("Continue")').wait_for()
        page.locator('[data-act=saves]').tap()
        with page.expect_download() as result:
            page.locator('[data-act=export-0]').tap()
        assert json.loads(result.value.path().read_text())['state']['ammo'] == 8
        assert not errors, errors
        print('Concurrent tab progress protected, local run exported and newer save recovered.', flush=True)
        # An IDB request may never complete. Keep the valid synchronous
        # snapshot playable and the unknown durable slot untouched.
        page.add_init_script("""Object.defineProperty(window, 'indexedDB', {
            configurable: true, value: { open: () => ({}) }
        })""")
        page.reload()
        page.locator('[data-act=start]:has-text("Continue")').wait_for()
        page.locator('[data-act=start]').tap()
        page.locator('#clip:text-is("8")').wait_for()
        page.locator('.touch-fire').tap()
        page.locator('#clip:text-is("7")').wait_for()
        page.locator('.touch-menu').tap()
        page.locator('[data-act=saves]').tap()
        page.locator('.saves').get_by_text('Storage busy', exact=False).first.wait_for()
        with page.expect_download() as result:
            page.locator('[data-act=export-0]').tap()
        assert json.loads(result.value.path().read_text())['state']['ammo'] == 7
        assert page.evaluate("JSON.parse(localStorage.getItem('gh.mobile.run.v1')).state.ammo") == 8
        assert not errors, errors
        print("Stalled IndexedDB startup allowed play and export without overwriting a save.", flush=True)
    finally:
        browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--engine', choices=['webkit', 'chromium'], default='webkit')
    parser.add_argument('--screens', default='test-results')
    parser.add_argument('--url', default='http://127.0.0.1:8787/')
    with sync_playwright() as play:
        run(play, parser.parse_args())
