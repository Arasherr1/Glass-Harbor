// Cloudflare Worker entry: chat and world routes plus the Durable Object export.
import { routeWorldRequest } from './world-router.mjs';
import { chat, MODEL, clean } from './chat-core.mjs';
export { CitizenDistrict } from './citizen-district.mjs';
export { MODEL, clean };

export default {
  async fetch(request,env){
    const world=await routeWorldRequest(request,env)
    if(world)return world
    if(new URL(request.url).pathname==='/api/chat')return chat(request,env)
    return env.ASSETS.fetch(request)
  }
}
