export const WORLD_ID = 'glass-harbor';
export const WORLD_PROTOCOL_VERSION = 1;
export const WORLD_WEBSOCKET_PROTOCOL = 'glass-harbor.world.v1';
export const WORLD_SESSION_COOKIE = 'gh_world_session';
export const WORLD_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const PLAYER_IDENTITY_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const PLAYER_IDENTITY_COOKIE = 'gh_player_identity';
export const MAX_WORLD_SESSION_BODY = 1024;
export const MAX_WORLD_MESSAGE_BYTES = 1024;
export const MAX_WORLD_MESSAGES_PER_WINDOW = 40;
export const WORLD_MESSAGE_WINDOW_MS = 10_000;

export const PLAYABLE_DISTRICTS = Object.freeze(['lantern-row']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TICKET = /^[0-9a-f]{64}$/i;

export function isPlayableDistrict(value) {
  return typeof value === 'string' && PLAYABLE_DISTRICTS.includes(value);
}
export function parseWorldSessionRequest(raw) {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).byteLength > MAX_WORLD_SESSION_BODY) return null;
  let value;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== 'districtId' || !isPlayableDistrict(value.districtId)) return null;
  return { districtId: value.districtId };
}
export function parseWorldSessionCookie(header) {
  if (typeof header !== 'string' || header.length > 4096) return null;
  for (const part of header.split(';')) {
    const item = part.trim();
    if (!item.startsWith(WORLD_SESSION_COOKIE + '=')) continue;
    const value = item.slice(WORLD_SESSION_COOKIE.length + 1);
    const dot = value.indexOf('.');
    if (dot < 0) return null;
    const sessionId = value.slice(0, dot);
    const ticket = value.slice(dot + 1);
    if (!UUID.test(sessionId) || !TICKET.test(ticket)) return null;
    return { sessionId, ticket };
  }
  return null;
}
export function parsePlayerIdentityCookie(header) {
  if (typeof header !== 'string' || header.length > 4096) return null;
  for (const part of header.split(';')) {
    const item = part.trim();
    if (!item.startsWith(PLAYER_IDENTITY_COOKIE + '=')) continue;
    const value = item.slice(PLAYER_IDENTITY_COOKIE.length + 1);
    const dot = value.indexOf('.');
    if (dot < 0) return null;
    const playerId = value.slice(0, dot);
    const ticket = value.slice(dot + 1);
    if (!UUID.test(playerId) || !TICKET.test(ticket)) return null;
    return { playerId, ticket };
  }
  return null;
}
export function makePlayerIdentityCookie(playerId, ticket, maxAgeSeconds) {
  if (!UUID.test(playerId) || !TICKET.test(ticket)) throw new TypeError('Invalid player identity credentials');
  const age = Math.max(0, Math.min(PLAYER_IDENTITY_TTL_MS / 1000, Math.floor(maxAgeSeconds)));
  return `${PLAYER_IDENTITY_COOKIE}=${playerId}.${ticket}; Path=/api/world; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
}

export function makeWorldSessionCookie(sessionId, ticket, maxAgeSeconds) {
  if (!UUID.test(sessionId) || !TICKET.test(ticket)) throw new TypeError('Invalid world session credentials');
  const age = Math.max(0, Math.min(12 * 60 * 60, Math.floor(maxAgeSeconds)));
  return `${WORLD_SESSION_COOKIE}=${sessionId}.${ticket}; Path=/api/world; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
}
export function parseWorldClientMessage(raw) {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).byteLength > MAX_WORLD_MESSAGE_BYTES) return null;
  let value;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (value.protocolVersion !== WORLD_PROTOCOL_VERSION || !Number.isSafeInteger(value.seq) || value.seq < 1) return null;
  const keys = Object.keys(value).sort().join(',');
  if (value.type === 'HEARTBEAT' && keys === 'protocolVersion,seq,type') return value;
  if (value.type === 'HEARTBEAT' && keys === 'high,protocolVersion,seq,type,x,z' &&
      typeof value.high === 'boolean' && Number.isFinite(value.x) && Number.isFinite(value.z) &&
      value.x >= -45 && value.x <= 45 && value.z >= -6 && value.z <= 160) return value;
  if (value.type === 'WORLD_STATUS_REQUEST' && keys === 'protocolVersion,seq,type') return value;
  if (value.type === 'RESIDENT_INTERACTION' &&
      keys === 'citizenId,interactionId,protocolVersion,seq,topic,type' &&
      typeof value.citizenId === 'string' && /^citizen_(?:00[1-9]|0[1-3][0-9]|040)$/.test(value.citizenId) &&
      typeof value.interactionId === 'string' && UUID.test(value.interactionId) &&
      ['greet','ask_local','ask_work','thanks','challenge'].includes(value.topic)) return value;
  return null;
}
export function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

export function hasFreshPlayerPresence(attachment, now, maxAgeMs = 2_500) {
  if (!attachment || typeof attachment !== 'object' || !Number.isFinite(now) ||
      !Number.isFinite(attachment.lastPlayerAt) || attachment.lastPlayerAt <= 0 ||
      now < attachment.lastPlayerAt || now - attachment.lastPlayerAt > maxAgeMs ||
      !Number.isFinite(attachment.lastPlayerX) || !Number.isFinite(attachment.lastPlayerZ) ||
      attachment.lastPlayerX < -45 || attachment.lastPlayerX > 45 ||
      attachment.lastPlayerZ < -6 || attachment.lastPlayerZ > 160) return false;
  return true;
}

export function consumeWorldMessageBudget(attachment, now) {
  if (!attachment || typeof attachment !== 'object' || !Number.isFinite(now)) return false;
  if (!Number.isFinite(attachment.windowStartedAt) ||
      now < attachment.windowStartedAt ||
      now - attachment.windowStartedAt >= WORLD_MESSAGE_WINDOW_MS) {
    attachment.windowStartedAt = now;
    attachment.windowCount = 0;
  }
  attachment.windowCount = Number.isSafeInteger(attachment.windowCount) && attachment.windowCount >= 0
    ? attachment.windowCount + 1 : 1;
  return attachment.windowCount <= MAX_WORLD_MESSAGES_PER_WINDOW;
}
