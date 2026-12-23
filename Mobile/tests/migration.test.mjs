import test from 'node:test'
import assert from 'node:assert/strict'
import {Game,fresh,validState} from '../src/sim/game.ts'
import {parseSlot,snapshot,restore,inspectSlot} from '../src/sim/save.ts'
import {WORLD_SAVE_VERSION,defaultWorldSave,migrateState,parseWorldSave,worldConsistent} from '../src/sim/migrate.ts'

// An archived v1 save: exactly what a shipped client wrote, no world block.
const legacySlot = () => {
  const g = new Game()
  g.s.time = 42; g.s.money += 42; g.s.shots = 1; g.s.ammo--
  const slot = snapshot(g)
  for (const s of [slot.state, slot.checkpoint]) delete s.world
  if (slot.dock) delete slot.dock.world
  return slot
}

test('Legacy v1 saves still validate and load unchanged', () => {
  const slot = legacySlot()
  assert.equal(validState(slot.state), true)
  const parsed = parseSlot(JSON.parse(JSON.stringify(slot)))
  assert.ok(parsed)
  assert.equal(parsed.state.time, 42)
})

test('Migration adds a valid world block anchored on the v1 position', () => {
  const block = migrateState(legacySlot().state)
  assert.equal(block.version, WORLD_SAVE_VERSION)
  assert.equal(block.x, 0)
  assert.equal(block.z, 0)
  assert.equal(block.clock, 42)
  assert.equal(block.district, 'lantern-row')
  assert.deepEqual(block.discoveries, [])
  assert.deepEqual(block.factionInfluence, {})
  assert.deepEqual(block.questFlags, {})
})

test('Snapshot writes the block; restore migrates legacy saves in memory', () => {
  const g = new Game()
  g.s.time = 7
  const snap = snapshot(g)
  assert.ok(snap.state.world && snap.checkpoint.world)
  assert.equal(snap.state.world.version, WORLD_SAVE_VERSION)

  const restored = restore(legacySlot(), g.opts)
  assert.equal(restored.s.world.version, WORLD_SAVE_VERSION)
  assert.equal(restored.s.world.x, restored.s.x)
  assert.equal(restored.checkpoint.world.version, WORLD_SAVE_VERSION)
  // Migration must not rewrite the archived v1 fields.
  assert.equal(restored.s.time, 42)
})

test('Expanded positions validate only when the block carries them', () => {
  const base = legacySlot().state
  const expanded = {...base, x: -300, z: -200}
  assert.equal(validState(expanded), false, 'no block: still rejected')
  expanded.world = defaultWorldSave(-300, -200)
  assert.equal(validState(expanded), true, 'agreeing block: accepted')
  const disagreeing = {...base, x: -300, z: -200, world: defaultWorldSave(0, 0)}
  assert.equal(validState(disagreeing), false, 'block must carry the v1 position')
  assert.equal(worldConsistent(expanded), true)
  assert.equal(worldConsistent(disagreeing), false)
})

test('Damaged world blocks never lose the campaign', () => {
  const base = legacySlot().state
  for (const junk of [null, 42, 'x', [], {version: 99}, {version: 1}, {version: 1, x: 'a', z: 0}]) {
    const s = {...base, world: junk}
    assert.equal(validState(s), true, `junk block tolerated: ${JSON.stringify(junk)}`)
    const block = migrateState(s)
    assert.equal(block.version, WORLD_SAVE_VERSION)
    assert.equal(block.x, s.x)
  }
  // Field-level damage falls back per field instead of failing the save.
  const block = parseWorldSave({
    version: 1, x: 5, z: 6, district: 'nope', clock: -3, tideStage: 9, weather: '',
    discoveries: ['ok-id', 'ok-id', 'Bad Id', 7, ''], factionInfluence: {meridian: 250, bad: 'x'},
    questFlags: {met_brine: true, n: 1}
  })
  assert.equal(block.district, 'lantern-row')
  assert.equal(block.clock, 0)
  assert.deepEqual(block.discoveries, ['ok-id'])
  assert.deepEqual(block.factionInfluence, {meridian: 100})
  assert.deepEqual(block.questFlags, {met_brine: true})
})

test('Out-of-world positions stay invalid even with a block', () => {
  const base = legacySlot().state
  const far = {...base, x: 5000, z: 0, world: defaultWorldSave(5000, 0)}
  assert.equal(validState(far), false)
  assert.equal(parseWorldSave({version: 1, x: 5000, z: 0}), null)
})

test('Slot inspection tolerates the block without flagging repair', () => {
  const slot = legacySlot()
  slot.state.world = defaultWorldSave(slot.state.x, slot.state.z, slot.state.time)
  const inspected = inspectSlot(slot)
  assert.ok(inspected)
  assert.equal(inspected.repair, null)
  assert.equal(inspected.value.state.world.version, WORLD_SAVE_VERSION)
})
