import test from 'node:test'
import assert from 'node:assert/strict'
import {Game,emptyInput} from '../src/sim/game.ts'
import {dist,clearLine,sites} from '../src/sim/layout.ts'
import {step,shoot,visit,depart,roundTrip} from './helpers.mjs'

// Exercise the actual waypoint yaw, no direct camera edits or teleports.
function follow(g,key){
  assert.equal(g.objective().key,key)
  for(let i=0;i<1200&&g.nearby!==key;i++){
    if(i%11===0)g.face()
    g.tick(1/30,{...emptyInput(),forward:g.turning?0:1,run:true})
    assert.equal(g.scene,null)
  }
  assert.equal(g.nearby,key,JSON.stringify({x:g.s.x,z:g.s.z,goal:g.objective()}))
  g.use()
}
test('Turn hints lead a runner through cover, the drone override, bridge and escape lift.',()=>{
  const g=new Game()
  g.opts.story=true
  for(const [key,...answers] of [
    ['bar','cadet','truth'],['lift','ride'],['tap','hack'],['warden','turn'],
    ['case','hire','open'],['call'],['dock','deliver'],['exit']
  ]){
    follow(g,key)
    if(key==='call'){
      if(g.scene==='intercept'){
        g.decide('fight')
        g.ability('lullaby')
        g.use()
      }
      assert.equal(g.scene,'call')
      g.decide('pylon')
    }
    for(const answer of answers)g.decide(answer)
  }
  assert.equal(g.scene,'end')
})
test('The closed walls of Ward Nine block sight. The entrance still allows fire.',()=>{
  assert.equal(clearLine({x:-12,z:74},{x:-16,z:74}),false)
  assert.equal(clearLine({x:-16,z:48},{x:-16,z:52}),false)
  assert.equal(clearLine({x:-9,z:67.5},{x:-16,z:67.5}),true)
})
test('A Saints contact reveals the hospital route. Cutting the breaker disables Prime and survives a reload.',()=>{
  let g=depart('union')
  visit(g,'brine','talk')
  assert.equal(g.objective().key,'isolation')
  visit(g,'isolation','cut')
  g=roundTrip(g)
  assert.ok(g.s.power)
  assert.equal(g.active('warden'),false)
  assert.equal(g.objective().key,'case')
  assert.equal(g.awake.some(d=>d.id===3),false)
  g.heal()
  visit(g,'case','spare','open')
  assert.equal(g.s.prime,'avoided')
})
test('Unrestricted Bandwidth covers the Warden override and does not make the gauge negative.',()=>{
  const g=depart('runner')
  visit(g,'tap','hack')
  visit(g,'warden')
  g.s.bw=0
  g.decide('turn')
  assert.equal(g.scene,'warden')
  g.opts.unlimited=true
  g.decide('turn')
  assert.equal(g.s.prime,'turned')
  assert.equal(g.s.bw,0)
})
test('Defeat Prime in combat and silence the bridge patrol without relying on a repeater.',()=>{
  const g=depart('union')
  visit(g,'tap','hack')
  g.switchWeapon('rattle')
  g.setAmmo('shock')
  visit(g,'case')
  assert.equal(g.scene,'guarded')
  g.decide('fight')
  shoot(g,12)
  assert.equal(g.s.prime,'destroyed')
  assert.equal(g.s.round,'piercing')
  assert.ok(dist(g.s,sites.case)<3.4)
  visit(g,'case','spare','open')
  g.setAmmo('shock')
  visit(g,'call')
  assert.equal(g.scene,'intercept')
  g.decide('fight')
  step(g,.1)
  shoot(g,8)
  assert.ok(g.s.drones.filter(d=>d.id===4||d.id===5).every(d=>d.hp===0))
  visit(g,'call','solo')
  assert.equal(g.s.contact,'solo')
})

test('Stationary look and objective taps reuse the route, movement, tides and tracking invalidate it',()=>{
  const g=new Game()
  step(g,1)
  const atStart=g.route
  for(let i=0;i<20;i++){g.face();step(g,.5)}
  assert.equal(g.route,atStart)
  step(g,1,{forward:1})
  assert.notEqual(g.route,atStart)
  const afterStep=g.route
  g.s.tide=359.99
  step(g,.6)
  assert.notEqual(g.route,afterStep)
  const high=g.route
  g.s.job=true;g.s.path=0
  step(g,.6)
  assert.notEqual(g.route,high)
  const lift=g.route
  g.s.pin='board'
  g.face();step(g,.1)
  assert.equal(g.objective().key,'board')
  assert.notEqual(g.route,lift)
})
