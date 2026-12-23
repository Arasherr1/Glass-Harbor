import test from 'node:test'
import assert from 'node:assert/strict'
import {WorldManager,chunkDistance,lanternRowChunks,validateChunk} from '../src/sim/world.ts'
import {Game,emptyInput} from '../src/sim/game.ts'
import {ChunkStreamer} from '../src/render/chunk-streamer.ts'

test('Lantern Row chunks form a bounded, validated streaming pilot',()=>{
  assert.equal(lanternRowChunks.length,5)
  assert.equal(new Set(lanternRowChunks.map(chunk=>chunk.id)).size,lanternRowChunks.length)
  for(const chunk of lanternRowChunks)assert.ok(validateChunk(chunk),chunk.id)
  assert.ok(lanternRowChunks.every(chunk=>chunk.district==='lantern-row'))
})

test('Distance activation and eviction are bounded and deterministic',()=>{
  const world=new WorldManager()
  const opening=world.update({x:0,z:10})
  assert.ok(opening.queued.includes('lantern-core'))
  assert.ok(!opening.queued.includes('lantern-market'))
  const market=world.update({x:0,z:46},3)
  assert.ok(market.active.length<=3)
  assert.ok(market.queued.includes('lantern-market'))
  const dock=world.update({x:0,z:140},1)
  assert.equal(dock.queued.length,1)
  assert.ok(dock.queued.includes('lantern-dock'))
})

test('Chunk edges and annexes use the existing metre coordinate convention',()=>{
  const core=lanternRowChunks[0]
  assert.equal(chunkDistance({x:0,z:10},core),0)
  assert.ok(chunkDistance({x:100,z:10},core)>30)
  assert.ok(chunkDistance({x:0,z:-20},core)>10)
  const world=new WorldManager()
  assert.ok(world.at({x:3,z:12}).some(chunk=>chunk.id==='lantern-core'))
  assert.ok(world.at({x:-20,z:20}).length===0)
})

test('The game owns a world manager while existing saves and ticks remain valid',()=>{
  const g=new Game()
  assert.ok(g.world.at(g.s).some(chunk=>chunk.id==='lantern-core'&&chunk.state==='queued'))
  g.s.job=true
  g.s.path=0
  g.s.z=46
  g.tick(1/30,emptyInput())
  assert.ok(g.world.chunks.some(chunk=>chunk.id==='lantern-market'&&
    (chunk.state==='queued'||chunk.state==='active')))
  assert.equal(typeof g.world.update, 'function')
})

test('Stale in-flight chunk loads are cancelled and cannot activate after traversal',async()=>{
  const world=new WorldManager()
  world.update({x:0,z:45},1)
  let finish
  const removed=[]
  const streamer=new ChunkStreamer(world,(id,signal)=>new Promise(resolve=>{
    finish=()=>resolve()
    signal.addEventListener('abort',()=>resolve(),{once:true})
  }),id=>removed.push(id),()=>{})
  streamer.sync()
  await Promise.resolve()
  assert.equal(world.snapshot().loading[0],'lantern-market')
  world.update({x:0,z:140},1)
  streamer.sync()
  finish()
  await Promise.resolve()
  await Promise.resolve()
  assert.ok(removed.includes('lantern-market'))
  assert.ok(!world.snapshot().active.includes('lantern-market'))
  streamer.dispose()
})

test('Chunk loading follows authored priority and limits work to one pending load',async()=>{
  const chunks=lanternRowChunks.map(chunk=>({...chunk,priority:chunk.id==='lantern-core'?1:chunk.priority}))
  const world=new WorldManager(chunks)
  world.update({x:0,z:45},3)
  const loaded=[]
  const streamer=new ChunkStreamer(world,async id=>{loaded.push(id)},()=>{},()=>{})
  await streamer.prepare()
  assert.equal(loaded[0],'lantern-market')
  assert.ok(world.snapshot().active.length<=3)
  assert.ok(world.snapshot().active.includes('lantern-market'))
  streamer.dispose()
})
