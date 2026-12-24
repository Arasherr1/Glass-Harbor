import { City, names } from '../Mobile/src/sim/citizens.ts';
import { validateCognition } from './citizen-cognition.mjs';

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
  if (value.cognition && typeof value.cognition === 'object') {
    const normalized = validateCognition({
      focus:value.cognition.focus,bias:value.cognition.bias,
      confidence:value.cognition.confidence,emotion:value.cognition.emotion,
      reflection:value.cognition.reflection
    });
    value.cognition = normalized && finite(value.cognition.expiresAt)
      ? {...normalized,expiresAt:value.cognition.expiresAt} : null;
  } else {
    value.cognition = null;
  }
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
        rngState: Number.isSafeInteger(meta.rngState) ? meta.rngState >>> 0 : (913 * 7 + 1) >>> 0,
        eventSequence: Number.isSafeInteger(meta.eventSequence) ? meta.eventSequence : 0
      };
      this.playerState = makePlayerState(restoredMeta.time, restoredMeta.high);
      this.playerState.x = finite(meta.playerX) ? clamp(meta.playerX, -45, 45) : 0;
      this.playerState.z = finite(meta.playerZ) ? clamp(meta.playerZ, -6, 160) : 0;
      this.city.resume(this.playerState, restoredMeta);
      // Keep the Durable Object's event cursor authoritative even if resume logic changes.
      this.city.eventSequence = restoredMeta.eventSequence;
      this.meta = {
        ...restoredMeta, version: SAVE_VERSION,
        lastWall: finite(meta.lastWall) ? meta.lastWall : now,
        worldRevision: Number.isSafeInteger(meta.worldRevision) ? meta.worldRevision : 0,
        eventSequence: restoredMeta.eventSequence,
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

    const previousEventSequence = Number.isSafeInteger(this.meta.eventSequence)
      ? this.meta.eventSequence : 0;
    this.playerState.time = this.city.time + dt;
    this.city.follow(this.playerState, false, null);
    const newEvents = this.city.events.filter(event =>
      Number.isSafeInteger(event.sequence) && event.sequence > previousEventSequence
    );
    // Bounded catch-up is deliberate: a long-disconnected district resumes
    // incrementally rather than spending an unbounded CPU burst on wake.
    this.meta = {
      ...this.city.runtimeState(),
      version: SAVE_VERSION,
      lastWall: now,
      worldRevision: (this.meta.worldRevision ?? 0) + 1,
      eventSequence: this.city.eventSequence,
      presenceAt: this.meta.presenceAt ?? 0,
      playerX: this.playerState.x, playerZ: this.playerState.z
    };
    this.persist(now, false, newEvents);
    return true;
  }

  persist(now = Date.now(), seed = false, newEvents = []) {
    const sql = this.sql;
    const city = this.city;
    const meta = {
      ...city.runtimeState(), version: SAVE_VERSION,
      lastWall: this.meta?.lastWall ?? now,
      worldRevision: this.meta?.worldRevision ?? 0,
      eventSequence: city.eventSequence,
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
      for (const event of newEvents) {
        if (!Number.isSafeInteger(event.sequence) || !['chat','shot','help','clash'].includes(event.kind)) continue;
        const eventId = 'event_' + String(event.sequence).padStart(8, '0');
        this.sql.exec(
          `INSERT OR IGNORE INTO world_events
           (event_id, sequence, event_type, payload_json, created_at, expires_at, processed_at)
           VALUES(?, ?, ?, ?, ?, ?, NULL)`,
          eventId, event.sequence, event.kind, JSON.stringify({
            kind:event.kind, at:event.at, x:event.x, z:event.z, radius:event.radius,
            participants:Array.isArray(event.participants)?event.participants.slice(0,2):[]
          }), now, now + 24 * 60 * 60 * 1000
        );
      }
      this.sql.exec(
        'INSERT OR REPLACE INTO district_meta(meta_key, meta_value) VALUES(?, ?)',
        'citizen_runtime_v1', JSON.stringify(meta)
      );
    });
    this.sql.exec('DELETE FROM memories WHERE expires_at IS NOT NULL AND expires_at <= ?', now);
    this.meta = meta;
  }

  cognitionWitnesses(event) {
    if (!event || !['chat','shot','help','clash'].includes(event.kind)) return [];
    if (event.kind === 'chat' && Array.isArray(event.participants)) {
      return [...new Set(event.participants)]
        .filter(id => Number.isInteger(id) && id >= 0 && id < names.length)
        .slice(0, 2);
    }
    const memoryKinds = event.kind === 'shot'
      ? ['gunfire','harm'] : event.kind === 'help'
        ? ['kindness'] : ['clash'];
    return this.city.citizens
      .filter(citizen => citizen.memory.some(memory =>
        memoryKinds.includes(memory.kind) && Math.abs(memory.at - event.at) <= 2
      ))
      .map(citizen => ({
        id:citizen.id,
        distance:Math.hypot(citizen.x-event.x,citizen.z-event.z)
      }))
      .filter(item => item.distance <= (finite(event.radius) ? event.radius : 24))
      .sort((a,b)=>a.distance-b.distance||a.id-b.id)
      .slice(0,2)
      .map(item=>item.id);
  }

  cognitionContext(citizenNumber, event) {
    if (!Number.isInteger(citizenNumber) || citizenNumber < 0 || citizenNumber >= names.length) return null;
    if (!event || !['chat','shot','help','clash'].includes(event.kind)) return null;
    const citizen = this.city.citizens[citizenNumber];
    const relationships = citizen.friends.slice(0,4).map(id => names[id]);
    const memories = citizen.memory.slice(-5).map(memory => ({
      kind:memory.kind,
      strength:Number(clamp(memory.strength,0,1).toFixed(2)),
      person:memory.who>=0?names[memory.who]??'Unknown':memory.who===-2?'Player':''
    }));
    const playerRelation = typeof event.playerId === 'string'
      ? this.sql.exec(
          'SELECT trust,rapport,interactions FROM player_relationships WHERE player_id = ? AND citizen_id = ? LIMIT 1',
          event.playerId,citizenId(citizenNumber)
        ).toArray()[0] : null;
    return {
      citizen:{name:citizen.name},
      personality:{
        sociable:Number(citizen.traits.sociable.toFixed(2)),
        brave:Number(citizen.traits.brave.toFixed(2)),
        diligent:Number(citizen.traits.diligent.toFixed(2)),
        temper:Number(citizen.traits.temper.toFixed(2))
      },
      needs:{
        hunger:Number(citizen.needs.hunger.toFixed(2)),
        fatigue:Number(citizen.needs.fatigue.toFixed(2)),
        social:Number(citizen.needs.social.toFixed(2)),
        happiness:Number(citizen.needs.happiness.toFixed(2)),
        stress:Number(citizen.needs.stress.toFixed(2)),
        fear:Number(citizen.needs.fear.toFixed(2))
      },
      current:{goal:citizen.goal,activity:citizen.activity},
      friends:relationships,
      recentMemories:memories,
      witnessedEvent:{kind:event.kind,simulationHour:Number(((this.city.time/480*24+7)%24).toFixed(1))}
    };
  }

  applyCognition(citizenNumber, appraisal, sourceEventId, now = Date.now()) {
    if (!Number.isInteger(citizenNumber) || citizenNumber < 0 || citizenNumber >= names.length) return false;
    const normalized = validateCognition(appraisal);
    if (!normalized || typeof sourceEventId !== 'string' || sourceEventId.length > 80) return false;
    const citizen = this.city.citizens[citizenNumber];
    const expiresAt = this.city.time + 180;
    citizen.cognition = {...normalized, expiresAt};
    citizen.revision = Number.isSafeInteger(citizen.revision) ? citizen.revision + 1 : 1;
    const id = citizenId(citizenNumber);
    const json = packCitizen(citizen);
    if (!this.storage || typeof this.storage.transactionSync !== 'function') {
      throw new Error('SQLite transaction API unavailable');
    }
    this.storage.transactionSync(() => {
      this.sql.exec(
        'UPDATE citizens SET payload_json = ?, revision = ?, updated_at = ? WHERE citizen_id = ?',
        json,citizen.revision,now,id
      );
      this.sql.exec(
        `INSERT OR REPLACE INTO citizen_cognition
         (citizen_id, state_json, source_event_id, revision, updated_at)
         VALUES(?, ?, ?, ?, ?)`,
        id,JSON.stringify({...normalized,expiresAt}),sourceEventId,citizen.revision,now
      );
    });
    // Cognitive appraisals are private agent state, not a world snapshot. Leave
    // worldRevision untouched until the next WORLD_DELTA is actually published.
    return true;
  }

  residentInteraction(playerId, targetCitizenId, topic, interactionId, playerX, playerZ, now = Date.now()) {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const citizenMatch = typeof targetCitizenId === 'string'
      ? /^citizen_(00[1-9]|0[1-3]\d|040)$/.exec(targetCitizenId) : null;
    const topics = ['greet','ask_local','ask_work','thanks','challenge'];
    if (!uuid.test(playerId ?? '') || !uuid.test(interactionId ?? '') ||
        !citizenMatch || !topics.includes(topic) ||
        !finite(playerX) || !finite(playerZ) ||
        playerX < -45 || playerX > 45 || playerZ < -6 || playerZ > 160) {
      return {ok:false,code:'invalid_interaction'};
    }

    const prior = this.sql.exec(
      'SELECT player_id,citizen_id,topic,reply,trust_after,rapport_after FROM resident_interactions WHERE interaction_id = ? LIMIT 1',
      interactionId
    ).toArray()[0];
    if (prior) {
      if (prior.player_id !== playerId || prior.citizen_id !== targetCitizenId || prior.topic !== topic) {
        return {ok:false,code:'interaction_replay'};
      }
      const citizen = this.city.citizens[Number(targetCitizenId.slice(-3))-1];
      return {
        ok:true,replayed:true,interactionId,citizenId:targetCitizenId,
        name:citizen?.name ?? names[Number(targetCitizenId.slice(-3))-1],
        line:prior.reply,trust:prior.trust_after,rapport:prior.rapport_after
      };
    }

    const index = Number(targetCitizenId.slice(-3)) - 1;
    const citizen = this.city.citizens[index];
    if (!citizen) return {ok:false,code:'unknown_citizen'};
    const distance = Math.hypot(playerX - citizen.x, playerZ - citizen.z);
    if (distance > 2.8) return {ok:false,code:'too_far'};
    if (citizen.goal === 'flee' || citizen.needs.fear >= .58 || citizen.activity === 'flee') {
      return {ok:false,code:'resident_unavailable'};
    }

    const relation = this.sql.exec(
      'SELECT trust,rapport,last_interaction_at FROM player_relationships WHERE player_id = ? AND citizen_id = ? LIMIT 1',
      playerId,targetCitizenId
    ).toArray()[0] ?? {trust:0,rapport:0,last_interaction_at:0};
    const identity = this.sql.exec(
      'SELECT last_interaction_at FROM player_identities WHERE player_id = ? LIMIT 1',
      playerId
    ).toArray()[0];
    if (!identity) return {ok:false,code:'player_identity'};
    const globalCooldown = finite(identity.last_interaction_at) ? identity.last_interaction_at : 0;
    const citizenCooldown = finite(relation.last_interaction_at) ? relation.last_interaction_at : 0;
    if (now - globalCooldown < 1_200 || now - citizenCooldown < 3_500) {
      return {ok:false,code:'cooldown'};
    }

    const previousTrust = finite(relation.trust) ? clamp(relation.trust,-1,1) : 0;
    const previousRapport = finite(relation.rapport) ? clamp(relation.rapport,0,1) : 0;
    const trustDelta = {greet:.008,ask_local:.006,ask_work:.002,thanks:.025,challenge:-.045}[topic];
    const rapportDelta = {greet:.018,ask_local:.012,ask_work:.006,thanks:.04,challenge:-.035}[topic];
    const trust = Number(clamp(previousTrust + trustDelta,-1,1).toFixed(4));
    const rapport = Number(clamp(previousRapport + rapportDelta,0,1).toFixed(4));
    const line = this.residentReply(citizen,topic,previousTrust,rapport);
    const memory = {
      kind:'chat',at:this.city.time,who:-2,x:citizen.x,z:citizen.z,strength:.5
    };
    const previousMemory = citizen.memory.map(item=>({...item}));
    const previousRevision = citizen.revision;
    const nextSequence = this.city.eventSequence + 1;
    const eventId = 'event_' + String(nextSequence).padStart(8,'0');
    const event = {
      kind:'chat',sequence:nextSequence,x:citizen.x,z:citizen.z,
      at:this.city.time,radius:2.8,participants:[citizen.id]
    };
    const memoryId = targetCitizenId + ':chat:-2';
    const memoryFingerprint = JSON.stringify({
      who:-2,x:memory.x,z:memory.z,simulationTime:memory.at
    });
    try {
      this.city.remember(citizen,memory);
      citizen.revision = Number.isSafeInteger(citizen.revision) ? citizen.revision + 1 : 1;
      const payload = packCitizen(citizen);
      const runtimeMeta = {
        ...this.city.runtimeState(),version:SAVE_VERSION,
        lastWall:this.meta?.lastWall ?? now,
        worldRevision:this.meta?.worldRevision ?? 0,
        eventSequence:nextSequence,
        presenceAt:this.meta?.presenceAt ?? 0,
        playerX:this.meta?.playerX ?? 0,playerZ:this.meta?.playerZ ?? 0
      };
      const memoryPayload = JSON.stringify({
        who:-2,x:memory.x,z:memory.z,strength:
          citizen.memory.find(item=>item.kind==='chat'&&item.who===-2)?.strength ?? memory.strength,
        simulationTime:this.city.time,playerId
      });
      if (!this.storage || typeof this.storage.transactionSync !== 'function') {
        throw new Error('SQLite transaction API unavailable');
      }
      this.storage.transactionSync(() => {
        this.sql.exec(
          'UPDATE citizens SET payload_json = ?, revision = ?, updated_at = ? WHERE citizen_id = ?',
          payload,citizen.revision,now,targetCitizenId
        );
        this.sql.exec(
          `INSERT INTO memories(memory_id,citizen_id,kind,importance,payload_json,occurred_at,created_at,expires_at)
           VALUES(?,?,'chat',?,?,?,?,?)
           ON CONFLICT(memory_id) DO UPDATE SET
             importance=excluded.importance,payload_json=excluded.payload_json,
             occurred_at=excluded.occurred_at,created_at=excluded.created_at,expires_at=excluded.expires_at`,
          memoryId,targetCitizenId,
          citizen.memory.find(item=>item.kind==='chat'&&item.who===-2)?.strength ?? memory.strength,
          memoryPayload,Math.floor(now),now,now+7*24*60*60*1000
        );
        this.sql.exec(
          `INSERT INTO player_relationships(player_id,citizen_id,trust,rapport,interactions,last_interaction_at,revision)
           VALUES(?,?,?,?,1,?,1)
           ON CONFLICT(player_id,citizen_id) DO UPDATE SET
             trust=excluded.trust,rapport=excluded.rapport,
             interactions=player_relationships.interactions+1,
             last_interaction_at=excluded.last_interaction_at,
             revision=player_relationships.revision+1`,
          playerId,targetCitizenId,trust,rapport,now
        );
        this.sql.exec(
          `INSERT INTO resident_interactions(interaction_id,player_id,citizen_id,topic,reply,trust_after,rapport_after,created_at)
           VALUES(?,?,?,?,?,?,?,?)`,
          interactionId,playerId,targetCitizenId,topic,line,trust,rapport,now
        );
        this.sql.exec(
          'UPDATE player_identities SET last_interaction_at = ? WHERE player_id = ?',
          now,playerId
        );
        this.sql.exec(
          `INSERT OR IGNORE INTO world_events(event_id,sequence,event_type,payload_json,created_at,expires_at,processed_at)
           VALUES(?,?,'chat',?,?,?,NULL)`,
          eventId,nextSequence,JSON.stringify({
            kind:'chat',at:event.at,x:event.x,z:event.z,radius:event.radius,
            participants:event.participants,playerId
          }),now,now+24*60*60*1000
        );
        this.sql.exec(
          'INSERT OR REPLACE INTO district_meta(meta_key,meta_value) VALUES(?,?)',
          'citizen_runtime_v1',JSON.stringify(runtimeMeta)
        );
      });
      this.city.emit(event);
      this.meta = runtimeMeta;
      this.memoryCache.set(memoryId,memoryFingerprint);
      return {
        ok:true,replayed:false,interactionId,citizenId:targetCitizenId,
        name:citizen.name,line,trust,rapport
      };
    } catch (error) {
      citizen.memory = previousMemory;
      citizen.revision = previousRevision;
      throw error;
    }
  }

  residentReply(citizen,topic,trust,rapport) {
    const warm = citizen.traits.sociable >= .58;
    const tense = citizen.traits.temper >= .68 || citizen.needs.stress >= .72;
    const wary = trust < -.18 || citizen.needs.fear >= .32;
    const lines = {
      greet: wary
        ? ['I remember the trouble around here. What do you need?','Keep it brief. I have things to do.']
        : warm
          ? ['Hey. Good to see a familiar face around Lantern Row.','Morning. The harbor is busy, but there is always time to talk.']
          : ['Morning. Is there something you need?','Hello. I was just heading back to work.'],
      ask_local: [
        'The market stalls are along the main quay. Watch the tide markers near the lower walk.',
        'Kettle & Static is where people trade news. You will hear more there than at the notice board.'
      ],
      ask_work: [
        'The job board is by the row stalls. The clinic and dock crews post shifts there.',
        'Ask at the board near the bar. Work changes with the tide and the day.'
      ],
      thanks: [
        'You are welcome. Small kindnesses keep this place moving.',
        'No trouble. Look after the people who look after you.'
      ],
      challenge: tense
        ? ['You do not get to decide what I should think.','Easy. I have had enough trouble for one day.']
        : ['I hear you. But I make up my own mind.','That is one way to see it. I am not convinced.']
    };
    const options = lines[topic];
    const choice = (citizen.id + Math.floor(this.city.time*10) + Math.round(rapport*100)) % options.length;
    return options[Math.abs(choice)] + (topic==='greet'&&!wary&&rapport>.25?' It is good you came by again.':'');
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
