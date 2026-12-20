import test from 'node:test'
import assert from 'node:assert/strict'
import {Game,validState,copy,sync} from '../src/sim/game.ts'
import {siteKeys,sites,blocked,bearing,dist,path,echoes,caches} from '../src/sim/layout.ts'
import {level,magSize,mod,tier,finishedGig,airborne} from '../src/sim/state.ts'
import {step,visit,shoot,depart,roundTrip,cross} from './helpers.mjs'
import {parseOptions,snapshot,parseSlot} from '../src/sim/save.ts'

test('All civilian and combat areas have valid spawn points',()=>{
  const s=new Game().s
  Object.assign(s,{job:true,lifted:true,cargo:true,intel:'talk',contact:'pylon',ending:'free',complete:true})
  for(const d of s.drones){
    assert.ok(!blocked(d.x,d.z,s,.28,airborne(d)?1.66:0),d.kind+' '+d.id)
  }
  assert.equal(new Set(s.drones.map(d=>d.id)).size,s.drones.length)
  assert.equal(new Set(siteKeys.map(k=>sites[k].name)).size,siteKeys.length)
})
test('Walk every side district, collect ten Echoes, loot caches, tune aerials and open the hidden quest.',()=>{
  let g=depart('runner')
  g.opts.story=true
  visit(g,'lock','wait')
  visit(g,'echo1')
  visit(g,'board','dry')
  visit(g,'breaker')
  visit(g,'echo5')
  visit(g,'notice','pay')
  visit(g,'cache1')
  visit(g,'manifest')
  visit(g,'echo4')
  assert.ok(finishedGig(g.s,'lost')&&finishedGig(g.s,'dry'))
  g=roundTrip(g)
  visit(g,'lock','force')
  assert.ok(g.s.high&&g.s.sluice>119)
  visit(g,'lock','force')
  assert.equal(g.scene,'lock')
  g.decide('back')
  visit(g,'lock','wait')
  visit(g,'brine','talk')
  visit(g,'echo2')
  visit(g,'pylon','trust')
  visit(g,'cache2')
  visit(g,'echo6')
  visit(g,'echo7')
  visit(g,'echo8')
  visit(g,'archive','take')
  assert.ok(finishedGig(g.s,'ward'))
  assert.ok(mod(g.s,0))
  visit(g,'warden','turn')
  visit(g,'case','hire','open')
  visit(g,'echo3')
  visit(g,'rest','wait')
  assert.equal(g.s.high,true)
  visit(g,'choir1')
  visit(g,'cache3')
  visit(g,'echo9')
  visit(g,'choir2')
  g=roundTrip(g)
  visit(g,'choir3')
  assert.ok(finishedGig(g.s,'choir'))
  visit(g,'call','oyelaran')
  visit(g,'cache4')
  visit(g,'echo10')
  assert.equal(g.s.echoes.length,echoes.length)
  assert.equal(g.s.loot.length,caches.length)
  assert.ok(level(g.s)>=5)
  assert.ok(g.s.time>45)
})
test('The quest marker chooses the next accessible step even when pinned across a tide change or a locked gate.',()=>{
  const g=new Game()
  visit(g,'bar','runner','truth')
  visit(g,'breaker')
  assert.equal(g.s.pin,'dry')
  assert.equal(g.objective().key,'lift')
  visit(g,'lift','ride')
  assert.equal(g.objective().key,'lock')
  visit(g,'lock','wait')
  assert.equal(g.objective().key,'manifest')
  g.s.high=true
  g.s.pin='echo2'
  assert.equal(g.objective().key,'lock')
  g.s.pin='choir'
  assert.ok(['brine','card','tap'].includes(g.objective().key))
})
test('Every fast travel stop can be used and restored without placing Rook in geometry.',()=>{
  const g=depart()
  visit(g,'tap','hack')
  visit(g,'warden','turn')
  visit(g,'case','spare','open')
  cross(g)
  visit(g,'rest','travel','garden')
  for(const where of ['row','market','dock','garden']){
    g.say('travel');g.decide(where)
    assert.equal(g.scene,null)
    assert.ok(!blocked(g.s.x,g.s.z,g.s),where)
    assert.ok(validState(g.s),where)
    assert.deepEqual(roundTrip(g).s,g.s)
  }
})
test('Purchases, two mod slots, extended magazines and switching weapons conserve rounds.',()=>{
  const g=depart()
  visit(g,'brine','talk')
  visit(g,'med')
  const s=g.s
  assert.equal(g.scene,'med')
  g.decide('mod-1')
  assert.equal(magSize(s),18)
  const wallet=s.money
  g.decide('mod-0')
  assert.ok(s.money<wallet)
  s.money=1200
  g.decide('mod-3');assert.equal(s.money,1200)
  g.decide('back');g.load()
  step(g,1.4)
  assert.equal(s.ammo,18)
  g.switchWeapon('rattle');assert.equal(s.ammo,30)
  g.switchWeapon('sparrow');assert.equal(s.ammo,18)
  g.use();g.decide('mod-1');g.decide('back')
  assert.equal(magSize(s),12)
  assert.equal(s.ammo,12)
  assert.equal(s.reserve,48)
  const w=s.money
  g.use();g.decide('coat-1');g.decide('aug-1');g.decide('back')
  assert.equal(s.aug[1],1);assert.equal(s.jacket,1)
  assert.ok(s.money<w)
  g.jump();g.jump();g.jump();assert.equal(g.jumps,2)
  assert.ok(validState(s))
})
test('Lease payments enable optics and Lull can trade relationship for locked features.',()=>{
  const g=depart('runner')
  visit(g,'tap','hack')
  visit(g,'warden','turn')
  visit(g,'case','hire','open')
  const s=g.s
  g.optics('zoom');assert.equal(g.zoomed,false)
  visit(g,'lease','pay')
  assert.equal(tier(s),1)
  g.optics('zoom');assert.equal(g.zoomed,true)
  const prior=sync(s)
  visit(g,'lease','bypass')
  assert.equal(sync(s),prior-1)
  assert.equal(tier(s),2)
  g.optics('thermal');assert.ok(g.thermal)
  visit(g,'lease','bypass')
  assert.equal(tier(s),3)
  assert.equal(s.paid,1)
  assert.equal(s.bypasses,2)
  assert.ok(!g.scene)
})
test('Lull powers, shock, tag and sightlines have gameplay effects.',()=>{
  const g=depart()
  visit(g,'tap','hack')
  visit(g,'warden','turn')
  visit(g,'case','hire','open')
  const s=g.s
  assert.ok(sync(s)>=3)
  const target=s.drones.find(d=>d.id===4)
  const route=path(s,{x:0,z:105},s)
  for(const to of route){
    for(let i=0;i<16&&dist(s,to)>.08;i++){s.yaw=bearing(s,to);step(g,1/30,{forward:1})}
  }
  g.pulse();g.hack('echo_ping')
  assert.ok(target.tag>0)
  g.ability('lullaby')
  assert.equal(target.blind,20)
  g.ability('wake')
  assert.ok(s.drones.find(d=>d.id===5).blind>0)
  g.ability('murmur')
  assert.ok(g.murmur>8)
  assert.equal(s.charges,0)
  shoot(g,6)
  assert.ok(s.kills>=1)
})
test('Save and preference parsers reject invalid numeric fields, free-form keys and unrecognized content.',()=>{
  const g=new Game()
  const raw=copy(g.s)
  for(const fields of [{ammo:-1},{weapon:'knife'},{pin:'ghost'},{charges:19},{money:1e12},{shield:-1},{wave:12},{wave:.9},{gels:-2},{hp:33.2,rep:[9,9,9]},{time:-2},{paid:1.5},{aug:[0,12,0]},{magazines:[-2,0,0,0]},{weaponMods:[[1,1],[],[],[]]},{magazines:[12,100,6,0]}]){
    assert.equal(validState({...raw,...fields}),false,JSON.stringify(fields))
  }
  const prefs=parseOptions({sensitivity:9,graphics:'max',gyro:true,keys:{forward:'KeyV',wrong:'<script>'},subs:2.9})
  assert.equal(prefs.gyro,false)
  assert.equal(prefs.sensitivity,1)
  assert.deepEqual(prefs.keys,{forward:'KeyV'})
  assert.equal(prefs.graphics,'auto')
  assert.equal(prefs.subs,3)
  const save=snapshot(g)
  assert.equal(parseSlot({...save,dock:{...raw,cargo:true}}).dock,null)
})

test('Hush keeps two installed gun mods and has a built-in suppressor on reload.',()=>{
  const g=depart()
  g.s.high=false
  g.s.echoes=echoes.slice(0,5)
  g.s.weaponMods[0]=[1,6]
  g.use()
  g.say('archive')
  g.decide('take')
  const h=roundTrip(g)
  assert.deepEqual(h.s.weaponMods[0],[1,6])
  assert.ok(mod(h.s,0))
  h.switchWeapon('bellows')
  assert.ok(!mod(h.s,0))
})
