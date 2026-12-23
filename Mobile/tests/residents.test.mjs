import test from 'node:test'
import assert from 'node:assert/strict'
import {Crowd} from '../src/render/crowd.ts'
import {Game,fresh} from '../src/sim/game.ts'
import {loud} from '../src/sim/encounters.ts'
import {blocked,dist} from '../src/sim/layout.ts'

const open={job:true,cargo:true,ending:'deliver',high:true}
function run(g,crowd,seconds,each){
  for(let i=0;i<seconds*30;i++){g.s.time+=1/30;crowd.place(g,false);each?.()}
}
test('Gunfire sends nearby residents running and ducking, then they return to their beat',()=>{
  const g=new Game({...fresh(),x:1,z:12}),crowd=new Crowd()
  run(g,crowd,1)
  const near=crowd.people.filter(p=>dist(p,g.s)<15),far=crowd.people.find(p=>dist(p,g.s)>60)
  assert.ok(near.length>4)
  const before=near.map(p=>dist(p,g.s))
  loud(g,35)
  run(g,crowd,5,()=>{for(const p of near)assert.equal(blocked(p.x,p.z,open,.19),false)})
  assert.ok(near.every(p=>p.afraid>g.s.time))
  assert.ok(near.filter(p=>p.cower>.9).length>=near.length-1,'ducked')
  assert.ok(near.reduce((n,p,i)=>n+dist(p,g.s)-before[i],0)>0,'moved away on the whole')
  assert.equal(far.afraid,0)
  run(g,crowd,20)
  assert.ok(near.every(p=>p.cower<.02))
  // Citizens no longer pace fixed lanes: after the fright they resume their own routines.
  assert.ok(near.every(p=>p.citizen.goal!=='flee'&&p.afraid===0),'back to their routines')
  assert.ok(near.some(p=>p.walk>.1||p.citizen.doing),'resumed moving or an activity')
})
test('Blades and interrupted hacks do not start a panic',()=>{
  const g=new Game({...fresh(),x:1,z:12})
  loud(g,4);loud(g,6)
  assert.equal(g.bang,null)
})
