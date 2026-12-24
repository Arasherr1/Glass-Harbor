import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_IDENTITY_COOKIE, PLAYER_IDENTITY_TTL_MS,
  WORLD_PROTOCOL_VERSION, WORLD_SESSION_COOKIE, WORLD_WEBSOCKET_PROTOCOL,
  isPlayableDistrict, makePlayerIdentityCookie, makeWorldSessionCookie,
  parsePlayerIdentityCookie, parseWorldClientMessage,
  parseWorldSessionCookie, parseWorldSessionRequest, sameOrigin,
  hasFreshPlayerPresence
} from '../../worker/world-protocol.mjs';

const sessionId = 'a3b27b8d-7d3f-4e0d-9f92-8f3b2464a9c0';
const ticket = 'a'.repeat(64);

test('only the authored, playable Lantern Row district can request a world session', () => {
  assert.equal(isPlayableDistrict('lantern-row'), true);
  assert.equal(isPlayableDistrict('ward-nine'), false);
  assert.equal(parseWorldSessionRequest('{"districtId":"lantern-row"}')?.districtId, 'lantern-row');
  assert.equal(parseWorldSessionRequest('{"districtId":"ward-nine"}'), null);
  assert.equal(parseWorldSessionRequest('{"districtId":"lantern-row","worldId":"other"}'), null);
  assert.equal(parseWorldSessionRequest('null'), null);
  assert.equal(parseWorldSessionRequest('{"districtId":"lantern-row"'.padEnd(1025, ' ')), null);
});

test('session cookie credentials are strictly parsed and emitted HttpOnly and Secure', () => {
  const header = makeWorldSessionCookie(sessionId, ticket, 43_200);
  assert.match(header, new RegExp('^' + WORLD_SESSION_COOKIE + '='));
  assert.match(header, /HttpOnly/);
  assert.match(header, /Secure/);
  assert.match(header, /SameSite=Strict/);
  assert.deepEqual(parseWorldSessionCookie('theme=dark; ' + header.split(';')[0]), { sessionId, ticket });
  assert.equal(parseWorldSessionCookie(WORLD_SESSION_COOKIE + '=bad'), null);
  assert.equal(parseWorldSessionCookie(WORLD_SESSION_COOKIE + '=' + sessionId + '.short'), null);
  assert.equal(parseWorldSessionCookie('other=' + sessionId + '.' + ticket), null);
});

test('stable player identity cookie is opaque, HttpOnly and strictly validated', () => {
  const playerId = 'd28f9d48-b2eb-4f1b-9a5b-1476c30f3a92';
  const header = makePlayerIdentityCookie(playerId, ticket, PLAYER_IDENTITY_TTL_MS / 1000);
  assert.match(header, new RegExp('^' + PLAYER_IDENTITY_COOKIE + '='));
  assert.match(header, /Path=\/api\/world/);
  assert.match(header, /HttpOnly/);
  assert.match(header, /Secure/);
  assert.match(header, /SameSite=Strict/);
  assert.deepEqual(parsePlayerIdentityCookie('theme=dark; ' + header.split(';')[0]), {playerId,ticket});
  assert.equal(parsePlayerIdentityCookie(PLAYER_IDENTITY_COOKIE + '=bad'), null);
  assert.equal(parsePlayerIdentityCookie('other=' + playerId + '.' + ticket), null);
});

test('versioned heartbeat and status requests are accepted with strict schemas', () => {
  assert.deepEqual(parseWorldClientMessage(JSON.stringify({
    type: 'HEARTBEAT', protocolVersion: WORLD_PROTOCOL_VERSION, seq: 1
  })), { type: 'HEARTBEAT', protocolVersion: WORLD_PROTOCOL_VERSION, seq: 1 });
  assert.equal(parseWorldClientMessage(JSON.stringify({
    type: 'WORLD_STATUS_REQUEST', protocolVersion: 1, seq: 2
  }))?.type, 'WORLD_STATUS_REQUEST');
  assert.deepEqual(parseWorldClientMessage(JSON.stringify({
    type: 'HEARTBEAT', protocolVersion: 1, seq: 3, x: 4.25, z: 31.5, high: true
  })), { type: 'HEARTBEAT', protocolVersion: 1, seq: 3, x: 4.25, z: 31.5, high: true });
  assert.equal(parseWorldClientMessage(JSON.stringify({
    type: 'HEARTBEAT', protocolVersion: 1, seq: 4, x: 900, z: 31.5, high: true
  })), null);
  assert.equal(parseWorldClientMessage(JSON.stringify({
    type: 'HEARTBEAT', protocolVersion: 1, seq: 5, x: 4.25, z: 31.5, high: 'yes'
  })), null);

  assert.equal(parseWorldClientMessage(JSON.stringify({
    type: 'HEARTBEAT', protocolVersion: 2, seq: 1
  })), null);
  assert.equal(parseWorldClientMessage(JSON.stringify({
    type: 'HEARTBEAT', protocolVersion: 1, seq: 0
  })), null);
  assert.equal(parseWorldClientMessage(JSON.stringify({
    type: 'HEARTBEAT', protocolVersion: 1, seq: 1, citizenId: 'citizen_1', goal: 'walk'
  })), null);
});

test('resident interaction accepts only one of the 40 authored citizen IDs and bounded topics', () => {
  const message = {
    type: 'RESIDENT_INTERACTION', protocolVersion: WORLD_PROTOCOL_VERSION, seq: 9,
    interactionId: 'd28f9d48-b2eb-4f1b-9a5b-1476c30f3a92',
    citizenId: 'citizen_001', topic: 'greet'
  };
  assert.deepEqual(parseWorldClientMessage(JSON.stringify(message)), message);
  assert.equal(parseWorldClientMessage(JSON.stringify({...message,citizenId:'citizen_040'}))?.citizenId,'citizen_040');
  for (const citizenId of ['citizen_000','citizen_041','citizen_999','resident_001']) {
    assert.equal(parseWorldClientMessage(JSON.stringify({...message,citizenId})), null);
  }
  assert.equal(parseWorldClientMessage(JSON.stringify({...message,topic:'delete'})), null);
  assert.equal(parseWorldClientMessage(JSON.stringify({...message,interactionId:'not-a-uuid'})), null);
  assert.equal(parseWorldClientMessage(JSON.stringify({...message,unexpected:true})), null);
});

test('client cannot send authoritative NPC writes or oversized frames', () => {
  for (const type of ['NPC_UPDATE', 'NPC_EVENT', 'NPC_MEMORY_EVENT', 'NPC_INTERACTION', 'NPC_GOAL_SET']) {
    assert.equal(parseWorldClientMessage(JSON.stringify({
      type, protocolVersion: 1, seq: 1, citizenId: 'citizen_001', payload: {}
    })), null);
  }
  assert.equal(parseWorldClientMessage(' '.repeat(1025)), null);
  assert.equal(parseWorldClientMessage('{not-json'), null);
  assert.equal(WORLD_WEBSOCKET_PROTOCOL, 'glass-harbor.world.v1');
});

test('origin is required and must match the request origin', () => {
  const good = new Request('https://harbor.example/api/world/session', {
    headers: { Origin: 'https://harbor.example' }
  });
  const bad = new Request('https://harbor.example/api/world/session', {
    headers: { Origin: 'https://attacker.example' }
  });
  const missing = new Request('https://harbor.example/api/world/session');
  assert.equal(sameOrigin(good), true);
  assert.equal(sameOrigin(bad), false);
  assert.equal(sameOrigin(missing), false);
});

test('all inbound frames consume the same bounded per-session budget', async () => {
  const { consumeWorldMessageBudget, MAX_WORLD_MESSAGES_PER_WINDOW, WORLD_MESSAGE_WINDOW_MS } =
    await import('../../worker/world-protocol.mjs');
  const attachment = { windowStartedAt: 10_000, windowCount: 0 };
  for (let i = 0; i < MAX_WORLD_MESSAGES_PER_WINDOW; i++) {
    assert.equal(consumeWorldMessageBudget(attachment, 10_001 + i), true);
  }
  assert.equal(consumeWorldMessageBudget(attachment, 10_050), false);
  assert.equal(consumeWorldMessageBudget(attachment, 10_000 + WORLD_MESSAGE_WINDOW_MS), true);
  assert.equal(attachment.windowCount, 1);
});


test('resident interactions require a recent, in-bounds server-accepted heartbeat', () => {
  const presence = {lastPlayerAt:10_000,lastPlayerX:4.5,lastPlayerZ:31};
  assert.equal(hasFreshPlayerPresence(presence,12_500),true);
  assert.equal(hasFreshPlayerPresence(presence,12_501),false);
  assert.equal(hasFreshPlayerPresence(presence,9_999),false);
  assert.equal(hasFreshPlayerPresence({...presence,lastPlayerAt:0},10_100),false);
  assert.equal(hasFreshPlayerPresence({...presence,lastPlayerX:46},10_100),false);
  assert.equal(hasFreshPlayerPresence({...presence,lastPlayerZ:161},10_100),false);
  assert.equal(hasFreshPlayerPresence({...presence,lastPlayerX:NaN},10_100),false);
});
