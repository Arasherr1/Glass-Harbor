import test from 'node:test';
import assert from 'node:assert/strict';
import { routeWorldRequest } from '../../worker/world-router.mjs';

function request(path, options = {}) {
  const url = 'https://harbor.example' + path;
  const headers = new Headers(options.headers ?? {});
  if (!headers.has('Origin')) headers.set('Origin', 'https://harbor.example');
  return new Request(url, { ...options, headers });
}

function env({ limit = { success: true } } = {}) {
  const calls = [];
  return {
    calls,
    WORLD_SESSION_LIMIT: { limit: async args => { calls.push({ type: 'limit', args }); return limit; } },
    CITIZEN_DISTRICTS: {
      idFromName: name => name,
      get: id => ({
        fetch: async forwarded => {
          calls.push({ type: 'fetch', id, method: forwarded.method, cookie: forwarded.headers.get('Cookie'), body: await forwarded.text() });
          return new Response('forwarded', { status: 201 });
        }
      })
    }
  };
}

test('world API ignores paths outside its route prefix', async () => {
  assert.equal(await routeWorldRequest(request('/api/chat', { method: 'POST' }), env()), null);
});

test('world API rejects missing or cross-origin Origin headers', async () => {
  const missing = await routeWorldRequest(new Request('https://harbor.example/api/world/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"districtId":"lantern-row"}'
  }), env());
  const cross = await routeWorldRequest(request('/api/world/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: '{"districtId":"lantern-row"}'
  }), env());
  assert.equal(missing.status, 403);
  assert.equal(cross.status, 403);
});

test('session endpoint requires JSON and a configured rate limiter', async () => {
  const contentType = await routeWorldRequest(request('/api/world/session', {
    method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'district'
  }), env());
  const noLimiter = await routeWorldRequest(request('/api/world/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"districtId":"lantern-row"}'
  }), { CITIZEN_DISTRICTS: env().CITIZEN_DISTRICTS });
  assert.equal(contentType.status, 415);
  assert.equal(noLimiter.status, 503);
});

test('session endpoint rejects unplayable districts and bounded oversize bodies', async () => {
  const unsupported = await routeWorldRequest(request('/api/world/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"districtId":"ward-nine"}'
  }), env());
  const oversized = await routeWorldRequest(request('/api/world/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ' '.repeat(2048)
  }), env());
  assert.equal(unsupported.status, 400);
  assert.equal(oversized.status, 413);
});

test('session endpoint forwards only validated playable-district requests after rate limiting', async () => {
  const runtime = env();
  const response = await routeWorldRequest(request('/api/world/session', {
    method: 'POST', headers: {
      'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.12',
      'Cookie': 'gh_player_identity=10000000-0000-4000-8000-000000000001.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    }, body: '{"districtId":"lantern-row"}'
  }), runtime);
  assert.equal(response.status, 201);
  assert.deepEqual(runtime.calls[0], {
    type: 'limit', args: { key: '203.0.113.12' }
  });
  assert.deepEqual(runtime.calls[1], {
    type: 'fetch', id: 'glass-harbor:lantern-row', method: 'POST',
    cookie: 'gh_player_identity=10000000-0000-4000-8000-000000000001.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', body: '{"districtId":"lantern-row"}'
  });
});

test('session endpoint fails closed when the rate limiter refuses issuance', async () => {
  const response = await routeWorldRequest(request('/api/world/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: '{"districtId":"lantern-row"}'
  }), env({ limit: { success: false } }));
  assert.equal(response.status, 429);
});
