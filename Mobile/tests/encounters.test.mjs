import test from 'node:test'
import assert from 'node:assert/strict'
import {Game,fresh,makeDrone,validState,emptyInput} from '../src/sim/game.ts'
import {bearing,blocked,clearLine,coverHeight,blocks,floor,base,path,lastZ} from '../src/sim/layout.ts'
import {hostiles,relativePitch} from '../src/sim/encounters.ts'
import {step} from './helpers.mjs'

function span(x,z){
  const g=new Game({...fresh(),job:true,path:0,lifted:true,intel:'hack',cargo:true,doc:'spare',
    trust:true,saints:true,received:true,prime:'destroyed',round:'piercing',x,z})
  g.s.drones.find(d=>d.id===3).hp=0
  assert.ok(validState(g.s))
  return g
}
test('The Garden Span crest blocks both gunfire and hacking until the line clears',()=>{
  const g=span(0,99),s=g.s,d=s.drones.find(d=>d.id===5)
  s.drones.find(d=>d.id===4).hp=0
  g.crouch=true;s.yaw=bearing(s,d);s.pitch=relativePitch(g,d)
  assert.equal(g.visible(d),false)
  assert.equal(clearLine(d,s,d.height,g.eye),false)
  assert.equal(g.aim(true),null)
  assert.equal(g.aim(),null)
  g.fire();assert.equal(d.hp,70)
  g.crouch=false;g.gunWait=0;s.pitch+=relativePitch(g,d)
  assert.equal(g.visible(d),true)
  assert.equal(g.aim(true),d)
  g.fire();assert.equal(d.hp,48)
  assert.equal(floor(5,96),base(96))
  assert.equal(floor(4.5,125.5),base(125.5))
})
test('Rooftop deck edge hides enemies behind its parapet but preserves clear sight above it',()=>{
  const p={x:4,z:111.5},q={x:22,z:111.5}
  assert.equal(clearLine(p,q,1.08,1.32),false)
  assert.equal(clearLine(q,p,1.32,1.08),false)
  assert.equal(clearLine(p,q,2.5,2.5),true)
})
test('A searching guard goes around Garden Span cargo instead of pushing into it',()=>{
  const g=span(2.22,117)
  const d=g.s.drones.find(d=>d.id===4)
  for(const f of g.s.drones)if(f!==d)f.hp=0
  Object.assign(d,{x:2.22,z:111,yaw:0,search:20,lastX:g.s.x,lastZ:g.s.z,alert:.6})
  assert.equal(g.visible(d),false)
  let detected=false,detoured=false
  for(let i=0;i<360;i++){
    const prev={x:d.x,z:d.z}
    g.tick(1/30,emptyInput())
    assert.ok(Math.hypot(prev.x-d.x,prev.z-d.z)<.095,'no warp')
    assert.equal(blocked(d.x,d.z,g.s,.28),false)
    if(Math.abs(d.x-2.22)>1.23)detoured=true
    if(d.alert===1)detected=true
  }
  assert.ok(detoured)
  assert.ok(detected)
})
test('Alarms skip stunned, blinded, allied, downed and inactive units',()=>{
  const g=span(0,106)
  const guard=g.s.drones.find(d=>d.id===4)
  Object.assign(guard,{alert:.999,yaw:Math.PI})
  const check=[5,16,17,18,20].map(n=>g.s.drones.find(d=>d.id===n))
  check.forEach((d,i)=>Object.assign(d,{x:1,z:111+i*.3,yaw:0}))
  check[0].blind=2;check[1].stun=1;check[2].ally=true;check[3].hp=0
  g.s.contact='';g.s.heat=0
  check[4].id=25
  hostiles(g,1/30)
  assert.ok(g.s.alerted)
  assert.ok(check.every(d=>d.search===0))
  guard.stun=1;step(g,.5)
  assert.equal(guard.alert,0)
  assert.equal(guard.move,0)
})
test('Indexed collision agrees with all prop footprints including row boundaries',()=>{
  const s={...fresh(),high:false,job:true,lifted:true,intel:'talk',cargo:true,contact:'varga',ending:'deliver'}
  for(const {x,z,d,w} of blocks){
    for(const r of [.16,.28,.32,.37])for(const edge of [-1,1]){
      const px=x+edge*(w/2+r-.001),pz=z+edge*(d/2+r-.001)
      const height=blocks.reduce((h,b)=>Math.abs(px-b.x)<b.w/2+r&&Math.abs(pz-b.z)<b.d/2+r?Math.max(h,b.h):h,0)
      assert.equal(coverHeight(px,pz,r),height)
      assert.ok(blocked(px,pz,s,r))
    }
  }
})
test('Shared grid honors successive gate changes and both tides',()=>{
  const s=fresh(),goal={x:-5,z:52}
  for(const high of [false,true,false,true]){
    s.high=high
    for(const lifted of [true,false,true]){
      Object.assign(s,{lifted,job:true})
      const route=path(s,goal,s)
      assert.ok(route.length>0)
      assert.ok(route.every(p=>p.z<=lastZ(s)&&!blocked(p.x,p.z,s,.37)))
      if(lifted&&!high)assert.ok(Math.hypot(route.at(-1).x-goal.x,route.at(-1).z-goal.z)<1.1)
    }
  }
})

test('Aim assist never diverts a centered shot to an off-axis guard',()=>{
  for(const reverse of [false,true])for(const assistStrength of [0,.65,1]){
    const drones=[makeDrone(10,.86,6,'Guard'),makeDrone(11,0,17,'Guard')]
    const g=new Game({...fresh(),job:true,path:0,drones:reverse?drones.reverse():drones})
    const near=g.s.drones.find(d=>d.id===10),center=g.s.drones.find(d=>d.id===11)
    g.opts.assistStrength=assistStrength
    g.s.pitch+=relativePitch(g,center)
    assert.ok(g.visible(near)&&g.visible(center))
    assert.equal(g.aim()?.id,11)
    g.fire()
    assert.equal(near.hp,near.max)
    assert.equal(center.hp,center.max-22)
    near.x=.12
    assert.equal(g.aim()?.id,10,'nearer body now covers the target')
  }
})
test('Off-center assistance still respects its switch, strength and target team',()=>{
  const g=new Game({...fresh(),job:true,path:0,drones:[makeDrone(10,.86,6,'Guard')]})
  const near=g.s.drones[0]
  g.opts.assist=false
  assert.equal(g.aim(),null)
  g.opts.assist=true;g.opts.assistStrength=.1
  assert.equal(g.aim(),null)
  g.opts.assistStrength=.65
  assert.equal(g.aim(),near)
  near.ally=true
  assert.equal(g.aim(),null)
})

// BUG-003 regression: an alerted guard must not damage the player through the closed walls of Ward Nine,
// while the same guard damages the player across its open entrance.
test('An alerted guard cannot damage the player through the closed walls of Ward Nine',()=>{
  const state={job:true,lifted:true,intel:'link',cargo:true}
  const fight=(a,b)=>{
    const g=new Game({...fresh(),...state,x:a.x,z:a.z}),s=g.s
    assert.ok(!blocked(a.x,a.z,s,.3)&&!blocked(b.x,b.z,s,.3),'both stand on open ground')
    const d={...s.drones[0],x:b.x,z:b.z,kind:'Guard',alert:1,cooldown:0,id:4,hp:50}
    s.drones=[d]
    let hits=0
    for(let i=0;i<150;i++){
      g.immunity=0;d.alert=1;d.cooldown=Math.min(d.cooldown,.01);s.x=a.x;s.z=a.z
      const before=s.hp
      g.tick(1/30,emptyInput())
      d.x=b.x;d.z=b.z
      if(s.hp<before)hits++
      if(s.hp<30)s.hp=100
    }
    return {hits,los:clearLine(a,b,g.eye,d.height)}
  }
  const walls=[
    [{x:-24,z:60},{x:-20,z:60}],[{x:-24,z:75.5},{x:-20,z:75.5}],[{x:-23,z:74.5},{x:-19,z:74.5}],
    [{x:-23.5,z:67.5},{x:-23.5,z:63.5}],[{x:-21,z:77.5},{x:-25,z:77.5}],[{x:-20,z:79.5},{x:-23,z:76.5}],
  ]
  for(const [a,b] of walls){
    const r=fight(a,b)
    assert.equal(r.los,false,'wall separates '+JSON.stringify([a,b]))
    assert.equal(r.hits,0,'no damage through the wall at '+JSON.stringify([a,b]))
  }
  const open=fight({x:-15,z:67.5},{x:-19,z:67.5})
  assert.equal(open.los,true)
  assert.ok(open.hits>0,'damage still lands with a clear line through the entrance')
})
