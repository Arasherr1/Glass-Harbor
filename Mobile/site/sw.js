// Cache the game on its own origin. Never cache requests for unknown files,
// private paths, cross-origin URLs, or a redirect to an authentication page.
const version='glass-harbor-ccc46c0edc98136c'
const base=self.registration.scope
const files=['./','./manifest.webmanifest','./gh-192.png','./gh-512.png','./harbor.svg']
  .map(f=>new URL(f,base).href)
async function shell(cache){
  const page=await fetch(base,{cache:'no-cache'})
  if(!page.ok||page.redirected||!page.headers.get('content-type')?.includes('text/html'))throw Error('Game unavailable')
  if(!(await page.clone().text()).includes('id="glass-harbor-game"'))throw Error('Unexpected page')
  await cache.put(base,page.clone())
  return page
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version)
  await shell(cache)
  await cache.addAll(files.slice(1))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()){
    if(/^glass-harbor-[0-9a-f]{16}$/.test(name)&&name!==version)await caches.delete(name)
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET')return
  const key=request.url===new URL('index.html',base).href?base:request.url
  if(!files.includes(key))return
  event.respondWith((async()=>{
    const cache=await caches.open(version)
    if(key===base){
      if(self.navigator.onLine===false){
        const cached=await cache.match(base)
        if(cached)return cached
      }
      try{return await shell(cache)}
      catch{
        const copy=await cache.match(base)
        return copy||fetch(request)
      }
    }
    return (await cache.match(key))||fetch(request)
  })())
})
