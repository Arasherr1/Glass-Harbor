import { DurableObject } from 'cloudflare:workers';
import { CitizenRuntime } from './citizen-runtime.mjs';
import { COGNITION_MODEL, COGNITION_TOOL, COGNITION_DAILY_LIMIT, COGNITION_MIN_INTERVAL_MS, COGNITION_JOB_LEASE_MS, COGNITION_MAX_ATTEMPTS, buildCognitionMessages, cognitionJobId, parseCognitionToolResponse } from './citizen-cognition.mjs';
import {
  WORLD_ID, WORLD_PROTOCOL_VERSION, WORLD_SESSION_COOKIE, WORLD_SESSION_TTL_MS,
  WORLD_WEBSOCKET_PROTOCOL, MAX_WORLD_MESSAGES_PER_WINDOW, WORLD_MESSAGE_WINDOW_MS,
  isPlayableDistrict, parseWorldSessionRequest, parseWorldSessionCookie,
  parseWorldClientMessage, makeWorldSessionCookie, sameOrigin,
  consumeWorldMessageBudget
} from './world-protocol.mjs';

const json = (value, status = 200, extra = {}) => new Response(JSON.stringify(value), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra
  }
});
const bytesToHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const randomTicket = () => bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
const hashTicket = async ticket => bytesToHex(new Uint8Array(
  await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ticket))
));
const foundationStatus = (districtId, serverTime = Date.now()) => ({
  type: 'WORLD_STATUS', protocolVersion: WORLD_PROTOCOL_VERSION, worldId: WORLD_ID,
  districtId, serverTime, worldRevision: 0, npcSimulation: 'not-enabled', authorityReady: false
});

export class CitizenDistrict extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.cognitionBusy = false;
    this.sql = ctx.storage.sql;
    this.ensureSchema();
    this.citizens = new CitizenRuntime(this.sql, this.ctx.storage, Date.now());
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = socket.deserializeAttachment();
      if (!attachment || attachment.version !== 1 || typeof attachment.sessionId !== 'string') {
        try { socket.close(4002, 'Invalid session attachment'); } catch {}
      }
    }
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  ensureSchema() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS district_meta(meta_key TEXT PRIMARY KEY, meta_value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions(
        session_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, world_id TEXT NOT NULL,
        district_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
      CREATE TABLE IF NOT EXISTS citizens(
        citizen_id TEXT PRIMARY KEY, agent_id TEXT NOT NULL UNIQUE, schema_version INTEGER NOT NULL,
        payload_json TEXT NOT NULL, revision INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS relationships(
        citizen_id TEXT NOT NULL, other_citizen_id TEXT NOT NULL, payload_json TEXT NOT NULL,
        revision INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        PRIMARY KEY(citizen_id, other_citizen_id)
      );
      CREATE TABLE IF NOT EXISTS memories(
        memory_id TEXT PRIMARY KEY, citizen_id TEXT NOT NULL, kind TEXT NOT NULL,
        importance REAL NOT NULL, payload_json TEXT NOT NULL, occurred_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL, expires_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS memories_owner_time_idx ON memories(citizen_id, occurred_at DESC);
      CREATE TABLE IF NOT EXISTS world_events(
        event_id TEXT PRIMARY KEY, sequence INTEGER NOT NULL UNIQUE, event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER, processed_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS world_events_pending_idx ON world_events(processed_at, sequence);
      CREATE TABLE IF NOT EXISTS reasoning_jobs(
        job_id TEXT PRIMARY KEY, citizen_id TEXT NOT NULL, trigger_event_id TEXT,
        priority INTEGER NOT NULL, status TEXT NOT NULL, due_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0, context_hash TEXT NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS reasoning_jobs_due_idx ON reasoning_jobs(status, due_at, priority DESC);
      CREATE TABLE IF NOT EXISTS citizen_cognition(
        citizen_id TEXT PRIMARY KEY, state_json TEXT NOT NULL, source_event_id TEXT NOT NULL,
        revision INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
    `);
    const now = Date.now();
    this.sql.exec('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES(1, ?)', now);
    this.sql.exec('INSERT OR IGNORE INTO district_meta(meta_key, meta_value) VALUES(?, ?)', 'schema_version', '1');
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (!sameOrigin(request)) return json({ error: 'origin' }, 403);
    if (url.pathname === '/api/world/session') {
      if (request.method !== 'POST') return json({ error: 'method' }, 405);
      const input = parseWorldSessionRequest(await request.text());
      if (!input) return json({ error: 'request' }, 400);
      return this.createSession(input.districtId);
    }
    if (url.pathname === '/api/world/connect') {
      if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return json({ error: 'upgrade_required' }, 426);
      }
      return this.connect(request, url);
    }
    if (url.pathname === '/api/world/logout') {
      if (request.method !== 'POST') return json({ error: 'method' }, 405);
      return this.revokeSession(request);
    }
    return json({ error: 'not_found' }, 404);
  }

  async createSession(districtId) {
    if (!isPlayableDistrict(districtId)) return json({ error: 'district' }, 400);
    const now = Date.now();
    const sessionId = crypto.randomUUID();
    const ticket = randomTicket();
    const tokenHash = await hashTicket(ticket);
    const expiresAt = now + WORLD_SESSION_TTL_MS;
    this.sql.exec('DELETE FROM sessions WHERE expires_at <= ? OR revoked = 1', now);
    this.sql.exec(
      `INSERT INTO sessions(session_id, token_hash, world_id, district_id, created_at, expires_at, last_seen_at, revoked)
       VALUES(?, ?, ?, ?, ?, ?, ?, 0)`,
      sessionId, tokenHash, WORLD_ID, districtId, now, expiresAt, now
    );
    const cookie = makeWorldSessionCookie(sessionId, ticket, WORLD_SESSION_TTL_MS / 1000);
    const status = this.citizens.status();
    return json({
      protocolVersion: WORLD_PROTOCOL_VERSION, worldId: WORLD_ID, districtId,
      sessionId, expiresAt, npcSimulation: status.npcSimulation,
      authorityReady: status.authorityReady, activeAgents: status.activeAgents
    }, 201, { 'Set-Cookie': cookie });
  }

  async connect(request, url) {
    const districtId = url.searchParams.get('districtId');
    const sessionId = url.searchParams.get('sessionId');
    if (!isPlayableDistrict(districtId) || !sessionId || !/^[0-9a-f-]{36}$/i.test(sessionId)) {
      return json({ error: 'request' }, 400);
    }
    const offered = (request.headers.get('Sec-WebSocket-Protocol') ?? '').split(',').map(v => v.trim());
    if (!offered.includes(WORLD_WEBSOCKET_PROTOCOL)) return json({ error: 'protocol' }, 426);
    const cookie = parseWorldSessionCookie(request.headers.get('Cookie'));
    if (!cookie || cookie.sessionId !== sessionId) return json({ error: 'session' }, 401);
    const rows = this.sql.exec(
      'SELECT token_hash, world_id, district_id, expires_at, revoked FROM sessions WHERE session_id = ? LIMIT 1',
      sessionId
    ).toArray();
    const row = rows[0];
    if (!row || row.revoked || row.world_id !== WORLD_ID || row.district_id !== districtId || row.expires_at <= Date.now()) {
      return json({ error: 'session' }, 401);
    }
    if (await hashTicket(cookie.ticket) !== row.token_hash) return json({ error: 'session' }, 401);

    const openSockets = this.ctx.getWebSockets();
    for (const socket of openSockets) {
      if (socket.deserializeAttachment()?.sessionId === sessionId) {
        try { socket.close(4001, 'Session reconnected'); } catch {}
      }
    }
    const otherConnections = openSockets.filter(
      socket => socket.deserializeAttachment()?.sessionId !== sessionId
    );
    if (otherConnections.length >= 8) return json({ error: 'district_busy' }, 429);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.serializeAttachment({
      version: 1, sessionId, districtId, lastClientSeq: 0,
      windowStartedAt: Date.now(), windowCount: 0, invalidMessages: 0,
      lastPlayerX: null, lastPlayerZ: null, lastPlayerAt: 0
    });
    this.ctx.acceptWebSocket(server, ['district', 'session:' + sessionId]);
    this.sql.exec('UPDATE sessions SET last_seen_at = ? WHERE session_id = ?', Date.now(), sessionId);
    server.send(JSON.stringify({
      type: 'WORLD_SNAPSHOT', protocolVersion: WORLD_PROTOCOL_VERSION, worldId: WORLD_ID,
      districtId, serverTime: Date.now(),
      worldRevision: this.citizens.status().worldRevision,
      snapshotRevision: this.citizens.status().worldRevision,
      baseRevision: null, citizens: this.citizens.snapshot(),
      ...this.citizens.status()
    }));
    server.send(JSON.stringify({
      ...foundationStatus(districtId),
      ...this.citizens.status(),
      type: 'WORLD_STATUS'
    }));
    return new Response(null, {
      status: 101, webSocket: client,
      headers: { 'Sec-WebSocket-Protocol': WORLD_WEBSOCKET_PROTOCOL }
    });
  }

  webSocketMessage(socket, message) {
    const attachment = socket.deserializeAttachment();
    if (!attachment || attachment.version !== 1) {
      try { socket.close(4002, 'Invalid session'); } catch {}
      return;
    }
    const now = Date.now();
    // Every inbound frame consumes budget, including malformed, binary and
    // replayed traffic. Invalid requests cannot bypass the per-session cap.
    const withinBudget = consumeWorldMessageBudget(attachment, now);
    socket.serializeAttachment(attachment);
    if (!withinBudget) {
      this.sendError(socket, 'rate_limited');
      try { socket.close(4008, 'Message rate exceeded'); } catch {}
      return;
    }
    if (typeof message !== 'string') {
      attachment.invalidMessages = (attachment.invalidMessages ?? 0) + 1;
      socket.serializeAttachment(attachment);
      this.sendError(socket, 'message_type');
      if (attachment.invalidMessages >= 3) {
        try { socket.close(4003, 'Invalid messages'); } catch {}
      }
      return;
    }
    const parsed = parseWorldClientMessage(message);
    if (!parsed) {
      attachment.invalidMessages = (attachment.invalidMessages ?? 0) + 1;
      socket.serializeAttachment(attachment);
      this.sendError(socket, 'bad_message');
      if (attachment.invalidMessages >= 3) {
        try { socket.close(4003, 'Invalid messages'); } catch {}
      }
      return;
    }
    if (parsed.seq <= attachment.lastClientSeq) {
      this.sendError(socket, 'replay');
      return;
    }
    attachment.lastClientSeq = parsed.seq;
    socket.serializeAttachment(attachment);
    this.sql.exec('UPDATE sessions SET last_seen_at = ? WHERE session_id = ?', now, attachment.sessionId);
    if (parsed.type === 'HEARTBEAT') {
      if (Object.prototype.hasOwnProperty.call(parsed, 'x')) {
        if (attachment.lastPlayerAt > 0) {
          const elapsed = Math.max(0.05, Math.min(5, (now - attachment.lastPlayerAt) / 1000));
          const distance = Math.hypot(parsed.x - attachment.lastPlayerX, parsed.z - attachment.lastPlayerZ);
          if (distance > elapsed * 12 + 4) {
            this.sendError(socket, 'player_presence');
            return;
          }
        }
        if (!this.citizens.setPlayerPresence(parsed, now)) {
          this.sendError(socket, 'player_presence');
          return;
        }
        attachment.lastPlayerX = parsed.x;
        attachment.lastPlayerZ = parsed.z;
        attachment.lastPlayerAt = now;
      }
      socket.send(JSON.stringify({
        type: 'HEARTBEAT_ACK', protocolVersion: WORLD_PROTOCOL_VERSION,
        seq: parsed.seq, serverTime: now,
        worldRevision: this.citizens.status().worldRevision,
        authorityReady: true
      }));
      if (this.citizens.advance(now)) {
        const status = this.citizens.status();
        const delta = JSON.stringify({
          type: 'WORLD_DELTA',
          protocolVersion: WORLD_PROTOCOL_VERSION,
          worldId: WORLD_ID,
          districtId: attachment.districtId,
          serverTime: now,
          worldRevision: status.worldRevision,
          baseRevision: status.worldRevision - 1,
          simulationTime: status.simulationTime,
          citizens: this.citizens.snapshot(),
          npcSimulation: status.npcSimulation,
          authorityReady: status.authorityReady
        });
        for (const peer of this.ctx.getWebSockets('district')) {
          try { peer.send(delta); } catch {}
        }
      }
    } else {
      socket.send(JSON.stringify({
        ...foundationStatus(attachment.districtId, now),
        ...this.citizens.status(),
        type: 'WORLD_STATUS'
      }));
    }
  }

  sendError(socket, code) {
    try { socket.send(JSON.stringify({ type: 'ERROR', protocolVersion: WORLD_PROTOCOL_VERSION, code, authorityReady: false })); } catch {}
  }
  webSocketClose(socket, code, reason) {
    try { socket.close(code, reason); } catch {}
  }
  webSocketError(socket) {
    try { socket.close(1011, 'Socket error'); } catch {}
  }
  async revokeSession(request) {
    const credentials = parseWorldSessionCookie(request.headers.get('Cookie'));
    if (!credentials) return json({ ok: true });
    const rows = this.sql.exec(
      'SELECT token_hash FROM sessions WHERE session_id = ? LIMIT 1',
      credentials.sessionId
    ).toArray();
    if (rows[0]?.token_hash && await hashTicket(credentials.ticket) !== rows[0].token_hash) {
      return json({ error: 'session' }, 401);
    }
    this.sql.exec('UPDATE sessions SET revoked = 1 WHERE session_id = ?', credentials.sessionId);
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.deserializeAttachment()?.sessionId === credentials.sessionId) {
        try { socket.close(4000, 'Session ended'); } catch {}
      }
    }
    return json({ ok: true }, 200, {
      'Set-Cookie': WORLD_SESSION_COOKIE + '=; Path=/api/world; Max-Age=0; HttpOnly; Secure; SameSite=Strict'
    });
  }
}
