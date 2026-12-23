import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {sign} from '../src/render/graphics.ts'
import {Batch,haloMaterial} from '../src/render/kit.ts'
import {PickupBatch,Port} from '../src/render/port.ts'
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

test('Packed enamel colors retain highlights, signed lamp flags and full-precision UVs',()=>{
  const b=new Batch()
  b.box(4.812,1.23,10.78,1.917,.081,.32,'#fff3cf')
  b.box(4.87,1.33,10.78,.007,.187,.016,'!#fff57b')
  const g=b.mesh(enamel(new T.Texture(),new T.Color())).geometry
  for(const [attr,original] of [['color',b.c],['detail',b.detail]]){
    const values=g.getAttribute(attr)
    assert.equal(values.array.byteLength,original.length*2)
    for(let i=0;i<original.length;i++){
      const actual=T.DataUtils.fromHalfFloat(values.array[i])
      assert.ok(Math.abs(actual-original[i])<=Math.max(.00001,Math.abs(original[i])*.001))
    }
  }
  assert.equal(g.getAttribute('detail').getW(24),-1)
  assert.ok(Math.max(...b.c)>1)
  assert.deepEqual(g.getAttribute('uv').array,Float32Array.from(b.uv))
  assert.deepEqual(g.getAttribute('position').array,Float32Array.from(b.p))
})

test('View culling agrees with both real and mirror frustums at wide, raised and tilted viewpoints',async()=>{
  const {Visibility}=await import('../src/render/visibility.ts')
  const vis=new Visibility()
  const frustum=c=>new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse))
  let hidden=0,reflected=0,visible=0
  for(const [height,aspect,fov] of [[0,1.8,69],[3.2,2.1,46],[6.4,2.32,33]]){
    for(const pitch of [-.7,-.19,0,.4])for(const yaw of [0,.9,-1.4,Math.PI]){
      const c=new T.PerspectiveCamera(fov,aspect,.055,150)
      c.position.set(0,height+1.59,-88)
      c.rotation.set(pitch,yaw,.036,'YXZ');c.updateMatrixWorld()
      vis.update(c,height)
      const m=c.clone()
      m.position.y=height-1.59;m.rotation.set(-pitch,yaw,-.036,'YXZ');m.updateMatrixWorld()
      const a=frustum(c),b=frustum(m)
      for(let x=-24;x<=24;x+=2.4)for(let z=65;z<103;z+=3.3){
        const y=height+1.01
        const s=new T.Sphere(new T.Vector3(x,y,-z),1.32),box=s.getBoundingBox(new T.Box3())
        const seen=a.intersectsSphere(s),mirror=b.intersectsSphere(s)
        assert.equal(vis.item(x,y,z,s.radius),seen||mirror)
        assert.equal(vis.section(box),a.intersectsBox(box)||b.intersectsBox(box))
        if(seen)visible++
        else if(mirror)reflected++
        else hidden++
      }
    }
  }
  assert.ok(visible&&reflected&&hidden)
})

test('Restoring a different tide snaps immediately. Normal changes follow game time, not frame count',async()=>{
  const {tideLevel}=await import('../src/render/surface.ts')
  assert.equal(tideLevel(-.15,false,.01,true),-1.58)
  assert.equal(tideLevel(-1.58,true,.01,true),-.15)
  const expected=tideLevel(-1.58,true,1,false)
  assert.ok(expected> -1.58&&expected< -.15)
  for(const rate of [10,30,60]){
    let level=-1.58
    for(let i=0;i<rate;i++)level=tideLevel(level,true,1/rate,false)
    assert.ok(Math.abs(expected-level)<1e-6)
  }
})

test('Mirror reuses an index prefix and restores all main-view geometry even on a draw failure',async()=>{
  const {Surface}=await import('../src/render/surface.ts')
  const b=new Batch()
  b.trimThreshold=.16
  b.box(0,.9,5,1.1,1.5,1.2,'#182933')
  b.box(.48,.75,4.4,.03,.08,.03,'#eea435')
  b.box(0,1.34,4.38,.92,.036,.033,'!#55ff99')
  const mesh=b.mesh(new T.MeshBasicMaterial()),g=mesh.geometry
  const scene=new T.Scene()
  scene.add(mesh)
  assert.equal(g.index.count,108)
  assert.equal(g.userData.mirrorCount,72,'hull and luminous strip retained')
  const camera=new T.PerspectiveCamera(60,2,.05,150)
  const surface=Object.create(Surface.prototype)
  Object.assign(surface,{cadence:new ReflectionCadence(),resized:true,reflection:camera.clone(),
    uniforms:{reflection:{value:new T.Matrix4()},waterLevel:{value:-.1},clock:{value:0}},
    target:{height:150},mesh:{visible:true}})
  surface.collect(scene)
  const renderer={target:null,getRenderTarget(){return this.target},setRenderTarget(t){this.target=t},
    clear(){},render(){
      assert.equal(g.drawRange.count,72)
      assert.equal(surface.mesh.visible,false)
      throw Error('context lost')
    }}
  assert.throws(()=>surface.update(renderer,scene,camera,haloMaterial(),true,2,0,true,true,false),/context lost/)
  assert.ok(surface.mesh.visible)
  assert.equal(renderer.target,null)
  assert.equal(g.drawRange.count,Infinity)
  assert.equal(g.index.count,108)
})

test('Indexed rounded templates keep every position and lighting normal on the same triangle',()=>{
  for(const [kind,source] of [['round',new T.IcosahedronGeometry(.5,1)],
    ['post',new T.CylinderGeometry(.5,.5,1,10)],['ball',new T.IcosahedronGeometry(.5,0)]]){
    const b=new Batch(true),expected=new Batch(true)
    if(kind==='post')b.post(0,0,0,.5,1,'#e6e6ff')
    else b[kind](0,0,0,1,1,1,'#e6e6ff')
    expected.solid(source,0,0,0,1,1,1,'#e6e6ff')
    assert.equal(b.ix.length,expected.ix.length)
    const count={round:42,post:46,ball:60}
    assert.equal(b.p.length,count[kind]*3,'Only smooth faces can share their normals')
    for(const key of ['p','c','uv','detail']){
      const n=key==='uv'?2:key==='detail'?4:3
      for(let i=0;i<b.ix.length;i++)for(let j=0;j<n;j++)
        assert.equal(b[key][b.ix[i]*n+j],expected[key][expected.ix[i]*n+j])
    }
  }
})


test('District render groups mount for active chunks and release only their GPU geometry on eviction',()=>{
  const makeGroup=()=>{
    const group=new T.Group()
    const geometry=new T.BoxGeometry(1,1,1),pointGeometry=new T.BufferGeometry()
    const material=new T.MeshBasicMaterial(),pointMaterial=new T.PointsMaterial()
    let geometryDisposals=0,pointDisposals=0,materialDisposals=0
    geometry.addEventListener('dispose',()=>geometryDisposals++)
    pointGeometry.addEventListener('dispose',()=>pointDisposals++)
    material.addEventListener('dispose',()=>materialDisposals++)
    pointMaterial.addEventListener('dispose',()=>materialDisposals++)
    group.add(new T.Mesh(geometry,material))
    group.add(new T.Points(pointGeometry,pointMaterial))
    return {group,geometry,pointGeometry,material,get geometryDisposals(){return geometryDisposals},
      get pointDisposals(){return pointDisposals},get materialDisposals(){return materialDisposals}}
  }
  const core=makeGroup(),market=makeGroup(),skyline=makeGroup()
  const port=Object.create(Port.prototype)
  port.sections=[
    {chunkId:'lantern-core',group:core.group,start:0,end:30,bounds:new T.Box3()},
    {chunkId:'lantern-market',group:market.group,start:30,end:64,bounds:new T.Box3()},
    {chunkId:'global',group:skyline.group,start:-80,end:235,bounds:new T.Box3()}
  ]
  const scene=new T.Scene()
  port.syncChunks(scene,new Set(['lantern-core']))
  assert.equal(core.group.parent,scene)
  assert.equal(market.group.parent,null)
  assert.equal(skyline.group.parent,scene)
  port.syncChunks(scene,new Set(['lantern-market']))
  assert.equal(core.group.parent,null)
  assert.equal(core.geometryDisposals,1)
  assert.equal(core.pointDisposals,1,'point buffers are GPU resources too')
  assert.equal(core.materialDisposals,0,'shared materials must not be disposed with a chunk')
  assert.equal(market.group.parent,scene)
  assert.equal(skyline.group.parent,scene)
  port.syncChunks(scene,new Set(['lantern-core','lantern-market']))
  assert.equal(core.group.parent,scene,'a revisited chunk can be mounted again')
  port.syncChunks(scene,new Set(['lantern-market']))
  assert.equal(core.geometryDisposals,2,'mesh buffers are released again on the next eviction')
  assert.equal(core.pointDisposals,2,'point buffers are released again on the next eviction')
  assert.equal(core.materialDisposals,0)
  assert.equal(skyline.group.parent,scene,'the low-detail city skyline remains global')
})
