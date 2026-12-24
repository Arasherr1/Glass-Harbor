// All five assets install together. An interrupted upgrade, login portal or
// mixed release must never evict the player's previous working copy.
const version='glass-harbor-38767bcd0ed84e7c'
const integrity=["sha256-Rp/q5JuEbimnD0cnlWUiqEmIfNDaLI3TdDbHBKft5gE=","sha256-PiU+LdG9eE9y+Zon5VtapqtqD9hyKw2sAcKGVodvmoQ=","sha256-K2+q1pWvh2ePdoy9ipr7Wjv+R+7rVbED9mmfmL8PvnM=","sha256-5ZOECd6qvcAjAsQ68X9GSay3jGgZ90v8bFtL/rhJ9cE=","sha256-E3lcdOrxEc25NjklBJrjHn/gjz0o0SlHkpkExsMMs94="]
const base=self.registration.scope
const files=['./','./manifest.webmanifest','./gh-192.png','./gh-512.png','./harbor.svg']
  .map(f=>new URL(f,base).href)
const index=new URL('index.html',base).href
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version)
  await cache.addAll(files.map((url,i)=>new Request(url,{
    cache:'no-cache',redirect:'error',integrity:integrity[i]
  })))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim()
  for(const name of await caches.keys()){
    if(/^glass-harbor-[0-9a-f]{16}$/.test(name)&&name!==version)await caches.delete(name)
  }
})()))

async function serve(request,key){
  // Cached icons and manifest are tied to this worker. Prefer a current
  // navigation online. Only install writes the offline copy, so an aborted
  // cache transaction cannot turn a successful online load into an error.
  const cached=()=>caches.match(key,{cacheName:version}).catch(()=>null)
  if(key!==base||self.navigator.onLine===false){
    const hit=await cached()
    if(hit)return hit
  }
  if(key!==base)return fetch(request)
  // Mobile radios can report online during a handover without delivering
  // any bytes. Race only a complete installed copy against a slow network.
  // Never cut off a first load or a visit after browser cache eviction.
  const stop=new AbortController()
  let timer,finished=false
  const slowLink=new Promise(resolve=>{
    timer=setTimeout(async()=>{
      const hit=await cached()
      if(!finished&&hit){resolve(hit);stop.abort()}
    },8000)
  })
  async function online(){
    const page=await fetch(base,{cache:'no-cache',redirect:'error',signal:stop.signal})
    if(!page.ok||!page.headers.get('content-type')?.includes('text/html'))throw Error('Game unavailable')
    if(!(await page.clone().text()).includes('id="glass-harbor-game"'))throw Error('Unexpected page')
    return page
  }
  try{
    return await Promise.race([online(),slowLink])
  }catch(error){
    const copy=await cached()
    if(copy)return copy
    throw error
  }finally{
    finished=true
    clearTimeout(timer)
  }
}
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET')return
  const key=request.url===index?base:request.url
  if(files.includes(key))event.respondWith(serve(request,key))
})
