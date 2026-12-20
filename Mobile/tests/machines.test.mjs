import test from 'node:test'
import assert from 'node:assert/strict'
import {step,roundTrip,depart,visit} from './helpers.mjs'
import {devices,aimSignal,waterSwitch} from '../src/sim/devices.ts'
import {bearing,dist,floor,blocked} from '../src/sim/layout.ts'
import {validState} from '../src/sim/state.ts'
import {Game} from '../src/sim/game.ts'

function face(g,i){
  const s=g.s,t=devices[i]
  s.yaw=bearing(s,t)
  s.pitch=Math.atan2(floor(t.x,t.z)+t.height-floor(s.x,s.z)-g.eye,dist(s,t))
  assert.equal(aimSignal(g)?.id,i)
  g.scan=0
  g.pulse()
}
test('Every machine can be scanned from walkable ground.',()=>{
  const g=new Game()
  Object.assign(g.s,{job:true,path:0,lifted:true,cargo:true,intel:'talk',contact:'solo',ending:'deliver'})
  for(const [i,node] of devices.entries()){
    let found=false
    for(let angle=0;angle<Math.PI*2&&!found;angle+=Math.PI/8){
      const x=node.x+Math.sin(angle)*4,z=node.z+Math.cos(angle)*4
      if(blocked(x,z,g.s))continue
      Object.assign(g.s,{x,z})
      g.s.yaw=bearing(g.s,node)
      g.s.pitch=Math.atan2(floor(node.x,node.z)+node.height-floor(x,z)-g.eye,4)
      found=g.signal()?.id===i
    }
    assert.ok(found,node.name)
  }
})
test('Surge diverts the speaker patrol. Blind can temporarily insulate the market.',()=>{
  const g=depart('union')
  Object.assign(g.s,{x:1.1,z:38.7})
  face(g,2);g.hack('overload')
  assert.equal(g.channel,2)
  assert.equal(g.s.bw,80)
  step(g,1.2)
  assert.ok(g.s.deviceTimes[2]>28)
  assert.ok(g.s.drones[0].tag>0)
  Object.assign(g.s,{x:3.54,z:47.3,intel:'talk'})
  face(g,waterSwitch);g.hack('blind')
  step(g,1.1)
  assert.ok(g.s.deviceTimes[waterSwitch]>19)
  g.s.z=49.67
  const health=g.s.hp+g.s.shield
  step(g,1.8)
  assert.equal(g.s.hp+g.s.shield,health)
  step(g,18.6)
  assert.ok(g.s.hp+g.s.shield<health)
})
test('Damage aborts an upload. A dropped crane load hits the enemies underneath exactly once.',()=>{
  const g=depart()
  visit(g,'brine','talk')
  const node=devices[1]
  Object.assign(g.s,{x:node.x,z:node.z-4})
  const foe=g.s.drones.find(d=>d.id===11)
  Object.assign(foe,{x:node.x,z:node.z,blind:10})
  face(g,1);g.hack()
  assert.ok(g.uploading)
  g.damage(foe)
  assert.equal(g.uploading,false)
  assert.equal(g.s.deviceTimes[1],0)
  g.hack();step(g,1.1)
  assert.equal(g.s.deviceTimes[1],-1)
  assert.ok(g.fallTime>0)
  assert.ok(foe.hp>0)
  step(g,.85)
  assert.equal(foe.hp,0)
  const restored=roundTrip(g)
  assert.equal(restored.s.deviceTimes[1],-1)
  assert.equal(restored.s.hacks,1)
  assert.equal(validState({...g.s,deviceTimes:[]}),false)
})
test('The clinic camera detects a standing infiltrator. Crouch and Surge can avoid the trace.',()=>{
  const g=depart('runner')
  visit(g,'tap','hack')
  Object.assign(g.s,{x:2.12,z:70})
  const initial=g.s.heat
  step(g,3,{quiet:true})
  assert.equal(g.s.heat,initial)
  const other=roundTrip(g)
  step(g,2.2)
  assert.ok(g.s.heat>initial)
  face(other,6);other.hack()
  step(other,3)
  assert.equal(other.s.heat,initial)
  assert.equal(other.s.deviceTimes[6],-1)
})
