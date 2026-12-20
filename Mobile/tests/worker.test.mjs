import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'

// Run the shipped fetch handler in an isolated harness with a controlled
// radio and clock. Real browser installation is covered by offline_browser.
const source=await readFile(new URL('../scripts/worker.js',import.meta.url),'utf8')
const scope='https://example.test/'
function navigation(available){
  const handlers={}
  const self={registration:{scope},navigator:{onLine:true},addEventListener:(name,fn)=>{handlers[name]=fn}}
  const cache=new Response('cached')
  let reply,timer,signal,cancelled=false,response
  const fetch=(url,init)=>new Promise((resolve,reject)=>{
    signal=init.signal
    signal.addEventListener('abort',()=>reject(signal.reason))
    reply=()=>resolve(new Response('<main id="glass-harbor-game"></main>',{headers:{'content-type':'text/html'}}))
  })
  runInNewContext(source,{
    self,URL,AbortController,fetch,__INTEGRITY__:[],
    caches:{match:async()=>available?cache:null},
    setTimeout:(fn,ms)=>{assert.equal(ms,8000);timer=fn;return 1},
    clearTimeout:id=>{assert.equal(id,1);cancelled=true}
  })
  handlers.fetch({request:{method:'GET',url:scope},respondWith:p=>response=p})
  return {response,cache,signal,deadline:timer,complete:reply,cleared:()=>cancelled}
}

test('Stalled navigation uses the installed game and cancels the transfer',async()=>{
  const radio=navigation(true)
  await radio.deadline()
  assert.equal(await radio.response,radio.cache)
  assert.ok(radio.signal.aborted&&radio.cleared())
})
test('An evicted cache leaves a slow first download running',async()=>{
  const radio=navigation(false)
  await radio.deadline()
  assert.ok(!radio.signal.aborted)
  radio.complete()
  assert.match(await (await radio.response).text(),/glass-harbor-game/)
  assert.ok(radio.cleared())
})
test('Fresh online game wins a warm launch and closes its fallback timer',async()=>{
  const radio=navigation(true)
  radio.complete()
  assert.notEqual(await radio.response,radio.cache)
  await radio.deadline()
  assert.ok(!radio.signal.aborted&&radio.cleared())
})
