import test from 'node:test'
import assert from 'node:assert/strict'
import {Game,fresh,makeDrone,emptyInput,validState} from '../src/sim/game.ts'
import {bearing,blocked,clearLine,dist} from '../src/sim/layout.ts'
import {findBody,plan} from '../src/sim/tactics.ts'

const arena=(drones,over={})=>new Game({...fresh(),job:true,path:0,lifted:true,intel:'hack',cargo:true,x:0,z:111,drones,...over})
const fighting=d=>Object.assign(d,{alert:1,search:20,lastX:0,lastZ:111})

test('A second guard leaves the front and takes a side angle with a clear shot',()=>{
  const g=arena([makeDrone(4,0,121,'Guard'),makeDrone(18,.4,122,'Guard')])
  const [,flank]=g.s.drones.map(fighting)
  const spot=plan(g,flank,1/30,dist(g.s,flank),true)
  assert.ok(spot,'flanker has somewhere to go')
  assert.ok(Math.abs(Math.atan2(spot.x-g.s.x,spot.z-g.s.z))>.5,'off the frontal line')
  assert.ok(clearLine(g.s,spot,g.eye,flank.height))
  assert.equal(blocked(spot.x,spot.z,g.s,.34),false)
  const lone=arena([makeDrone(4,0,121,'Guard')])
  const alone=plan(lone,fighting(lone.s.drones[0]),1/30,10,true)
  assert.ok(!alone||alone.speed===1.8,'a lone guard does not flank')
})
test('A wounded guard picks low cover that hides the legs and still allows a shot',()=>{
  const g=arena([makeDrone(4,-1,110.5,'Guard')],{x:-2.4,z:100})
  const d=fighting(g.s.drones[0]);d.hp=40
  const spot=plan(g,d,1/30,dist(g.s,d),true)
  assert.ok(spot)
  assert.equal(clearLine(g.s,spot,g.eye,d.height),true)
  assert.equal(clearLine(g.s,spot,g.eye,.45),false)
})
test('Searchers check the last sighting and then spread out',()=>{
  const g=arena([makeDrone(4,0,121,'Guard'),makeDrone(18,0,121,'Guard')])
  const [a,b]=g.s.drones.map(d=>Object.assign(d,{alert:.7,search:20,lastX:0,lastZ:121}))
  const p=plan(g,a,1/30,10,false),q=plan(g,b,1/30,10,false)
  assert.ok(dist(p,{x:0,z:121})>1.5)
  assert.ok(dist(p,q)>1,'different bearings')
})
test('A patrol that sees a fallen ally starts searching, once',()=>{
  const g=arena([makeDrone(4,0,121,'Guard'),makeDrone(18,0,117,'Guard')],{z:100})
  const [d,body]=g.s.drones;body.hp=0;d.yaw=bearing(d,body)
  findBody(g,d)
  assert.equal(d.search,15);assert.equal(d.lastZ,117)
  d.search=0;findBody(g,d)
  assert.equal(d.search,0)
})
test('Story difficulty keeps the simple behavior and squad fights stay on walkable ground',()=>{
  const squad=()=>[makeDrone(4,0,121,'Guard'),makeDrone(18,1,122,'Guard'),makeDrone(20,-1,122,'Scrapper')]
  const easy=arena(squad());easy.opts={...easy.opts,story:true}
  assert.equal(plan(easy,fighting(easy.s.drones[1]),1/30,11,true),null)
  const g=arena(squad());g.opts={...g.opts,unlimited:true}
  g.s.drones.forEach(fighting)
  for(let i=0;i<600&&!g.scene;i++){
    g.s.hp=100
    g.tick(1/30,emptyInput())
    for(const d of g.s.drones){
      assert.equal(blocked(d.x,d.z,g.s,.27),false,'inside cover '+d.id)
      assert.ok(dist(d,d.anchor)<20)
    }
  }
  assert.ok(validState(g.s))
})
