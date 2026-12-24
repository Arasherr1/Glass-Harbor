import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Crowd} from '../src/render/crowd.ts'
import {People} from '../src/render/people.ts'
import {Game,fresh} from '../src/sim/game.ts'
import {angle,blocked} from '../src/sim/layout.ts'
import {places} from '../src/sim/citizens.ts'
import {CitizenWorldClient} from '../src/net/citizen-world.ts'
import {City} from '../src/sim/citizens.ts'

function serverPopulation(city,revision=1){
  return city.citizens.map(c=>({
    citizenId:'citizen_'+String(c.id+1).padStart(3,'0'),
    agentId:'agent_'+String(c.id+1).padStart(3,'0'),
    id:c.id,name:c.name,x:c.x,z:c.z,yaw:c.yaw,phase:c.phase,walk:c.walk,speed:c.speed,
    scale:c.scale,cower:c.cower,activity:c.activity,goal:c.goal,doing:c.doing,
    vendor:c.vendor,job:c.job,home:c.home,place:c.place,traits:{...c.traits},needs:{...c.needs},
    trust:c.trust,wary:c.wary,friends:[...c.friends],alarm:c.alarm?{...c.alarm}:null,
    afraidUntil:c.afraidUntil,appearanceSeed:(913+c.id*104729)>>>0,revision
  }))
}
function publish(world,city,revision,type='WORLD_SNAPSHOT'){
  world.consume(JSON.stringify({
    type,protocolVersion:1,worldId:'glass-harbor',districtId:'lantern-row',
    serverTime:Date.now(),worldRevision:revision,baseRevision:revision-1,
    simulationTime:city.time,citizens:serverPopulation(city,revision),
    npcSimulation:'running',authorityReady:true
  }))
}

const market=()=>new Game({...fresh(),x:2,z:43,job:true,path:0,lifted:true,intel:'hack',
  cargo:true,contact:'solo'})

function activeWorld(g,city){
  city.follow(g.s,false)
  const world=new CitizenWorldClient()
  publish(world,city,1)
  return world
}

test('Crowd stays empty offline and renders only the 40 server-published citizens',()=>{
  const g=market(),offline=new Crowd()
  for(let i=0;i<90;i++){
    g.s.time+=1/30
    offline.place(g,false)
  }
  assert.equal(offline.people.length,0)
  assert.equal(offline.visible.length,0)

  const city=new City(),world=activeWorld(g,city),crowd=new Crowd(world)
  let previous=[]
  let peak=0
  const shiftGap={low:0,high:0}
  let now=performance.now()+1001
  for(let frame=0;frame<=3000;frame++){
    g.s.time=frame/30
    g.s.high=g.s.time<25||g.s.time>=60
    city.follow(g.s,false)
    publish(world,city,frame+1,frame===0?'WORLD_SNAPSHOT':'WORLD_DELTA')
    crowd.place(g,false,now)
    now+=1001
    assert.equal(crowd.people.length,40)
    for(const p of crowd.people){
      const prev=previous[p.id]
      if(prev){
        const step=Math.hypot(p.x-prev.x,p.z-prev.z)
        peak=Math.max(peak,step)
        assert.ok(step<=1.55/30+.0001,'server delta has no teleport '+p.id)
        assert.ok(Math.abs(angle(prev.yaw-p.yaw))<.74,'smooth turn')
      }
      assert.equal(blocked(p.x,p.z,g.s,.19),false,'server citizen '+p.id+' inside geometry')
      previous[p.id]={x:p.x,z:p.z,yaw:p.yaw}
    }
    for(const c of city.citizens){
      if(!(c.vendor&&c.goal==='work'&&c.doing))continue
      const stall=places[c.job],want=g.s.high?stall:stall.low
      if(Math.hypot(c.x-want.x,c.z-want.z)<2)shiftGap[g.s.high?'high':'low']++
    }
  }
  assert.ok(peak>.01,'server citizens move continuously')
  assert.ok(shiftGap.high>0&&shiftGap.low>0,'vendors work both tide shifts '+JSON.stringify(shiftGap))
  assert.ok(crowd.visible.filter(p=>p.detail).length<=20)
})

test('The nearest server identities receive full detail, with the mobile rendering caps preserved',()=>{
  const g=market(),city=new City(),world=activeWorld(g,city),crowd=new Crowd(world)
  let now=performance.now()+1001
  for(const low of [false,true]){
    for(const z of [0,7,21,40,62,82,108,138]){
      g.s.z=z
      for(const high of [false,true]){
        g.s.high=high
        g.s.time+=.033
        city.follow(g.s,false)
        publish(world,city,world.worldRevision+1,'WORLD_DELTA')
        crowd.place(g,low,now);now+=1001
        const visible=crowd.visible
        assert.ok(visible.filter(p=>p.detail).length<=(low?12:20))
        for(let i=0;i<visible.length;i++){
          const p=visible[i]
          assert.ok(p.distance<=(low?24:35)&&p.distance>=.75)
          if(i)assert.ok(visible[i-1].distance<=p.distance)
          assert.equal(p.detail,i<(low?12:20)&&p.distance<=(low?9:16))
        }
      }
    }
  }
  const restored=market(),secondCity=new City(),secondWorld=activeWorld(restored,secondCity)
  const other=new Crowd(secondWorld)
  crowd.place(restored,true,now);other.place(restored,true,now)
  assert.deepEqual(crowd.visible,other.visible)
})

test('Instanced poses stay finite and planted boots remain on the pavement with server snapshots',()=>{
  const g=new Game({...fresh(),z:8}),city=new City()
  for(let i=0;i<30*30;i++){
    g.s.time+=1/30
    city.follow(g.s,false)
  }
  const nearest=city.citizens
    .map(c=>({c,d:Math.hypot(c.x-g.s.x,c.z-g.s.z)}))
    .sort((a,b)=>a.d-b.d).slice(0,8)
  for(let i=0;i<nearest.length;i++){
    nearest[i].c.walk=1
    nearest[i].c.phase=i*1.4
  }
  const world=new CitizenWorldClient()
  publish(world,city,1)
  const crowd=new Crowd(world),scene=new T.Scene(),actors=new People(scene,crowd)
  const matrix=new T.Matrix4()
  let articulated=false
  for(let i=0;i<900;i++){
    actors.place(g,true)
    const n=actors.crowd.visible.filter(p=>p.detail).length
    assert.ok(n>1)
    assert.equal(actors.boots.mesh.count,2*n)
    for(const pool of actors.pools){
      const mesh=pool.mesh
      assert.ok(mesh.count<=mesh.instanceMatrix.count)
      for(let j=0;j<mesh.count;j++){
        mesh.getMatrixAt(j,matrix)
        assert.ok(matrix.elements.every(Number.isFinite))
      }
    }
    for(let j=0;j<n;j++){
      const person=actors.crowd.visible[j]
      const shoe=sign=>{
        actors.boots.mesh.getMatrixAt(j*2+sign,matrix)
        return (matrix.elements[13]-.009)/person.scale
      }
      const a=shoe(0),b=shoe(1)
      assert.ok(Math.abs(Math.min(a,b)-.072)<.001)
      if(Math.abs(a-b)>.07)articulated=true
    }
  }
  assert.ok(articulated)
  g.opts.still=true
  actors.place(g,false)
  const poses=actors.legs.mesh.instanceMatrix.array.slice()
  g.s.time+=2;actors.place(g,false)
  assert.deepEqual(actors.legs.mesh.instanceMatrix.array,poses)
})
