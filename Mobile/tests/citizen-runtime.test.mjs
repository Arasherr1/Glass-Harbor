import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { CitizenRuntime } from '../../worker/citizen-runtime.mjs';

function fixture(now = 1_000_000) {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE district_meta(meta_key TEXT PRIMARY KEY, meta_value TEXT NOT NULL);
    CREATE TABLE citizens(
      citizen_id TEXT PRIMARY KEY, agent_id TEXT NOT NULL UNIQUE, schema_version INTEGER NOT NULL,
      payload_json TEXT NOT NULL, revision INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE relationships(
      citizen_id TEXT NOT NULL, other_citizen_id TEXT NOT NULL, payload_json TEXT NOT NULL,
      revision INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      PRIMARY KEY(citizen_id, other_citizen_id)
    );
    CREATE TABLE memories(
      memory_id TEXT PRIMARY KEY, citizen_id TEXT NOT NULL, kind TEXT NOT NULL,
      importance REAL NOT NULL, payload_json TEXT NOT NULL, occurred_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL, expires_at INTEGER
    );
    CREATE TABLE world_events(
      event_id TEXT PRIMARY KEY, sequence INTEGER NOT NULL UNIQUE, event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER, processed_at INTEGER
    );
    CREATE TABLE citizen_cognition(
      citizen_id TEXT PRIMARY KEY, state_json TEXT NOT NULL, source_event_id TEXT NOT NULL,
      revision INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE player_identities(
      player_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL, last_interaction_at INTEGER NOT NULL DEFAULT 0,
      interaction_day TEXT, interactions_today INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE player_relationships(
      player_id TEXT NOT NULL, citizen_id TEXT NOT NULL, trust REAL NOT NULL DEFAULT 0,
      rapport REAL NOT NULL DEFAULT 0, interactions INTEGER NOT NULL DEFAULT 0,
      last_interaction_at INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(player_id,citizen_id)
    );
    CREATE TABLE resident_interactions(
      interaction_id TEXT PRIMARY KEY, player_id TEXT NOT NULL, citizen_id TEXT NOT NULL,
      topic TEXT NOT NULL, reply TEXT NOT NULL, trust_after REAL NOT NULL,
      rapport_after REAL NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
  `);
  const sql = {
    exec(query, ...values) {
      const statement = db.prepare(query);
      if (statement.columns().length) {
        const rows = statement.all(...values);
        return { toArray: () => rows };
      }
      statement.run(...values);
      return { toArray: () => [] };
    }
  };
  const storage = {
    transactionSync(callback) {
      db.exec('BEGIN');
      try {
        const result = callback();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
  return { db, sql, storage, now };
}

test('server seeds 40 stable independent agent records in the district registry', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  const rows = f.db.prepare('SELECT citizen_id, agent_id, revision FROM citizens ORDER BY citizen_id').all();
  assert.equal(rows.length, 40);
  assert.equal(new Set(rows.map(row => row.citizen_id)).size, 40);
  assert.equal(new Set(rows.map(row => row.agent_id)).size, 40);
  assert.equal(runtime.snapshot().length, 40);
  assert.equal(runtime.status().authorityReady, true);
  assert.equal(runtime.status().npcSimulation, 'running');
});

test('agent memories and relationships survive a runtime reconstruction', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  const [first, second] = runtime.city.citizens;
  first.bonds.set(second.id, .72);
  second.bonds.set(first.id, .72);
  runtime.city.remember(first, {
    kind: 'chat', at: runtime.city.time, who: second.id,
    x: second.x, z: second.z, strength: .85
  });
  runtime.city.remember(second, {
    kind: 'kindness', at: runtime.city.time, who: first.id,
    x: first.x, z: first.z, strength: .65
  });
  assert.equal(runtime.advance(f.now + 1_000), true);

  const before = runtime.snapshot();
  const restarted = new CitizenRuntime(f.sql, f.storage, f.now + 1_100);
  const after = restarted.snapshot();
  assert.equal(after.length, 40);
  assert.equal(after[0].citizenId, before[0].citizenId);
  assert.equal(after[0].agentId, before[0].agentId);
  assert.equal(after[0].revision, before[0].revision);
  assert.equal(restarted.city.citizens[0].bonds.get(1), .72);
  assert.equal(restarted.city.citizens[0].memory.some(memory => memory.kind === 'chat'), true);
  assert.equal(restarted.city.citizens[1].memory.some(memory => memory.kind === 'kindness'), true);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM relationships').get().n, 2);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM memories').get().n, 2);
});

test('server ticks advance the simulation and persist revisions before returning', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  const initialTime = runtime.status().simulationTime;
  const initialRevision = runtime.status().worldRevision;
  assert.equal(runtime.advance(f.now + 1_000), true);
  assert.ok(runtime.status().simulationTime > initialTime);
  assert.equal(runtime.status().worldRevision, initialRevision + 1);
  const saved = JSON.parse(f.db.prepare(
    "SELECT meta_value FROM district_meta WHERE meta_key='citizen_runtime_v1'"
  ).get().meta_value);
  assert.equal(saved.time, runtime.status().simulationTime);
  assert.equal(saved.worldRevision, runtime.status().worldRevision);
});

test('player presence is bounded to playable Lantern Row world coordinates', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  assert.equal(runtime.setPlayerPresence({x:3,z:42,high:true}, f.now + 100), true);
  assert.equal(runtime.playerState.x, 3);
  assert.equal(runtime.playerState.z, 42);
  assert.equal(runtime.setPlayerPresence({x:900,z:42,high:true}, f.now + 200), false);
  assert.equal(runtime.setPlayerPresence({x:3,z:42,high:'yes'}, f.now + 200), false);
});

test('witnessed social events are sequenced and transactionally persisted for reasoning', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  const [first, second] = runtime.city.citizens;
  runtime.city.emit({
    kind:'chat',x:(first.x+second.x)/2,z:(first.z+second.z)/2,
    at:runtime.city.time,radius:3,participants:[first.id,second.id]
  });
  assert.equal(runtime.advance(f.now + 1_000), true);
  const event = f.db.prepare(
    'SELECT event_id, sequence, event_type, payload_json FROM world_events ORDER BY sequence LIMIT 1'
  ).get();
  assert.equal(event.sequence, 1);
  assert.equal(event.event_type, 'chat');
  const payload = JSON.parse(event.payload_json);
  assert.deepEqual(runtime.cognitionWitnesses(payload), [0,1]);
  const context = runtime.cognitionContext(0,payload);
  assert.equal(context.citizen.name, 'Mara');
  assert.equal(context.witnessedEvent.kind, 'chat');
  assert.equal(context.current.goal, first.goal);
});

test('validated model appraisal persists per citizen and only nudges a bounded utility focus', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  const citizen = runtime.city.citizens[0];
  const before = runtime.city.scores(citizen, 19).socialize;
  const worldRevisionBefore = runtime.status().worldRevision;
  const appraisal = {
    focus:'socialize',bias:.18,confidence:1,
    emotion:'curious',reflection:'Mara wants to understand what her neighbour meant.'
  };
  assert.equal(runtime.applyCognition(0,appraisal,'event_00000001',f.now+100),true);
  assert.equal(runtime.status().worldRevision,worldRevisionBefore,
    'private appraisal does not create an unpublished world revision');
  const after = runtime.city.scores(citizen, 19).socialize;
  assert.ok(after-before>.17 && after-before<=.181);
  assert.equal(citizen.cognition.focus,'socialize');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM citizen_cognition').get().n,1);
  const row = f.db.prepare(
    "SELECT payload_json FROM citizens WHERE citizen_id='citizen_001'"
  ).get();
  assert.equal(JSON.parse(row.payload_json).cognition.reflection,appraisal.reflection);
  assert.equal(runtime.applyCognition(0,{...appraisal,focus:'flee'},'event_00000002',f.now+200),false);
});

test('cognitive event sequence survives Durable Object runtime reconstruction', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  runtime.city.emit({
    kind:'chat',x:1,z:1,at:runtime.city.time,radius:3,participants:[0,1]
  });
  runtime.advance(f.now+1_000);
  const first = JSON.parse(f.db.prepare(
    "SELECT meta_value FROM district_meta WHERE meta_key='citizen_runtime_v1'"
  ).get().meta_value);
  assert.equal(first.eventSequence,1);
  const restarted = new CitizenRuntime(f.sql, f.storage, f.now+1_100);
  assert.equal(restarted.city.eventSequence,1);
  assert.equal(restarted.city.events.length,0);
});


test('resident conversations validate proximity and persist isolated per-player trust and history', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  const playerId = '10000000-0000-4000-8000-000000000001';
  const secondPlayerId = '10000000-0000-4000-8000-000000000002';
  for (const id of [playerId,secondPlayerId]) {
    f.db.prepare(
      'INSERT INTO player_identities(player_id,token_hash,created_at,expires_at,last_interaction_at) VALUES(?,?,?,?,0)'
    ).run(id,'a'.repeat(64),f.now,f.now+90*24*60*60*1000);
  }
  const citizen = runtime.city.citizens[0];
  citizen.needs.fear = 0;
  citizen.goal = 'rest';
  const near = {x:citizen.x+.4,z:citizen.z+.4};
  const originalRevision = citizen.revision;
  const originalMemory = JSON.stringify(citizen.memory);
  const originalWorldRevision = runtime.status().worldRevision;
  const firstId = '20000000-0000-4000-8000-000000000001';
  const first = runtime.residentInteraction(
    playerId,'citizen_001','greet',firstId,near.x,near.z,f.now+1_000
  );
  assert.equal(first.ok,true);
  assert.equal(first.replayed,false);
  assert.equal(first.name,'Mara');
  assert.match(first.line,/Morning|Hey/);
  assert.equal(first.trust,.008);
  assert.equal(first.rapport,.018);

  const relation = f.db.prepare(
    "SELECT trust,rapport,interactions,revision FROM player_relationships WHERE player_id=? AND citizen_id='citizen_001'"
  ).get(playerId);
  assert.deepEqual(relation,{trust:.008,rapport:.018,interactions:1,revision:1});
  const history = f.db.prepare(
    'SELECT topic,reply,trust_after,rapport_after,expires_at FROM resident_interactions WHERE interaction_id=?'
  ).get(firstId);
  assert.deepEqual(history,{
    topic:'greet',reply:first.line,trust_after:.008,rapport_after:.018,
    expires_at:f.now+1_000+90*24*60*60*1000
  });
  assert.equal(JSON.stringify(citizen.memory),originalMemory,
    'private per-player conversation must not be written into shared citizen memory');
  assert.equal(citizen.revision,originalRevision);
  assert.equal(runtime.status().worldRevision,originalWorldRevision);

  const duplicate = runtime.residentInteraction(
    playerId,'citizen_001','greet',firstId,near.x,near.z,f.now+1_100
  );
  assert.equal(duplicate.ok,true);
  assert.equal(duplicate.replayed,true);
  assert.equal(duplicate.trust,.008);
  assert.equal(f.db.prepare(
    "SELECT interactions FROM player_relationships WHERE player_id=? AND citizen_id='citizen_001'"
  ).get(playerId).interactions,1);

  const tooFar = runtime.residentInteraction(
    playerId,'citizen_001','thanks','20000000-0000-4000-8000-000000000002',
    near.x+20,near.z,f.now+1_200
  );
  assert.deepEqual(tooFar,{ok:false,code:'too_far'});
  const cooldown = runtime.residentInteraction(
    playerId,'citizen_002','thanks','20000000-0000-4000-8000-000000000003',
    near.x,near.z,f.now+1_500
  );
  assert.deepEqual(cooldown,{ok:false,code:'cooldown'});

  const challenge = runtime.residentInteraction(
    playerId,'citizen_001','challenge','20000000-0000-4000-8000-000000000004',
    near.x,near.z,f.now+5_000
  );
  assert.equal(challenge.ok,true);
  assert.equal(challenge.trust,-.037);
  assert.equal(challenge.rapport,0);
  assert.equal(f.db.prepare(
    "SELECT interactions FROM player_relationships WHERE player_id=? AND citizen_id='citizen_001'"
  ).get(playerId).interactions,2);

  const otherPlayer = runtime.residentInteraction(
    secondPlayerId,'citizen_001','greet','20000000-0000-4000-8000-000000000005',
    near.x,near.z,f.now+7_000
  );
  assert.equal(otherPlayer.ok,true);
  assert.equal(otherPlayer.trust,.008);
  assert.equal(f.db.prepare(
    "SELECT trust FROM player_relationships WHERE player_id=? AND citizen_id='citizen_001'"
  ).get(playerId).trust,-.037);
  assert.equal(f.db.prepare(
    "SELECT trust FROM player_relationships WHERE player_id=? AND citizen_id='citizen_001'"
  ).get(secondPlayerId).trust,.008);
  assert.equal(f.db.prepare(
    "SELECT COUNT(*) AS n FROM resident_interactions WHERE player_id=?"
  ).get(playerId).n,2);
  assert.equal(runtime.status().worldRevision,originalWorldRevision);
});

test('resident conversations reject fleeing or highly frightened citizens and invalid identities', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  const playerId = '10000000-0000-4000-8000-000000000001';
  f.db.prepare(
    'INSERT INTO player_identities(player_id,token_hash,created_at,expires_at,last_interaction_at) VALUES(?,?,?,?,0)'
  ).run(playerId,'a'.repeat(64),f.now,f.now+90*24*60*60*1000);
  const citizen = runtime.city.citizens[0];
  citizen.needs.fear = .8;
  citizen.goal = 'flee';
  assert.deepEqual(runtime.residentInteraction(
    playerId,'citizen_001','greet','20000000-0000-4000-8000-000000000001',
    citizen.x,citizen.z,f.now+1_000
  ),{ok:false,code:'resident_unavailable'});
  assert.deepEqual(runtime.residentInteraction(
    'not-a-player','citizen_001','greet','20000000-0000-4000-8000-000000000002',
    citizen.x,citizen.z,f.now+2_000
  ),{ok:false,code:'invalid_interaction'});
});

test('resident interaction daily cap is enforced per anonymous player identity', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  const playerId = '10000000-0000-4000-8000-000000000001';
  const now = f.now + 2_000;
  const day = new Date(now).toISOString().slice(0,10);
  f.db.prepare(
    'INSERT INTO player_identities(player_id,token_hash,created_at,expires_at,last_interaction_at,interaction_day,interactions_today) VALUES(?,?,?,?,0,?,100)'
  ).run(playerId,'a'.repeat(64),f.now,f.now+90*24*60*60*1000,day);
  const citizen = runtime.city.citizens[0];
  citizen.needs.fear = 0;
  citizen.goal = 'rest';
  assert.deepEqual(runtime.residentInteraction(
    playerId,'citizen_001','greet','20000000-0000-4000-8000-000000000009',
    citizen.x,citizen.z,now
  ),{ok:false,code:'daily_limit'});
});
