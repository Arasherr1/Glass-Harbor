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
  const roots=[scene,...port.sections.map(section=>section.group)]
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
