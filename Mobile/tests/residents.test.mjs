import test from 'node:test'
import assert from 'node:assert/strict'
import {City} from '../src/sim/citizens.ts'
import {Game,fresh} from '../src/sim/game.ts'
import {loud} from '../src/sim/encounters.ts'
import {blocked,dist} from '../src/sim/layout.ts'

const open={job:true,cargo:true,ending:'deliver',high:true}
function run(g,city,seconds,each){
  for(let i=0;i<seconds*30;i++){
    g.s.time+=1/30
    city.follow(g.s,false,g.bang)
    each?.()
  }
}

test('Server citizen engine reacts to gunfire and returns frightened residents to their routine',()=>{
  const g=new Game({...fresh(),x:1,z:12}),city=new City()
  city.follow(g.s,false)
  run(g,city,1)
  const near=city.citizens.filter(p=>dist(p,g.s)<15)
  const far=city.citizens.find(p=>dist(p,g.s)>60)
  assert.ok(near.length>4)
  const before=near.map(p=>dist(p,g.s))
  const fearBefore=near.map(p=>p.needs.fear)
  loud(g,35)
  run(g,city,5,()=>{for(const p of near)assert.equal(blocked(p.x,p.z,open,.19),false)})
  assert.ok(near.every(p=>p.goal==='flee'||p.afraidUntil>city.time))
  assert.ok(near.filter((p,i)=>p.needs.fear>fearBefore[i]+.1).length>=1,'nearby witnesses gain fear')
  assert.ok(near.filter(p=>p.cower>.9).length>=near.length-1,'ducked')
  assert.ok(near.reduce((n,p,i)=>n+dist(p,g.s)-before[i],0)>0,'moved away on the whole')
  assert.ok(far)
  assert.ok(!far.memory.some(m=>m.kind==='gunfire'),'distant citizen has no gunfire memory')
  run(g,city,20)
  assert.ok(near.every(p=>p.cower<.02))
  assert.ok(near.every(p=>p.goal!=='flee'&&p.afraidUntil<=city.time),'back to their routines')
  assert.ok(near.some(p=>p.walk>.1||p.doing),'resumed moving or an activity')
})

test('Blades and interrupted hacks do not start a panic',()=>{
  const g=new Game({...fresh(),x:1,z:12})
  loud(g,4);loud(g,6)
  assert.equal(g.bang,null)
})
