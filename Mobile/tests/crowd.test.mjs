import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Crowd} from '../src/render/crowd.ts'
import {People} from '../src/render/people.ts'
import {Game,fresh} from '../src/sim/game.ts'
import {angle,blocked} from '../src/sim/layout.ts'
import {places} from '../src/sim/citizens.ts'

const market=()=>new Game({...fresh(),x:2,z:43,job:true,path:0,lifted:true,intel:'hack',
  cargo:true,contact:'solo'})

test('All 40 citizens move continuously, stay clear of obstacles and change market shifts with the tide',()=>{
  // The crowd used to pace fixed lanes from the clock. Citizens now decide for
  // themselves, so the lane positions are no longer asserted; continuity,
  // obstacle clearance and the market tide shifts still are.
  const g=market(),crowd=new Crowd(),s=g.s
  assert.equal(crowd.people.length,40)
  const previous=[]
  let peak=0
  const shiftGap={low:0,high:0}
  for(let frame=0;frame<=3000;frame++){
    s.time=frame/30
    s.high=s.time<25||s.time>=60
    crowd.place(g,false)
    for(const p of crowd.people){
      const prev=previous[p.id]
      if(prev){
        const step=Math.hypot(p.x-prev.x,p.z-prev.z)
        peak=Math.max(peak,step)
        assert.ok(step<=1.55/30+.0001,'no teleport '+p.id)
        assert.ok(Math.abs(angle(prev.yaw-p.yaw))<.74,'smooth turn')
      }
      assert.equal(blocked(p.x,p.z,s,.19),false,'obstacle on track '+p.id)
      previous[p.id]={x:p.x,z:p.z,yaw:p.yaw}
    }
    // Vendors working a market stall stand at the stall's tide position.
    const vendors=crowd.city.citizens.filter(c=>c.vendor)
    if(frame===0)assert.ok(vendors.length>=4)
    for(const c of vendors){
      if(!(c.goal==='work'&&c.doing))continue
      const stall=places[c.job],want=s.high?stall:stall.low
      if(Math.hypot(c.x-want.x,c.z-want.z)<2)shiftGap[s.high?'high':'low']++
    }
  }
  assert.ok(peak>.01,'citizens move')
  assert.ok(shiftGap.high>0&&shiftGap.low>0,'vendors work both tide shifts '+JSON.stringify(shiftGap))
})

test('The nearest identities receive full detail. Camera distance, tide and restore keep caps intact',()=>{
  const g=market(),crowd=new Crowd()
  for(const low of [false,true]){
    for(const z of [0,7,21,40,62,82,108,138]){
      g.s.z=z
      for(const high of [false,true]){
        g.s.high=high
        g.s.time+=.033
        crowd.place(g,low)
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
  const restored=market(),other=new Crowd()
  crowd.place(restored,true);other.place(restored,true)
  assert.deepEqual(crowd.visible,other.visible)
})

test('Instanced poses stay finite and the planted boot remains on the pavement',()=>{
  // Stand among the regulars at Kettle & Static so several stay inside the 9 m detail radius.
  const g=new Game({...fresh(),z:8}),scene=new T.Scene(),actors=new People(scene)
  const matrix=new T.Matrix4()
  let articulated=false
  for(let i=0;i<900;i++){
    g.s.time=i/30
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
