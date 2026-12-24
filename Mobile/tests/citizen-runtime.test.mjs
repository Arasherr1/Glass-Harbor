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
      player_id TEXT NOT NULL, citizen_id TEXT NOT NULL,
      trust REAL NOT NULL DEFAULT 0, rapport REAL NOT NULL DEFAULT 0,
      interactions INTEGER NOT NULL DEFAULT 0, last_interaction_at INTEGER NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player_id,citizen_id)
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

test('resident conversations persist per-player trust without changing shared citizen memory', () => {
  const f = fixture();
  const runtime = new CitizenRuntime(f.sql, f.storage, f.now);
  const playerA = 'd28f9d48-b2eb-4f1b-9a5b-1476c30f3a92';
  const playerB = '1b8e2a4c-51d2-4be8-9f65-d7f67b36e221';
  for (const playerId of [playerA,playerB]) {
    f.sql.exec(
      'INSERT INTO player_identities(player_id,token_hash,created_at,expires_at,last_interaction_at) VALUES(?,?,?,?,?)',
      playerId,'a'.repeat(64),f.now,f.now+90*24*60*60*1000,0
    );
  }
  const citizen=runtime.city.citizens[0];
  citizen.needs.fear=0;
  citizen.goal='rest';
  const position={x:citizen.x,z:citizen.z};
  const originalMemory=JSON.stringify(citizen.memory);
  const originalRevision=citizen.revision;
  const originalEventSequence=runtime.city.eventSequence;
  const originalWorldRevision=runtime.status().worldRevision;
  const interactionId='bc211b84-9bb4-4a0e-a12b-3af6fa2d84ae';

  const first=runtime.residentInteraction(
    playerA,'citizen_001','greet',interactionId,position.x,position.z,f.now+5_000
  );
  assert.equal(first.ok,true);
  assert.equal(first.replayed,false);
  assert.equal(first.name,citizen.name);
  assert.equal(first.trust,.008);
  assert.equal(first.rapport,.018);
  assert.equal(JSON.stringify(citizen.memory),originalMemory);
  assert.equal(citizen.revision,originalRevision);
  assert.equal(runtime.city.eventSequence,originalEventSequence);
  assert.equal(runtime.status().worldRevision,originalWorldRevision);

  const relationA={...f.db.prepare(
    'SELECT trust,rapport,interactions,revision FROM player_relationships WHERE player_id=? AND citizen_id=?'
  ).get(playerA,'citizen_001')};
  assert.deepEqual(relationA,{trust:.008,rapport:.018,interactions:1,revision:1});
  const saved={...f.db.prepare(
    'SELECT topic,reply,trust_after,rapport_after,created_at,expires_at FROM resident_interactions WHERE interaction_id=?'
  ).get(interactionId)};
  assert.deepEqual(saved,{
    topic:'greet',reply:first.line,trust_after:.008,rapport_after:.018,
    created_at:f.now+5_000,expires_at:f.now+5_000+90*24*60*60*1000
  });

  const replay=runtime.residentInteraction(
    playerA,'citizen_001','greet',interactionId,position.x,position.z,f.now+5_500
  );
  assert.equal(replay.ok,true);
  assert.equal(replay.replayed,true);
  assert.equal(replay.line,first.line);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM resident_interactions').get().n,1);
  assert.equal(f.db.prepare('SELECT interactions FROM player_relationships WHERE player_id=? AND citizen_id=?')
    .get(playerA,'citizen_001').interactions,1);

  const playerBReply=runtime.residentInteraction(
    playerB,'citizen_001','greet','5c83ef21-bf5d-4bb7-9c0e-1c8b6a3e8421',
    position.x,position.z,f.now+7_000
  );
  assert.equal(playerBReply.ok,true);
  assert.equal(playerBReply.trust,.008);
  assert.equal(f.db.prepare('SELECT trust FROM player_relationships WHERE player_id=? AND citizen_id=?')
    .get(playerA,'citizen_001').trust,.008);
  assert.equal(f.db.prepare('SELECT trust FROM player_relationships WHERE player_id=? AND citizen_id=?')
    .get(playerB,'citizen_001').trust,.008);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM resident_interactions WHERE player_id=?')
    .get(playerA).n,1);

  const tooFar=runtime.residentInteraction(
    playerA,'citizen_001','thanks','5c83ef21-bf5d-4bb7-9c0e-1c8b6a3e8422',
    position.x+20,position.z,f.now+8_000
  );
  assert.deepEqual(tooFar,{ok:false,code:'too_far'});
  const cooldown=runtime.residentInteraction(
    playerA,'citizen_002','ask_local','5c83ef21-bf5d-4bb7-9c0e-1c8b6a3e8423',
    runtime.city.citizens[1].x,runtime.city.citizens[1].z,f.now+5_600
  );
  assert.deepEqual(cooldown,{ok:false,code:'cooldown'});
});

test('resident conversations reject stale identities, fear and expired history', () => {
  const f=fixture();
  const runtime=new CitizenRuntime(f.sql,f.storage,f.now);
  const playerId='d28f9d48-b2eb-4f1b-9a5b-1476c30f3a92';
  f.sql.exec(
    'INSERT INTO player_identities(player_id,token_hash,created_at,expires_at,last_interaction_at) VALUES(?,?,?,?,?)',
    playerId,'a'.repeat(64),f.now,f.now+90*24*60*60*1000,0
  );
  const citizen=runtime.city.citizens[0];
  citizen.needs.fear=.8;
  citizen.goal='flee';
  assert.deepEqual(runtime.residentInteraction(
    playerId,'citizen_001','greet','bc211b84-9bb4-4a0e-a12b-3af6fa2d84af',
    citizen.x,citizen.z,f.now+5_000
  ),{ok:false,code:'resident_unavailable'});
  const expired=runtime.residentInteraction(
    playerId,'citizen_001','greet','bc211b84-9bb4-4a0e-a12b-3af6fa2d84b0',
    citizen.x,citizen.z,f.now+100*24*60*60*1000
  );
  assert.deepEqual(expired,{ok:false,code:'player_identity'});
});

test('resident interaction counter increments once and resets by UTC day', () => {
  const f=fixture();
  const runtime=new CitizenRuntime(f.sql,f.storage,f.now);
  const playerId='a2c84f71-df4a-4f70-b2d8-0a1d5d35d901';
  f.sql.exec(
    'INSERT INTO player_identities(player_id,token_hash,created_at,expires_at,last_interaction_at) VALUES(?,?,?,?,?)',
    playerId,'b'.repeat(64),f.now,f.now+90*24*60*60*1000,0
  );
  const citizen=runtime.city.citizens[0];
  citizen.needs.fear=0;
  citizen.goal='rest';
  const firstNow=f.now+5_000;
  const first=runtime.residentInteraction(
    playerId,'citizen_001','greet','a2c84f71-df4a-4f70-b2d8-0a1d5d35d902',
    citizen.x,citizen.z,firstNow
  );
  assert.equal(first.ok,true);
  const afterFirst={...f.db.prepare(
    'SELECT interaction_day,interactions_today FROM player_identities WHERE player_id=?'
  ).get(playerId)};
  assert.deepEqual(afterFirst,{
    interaction_day:new Date(firstNow).toISOString().slice(0,10),
    interactions_today:1
  });

  // The next UTC day resets the day counter (the daily cap remains a per-day cap).
  const nextDay=Date.UTC(
    new Date(firstNow).getUTCFullYear(),
    new Date(firstNow).getUTCMonth(),
    new Date(firstNow).getUTCDate()+1
  )+5_000;
  const second=runtime.residentInteraction(
    playerId,'citizen_001','thanks','a2c84f71-df4a-4f70-b2d8-0a1d5d35d903',
    citizen.x,citizen.z,nextDay
  );
  assert.equal(second.ok,true);
  const afterSecond={...f.db.prepare(
    'SELECT interaction_day,interactions_today FROM player_identities WHERE player_id=?'
  ).get(playerId)};
  assert.deepEqual(afterSecond,{
    interaction_day:new Date(nextDay).toISOString().slice(0,10),
    interactions_today:1
  });
});

test('expired idempotency keys can be reused only after their retention deadline', () => {
  const f=fixture();
  const runtime=new CitizenRuntime(f.sql,f.storage,f.now);
  const playerId='a2c84f71-df4a-4f70-b2d8-0a1d5d35d911';
  f.sql.exec(
    'INSERT INTO player_identities(player_id,token_hash,created_at,expires_at,last_interaction_at) VALUES(?,?,?,?,?)',
    playerId,'b'.repeat(64),f.now,f.now+200*24*60*60*1000,0
  );
  const citizen=runtime.city.citizens[0];
  citizen.needs.fear=0;
  citizen.goal='rest';
  const interactionId='a2c84f71-df4a-4f70-b2d8-0a1d5d35d912';
  const firstAt=f.now+5_000;
  assert.equal(runtime.residentInteraction(
    playerId,'citizen_001','greet',interactionId,citizen.x,citizen.z,firstAt
  ).ok,true);
  const secondAt=firstAt+91*24*60*60*1000;
  const second=runtime.residentInteraction(
    playerId,'citizen_001','thanks',interactionId,citizen.x,citizen.z,secondAt
  );
  assert.equal(second.ok,true);
  assert.equal(second.replayed,false);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM resident_interactions WHERE interaction_id=?')
    .get(interactionId).n,1);
});

test('resident interaction quota is capped at 100 per UTC day per player', () => {
  const f=fixture();
  const runtime=new CitizenRuntime(f.sql,f.storage,f.now);
  const playerId='d28f9d48-b2eb-4f1b-9a5b-1476c30f3a92';
  const now=f.now+5_000;
  const day=new Date(now).toISOString().slice(0,10);
  f.sql.exec(
    'INSERT INTO player_identities(player_id,token_hash,created_at,expires_at,last_interaction_at,interaction_day,interactions_today) VALUES(?,?,?,?,?,?,?)',
    playerId,'a'.repeat(64),f.now,f.now+90*24*60*60*1000,0,day,100
  );
  const citizen=runtime.city.citizens[0];
  citizen.needs.fear=0;
  citizen.goal='rest';
  assert.deepEqual(runtime.residentInteraction(
    playerId,'citizen_001','greet','bc211b84-9bb4-4a0e-a12b-3af6fa2d84b1',
    citizen.x,citizen.z,now
  ),{ok:false,code:'daily_limit'});
});

