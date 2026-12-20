import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {sign} from '../src/render/graphics.ts'
import {Batch,haloMaterial} from '../src/render/kit.ts'
import {PickupBatch} from '../src/render/port.ts'
import {enamel} from '../src/render/paint.ts'
import {ReflectionCadence} from '../src/render/surface.ts'
import {echoes,sites,floor} from '../src/sim/layout.ts'

test('Each face of an English sign reads left to right, including the Static Choir approach',()=>{
  for(const yaw of [0,-.76,Math.PI/2,-Math.PI/2,Math.PI]){
    const label=new Batch()
    sign(label,20,3.52,6.6,111.5,4.6,1.18,yaw)
    assert.equal(label.ix.length,12)
    const front=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw))
    for(const side of [0,1]){
      const i=side*4
      const point=k=>new T.Vector3().fromArray(label.p,(k+i)*3)
      const u=point(1).sub(point(0)),v=point(3).sub(point(0))
      const normal=new T.Vector3().crossVectors(u,v).normalize()
      assert.ok(normal.dot(front)*(side?-1:1)>.999)
      assert.ok(label.uv[2*i]<label.uv[2*i+2])
      assert.ok(label.uv[2*i+1]<label.uv[2*i+7])
      assert.ok(new T.Vector3().crossVectors(new T.Vector3(0,1,0),normal).dot(u)>4.59)
    }
  }
})

test('Echo lights follow each instanced base, including elevated decks and removal on collection',()=>{
  const scene=new T.Scene(),b=new Batch()
  b.box(0,0,0,1,1,1,'#ffffff')
  b.glow(0,.81,0,1.9,'#ad69ff')
  const mat=enamel(new T.Texture(),new T.Color())
  const pool=new PickupBatch(scene,echoes,b,mat,haloMaterial())
  const m=new T.Matrix4(),v=new T.Vector3(),light=new T.Vector3()
  assert.equal(scene.children.length,2)
  for(const key of echoes){
    const {x,z}=sites[key]
    pool.place(echoes.filter(other=>other!==key),{x,z:z-3,yaw:0},.5)
    assert.equal(pool.mesh.count,1)
    assert.equal(pool.lights.geometry.drawRange.count,1)
    pool.mesh.getMatrixAt(0,m)
    v.setFromMatrixPosition(m)
    assert.ok(v.distanceTo(new T.Vector3(x,floor(x,z),-z))<1e-4)
    light.fromBufferAttribute(pool.lights.geometry.getAttribute('position'),0)
    assert.ok(light.distanceTo(v.add(new T.Vector3(0,.81,0)))<1e-4)
    pool.place(echoes,{x,z,yaw:0})
    assert.equal(pool.lights.visible,false)
    assert.equal(pool.mesh.visible,false)
  }
})

test('Only textured or shaded batches retain UVs and enamel data',()=>{
  const b=new Batch(true)
  b.box(1,2,3,.1,.2,.3,'#35789a')
  const m=b.mesh(new T.MeshBasicMaterial({vertexColors:true}))
  assert.deepEqual(Object.keys(m.geometry.attributes).sort(),['color','position'])
  const enamelled=b.mesh(enamel(new T.Texture(),new T.Color()))
  assert.equal(enamelled.geometry.getAttribute('uv').count,24)
  assert.equal(enamelled.geometry.getAttribute('detail').count,24)
})

test('Mirror refresh cadence is bounded and responds immediately to turns, sprint, aim and restore',()=>{
  for(const low of [true,false]){
    const mirror=new ReflectionCadence(),camera=new T.PerspectiveCamera(65)
    let count=0
    for(let frame=0;frame<300;frame++)if(mirror.due(camera,low,false))count++
    assert.equal(count,low?100:150)
    camera.rotateY(.13)
    assert.equal(mirror.due(camera,low,false),true)
    camera.position.z+=.31
    assert.equal(mirror.due(camera,low,false),true)
    camera.fov-=2
    assert.equal(mirror.due(camera,low,false),true)
    assert.equal(mirror.due(camera,low,true),true)
  }
})

test('All gateway signs, shop signs and eight labels fit the 2048 atlas without overlap',async()=>{
  const {atlasSize,plateRect}=await import('../src/render/labels.ts')
  assert.equal(atlasSize,2048)
  const cells=[]
  for(let i=0;i<32;i++){
    const [x,y,w,h]=plateRect(i)
    if(i<8)assert.deepEqual([w,h],[1024,256])
    assert.ok(x>=0&&y>=0&&x+w<=atlasSize&&y+h<=atlasSize)
    for(const [a,b,c,d] of cells)assert.ok(x+w<=a||a+c<=x||y+h<=b||b+d<=y)
    cells.push([x,y,w,h])
  }
  assert.equal(cells.reduce((sum,[,,w,h])=>sum+w*h,0),atlasSize**2)
})
test('Set dressing is finite, batched and leaves room for the central case and interaction',async()=>{
  const {triage,brothStand,wardWindows,canopy}=await import('../src/render/fittings.ts')
  const hull=new Batch(),paint=new Batch()
  triage(hull,paint)
  for(let i=0;i<hull.p.length;i+=3){
    const [x,y,z]=hull.p.slice(i,i+3)
    if(y>.99&&x>1.795&&x<3.005&&-z>86.6&&-z<87.4)assert.fail('overlap with the case')
  }
  brothStand(hull,paint)
  wardWindows(hull,paint,1,84)
  canopy(hull,-4,4,112,3,true)
  for(const b of [hull,paint]){
    assert.equal(b.p.length,b.c.length)
    assert.equal(b.uv.length,b.p.length*2/3)
    assert.ok(b.ix.every(i=>i<b.p.length/3))
    assert.ok(b.p.every(Number.isFinite)&&b.uv.every(Number.isFinite))
  }
  assert.ok(paint.uv.every(a=>a>0&&a<1))
})
