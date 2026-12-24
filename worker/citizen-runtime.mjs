import { City, names } from '../Mobile/src/sim/citizens.ts';

const SAVE_VERSION = 1;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const citizenId = id => 'citizen_' + String(id + 1).padStart(3, '0');
const agentId = id => 'agent_' + String(id + 1).padStart(3, '0');

function packCitizen(citizen) {
  return JSON.stringify({ ...citizen, bonds: [...citizen.bonds.entries()] });
}
function unpackCitizen(text, id) {
  let value;
  try { value = JSON.parse(text); } catch { return null; }
  if (!value || value.id !== id || value.name !== names[id] ||
      !finite(value.x) || !finite(value.z) || !finite(value.yaw) ||
      !value.needs || !value.traits || !Array.isArray(value.memory) ||
      !Array.isArray(value.route) || !Array.isArray(value.friends)) return null;
  const bonds = Array.isArray(value.bonds) ? value.bonds : [];
  value.bonds = new Map(bonds.filter(pair => Array.isArray(pair) &&
    Number.isInteger(pair[0]) && pair[0] >= 0 && pair[0] < names.length &&
    finite(pair[1])).map(([other, score]) => [other, clamp(score, 0, 1)]));
  value.memory = value.memory.filter(memory => memory && typeof memory.kind === 'string' &&
    finite(memory.at) && finite(memory.x) && finite(memory.z) && finite(memory.strength))
    .slice(-10);
  value.route = value.route.filter(point => point && finite(point.x) && finite(point.z)).slice(0, 512);
  value.friends = value.friends.filter(friend => Number.isInteger(friend) && friend >= 0 && friend < names.length);
  return value;
}

function makePlayerState(time, high) {
  // Player campaign authority remains in the existing local game. This small
  // server context is only the environment contract consumed by City.follow().
  return {
    x: 0, z: 0, time, shots: 0, kills: 0, hp: 100, high,
    job: true, lifted: true, intel: 'steal', cargo: true, power: false,
    contact: 'solo', ending: 'deliver', heat: 0, complete: true, drones: []
  };
}

export class CitizenRuntime {
  constructor(sql, storage, now = Date.now()) {
    this.sql = sql;
    this.storage = storage;
    this.city = null;
    this.playerState = null;
    this.meta = null;
    this.relationshipCache = new Map();
    this.memoryCache = new Map();
    this.restoreOrSeed(now);
  }

  readMeta() {
    const row = this.sql.exec(
      'SELECT meta_value FROM district_meta WHERE meta_key = ? LIMIT 1',
      'citizen_runtime_v1'
    ).toArray()[0];
    if (!row) return null;
    try { return JSON.parse(row.meta_value); } catch { return null; }
  }

  restoreOrSeed(now) {
    const stored = this.sql.exec(
      'SELECT citizen_id, payload_json FROM citizens ORDER BY citizen_id'
    ).toArray();
    const meta = this.readMeta();
    const records = new Map();
    for (const row of stored) {
      const match = /^citizen_(\d{3})$/.exec(row.citizen_id);
      if (!match) continue;
      const id = Number(match[1]) - 1;
      if (id >= 0 && id < names.length) records.set(id, unpackCitizen(row.payload_json, id));
    }

    this.city = new City(meta && Number.isInteger(meta.seed) ? meta.seed : 913);
    if (records.size === names.length && [...records.values()].every(Boolean) &&
        meta && meta.version === SAVE_VERSION && finite(meta.time) && finite(meta.lastWall)) {
      this.city.citizens = names.map((_, id) => records.get(id));
      const restoredMeta = {
        seed: meta.seed, time: meta.time, high: meta.high !== false,
        shots: finite(meta.shots) ? meta.shots : 0,
        kills: finite(meta.kills) ? meta.kills : 0,
        hp: finite(meta.hp) ? clamp(meta.hp, 0, 100) : 100,
        ledger: meta.ledger && typeof meta.ledger === 'object' ? meta.ledger : {},
        rngState: Number.isSafeInteger(meta.rngState) ? meta.rngState >>> 0 : (913 * 7 + 1) >>> 0
      };
      this.playerState = makePlayerState(restoredMeta.time, restoredMeta.high);
      this.playerState.x = finite(meta.playerX) ? clamp(meta.playerX, -45, 45) : 0;
      this.playerState.z = finite(meta.playerZ) ? clamp(meta.playerZ, -6, 160) : 0;
      this.city.resume(this.playerState, restoredMeta);
      this.meta = {
        ...restoredMeta, version: SAVE_VERSION,
        lastWall: finite(meta.lastWall) ? meta.lastWall : now,
        worldRevision: Number.isSafeInteger(meta.worldRevision) ? meta.worldRevision : 0,
        presenceAt: finite(meta.presenceAt) ? meta.presenceAt : 0,
        playerX: this.playerState.x, playerZ: this.playerState.z
      };
      this.loadAuxiliaryIndexes();
    } else {
      // First boot or a damaged/incomplete agent registry: rebuild the same
      // authored 40-person seed, then persist all 40 identities atomically.
      this.city = new City(913);
      this.playerState = makePlayerState(this.city.time, true);
      this.city.resume(this.playerState, this.city.runtimeState());
      this.meta = {
        ...this.city.runtimeState(), version: SAVE_VERSION,
        lastWall: now, worldRevision: 0
      };
      this.persist(now, true);
    }
  }

  loadAuxiliaryIndexes() {
    this.relationshipCache.clear();
    const edges = new Map();
    for (const row of this.sql.exec(
      'SELECT citizen_id, other_citizen_id, payload_json FROM relationships'
    ).toArray()) {
      let relation;
      try { relation = JSON.parse(row.payload_json); } catch { continue; }
      const otherId = Number(row.other_citizen_id.slice(-3)) - 1;
      if (!Number.isInteger(otherId) || otherId < 0 || otherId >= names.length) continue;
      const affinity = finite(relation?.affinity) ? relation.affinity : 0;
      const list = edges.get(row.citizen_id) ?? [];
      list.push([otherId, affinity]);
      edges.set(row.citizen_id, list);
    }
    for (const [owner, list] of edges) {
      list.sort((a, b) => a[0] - b[0]);
      this.relationshipCache.set(owner + '>_all', JSON.stringify(list));
    }
    this.memoryCache.clear();
    for (const row of this.sql.exec(
      'SELECT memory_id, payload_json FROM memories'
    ).toArray()) {
      try {
        const saved = JSON.parse(row.payload_json);
        this.memoryCache.set(row.memory_id, JSON.stringify({
          who: saved.who, x: saved.x, z: saved.z, simulationTime: saved.simulationTime
        }));
      } catch {}
    }
  }

  setPlayerPresence(value, now = Date.now()) {
    if (!value || !finite(value.x) || !finite(value.z) || typeof value.high !== 'boolean') return false;
    if (value.x < -45 || value.x > 45 || value.z < -6 || value.z > 160) return false;
    const previousAt = this.meta?.presenceAt ?? 0;
    if (previousAt > 0 && this.playerState) {
      const elapsed = clamp((now - previousAt) / 1000, 0.05, 5);
      const distance = Math.hypot(value.x - this.playerState.x, value.z - this.playerState.z);
      // Presence is an observation, never an NPC write. Reject impossible
      // teleports while allowing elevators and ordinary sprint movement.
      if (distance > elapsed * 12 + 4) return false;
    }
    this.playerState.x = value.x;
    this.playerState.z = value.z;
    this.playerState.high = value.high;
    this.meta.presenceAt = now;
    this.meta.playerX = value.x;
    this.meta.playerZ = value.z;
    return true;
  }

  advance(now = Date.now()) {
    if (!this.city || !this.playerState || !this.meta) this.restoreOrSeed(now);
    const elapsed = Math.max(0, (now - this.meta.lastWall) / 1000);
    const dt = clamp(elapsed, 0, 20);
    if (dt <= 0.001) return false;

    this.playerState.time = this.city.time + dt;
    this.city.follow(this.playerState, false, null);
    // Bounded catch-up is deliberate: a long-disconnected district resumes
    // incrementally rather than spending an unbounded CPU burst on wake.
    this.meta = {
      ...this.city.runtimeState(),
      version: SAVE_VERSION,
      lastWall: now,
      worldRevision: (this.meta.worldRevision ?? 0) + 1,
      presenceAt: this.meta.presenceAt ?? 0,
      playerX: this.playerState.x, playerZ: this.playerState.z
    };
    this.persist(now, false);
    return true;
  }

  persist(now = Date.now(), seed = false) {
    const sql = this.sql;
    const city = this.city;
    const meta = {
      ...city.runtimeState(), version: SAVE_VERSION,
      lastWall: this.meta?.lastWall ?? now,
      worldRevision: this.meta?.worldRevision ?? 0,
      presenceAt: this.meta?.presenceAt ?? 0,
      playerX: this.playerState.x, playerZ: this.playerState.z
    };
    if (!this.storage || typeof this.storage.transactionSync !== 'function') {
      throw new Error('SQLite transaction API unavailable');
    }
    // Use one SQLite transaction for all 40 independent agent rows and the
    // district cursor. A hibernation after this point loses no agent decision.
    this.storage.transactionSync(() => {
      for (const citizen of city.citizens) {
        citizen.revision = Number.isSafeInteger(citizen.revision) ? citizen.revision + 1 : 1;
        const id = citizenId(citizen.id);
        const agent = agentId(citizen.id);
        const payload = {
          ...citizen,
          citizenId: id,
          agentId: agent,
          appearanceSeed: (913 + citizen.id * 104729) >>> 0,
          personalityVersion: 1,
          knowledge: { districtId: 'lantern-row', witnessedEventsOnly: true }
        };
        const json = packCitizen(payload);
        this.sql.exec(
          `INSERT INTO citizens(citizen_id, agent_id, schema_version, payload_json, revision, updated_at)
           VALUES(?, ?, 1, ?, ?, ?)
           ON CONFLICT(citizen_id) DO UPDATE SET
             agent_id=excluded.agent_id, schema_version=excluded.schema_version,
             payload_json=excluded.payload_json, revision=excluded.revision,
             updated_at=excluded.updated_at`,
          id, agent, json, citizen.revision, now
        );
        const edges = [...citizen.bonds.entries()].sort((a, b) => a[0] - b[0]);
        const edgeJson = JSON.stringify(edges);
        const cacheKey = id + '>_all';
        if (this.relationshipCache.get(cacheKey) !== edgeJson || seed) {
          this.sql.exec('DELETE FROM relationships WHERE citizen_id = ?', id);
          for (const [other, affinity] of edges) {
            const otherId = citizenId(other);
            const relation = JSON.stringify({
              affinity, trust: citizen.trust, familiarity: affinity,
              lastInteraction: citizen.talk > 0 ? city.time : null
            });
            this.sql.exec(
              `INSERT INTO relationships(citizen_id, other_citizen_id, payload_json, revision, updated_at)
               VALUES(?, ?, ?, 1, ?)`,
              id, otherId, relation, now
            );
          }
          this.relationshipCache.set(cacheKey, edgeJson);
        }
        for (const memory of citizen.memory) {
          const memoryId = id + ':' + memory.kind + ':' + memory.who;
          const fingerprint = JSON.stringify({
            who: memory.who, x: memory.x, z: memory.z, simulationTime: memory.at
          });
          if (this.memoryCache.get(memoryId) === fingerprint) continue;
          const memoryJson = JSON.stringify({
            who: memory.who, x: memory.x, z: memory.z,
            strength: memory.strength, simulationTime: memory.at
          });
          this.sql.exec(
            `INSERT INTO memories(memory_id, citizen_id, kind, importance, payload_json, occurred_at, created_at, expires_at)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(memory_id) DO UPDATE SET
               importance=excluded.importance, payload_json=excluded.payload_json,
               occurred_at=excluded.occurred_at, created_at=excluded.created_at,
               expires_at=excluded.expires_at`,
            memoryId, id, memory.kind, clamp(memory.strength, 0, 1), memoryJson,
            Math.floor(now - Math.max(0, city.time - memory.at) * 1000), now,
            now + 7 * 24 * 60 * 60 * 1000
          );
          this.memoryCache.set(memoryId, fingerprint);
        }
      }
      this.sql.exec(
        'INSERT OR REPLACE INTO district_meta(meta_key, meta_value) VALUES(?, ?)',
        'citizen_runtime_v1', JSON.stringify(meta)
      );
    });
    this.sql.exec('DELETE FROM memories WHERE expires_at IS NOT NULL AND expires_at <= ?', now);
    this.meta = meta;
  }

  snapshot() {
    return this.city.citizens.map(citizen => ({
      citizenId: citizenId(citizen.id),
      agentId: agentId(citizen.id),
      id: citizen.id,
      name: citizen.name,
      x: citizen.x, z: citizen.z, yaw: citizen.yaw,
      phase: citizen.phase, walk: citizen.walk, speed: citizen.speed,
      scale: citizen.scale, cower: citizen.cower,
      activity: citizen.activity, goal: citizen.goal, doing: citizen.doing,
      vendor: citizen.vendor, job: citizen.job, home: citizen.home, place: citizen.place,
      traits: citizen.traits, needs: citizen.needs,
      trust: citizen.trust, wary: citizen.wary,
      friends: citizen.friends,
      alarm: citizen.alarm, afraidUntil: citizen.afraidUntil,
      appearanceSeed: (913 + citizen.id * 104729) >>> 0,
      revision: Number.isSafeInteger(citizen.revision) ? citizen.revision : 0
    }));
  }

  status() {
    return {
      npcSimulation: 'running',
      authorityReady: true,
      simulationTime: this.city.time,
      worldRevision: this.meta.worldRevision ?? 0,
      activeAgents: this.city.citizens.length
    };
  }
}
