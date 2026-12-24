import { DurableObject } from 'cloudflare:workers';
import { CitizenRuntime } from './citizen-runtime.mjs';
import { COGNITION_MODEL, COGNITION_TOOL, COGNITION_DAILY_LIMIT, COGNITION_MIN_INTERVAL_MS, COGNITION_JOB_LEASE_MS, COGNITION_MAX_ATTEMPTS, buildCognitionMessages, cognitionJobId, parseCognitionToolResponse } from './citizen-cognition.mjs';
import {
  WORLD_ID, WORLD_PROTOCOL_VERSION, WORLD_SESSION_COOKIE, WORLD_SESSION_TTL_MS,
  PLAYER_IDENTITY_TTL_MS, parsePlayerIdentityCookie, makePlayerIdentityCookie,
  WORLD_WEBSOCKET_PROTOCOL, MAX_WORLD_MESSAGES_PER_WINDOW, WORLD_MESSAGE_WINDOW_MS,
  isPlayableDistrict, parseWorldSessionRequest, parseWorldSessionCookie,
  parseWorldClientMessage, makeWorldSessionCookie, sameOrigin,
  consumeWorldMessageBudget, hasFreshPlayerPresence
} from './world-protocol.mjs';

const json = (value, status = 200, extra = {}) => {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  for (const [key, item] of Object.entries(extra)) {
    if (key.toLowerCase() === 'set-cookie' && Array.isArray(item)) {
      for (const cookie of item) headers.append('Set-Cookie', cookie);
    } else {
      headers.set(key, String(item));
    }
  }
  return new Response(JSON.stringify(value), { status, headers });
};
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
      if (!attachment || attachment.version !== 1 || typeof attachment.sessionId !== 'string' || typeof attachment.playerId !== 'string') {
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
      CREATE TABLE IF NOT EXISTS player_identities(
        player_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL, last_interaction_at INTEGER NOT NULL DEFAULT 0,
        interaction_day TEXT, interactions_today INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS player_relationships(
        player_id TEXT NOT NULL, citizen_id TEXT NOT NULL,
        trust REAL NOT NULL DEFAULT 0, rapport REAL NOT NULL DEFAULT 0,
        interactions INTEGER NOT NULL DEFAULT 0, last_interaction_at INTEGER NOT NULL,
        revision INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player_id,citizen_id)
      );
      CREATE TABLE IF NOT EXISTS resident_interactions(
        interaction_id TEXT PRIMARY KEY, player_id TEXT NOT NULL, citizen_id TEXT NOT NULL,
        topic TEXT NOT NULL, reply TEXT NOT NULL, trust_after REAL NOT NULL,
        rapport_after REAL NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS player_relationships_owner_idx
        ON player_relationships(player_id,citizen_id);
      CREATE INDEX IF NOT EXISTS resident_interactions_player_time_idx
        ON resident_interactions(player_id,created_at DESC);
    `);
    // Existing installs may have the Phase 1 sessions table without player_id.
    const sessionColumns = this.sql.exec('PRAGMA table_info(sessions)').toArray();
    if (!sessionColumns.some(column => column.name === 'player_id')) {
      this.sql.exec('ALTER TABLE sessions ADD COLUMN player_id TEXT');
    }
    // Add quotas and retention to already-provisioned Phase 4 Durable Objects.
    const identityColumns = this.sql.exec('PRAGMA table_info(player_identities)').toArray();
    if (!identityColumns.some(column => column.name === 'interaction_day')) {
      this.sql.exec('ALTER TABLE player_identities ADD COLUMN interaction_day TEXT');
    }
    if (!identityColumns.some(column => column.name === 'interactions_today')) {
      this.sql.exec('ALTER TABLE player_identities ADD COLUMN interactions_today INTEGER NOT NULL DEFAULT 0');
    }
    const interactionColumns = this.sql.exec('PRAGMA table_info(resident_interactions)').toArray();
    if (!interactionColumns.some(column => column.name === 'expires_at')) {
      this.sql.exec('ALTER TABLE resident_interactions ADD COLUMN expires_at INTEGER NOT NULL DEFAULT 0');
      this.sql.exec(
        'UPDATE resident_interactions SET expires_at = created_at + ? WHERE expires_at = 0',
        90 * 24 * 60 * 60 * 1000
      );
    }
    const now = Date.now();
    this.sql.exec('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES(1, ?)', now);
    this.sql.exec('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES(2, ?)', now);
    this.sql.exec('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES(3, ?)', now);
    this.sql.exec("INSERT INTO district_meta(meta_key, meta_value) VALUES(?, ?) ON CONFLICT(meta_key) DO UPDATE SET meta_value=excluded.meta_value", 'schema_version', '3');
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (!sameOrigin(request)) return json({ error: 'origin' }, 403);
    if (url.pathname === '/api/world/session') {
      if (request.method !== 'POST') return json({ error: 'method' }, 405);
      const input = parseWorldSessionRequest(await request.text());
      if (!input) return json({ error: 'request' }, 400);
      return this.createSession(input.districtId, request);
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

  async resolvePlayerIdentity(cookieHeader, now) {
    const credentials = parsePlayerIdentityCookie(cookieHeader);
    if (credentials) {
      const rows = this.sql.exec(
        'SELECT token_hash,expires_at FROM player_identities WHERE player_id = ? LIMIT 1',
        credentials.playerId
      ).toArray();
      const row = rows[0];
      if (row && row.expires_at > now &&
          await hashTicket(credentials.ticket) === row.token_hash) {
        return {playerId:credentials.playerId,cookie:null};
      }
    }
    const playerId = crypto.randomUUID();
    const ticket = randomTicket();
    const expiresAt = now + PLAYER_IDENTITY_TTL_MS;
    this.sql.exec(
      'INSERT INTO player_identities(player_id,token_hash,created_at,expires_at,last_interaction_at) VALUES(?,?,?,?,0)',
      playerId,await hashTicket(ticket),now,expiresAt
    );
    return {
      playerId,
      cookie:makePlayerIdentityCookie(playerId,ticket,PLAYER_IDENTITY_TTL_MS/1000)
    };
  }

  async createSession(districtId, request) {
    if (!isPlayableDistrict(districtId)) return json({ error: 'district' }, 400);
    const now = Date.now();
    const identity = await this.resolvePlayerIdentity(request.headers.get('Cookie'),now);
    const sessionId = crypto.randomUUID();
    const ticket = randomTicket();
    const tokenHash = await hashTicket(ticket);
    const expiresAt = now + WORLD_SESSION_TTL_MS;
    this.sql.exec('DELETE FROM sessions WHERE expires_at <= ? OR revoked = 1', now);
    this.sql.exec('DELETE FROM resident_interactions WHERE expires_at <= ?',now);
    this.sql.exec(
      'DELETE FROM resident_interactions WHERE player_id IN (SELECT player_id FROM player_identities WHERE expires_at <= ?)',
      now
    );
    this.sql.exec(
      'DELETE FROM player_relationships WHERE player_id IN (SELECT player_id FROM player_identities WHERE expires_at <= ?)',
      now
    );
    this.sql.exec('DELETE FROM player_identities WHERE expires_at <= ?',now);
    this.sql.exec(
      `INSERT INTO sessions(session_id,token_hash,world_id,district_id,created_at,expires_at,last_seen_at,revoked,player_id)
       VALUES(?,?,?,?,?,?,?,0,?)`,
      sessionId,tokenHash,WORLD_ID,districtId,now,expiresAt,now,identity.playerId
    );
    const status = this.citizens.status();
    const cookies = [makeWorldSessionCookie(sessionId,ticket,WORLD_SESSION_TTL_MS/1000)];
    if (identity.cookie) cookies.push(identity.cookie);
    return json({
      protocolVersion: WORLD_PROTOCOL_VERSION, worldId: WORLD_ID, districtId,
      sessionId, expiresAt, npcSimulation: status.npcSimulation,
      authorityReady: status.authorityReady, activeAgents: status.activeAgents
    },201,{'Set-Cookie':cookies});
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
      'SELECT token_hash, world_id, district_id, expires_at, revoked, player_id FROM sessions WHERE session_id = ? LIMIT 1',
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
      version: 1, sessionId, playerId: row.player_id, districtId, lastClientSeq: 0,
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
    if (!attachment || attachment.version !== 1 || typeof attachment.playerId !== 'string') {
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
      // AI runs outside the heartbeat response path. Persistent leases make
      // retries safe when this Durable Object hibernates or is reconstructed.
      this.ctx.waitUntil(this.processCognition(now));
    } else if (parsed.type === 'RESIDENT_INTERACTION') {
      const presenceFresh = hasFreshPlayerPresence(attachment,now);
      const result = presenceFresh
        ? this.citizens.residentInteraction(
            attachment.playerId,parsed.citizenId,parsed.topic,parsed.interactionId,
            attachment.lastPlayerX,attachment.lastPlayerZ,now
          )
        : {ok:false,code:'player_presence_stale'};
      socket.send(JSON.stringify({
        type:'RESIDENT_INTERACTION_RESULT',protocolVersion:WORLD_PROTOCOL_VERSION,
        ...result,interactionId:parsed.interactionId,citizenId:parsed.citizenId
      }));
      if (result.ok && !result.replayed) this.ctx.waitUntil(this.processCognition(now));
    } else {
      socket.send(JSON.stringify({
        ...foundationStatus(attachment.districtId, now),
        ...this.citizens.status(),
        type: 'WORLD_STATUS'
      }));
    }
  }

  queueCognitionEvents(now) {
    this.ctx.storage.transactionSync(() => {
      const events = this.sql.exec(
        "SELECT event_id, sequence, event_type, payload_json FROM world_events WHERE processed_at IS NULL ORDER BY sequence ASC LIMIT 16"
      ).toArray();
      for (const event of events) {
        let payload;
        try { payload = JSON.parse(event.payload_json); } catch { payload = null; }
        const targets = payload ? this.citizens.cognitionWitnesses(payload) : [];
        const priority = event.event_type === 'shot' ? 100
          : event.event_type === 'clash' ? 80
            : event.event_type === 'help' ? 60 : 20;
        for (const number of targets.slice(0, 2)) {
          const id = 'citizen_' + String(number + 1).padStart(3, '0');
          const jobId = cognitionJobId(event.sequence, number);
          this.sql.exec(
            "INSERT OR IGNORE INTO reasoning_jobs(job_id,citizen_id,trigger_event_id,priority,status,due_at,attempts,context_hash,created_at) VALUES(?,?,?,?,'queued',?,0,?,?)",
            jobId, id, event.event_id, priority, now, event.event_id + ':' + id, now
          );
        }
        this.sql.exec(
          "UPDATE world_events SET processed_at = ? WHERE event_id = ? AND processed_at IS NULL",
          now, event.event_id
        );
      }
    });
  }

  reserveCognitionBudget(now) {
    const day = new Date(now).toISOString().slice(0, 10);
    const countKey = 'cognition_calls_' + day;
    const lastKey = 'cognition_last_call_at';
    return this.ctx.storage.transactionSync(() => {
      const countRow = this.sql.exec(
        'SELECT meta_value FROM district_meta WHERE meta_key = ? LIMIT 1', countKey
      ).toArray()[0];
      const lastRow = this.sql.exec(
        'SELECT meta_value FROM district_meta WHERE meta_key = ? LIMIT 1', lastKey
      ).toArray()[0];
      const count = Math.max(0, Number(countRow?.meta_value ?? 0) || 0);
      const last = Math.max(0, Number(lastRow?.meta_value ?? 0) || 0);
      if (count >= COGNITION_DAILY_LIMIT) {
        const tomorrow = Date.UTC(
          new Date(now).getUTCFullYear(),
          new Date(now).getUTCMonth(),
          new Date(now).getUTCDate() + 1
        );
        return { ok: false, retryAt: tomorrow };
      }
      if (now - last < COGNITION_MIN_INTERVAL_MS) {
        return { ok: false, retryAt: last + COGNITION_MIN_INTERVAL_MS };
      }
      this.sql.exec(
        'INSERT OR REPLACE INTO district_meta(meta_key, meta_value) VALUES(?, ?)',
        countKey, String(count + 1)
      );
      this.sql.exec(
        'INSERT OR REPLACE INTO district_meta(meta_key, meta_value) VALUES(?, ?)',
        lastKey, String(now)
      );
      return { ok: true, retryAt: now };
    });
  }

  claimCognitionJob(now) {
    return this.ctx.storage.transactionSync(() => {
      const job = this.sql.exec(
        "SELECT job_id,citizen_id,trigger_event_id,attempts FROM reasoning_jobs WHERE (status='queued' AND due_at<=?) OR (status='running' AND due_at<=?) ORDER BY priority DESC,due_at ASC,created_at ASC LIMIT 1",
        now, now
      ).toArray()[0];
      if (!job) return null;
      this.sql.exec(
        "UPDATE reasoning_jobs SET status='running',due_at=?,attempts=attempts+1 WHERE job_id=?",
        now + COGNITION_JOB_LEASE_MS, job.job_id
      );
      return { ...job, attempts: job.attempts + 1 };
    });
  }

  updateCognitionJob(jobId, status, now, dueAt = now) {
    this.sql.exec(
      'UPDATE reasoning_jobs SET status = ?, due_at = ? WHERE job_id = ?',
      status, dueAt, jobId
    );
  }

  async processCognition(now = Date.now()) {
    if (this.cognitionBusy || !this.env.AI) return;
    this.cognitionBusy = true;
    let job = null;
    try {
      this.queueCognitionEvents(now);
      job = this.claimCognitionJob(now);
      if (!job) return;
      const budget = this.reserveCognitionBudget(now);
      if (!budget.ok) {
        // Deferral is not an inference attempt; preserve the retry counter.
        this.sql.exec(
          "UPDATE reasoning_jobs SET status='queued', due_at=?, attempts=MAX(0,attempts-1) WHERE job_id=?",
          budget.retryAt,job.job_id
        );
        return;
      }
      const eventRow = this.sql.exec(
        'SELECT event_id,payload_json FROM world_events WHERE event_id = ? LIMIT 1',
        job.trigger_event_id
      ).toArray()[0];
      if (!eventRow) {
        this.updateCognitionJob(job.job_id, 'failed', now);
        return;
      }
      let event;
      try { event = JSON.parse(eventRow.payload_json); } catch {}
      const number = Number(job.citizen_id.slice(-3)) - 1;
      const context = event ? this.citizens.cognitionContext(number, event) : null;
      if (!context) {
        this.updateCognitionJob(job.job_id, 'failed', now);
        return;
      }
      const result = await this.env.AI.run(COGNITION_MODEL, {
        messages: buildCognitionMessages(context),
        tools: [COGNITION_TOOL],
        tool_choice: 'required',
        parallel_tool_calls: false,
        max_completion_tokens: 160,
        temperature: 0.2,
        chat_template_kwargs: { enable_thinking: false }
      });
      const appraisal = parseCognitionToolResponse(result);
      if (!appraisal) throw new Error('invalid_cognition_tool_output');
      const completedAt = Date.now();
      if (!this.citizens.applyCognition(number, appraisal, job.trigger_event_id, completedAt)) {
        throw new Error('cognition_write_rejected');
      }
      this.updateCognitionJob(job.job_id, 'done', completedAt);
    } catch (error) {
      const failedAt = Date.now();
      if (job) {
        if (job.attempts >= COGNITION_MAX_ATTEMPTS) {
          this.updateCognitionJob(job.job_id, 'failed', failedAt);
        } else {
          this.updateCognitionJob(job.job_id, 'queued', failedAt, failedAt + 5000);
        }
      }
      console.error('citizen_cognition', String(error?.message ?? 'inference_error').slice(0, 80));
    } finally {
      this.cognitionBusy = false;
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
