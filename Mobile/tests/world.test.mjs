import test from 'node:test'
import assert from 'node:assert/strict'
import {WorldManager,chunkDistance,lanternRowChunks,validateChunk} from '../src/sim/world.ts'
import {Game,emptyInput} from '../src/sim/game.ts'

test('Lantern Row chunks form a bounded, validated streaming pilot',()=>{
  assert.equal(lanternRowChunks.length,7)
  assert.equal(new Set(lanternRowChunks.map(chunk=>chunk.id)).size,lanternRowChunks.length)
  for(const chunk of lanternRowChunks)assert.ok(validateChunk(chunk),chunk.id)
  assert.ok(lanternRowChunks.every(chunk=>chunk.district==='lantern-row'))
})

test('Distance activation and eviction are bounded and deterministic',()=>{
  const world=new WorldManager()
  const opening=world.update({x:0,z:10})
  assert.ok(opening.active.includes('lantern-core'))
  assert.equal(opening.queued.length,0)
  const market=world.update({x:0,z:46},3)
  assert.ok(market.active.length<=3)
  assert.ok(market.active.includes('lantern-market'))
  const dorm=world.update({x:0,z:140},1)
  assert.equal(dorm.active.length,1)
  assert.ok(dorm.active.includes('lantern-dock'))
  assert.ok(dorm.evicted.includes('lantern-core')||dorm.evicted.includes('lantern-market')||
    dorm.evicted.includes('lantern-clinic')||dorm.evicted.includes('lantern-garden'))
})

test('Chunk edges and annexes use the existing metre coordinate convention',()=>{
  const core=lanternRowChunks[0]
  assert.equal(chunkDistance({x:0,z:10},core),0)
  assert.ok(chunkDistance({x:100,z:10},core)>30)
  assert.ok(chunkDistance({x:0,z:-20},core)>10)
  const world=new WorldManager()
  assert.ok(world.at({x:3,z:12}).some(chunk=>chunk.id==='lantern-core'))
  assert.ok(world.at({x:-20,z:20}).some(chunk=>chunk.id==='lantern-drydock'))
  assert.equal(world.at({x:-20,z:-20}).length,0)
})

test('The game owns a world manager while existing saves and ticks remain valid',()=>{
  const g=new Game()
  assert.ok(g.world.at(g.s).every(chunk=>chunk.state==='dormant'||chunk.state==='queued'||chunk.state==='active'))
  g.s.job=true
  g.s.path=0
  g.s.z=46
  g.tick(1/30,emptyInput())
  assert.ok(g.world.chunks.some(chunk=>chunk.id==='lantern-market'&&
    (chunk.state==='queued'||chunk.state==='active')))
  assert.equal(typeof g.world.update, 'function')
})
