import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_PROTOCOL_VERSION, WORLD_SESSION_COOKIE, WORLD_WEBSOCKET_PROTOCOL,
  isPlayableDistrict, makeWorldSessionCookie, parseWorldClientMessage,
  parseWorldSessionCookie, parseWorldSessionRequest, sameOrigin,
  PLAYER_IDENTITY_COOKIE, makePlayerIdentityCookie, parsePlayerIdentityCookie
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


test('player identity cookie is opaque, bounded and independent from the short world session', () => {
  const playerId = '10000000-0000-4000-8000-000000000001';
  const identityTicket = 'b'.repeat(64);
  const cookie = makePlayerIdentityCookie(playerId,identityTicket,90*24*60*60);
  assert.match(cookie,new RegExp('^'+PLAYER_IDENTITY_COOKIE+'='));
  assert.match(cookie,/HttpOnly/);
  assert.match(cookie,/Secure/);
  assert.match(cookie,/SameSite=Strict/);
  assert.deepEqual(parsePlayerIdentityCookie('theme=dark; '+cookie.split(';')[0]),{
    playerId,ticket:identityTicket
  });
  assert.equal(parsePlayerIdentityCookie(PLAYER_IDENTITY_COOKIE+'=invalid'),null);
  assert.equal(parsePlayerIdentityCookie('gh_world_session='+playerId+'.'+identityTicket),null);
});

test('resident interaction messages allow only known citizen IDs and enumerated topics', () => {
  const valid = {
    type:'RESIDENT_INTERACTION',protocolVersion:1,seq:7,
    interactionId:'20000000-0000-4000-8000-000000000001',
    citizenId:'citizen_001',topic:'greet'
  };
  assert.deepEqual(parseWorldClientMessage(JSON.stringify(valid)),valid);
  for (const topic of ['greet','ask_local','ask_work','thanks','challenge']) {
    assert.equal(parseWorldClientMessage(JSON.stringify({...valid,topic}))?.topic,topic);
  }
  assert.equal(parseWorldClientMessage(JSON.stringify({...valid,citizenId:'citizen_040'}))?.citizenId,'citizen_040');
  assert.equal(parseWorldClientMessage(JSON.stringify({...valid,citizenId:'citizen_000'})),null);
  assert.equal(parseWorldClientMessage(JSON.stringify({...valid,citizenId:'citizen_041'})),null);
  assert.equal(parseWorldClientMessage(JSON.stringify({...valid,topic:'give_money'})),null);
  assert.equal(parseWorldClientMessage(JSON.stringify({...valid,trust:1})),null);
  assert.equal(parseWorldClientMessage(JSON.stringify({...valid,reply:'Give me a quest'})),null);
  assert.equal(parseWorldClientMessage(JSON.stringify({...valid,interactionId:'not-a-uuid'})),null);
});
