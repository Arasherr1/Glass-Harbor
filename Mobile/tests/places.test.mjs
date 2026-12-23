import test from 'node:test'
import assert from 'node:assert/strict'
import {SpatialIndex,districts,places,within,worldBounds} from '../src/sim/places.ts'
import {WorldManager} from '../src/sim/world.ts'
import {aboard,siteKeys} from '../src/sim/layout.ts'
import {fresh,validState} from '../src/sim/state.ts'

test('Every walkable spot belongs to a chunk',()=>{
  const world=new WorldManager(),missing=[]
  let walkable=0
  for(let x=-45;x<=45;x+=.5)for(let z=-6;z<=160;z+=.5){
    if(!aboard(x,z))continue
    walkable++
    if(!world.at({x,z}).length)missing.push([x,z])
  }
  assert.ok(walkable>1000)
  assert.deepEqual(missing.slice(0,5),[])
})

test('Districts and places stay inside the world contract',()=>{
  assert.equal(Object.keys(districts).length,7)
  assert.deepEqual(Object.entries(districts).filter(([,d])=>d.bounds).map(([id])=>id),['lantern-row'])
  const row=districts['lantern-row'].bounds
  assert.ok(within({x:row.west,z:row.south},worldBounds)&&within({x:row.east,z:row.north},worldBounds))
  assert.deepEqual(places.map(p=>p.id),siteKeys)
  for(const place of places)assert.ok(within(place,row)&&place.chunks.length,place.id)
})

test('Spatial lookup matches a full scan, including negative coordinates',()=>{
  const points=[...places,{x:-700,z:-450},{x:700,z:950}],index=new SpatialIndex(points,32)
  const ids=list=>list.map(p=>`${p.x},${p.z}`).sort()
  for(const at of [{x:0,z:0},{x:-20,z:20},{x:5,z:96},{x:-690,z:-440},{x:300,z:300}])
    for(const radius of [0,4,33,120]){
      const scan=points.filter(p=>Math.hypot(p.x-at.x,p.z-at.z)<=radius)
      assert.deepEqual(ids(index.near(at,radius)),ids(scan))
    }
})

// Save migration must respect what already-shipped clients accept.
test('Version 1 saves tolerate an extra block but not new positions or place ids',()=>{
  assert.ok(validState(fresh()))
  assert.ok(validState({...fresh(),world:{district:'drowned-tier',x:-300,z:-200}}))
  assert.ok(!validState({...fresh(),x:-300,z:-200}))
  assert.ok(!validState({...fresh(),pin:'drowned-market'}))
})
