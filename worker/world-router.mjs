import {
  WORLD_ID, isPlayableDistrict, parseWorldSessionRequest, sameOrigin
} from './world-protocol.mjs';

const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
  }
});

export async function routeWorldRequest(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/world/')) return null;
  if (!sameOrigin(request)) return json({ error: 'origin' }, 403);
  if (!env.CITIZEN_DISTRICTS) return json({ error: 'world_service_unavailable' }, 503);

  if (url.pathname === '/api/world/session') {
    if (request.method !== 'POST') return json({ error: 'method' }, 405);
    const buffered = request.clone();
    let raw;
    try { raw = await request.text(); } catch { return json({ error: 'request' }, 400); }
    const parsed = parseWorldSessionRequest(raw);
    if (!parsed) return json({ error: 'request' }, 400);
    if (env.WORLD_SESSION_LIMIT) {
      const key = request.headers.get('CF-Connecting-IP') ?? 'anonymous';
      const result = await env.WORLD_SESSION_LIMIT.limit({ key });
      if (!result.success) return json({ error: 'rate_limited' }, 429);
    }
    const id = env.CITIZEN_DISTRICTS.idFromName(WORLD_ID + ':' + parsed.districtId);
    return env.CITIZEN_DISTRICTS.get(id).fetch(buffered);
  }

  if (url.pathname === '/api/world/connect') {
    if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return json({ error: 'upgrade_required' }, 426);
    }
    const districtId = url.searchParams.get('districtId');
    if (!isPlayableDistrict(districtId)) return json({ error: 'district' }, 400);
    const id = env.CITIZEN_DISTRICTS.idFromName(WORLD_ID + ':' + districtId);
    return env.CITIZEN_DISTRICTS.get(id).fetch(request);
  }

  if (url.pathname === '/api/world/logout') {
    if (request.method !== 'POST') return json({ error: 'method' }, 405);
    const districtId = url.searchParams.get('districtId');
    if (!isPlayableDistrict(districtId)) return json({ error: 'district' }, 400);
    const id = env.CITIZEN_DISTRICTS.idFromName(WORLD_ID + ':' + districtId);
    return env.CITIZEN_DISTRICTS.get(id).fetch(request);
  }
  return json({ error: 'not_found' }, 404);
}
