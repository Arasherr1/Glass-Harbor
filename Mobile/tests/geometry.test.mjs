import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {haloMaterial} from '../src/render/kit.ts'
import {Port} from '../src/render/port.ts'
import {People} from '../src/render/people.ts'
import {Actors} from '../src/render/actors.ts'
import {Cast} from '../src/render/characters.ts'
import {Machinery} from '../src/render/machinery.ts'

// A repeatable asset regression check. These are array lengths and base
// RGBA canvas dimensions, never estimates of total tab memory or GPU VRAM.
test('District mesh arrays, triangle templates and paint surfaces stay within the measured bounds',t=>{
  const document=globalThis.document
  t.after(()=>{if(document)globalThis.document=document;else delete globalThis.document})
  const canvases=new Set()
  globalThis.document={createElement(name){
    assert.equal(name,'canvas')
    const canvas={}
    canvases.add(canvas)
    const ctx={canvas,createRadialGradient(){return {addColorStop(){}}}}
    const paint=new Proxy(ctx,{get:(o,k)=>o[k]??(()=>{})})
    canvas.getContext=()=>paint
    return canvas
  }}
  const scene=new T.Scene(),noise=new T.Texture(),halo=haloMaterial()
  const port=new Port(scene,halo,noise,new T.Color())
  new People(scene)
  new Actors(scene,halo,noise)
  new Cast(scene)
  new Machinery(scene)
  const arrays=new Set(),meshes=new Set()
  let triangles=0
  // Inactive district groups are deliberately not attached to the scene.
  // Include their registered CPU geometry in this content-budget audit.
  const roots=[scene,...port.sections.map(section=>section.group??section.build?.()).filter(Boolean)]
  for(const root of roots)root.traverse(obj=>{
    const g=obj.geometry
    if(!g)return
    if(!meshes.has(g)){
      meshes.add(g)
      if(obj.isMesh)triangles+=(g.index?.count??g.attributes.position.count)/3
    }
    for(const a of [...Object.values(g.attributes),g.index,obj.instanceMatrix,obj.instanceColor])
      if(a)arrays.add(a.array)
  })
  const bytes=[...arrays].reduce((n,a)=>n+a.byteLength,0)
  const pixels=[...canvases].reduce((n,c)=>n+c.width*c.height,0)
  t.diagnostic(JSON.stringify({geometries:meshes.size,triangles,bytes,baseCanvasBytes:4*pixels}))
  // Allow small art changes. Larger changes should repeat the browser comparison.
  assert.ok(meshes.size>=80&&meshes.size<=100)
  assert.ok(triangles>=125000&&triangles<=150000)
  assert.ok(bytes>0&&bytes<=10*1024*1024)
  assert.ok(pixels>0&&4*pixels<=27*1024*1024)
})


test('Dock Span builds in bounded frame steps, cancels on eviction and is deterministic on revisit',t=>{
  const previous=globalThis.document
  const canvases=new Set()
  globalThis.document={createElement(name){
    assert.equal(name,'canvas')
    const canvas={}
    canvases.add(canvas)
    const ctx={canvas,createRadialGradient(){return {addColorStop(){}}}}
    const paint=new Proxy(ctx,{get:(o,k)=>o[k]??(()=>{})})
    canvas.getContext=()=>paint
    return canvas
  }}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})

  const scene=new T.Scene(),port=new Port(scene,haloMaterial(),new T.Texture(),new T.Color())
  const dock=port.sections.find(section=>section.chunkId==='lantern-dock')
  assert.ok(dock?.build,'Dock Span has a synchronous audit factory')
  assert.ok(dock?.buildSteps,'Dock Span has a staged runtime factory')
  assert.equal(dock.group,undefined,'Dock Span geometry is absent before activation')

  port.syncChunks(scene,new Set(['lantern-market']),1)
  assert.equal(dock.group,undefined,'unrelated active chunks do not build Dock Span')
  assert.equal(dock.pending,undefined,'unrelated active chunks do not start a builder')

  // A zero-sized frame budget must not fall back to the synchronous audit builder.
  port.syncChunks(scene,new Set(['lantern-dock']),0)
  assert.equal(dock.pending,undefined,'zero frame budget does not start construction')
  assert.equal(dock.group,undefined,'zero frame budget does not invoke the synchronous factory')

  // One frame advances only one construction step. The partial Section stays
  // CPU-only and is never attached to the visible scene.
  port.syncChunks(scene,new Set(['lantern-dock']),1)
  assert.ok(dock.pending,'activation starts an incremental builder')
  assert.equal(dock.group,undefined,'partial geometry is not exposed as a renderable Group')

  // Leaving during construction drops the generator and its staging arrays.
  port.syncChunks(scene,new Set(['lantern-market']),1)
  assert.equal(dock.pending,undefined,'eviction cancels an incomplete builder')
  assert.equal(dock.group,undefined,'cancelled builds never attach partial geometry')

  // Re-enter and advance one step per frame until the complete Group is ready.
  let frames=0
  while(!dock.group&&frames<100){
    port.syncChunks(scene,new Set(['lantern-dock']),1)
    frames++
  }
  const first=dock.group
  assert.ok(first,'Dock Span finishes within the bounded frame-step limit')
  assert.ok(frames>1,'construction spans multiple render frames')
  assert.equal(first.parent,scene,'only the completed Group is mounted')
  const capture=group=>group.children.filter(obj=>obj.geometry).map(obj=>
    [...obj.geometry.attributes.position.array]
  )
  const firstData=capture(first)
  assert.ok(firstData.length>0)

  let disposed=0
  first.traverse(obj=>{
    if(obj instanceof T.Mesh||obj instanceof T.Points)obj.geometry.addEventListener('dispose',()=>disposed++)
  })
  port.syncChunks(scene,new Set(['lantern-market']),1)
  assert.equal(first.parent,null)
  assert.ok(disposed>0,'eviction disposes the generated GPU geometry')
  assert.equal(dock.group,undefined,'eviction drops the CPU-side Group reference')
  assert.ok(dock.buildSteps,'staged factory remains available for a future visit')

  let revisitFrames=0
  while(!dock.group&&revisitFrames<100){
    port.syncChunks(scene,new Set(['lantern-dock']),1)
    revisitFrames++
  }
  const second=dock.group
  assert.ok(second&&second!==first,'revisit builds a fresh Group')
  assert.equal(revisitFrames,frames,'deterministic builder takes the same number of steps')
  assert.deepEqual(capture(second),firstData,'revisit reproduces identical authored geometry')
  assert.equal(second.parent,scene)
})
