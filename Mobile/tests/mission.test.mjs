import test from 'node:test'
import assert from 'node:assert/strict'
import {Game, fresh, copy, sync, validState} from '../src/sim/game.ts'
import {sites,siteKeys,blocked,clearLine,dist,path} from '../src/sim/layout.ts'
import {parseSlot,snapshot} from '../src/sim/save.ts'
import {step,visit,shoot,dock,depart,roundTrip} from './helpers.mjs'

// Independent flood fill of the real collision grid. Every location should
// have a walkable point in interaction range and line of sight.
function reachable(s){
  const q=[{x:0,z:0}],seen=new Set()
  for(let i=0;i<q.length;i++){
    const p=q[i]
    for(const [dx,dz] of [[.5,0],[-.5,0],[0,.5],[0,-.5]]){
      const x=p.x+dx,z=p.z+dz,id=x+','+z
      if(seen.has(id)||blocked(x,z,s))continue
      seen.add(id);q.push({x,z})
    }
  }
  return k=>q.some(p=>dist(p,sites[k])<=2.4&&clearLine(p,sites[k],1.78,1.9))
}
test('All 39 sites have walkable approaches. Gates and high water keep their boundaries.',()=>{
  const s=fresh()
  const has=reachable(s)
  assert.ok(has('bar')&&has('lift')&&!has('lock'))
  Object.assign(s,{job:true,lifted:true})
  const market=reachable(s)
  assert.ok(market('lock')&&market('pylon')&&!market('case'))
  s.intel='talk'
  const clinic=reachable(s)
  assert.ok(clinic('case')&&!clinic('call'))
  s.cargo=true
  const bridge=reachable(s)
  assert.ok(bridge('call')&&!bridge('dock'))
  s.contact='pylon'
  const pier=reachable(s)
  assert.ok(pier('dock')&&!pier('exit'))
  s.ending='deliver'
  assert.equal(siteKeys.length,39)
  for(const high of [true,false]){
    s.high=high
    const open=reachable(s)
    for(const k of siteKeys){
      const reachable=k!=='echo2'||!high
      assert.equal(open(k),reachable,k)
      if(reachable){
        const p=path(s,sites[k],s).at(-1)
        assert.ok(p&&dist(p,sites[k])<2.4&&clearLine(p,sites[k],1.78,1.9),k)
      }
    }
  }
})
test('Origin, offer and lift are required. A change cannot drown the player.',()=>{
  const g=new Game()
  step(g,9,{forward:1})
  assert.ok(g.s.z<=28.7)
  visit(g,'bar')
  assert.equal(g.scene,'path')
  const t=g.s.time;step(g,2)
  assert.equal(t,g.s.time)
  g.decide('runner');assert.equal(g.scene,'bar')
  g.decide('lie');assert.equal(g.s.shield,35)
  visit(g,'lift','ride')
  visit(g,'lock','wait')
  assert.ok(!g.s.high)
  visit(g,'echo2')
  g.s.tide=359.99;step(g,.1)
  assert.ok(!g.s.high)
  visit(g,'pylon','trust')
  assert.ok(g.s.high)
  assert.equal(sync(g.s),2)
})
test('Sparrow hits an exposed sentry. Reload conserves ammunition.',()=>{
  const g=depart()
  g.fire();assert.equal(g.s.ammo,12,'during lift transfer')
  step(g,1.2)
  Object.assign(g.s,{x:2.95,z:39,yaw:0})
  const d=g.aim()
  assert.equal(d?.id,1)
  g.fire()
  assert.equal(g.s.ammo,11);assert.equal(d.hp,58)
  step(g,.97,{shooting:true})
  assert.equal(g.s.kills,1)
  const total=g.s.reserve+g.s.ammo
  g.load();step(g,1.1)
  assert.equal(g.s.ammo,12);assert.equal(total,g.s.ammo+g.s.reserve)
  assert.ok(!clearLine({x:-5,z:48},{x:4,z:48}))
})
test('Scanning, hacking, interrupt on damage and automatic reload recovery',()=>{
  const g=depart('union')
  Object.assign(g.s,{x:2.95,z:39,yaw:0})
  const d=g.s.drones[0]
  g.pulse();assert.equal(g.signal(),null,'the foreground guard covers the switch')
  g.hack();assert.equal(g.hacking,d)
  assert.equal(g.s.bw,80)
  g.damage(d);assert.equal(g.hacking,null)
  g.hack('blind');step(g,1.2)
  assert.ok(d.blind>5);assert.equal(g.s.hacks,1)
  g.s.ammo=0;g.s.reserve=0;step(g,4.5)
  assert.equal(g.s.ammo,12)
})
test('Fatal damage freezes the game. Retry restores a healthy checkpoint.',()=>{
  const g=depart()
  const save=copy(g.checkpoint)
  Object.assign(g.s,{z:45,x:3})
  step(g,50)
  assert.equal(g.scene,'down')
  const before=g.s.time
  step(g,1);assert.equal(g.s.time,before)
  g.revive();assert.equal(g.s.z,save.z);assert.equal(g.s.hp,100)
})
test('A hostile courier is locked out of both alternatives but can deliver and escape.',()=>{
  const g=depart('union','lie')
  visit(g,'card','steal')
  visit(g,'case')
  assert.equal(g.scene,'guarded')
  g.decide('fight')
  step(g,1/30,{quiet:true})
  g.use()
  assert.equal(g.scene,'case')
  g.decide('kill');g.decide('open')
  visit(g,'call')
  assert.equal(g.scene,'intercept')
  g.decide('antenna')
  assert.equal(g.objective().key,'antenna')
  g.heal()
  visit(g,'antenna','relay')
  g.heal()
  assert.equal(g.s.cleanLine,true)
  assert.ok(g.s.drones.filter(d=>d.id===4||d.id===5).every(d=>d.blind===20))
  visit(g,'rest','rest')
  visit(g,'call','varga')
  visit(g,'dock')
  for(const answer of ['free','destroy']){
    g.decide(answer);assert.equal(g.scene,'dock')
    assert.equal(g.s.ending,null)
  }
  g.decide('deliver');visit(g,'exit')
  assert.equal(g.scene,'end');assert.ok(g.s.complete)
  const loaded=roundTrip(g)
  assert.equal(loaded.scene,'end')
  loaded.rewind();assert.equal(loaded.scene,'dock')
  assert.equal(loaded.s.ending,null)
})
test('Walk to the dock, repel Tidewatch, rewind, then defend Pylon for all seven waves.',()=>{
  let g=dock()
  assert.ok(sync(g.s)>=3)
  g.decide('destroy')
  assert.equal(g.awake.filter(d=>d.id>=30).length,2)
  shoot(g,30)
  assert.equal(g.scene,'end')
  assert.equal(g.s.ending,'destroy')
  g=roundTrip(g)
  g.rewind()
  g.decide('free')
  g.switchWeapon('rattle');g.setAmmo('shock')
  shoot(g,64)
  assert.equal(g.s.wave,4)
  g=roundTrip(g)
  shoot(g,58)
  assert.equal(g.s.wave,7)
  assert.equal(g.scene,'end')
  assert.equal(g.s.ending,'free')
  assert.equal(g.dockSave.ending,null)
  assert.ok(g.s.phase>=120)
})
test('Corrupted saves fall back to valid checkpoints and refuse invalid progress.',()=>{
  const g=dock(),s=g.s
  assert.ok(validState(copy(s)))
  for(const bad of [{x:Infinity},{hp:0},{ammo:90},{x:85},{drones:[{}]},{echoes:['bar']},{ending:'none'}]){
    assert.equal(validState({...s,...bad}),false)
    const backup=snapshot(g)
    backup.state={...s,...bad}
    assert.deepEqual(parseSlot(backup).state,backup.checkpoint)
    backup.checkpoint=backup.state
    assert.equal(parseSlot(backup),null)
  }
})
