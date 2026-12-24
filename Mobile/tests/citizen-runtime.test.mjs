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
