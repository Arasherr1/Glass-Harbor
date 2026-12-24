import {
  WORLD_ID, MAX_WORLD_SESSION_BODY, isPlayableDistrict,
  parseWorldSessionRequest, sameOrigin
} from './world-protocol.mjs';

const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
  }
});

async function readBoundedText(request, limit) {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(joined); }
  catch { return null; }
}

export async function routeWorldRequest(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/world/')) return null;
  if (!sameOrigin(request)) return json({ error: 'origin' }, 403);
  if (!env.CITIZEN_DISTRICTS) return json({ error: 'world_service_unavailable' }, 503);

  if (url.pathname === '/api/world/session') {
    if (request.method !== 'POST') return json({ error: 'method' }, 405);
    if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
      return json({ error: 'content_type' }, 415);
    }
    if (!env.WORLD_SESSION_LIMIT) return json({ error: 'rate_limit_unavailable' }, 503);
    const contentLength = Number(request.headers.get('Content-Length'));
    if (Number.isFinite(contentLength) && contentLength > MAX_WORLD_SESSION_BODY) {
      return json({ error: 'size' }, 413);
    }
    const raw = await readBoundedText(request, MAX_WORLD_SESSION_BODY);
    if (raw === null) return json({ error: 'size_or_encoding' }, 413);
    const parsed = parseWorldSessionRequest(raw);
    if (!parsed) return json({ error: 'request' }, 400);
    const key = request.headers.get('CF-Connecting-IP') ?? 'anonymous';
    const result = await env.WORLD_SESSION_LIMIT.limit({ key });
    if (!result.success) return json({ error: 'rate_limited' }, 429);
    const id = env.CITIZEN_DISTRICTS.idFromName(WORLD_ID + ':' + parsed.districtId);
    const headers = new Headers({
      'Content-Type': 'application/json',
      'Origin': request.headers.get('Origin')
    });
    // Pass only the browser's opaque, HttpOnly world/player cookies to the DO.
    const cookie = request.headers.get('Cookie');
    if (cookie) headers.set('Cookie', cookie);
    const forwarded = new Request(request.url, { method: 'POST', headers, body: raw });
    return env.CITIZEN_DISTRICTS.get(id).fetch(forwarded);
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
