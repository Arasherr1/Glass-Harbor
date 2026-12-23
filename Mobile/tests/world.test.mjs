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
  assert.ok(dorm.evicted.includes('lantern-ward')||dorm.evicted.includes('lantern-drydock'),
    'non-persistent annex chunks evict when the player leaves')
  assert.ok(!dorm.evicted.includes('lantern-core')&&!dorm.evicted.includes('lantern-market')&&
    !dorm.evicted.includes('lantern-clinic')&&!dorm.evicted.includes('lantern-garden'),
    'persistent story chunks are retained, not evicted')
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

test('Nearby chunks queue behind the active set instead of loading all at once',()=>{
  const world=new WorldManager()
  // At the market the Ward Nine and Dry Dock annexes are the next-nearest
  // chunks inside their streaming radius, ahead of core and clinic.
  const snap=world.update({x:0,z:46},1,2)
  assert.equal(snap.active.length,1)
  assert.ok(snap.active.includes('lantern-market'))
  assert.deepEqual([...snap.queued].sort(),['lantern-drydock','lantern-ward'])
})

test('Only queued chunks can be promoted; stale activations are refused',()=>{
  const world=new WorldManager()
  world.update({x:0,z:46},1,2)
  const queued=world.chunks.find(c=>c.state==='queued')
  assert.ok(queued)
  assert.equal(world.activate(queued.id),true)
  assert.equal(queued.state,'active')
  assert.equal(world.activate(queued.id),false,'already active')
  const dormant=world.chunks.find(c=>c.state==='dormant')
  assert.ok(dormant)
  assert.equal(world.activate(dormant.id),false,'dormant chunks must stream in via update()')
  assert.equal(world.activate('no-such-chunk'),false)
})

test('Persistent story chunks demote to queued, never to dormant, once streamed in',()=>{
  const world=new WorldManager()
  world.update({x:0,z:10})
  const core=world.chunks.find(c=>c.id==='lantern-core')
  assert.equal(core.state,'active')
  world.update({x:-20,z:20})
  const drydock=world.chunks.find(c=>c.id==='lantern-drydock')
  assert.equal(drydock.state,'active')
  const far=world.update({x:0,z:140},1)
  assert.equal(core.state,'queued','Oyelaran/Varga chunk stays resident')
  assert.ok(!far.evicted.includes('lantern-core'))
  assert.ok(far.evicted.includes('lantern-drydock'),'non-persistent chunks still evict')
})

test('Queue bounds hold at every position along the quay',()=>{
  const world=new WorldManager()
  for(let z=-6;z<=160;z+=4){
    const snap=world.update({x:0,z},3,2)
    assert.ok(snap.active.length<=3,`active bound at z=${z}`)
    assert.ok(snap.queued.length<=5,`queue bound at z=${z}: ${snap.queued}`)
    assert.equal(snap.active.length+snap.queued.length+snap.dormant.length,7)
  }
})

test('Promotion fills free active slots only with nearby queued chunks',()=>{
  const world=new WorldManager()
  world.update({x:0,z:46},1,2)
  assert.equal(world.chunks.filter(c=>c.state==='active').length,1)
  world.promote({x:0,z:46},3)
  assert.equal(world.chunks.filter(c=>c.state==='active').length,3)
  assert.ok(world.chunks.some(c=>c.id==='lantern-ward'&&c.state==='active'))
  assert.ok(world.chunks.some(c=>c.id==='lantern-drydock'&&c.state==='active'))
})

test('Promotion never resurrects retained chunks the player has left behind',()=>{
  const world=new WorldManager()
  world.update({x:0,z:10})
  world.update({x:0,z:140},1)
  const core=world.chunks.find(c=>c.id==='lantern-core')
  assert.equal(core.state,'queued')
  world.promote({x:0,z:140},3)
  assert.equal(core.state,'queued','far retained chunks stay queued')
})

test('Stale queued requests are cancelled when the player moves away',()=>{
  const world=new WorldManager()
  world.update({x:0,z:46},1,2)
  const ward=world.chunks.find(c=>c.id==='lantern-ward')
  assert.equal(ward.state,'queued')
  const far=world.update({x:0,z:140},1)
  assert.equal(ward.state,'dormant')
  assert.ok(far.evicted.includes('lantern-ward'))
  assert.equal(world.activate('lantern-ward'),false,'a cancelled load must not complete')
  assert.equal(ward.state,'dormant')
})


test('Chunk metadata rejects malformed bounds, budgets, ids and duplicate identities',()=>{
  const base={...lanternRowChunks[0],state:'dormant'}
  assert.ok(validateChunk(base))
  assert.ok(!validateChunk({...base,id:'Bad ID'}))
  assert.ok(!validateChunk({...base,bounds:{...base.bounds,east:base.bounds.west}}))
  assert.ok(!validateChunk({...base,streamingRadius:NaN}))
  assert.ok(!validateChunk({...base,memory:{...base.memory,textureBytes:-1}}))
  assert.ok(!validateChunk({...base,persistent:['rook','rook']}))
  assert.throws(()=>new WorldManager([base,{...base}]),/Duplicate world chunk id/)
})
