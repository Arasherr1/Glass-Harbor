"""Count WebGL2 work across the release gallery in a local WebKit profile.

Usage with --site PATH also supports a previous release with the same v1
save schema. This is a sample of commands submitted, not GPU or tab memory.
"""
import argparse
import json
from hashlib import sha256
from pathlib import Path
from statistics import mean

from playwright.sync_api import sync_playwright

from lifecycle_browser import visible_street
from render_browser import VIEWS, saves, saved_view
from site_server import SITE, server


# Count both the main and reflection passes. Use an animation callback
# registered before the game. Ignore empty refreshes and two startup draws.
PROBE = """{
  const gl=WebGL2RenderingContext.prototype
  const frames=[]
  let calls=0,triangles=0,updates=0,buffers=0
  for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
    const draw=gl[key]
    gl[key]=function(...args){
      calls++
      const count=args[key.includes('Elements')?1:2]
      if(args[0]===this.TRIANGLES)
        triangles+=Math.floor(count/3)*(key.endsWith('Instanced')?args[args.length-1]:1)
      return draw.apply(this,args)
    }
  }
  function bytes(src,start=0,count=0){
    if(typeof src==='number')return src
    if(!src)return 0
    const size=src.BYTES_PER_ELEMENT||1
    return count?count*size:src.byteLength-start*size
  }
  const alloc=gl.bufferData,update=gl.bufferSubData
  gl.bufferData=function(...a){
    buffers+=bytes(a[1],a[3],a[4])
    return alloc.apply(this,a)
  }
  gl.bufferSubData=function(...a){
    updates+=bytes(a[2],a[3],a[4])
    return update.apply(this,a)
  }
  window.harborSamples=new Promise(resolve=>{
    function sample(){
      if(calls)frames.push({calls,triangles,updates,buffers})
      calls=triangles=updates=0
      if(frames.length===16)resolve(frames.slice(2))
      else requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
}"""


def measure(browser, folder, out):
    html = sha256((folder / "index.html").read_bytes()).hexdigest()
    out.mkdir(exist_ok=True, parents=True)
    print("HTML SHA-256", html, flush=True)
    with server(folder) as url:
        for (name, tier, *_), slot in zip(VIEWS, saves(), strict=True):
            key = name + '-' + tier
            page, errors = saved_view(browser, False, tier, slot)
            page.add_init_script(PROBE)
            try:
                assert page.goto(url).status == 200
                page.locator('[data-act="start"]:visible').first.tap()
                page.locator('main[data-screen="play"]').wait_for()
                samples = page.evaluate("""Promise.race([window.harborSamples,
                    new Promise((_,fail)=>setTimeout(()=>fail(Error('No draw samples')),180000))])""")
                assert len(samples) == 14 and all(row['triangles'] > 0 for row in samples)
                peak = max(row['calls'] for row in samples)
                assert 0 < peak <= (200 if tier == 'low' else 300), (key, peak)
                visible_street(page.screenshot(path=str(out / (key + '.png')), scale='css'))
                assert not errors, errors
                report = {"sha256": html, "view": key, "frames": samples}
                (out / (key + '.json')).write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
                print(key, "peak calls", peak, "peak triangles", max(row['triangles'] for row in samples),
                      "mean triangles", int(mean(row['triangles'] for row in samples)),
                      "mean bufferSubData bytes", int(mean(row['updates'] for row in samples)), flush=True)
            finally:
                page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--screens", type=Path, default=Path("test-results/webgl"))
    args = parser.parse_args()
    with sync_playwright() as pw:
        webkit = pw.webkit.launch()
        try:
            measure(webkit, args.site, args.screens)
        finally:
            webkit.close()
