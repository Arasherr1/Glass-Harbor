import {enamel} from './paint.ts'
import * as T from 'three'
import {base, blocks, floor, width, sites, echoes, caches, annexes, aisle} from '../sim/layout.ts'
import type {Block, SiteKey, Annex, Ending} from '../sim/layout.ts'
import { Batch, metal, iron, black, brass, linen, gold, ice, pink, white, red, mint, random, canvas, texture } from './kit.ts'
import type {V} from './kit.ts'
import {neonAtlas,emblemAtlas,highRise,sign,emblem} from './graphics.ts'
import {label} from './labels.ts'
import type {Visibility} from './visibility.ts'
import {brothStand,canopy,canopySteps,triage,wardWindows} from './fittings.ts'

const side=Math.PI/2,redPaint='#ae3832',rust='#89422d',dark='#0b1520'
const beams='#53616e', slate='#203143'
let rnd=random(16)
const pick=<T>(list:T[])=>list[Math.floor(rnd()*list.length)]

// Run deferred procedural work with an isolated deterministic stream. The
// previous stream is restored even if a builder throws or yields control.
function withRandom<T>(stream:()=>number,build:()=>T):T{
  const previous=rnd
  rnd=stream
  try{return build()}finally{rnd=previous}
}
// Each staged step borrows the seeded stream only while it advances. Other
// rendering work can keep using the normal random stream between frames.
function* seededSteps<T>(seed:number,create:()=>Generator<void,T,void>):Generator<void,T,void>{
  const stream=random(seed),steps=create()
  while(true){
    const step=withRandom(stream,()=>steps.next())
    if(step.done)return step.value
    yield
  }
}
function drain<T>(steps:Generator<void,T,void>):T{
  let step=steps.next()
  while(!step.done)step=steps.next()
  return step.value
}
// Garden's wire helper yields between small batches of geometry writes.
// A lit segment contains one span and up to three lantern primitives.
function* wireSteps(b:Batch,from:V,to:V,sag:number,r:number,col:string,lanterns=0):Generator<void,void,void>{
  const count=lanterns||10
  let prev=from,grouped=0
  for(let i=1;i<=count;i++){
    const t=i/count
    const p:V=[from[0]*(1-t)+to[0]*t,from[1]*(1-t)+to[1]*t-4*sag*t*(1-t),from[2]*(1-t)+to[2]*t]
    b.span(prev,p,r,col,true)
    if(lanterns&&i<count){
      b.box(p[0],p[1]-.052,p[2],.055,.11,.055,black)
      b.ball(p[0],p[1]-.15,p[2],.107,.14,.107,white)
      b.glow(p[0],p[1]-.145,p[2],1.1,'#ff852e',.69)
    }
    prev=p
    if(lanterns){
      yield
    }else if(++grouped===4||i===count){
      grouped=0
      yield
    }
  }
}

// A pool for every signal and one for the caches. Each type submits one
// instanced solid and one light batch, independent of the number left.
export class PickupBatch{
  items:{key:SiteKey;x:number;y:number;z:number}[]
  mesh:T.InstancedMesh
  lights:T.Points
  local=new T.Object3D()
  position=new T.Vector3()
  offsets:number[]
  constructor(scene:T.Scene,keys:readonly SiteKey[],source:Batch,geometry:T.ShaderMaterial,halo:T.ShaderMaterial){
    this.items=keys.map(key=>{
      const {x,z}=sites[key]
      return {key,x,y:floor(x,z),z}
    })
    this.mesh=new T.InstancedMesh(source.mesh(geometry).geometry,geometry,keys.length)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled=false
    this.offsets=source.glows
    const lamps=new Batch()
    for(let i=0;i<keys.length;i++){
      lamps.glows.push(...source.glows);lamps.glowColors.push(...source.glowColors);lamps.radius.push(...source.radius)
    }
    this.lights=lamps.halos(halo)
    this.lights.frustumCulled=false
    scene.add(this.mesh,this.lights)
  }
  place(taken:SiteKey[],viewer:{x:number;z:number;yaw:number},rotation=0,visibility?:Visibility){
    const {mesh,local,lights,position:p}=this
    const positions=lights.geometry.getAttribute('position')
    const sn=Math.sin(viewer.yaw),cs=Math.cos(viewer.yaw)
    let n=0,m=0
    local.rotation.y=rotation
    for(const {key,x,y,z} of this.items){
      if(taken.includes(key))continue
      const dx=x-viewer.x,dz=z-viewer.z
      if(dx*sn+dz*cs< -2||dx*dx+dz*dz>10000)continue
      if(visibility&&!visibility.item(x,y+.56,z,1.6))continue
      local.position.set(x,y,-z)
      local.updateMatrix()
      mesh.setMatrixAt(n++,local.matrix)
      for(let i=0;i<this.offsets.length;i+=3){
        p.fromArray(this.offsets,i).applyMatrix4(local.matrix)
        positions.setXYZ(m++,p.x,p.y,p.z)
      }
    }
    mesh.visible=lights.visible=n!==0
    mesh.count=n;lights.geometry.setDrawRange(0,m)
    if(n){
      mesh.instanceMatrix.needsUpdate=true
      positions.needsUpdate=true
    }
  }
}

class Section {
  hull=new Batch()
  letters=new Batch()
  badges=new Batch()
  windows=new Batch()
  constructor(){this.hull.trimThreshold=.16}
}
export type SectionMesh={
  group?:T.Group
  build?:()=>T.Group
  buildSteps?:()=>Generator<void,T.Group,void>
  pending?:Generator<void,T.Group,void>
  chunkId:string
  start:number
  end:number
  bounds:T.Box3
}
export class Port{
  sections:SectionMesh[]=[]
  gates:T.Group[]=[]
  flood:T.Group
  signals:PickupBatch
  chests:PickupBatch
  hazard=new T.Group()
  hand=new T.Group()
  box:T.Group
  news=new T.Group()
  ticker=canvas(1024,192)
  bulletin=texture(this.ticker)
  edition:Ending|null=null
  report(ending:Ending|null){
    this.news.visible=!!ending
    if(ending===null||this.edition===ending)return
    this.edition=ending
    const [text,ink]={
      free:['THE HARBOR SINGS','#71ffda'],
      destroy:['SAINTS   /   NIGHT CLINIC','#fe68b2'],
      deliver:['MERIDIAN    •    UNDER WATCH','#ff9656']
    }[ending]
    const c=this.ticker
    c.save()
    c.fillStyle='#091721';c.fillRect(0,0,1024,192)
    c.fillStyle=ink;c.fillRect(0,0,1024,7);c.fillRect(0,185,1024,7)
    c.textAlign='center';c.textBaseline='middle';c.font='700 113px "Barlow Condensed"'
    c.shadowColor=ink;c.shadowBlur=19
    c.fillText(text,512,87,949)
    c.fillStyle='#ffffef';c.globalAlpha=.51;c.fillText(text,512,87,949)
    c.restore();this.bulletin.needsUpdate=true
  }
  geometry:T.ShaderMaterial
  plates=new T.MeshBasicMaterial({vertexColors:true,map:neonAtlas()})
  insignia=new T.MeshBasicMaterial({vertexColors:true,map:emblemAtlas(),alphaTest:.4,side:T.DoubleSide})
  glass=new T.MeshBasicMaterial({vertexColors:true,map:highRise()})
  halo:T.ShaderMaterial

  group(s:Section){
    const result=new T.Group()
    if(s.hull.p.length)result.add(s.hull.mesh(this.geometry))
    if(s.hull.glows.length)result.add(s.hull.halos(this.halo))
    if(s.letters.p.length)result.add(s.letters.mesh(this.plates))
    if(s.badges.p.length)result.add(s.badges.mesh(this.insignia))
    if(s.windows.p.length)result.add(s.windows.mesh(this.glass))
    return result
  }
  // Only active district groups are attached to the scene. The Dock Span is
  // also CPU-lazy: its authored geometry is built on first activation, then
  // dropped on eviction so the factory can recreate it on a later visit.
  // Advance at most a small, fixed number of procedural build steps per
  // render frame. Incomplete groups stay detached and can be abandoned safely.
  syncChunks(scene:T.Scene,active:ReadonlySet<string>,stepsPerFrame=4){
    let budget=Math.max(0,Math.floor(stepsPerFrame))
    const staged:SectionMesh[]=[]
    for(const section of this.sections){
      const wanted=section.chunkId==='global'||active.has(section.chunkId)
      if(wanted){
        if(!section.group&&section.buildSteps){
          // Do not allocate a builder when this frame has no construction budget.
          if(budget>0){
            section.pending??=section.buildSteps()
            if(section.pending)staged.push(section)
          }
        }else if(!section.group&&section.build){
          section.group=section.build()
          section.bounds=new T.Box3().setFromObject(section.group).expandByScalar(3)
        }
        if(section.group&&section.group.parent!==scene)scene.add(section.group)
      }else{
        // An incomplete builder owns CPU-side Batch arrays only: dropping it
        // cancels the build before any GPU geometry has been created.
        section.pending=undefined
        if(section.group){
          if(section.group.parent===scene)scene.remove(section.group)
          section.group.traverse(object=>{
            if(object instanceof T.Mesh||object instanceof T.Points)object.geometry.dispose()
          })
          // Lazy factories retain no generated Group or typed-array graph.
          if(section.buildSteps)section.group=undefined
        }
      }
    }

    // Share the frame budget round-robin so a second nearby chunk cannot be
    // starved behind the first section in registry order.
    while(budget>0&&staged.length){
      let progressed=false
      for(const section of staged){
        if(budget<=0)break
        const pending=section.pending
        if(!pending)continue
        const step=pending.next()
        budget--
        progressed=true
        if(step.done){
          section.group=step.value
          section.pending=undefined
          section.bounds=new T.Box3().setFromObject(section.group).expandByScalar(3)
          if(section.group.parent!==scene)scene.add(section.group)
        }
      }
      if(!progressed)break
    }
  }
  constructor(scene:T.Scene,halo:T.ShaderMaterial,noise:T.Texture,haze:T.Color){
    this.geometry=enamel(noise,haze)
    this.halo=halo
    // Group by neighbourhood. The skyline stays visible, fittings outside the fog can be culled.
    const add=(s:Section,start:number,end:number,chunkId:string)=>{
      const group=this.group(s)
      // Light sprites extend beyond their point centers.
      this.sections.push({group,chunkId,start,end,bounds:new T.Box3().setFromObject(group).expandByScalar(3)})
      if(chunkId==='global')scene.add(group)
    }
    const skyline=new Section()
    city(skyline)
    add(skyline,-80,235,'global')
    const ranges=[
      [-4,19,'lantern-core'],
      [19,36,'lantern-core'],
      [36,64,'lantern-market'],
      [64,96,'lantern-clinic'],
      [96,124,'lantern-garden'],
      [124,156,'lantern-dock']
    ] as const
    for(const [from,to,chunkId] of ranges){
      if(chunkId==='lantern-dock'||chunkId==='lantern-garden'){
        // Keep the two adjacent waterfront sections CPU-lazy. Each has its
        // own random stream, so frame interleaving cannot change authored art.
        const dockChunk=chunkId==='lantern-dock'
        const seed=dockChunk?124156:124097
        const bounds=dockChunk
          ?new T.Box3(new T.Vector3(-20,-2,-160),new T.Vector3(20,20,-120))
          :new T.Box3(new T.Vector3(-24,-3,-128),new T.Vector3(48,20,-94))
        const makeGroup=(s:Section)=>this.group(s)
        const create=()=>seededSteps(seed,()=>{
          const s=new Section()
          return (function*(){
            yield* quaySteps(s,from,to,!dockChunk)
            for(const o of blocks)if(o.z>=from&&o.z<to&&Math.abs(o.x)<7){
              if(!dockChunk&&o.kind==='crate')yield* crateSteps(s,o)
              else{prop(s,o);yield}
            }
            if(dockChunk)yield* dockSteps(s)
            else yield* gardenSteps(s)
            return makeGroup(s)
          })()
        })
        this.sections.push({
          chunkId,start:from,end:to,bounds,
          build:()=>drain(create()),
          buildSteps:create
        })
        continue
      }
      const s=new Section()
      quay(s,from,to)
      for(const o of blocks)if(o.z>=from&&o.z<to&&Math.abs(o.x)<7)prop(s,o)
      if(from===-4)lantern(s)
      if(from===19)clock(s)
      if(from===36)market(s)
      if(from===64)clinic(s)
      add(s,from,to,chunkId)
    }
    for(const [index,a] of annexes.entries()){
      const s=new Section()
      outpost(s,a)
      for(const o of blocks)if(o.x*a.side>=a.inner&&o.z>=a.min&&o.z<=a.max)prop(s,o)
      add(s,a.min,a.max,index===0?'lantern-drydock':'lantern-ward')
    }
    for(const z of [28.88,73.62,95.78,126.77,137.98]){
      const gate=new Section()
      barricade(gate,0,z,width(z)*2,base(z))
      const g=this.group(gate)
      g.userData.limit=z-.1;this.gates.push(g);scene.add(g)
    }
    const flood=new Section()
    for(const z of [37.58,59.72])barricade(flood,-4.97,z,3.48,-.13,true)
    this.flood=this.group(flood)
    scene.add(this.flood)
    // One reversible set of street banners. Keep the materials pooled when
    // replaying the final choice so the three outcomes cannot accumulate.
    const banners=new Batch(),fixture=new Section()
    for(const [y,z] of [[3.82,15.61],[3.3,62.53],[7.66,137.19]]){
      fixture.hull.box(0,y,z+.078,5.37,1.06,.13,iron)
      for(const x of [-2.52,2.52])fixture.hull.post(x,y+1.14,z+.069,.021,1.47,metal)
      banners.lettering(0,y,z,5.24,.98,0)
      banners.lettering(0,y,z+.156,5.24,.98,Math.PI)
    }
    this.news.add(this.group(fixture),banners.mesh(new T.MeshBasicMaterial({map:this.bulletin})))
    this.news.visible=false;scene.add(this.news)
    const supply=new Section()
    sealed(supply.hull,2.4,1.21,87)
    this.box=this.group(supply);scene.add(this.box)
    const leak=new Section()
    for(let i=0;i<14;i++){
      const x=2.15+i*.158
      leak.hull.span([x,.031,49.3+rnd()],[x+.175,.1+rnd()*.26,49.4+rnd()],.015,ice)
      leak.hull.glow(x,.1,49.8,.68,'#27feff',.85)
    }
    this.hazard=this.group(leak);scene.add(this.hazard)
    const dial=new Section()
    dial.hull.box(0,.85,0,.092,1.81,.062,red)
    dial.hull.glow(0,1.75,0,.54,'#ff6560')
    this.hand=this.group(dial);this.hand.position.set(-9.61,9.79,-30.17);scene.add(this.hand)
    const crate=new Batch()
    sealed(crate,0,.2,0)
    crate.glow(0,.44,0,1.7,'#ff8f25')
    this.chests=new PickupBatch(scene,caches,crate,this.geometry,halo)
    this.chests.local.scale.set(.69,.8,.67)
    const echo=new Batch()
    echo.post(0,.14,0,.29,.28,metal)
    echo.post(0,.29,0,.21,.04,'!#987eff')
    for(let i=0;i<9;i++){
      const h=.09+.39*Math.sin(i*7)**2
      echo.box((i-4)*.053,.86,0,.03,h,.04,'!#dfbbff')
    }
    echo.glow(0,.81,0,1.9,'#ad69ff',.89)
    this.signals=new PickupBatch(scene,echoes,echo,this.geometry,halo)
  }
}

function tower(s:Section,x:number,z:number,w:number,d:number,h:number,accent:string){
  const b=s.hull
  const y=(h-2)/2
  b.box(x,y,z,w,h+2,d,slate)
  const u=rnd()*.75,v=rnd()*.75
  for(const dir of [-1,1]){
    s.windows.panel(x,y,z-dir*(d/2+.012),w,h+2,dir===1?0:Math.PI,u,v,u+w/24,v+h/47,dir>0?'#dfefff':'#acb9ce')
    s.windows.panel(x+dir*(w/2+.012),y,z,d,h+2,side*dir,u,v,u+d/26,v+h/50,'#a4ccd9')
    b.box(x+dir*w*.49,y,z-d*.501,.28,h+2,.31,iron)
  }
  b.box(x,h,z,w+.37,.44,d+.4,metal)
  b.box(x,h+.17,z,w+.14,.095,d+.17,accent)
  b.box(x+w*.09,h+.85,z,w*.62,1.68,d*.67,iron)
  b.box(x,h+2,z,.12,5,.13,black)
  b.ball(x,h+4.54,z,.2,.2,.2,red)
  if(rnd()<.48){
    b.box(x+w*.37,h*.68,z-d/2-.08,.16,h*.63,.18,accent)
    b.box(x-w*.43,h*.84,z-d/2-.08,.085,h*.32,.18,accent)
  }
}
function city(s:Section){
  for(const k of [-1,1]){
    for(let n=0;n<2;n++){
      for(let z=-50;z<221;){
        const w=9+rnd()*13,d=9+rnd()*11
        const far=k<0&&z<50 || z>95&&z<136
        const x=far||k<0&&z<100?52+n*22:24+n*23
        tower(s,k*(x+rnd()*14),z,w,d,(far?4:10)+rnd()*(n?70:far?11:25),pick([ice,pink,gold,metal,metal]))
        z+=d+2+rnd()*4
      }
    }
    for(let x=-24;x<28;x+=11)tower(s,x,k===1?185:-27,10.9,14,14+rnd()*41,pick([ice,pink,gold]))
  }
  for(const z of [1,17,33,48,64,78,89,137,151])tower(s,12.5,z,10.2,13.82,rnd()*14+11,pick([ice,pink,metal]))
  for(const z of [139])tower(s,-13.48,z,10,16,rnd()*17+8,ice)
  for(const [x,z,h] of [[-43,23,5],[-38,39,8],[-18,104,12],[39,115,13],[-20,154,15],[24,-9,13]])crane(s.hull,x,z,h)
  for(const z of [25,37,112,161]){
    const b=s.hull
    const x=z===112?42:z===25?-45:-15
    b.box(x,-.81,z,3,1.45,10,rust)
    b.box(x,.05,z,2.95,.4,10,black)
    b.box(x,.69,z+2,2.42,1.45,3,beams)
    b.box(x,1,z+2,2.43,.34,3.08,gold)
    b.box(x,1.49,z+2,2.8,.2,3.45,black)
    b.post(x,2,z+3,.036,3,black)
    b.glow(x,3.45,z+3,.72,'#ff4028')
  }
}
function crane(b:Batch,x:number,z:number,h:number){
  const c='#314652'
  const dir=Math.sign(-x)
  for(const j of [-1,1]){
    b.span([x-1,0,z+j],[x,h,z+j*.5],.18,c,true)
    b.span([x+1,0,z+j],[x,h,z+j*.5],.18,c,true)
    b.span([x-3*dir,h,z+j*.5],[x+dir*8,h+7,z+j*.5],.15,c,true)
    b.span([x-3*dir,h+.7,z+j*.5],[x+dir*8,h+7.77,z+j*.5],.13,c,true)
  }
  b.box(x,h,z,3,1.2,2.5,c)
  b.box(x,h+.72,z,2.5,.22,2.6,ice)
  b.box(x-3*dir,h,z,2.3,2,2.4,iron)
  b.box(x-2*dir,h+2,z,.18,5,.18,iron)
  b.span([x-2*dir,h+4.5,z],[x+dir*8,h+7.5,z],.047,black,true)
  b.span([x-2*dir,h+4.5,z],[x-3*dir,h,z],.047,black,true)
  b.box(x+dir*7.9,h+3.3,z,.04,7.7,.05,black)
  b.box(x+dir*7.9,h-.9,z,1.42,.85,1.13,rust)
  b.ball(x+dir*8,h+7.82,z,.22,.22,.22,red)
  b.glow(x+dir*8,h+7.82,z,1.4,'#ff2234')
}

function* railSteps(b:Batch,x:number,y:number,z:number):Generator<void,void,void>{
  b.box(x,y+.45,z,.11,1.02,.11,beams)
  b.box(x,y+.15,z,.19,.3,.17,iron)
  b.box(x,y+.76,z,.127,.095,.117,brass)
  yield
}
function rail(b:Batch,x:number,y:number,z:number){
  drain(railSteps(b,x,y,z))
}
function* quaySteps(s:Section,start:number,end:number,granular=false):Generator<void,void,void>{
  const b=s.hull
  for(const dir of [-1,1]){
    const edge=(z:number)=>dir*(width(z)+.02)
    for(let z=start;z<end;){
      let next=Math.min(z+(z<96||z>=126?3:2),end)
      const join=annexes.find(a=>a.side===dir&&z<a.entry+aisle&&next>a.entry-aisle)
      if(join){
        if(z>=join.entry-aisle-.001){z=join.entry+aisle;continue}
        next=join.entry-aisle
      }
      const y=floor(edge(z),z),y1=floor(edge(next),next)
      if(granular)yield* railSteps(b,edge(z),y,z)
      else rail(b,edge(z),y,z)
      for(const h of [.08,.53,.91]){
        b.span([edge(z),y+h,z],[edge(next),y1+h,next],h===.08?.1:.044,h===.91?beams:iron,true)
        if(granular)yield
      }
      if(z%2===0){
        b.box(edge(z),y+.99,z,.17,.078,.17,z>=75&&z<=96?mint:gold)
        if(granular)yield
        b.glow(edge(z),y+1.03,z,.78,z>=75&&z<=96?'#12ffa2':'#ff8430',.85)
        if(granular)yield
      }
      if(z%3===0){
        b.box(edge(z),y-1.9,z,.38,3.8,.38,iron)
        if(granular)yield
      }
      z=next
      if(!granular)yield
    }
    if(start===-4){
      b.box(0,.83,-3.82,13.46,.13,.12,brass)
      if(granular)yield
      b.box(0,.32,-3.82,13.5,.63,.18,iron)
      if(granular)yield
      for(let i=-6;i<=6;i+=2){
        if(granular)yield* railSteps(b,i,0,-3.82)
        else rail(b,i,0,-3.82)
      }
      if(!granular)yield
    }
    for(let z=start+2;z<end;z+=8){
      if(start===96||start===64)continue
      if(dir>0&&z<74 || (z>=36&&z<=61))continue
      const x=edge(z)-dir*.12
      const y=base(z)
      if(granular){
        b.post(x,y+1.62,z,.081,3.24,iron);yield
        b.post(x,y+.41,z,.15,.82,beams);yield
        b.post(x,y+3.18,z,.13,.19,brass);yield
        b.span([x,y+3.12,z],[x-dir*.57,y+3.12,z],.055,iron,true);yield
        yield* lampSteps(b,x-dir*.57,y+2.85,z)
      }else{
        b.post(x,y+1.62,z,.081,3.24,iron)
        b.post(x,y+.41,z,.15,.82,beams)
        b.post(x,y+3.18,z,.13,.19,brass)
        b.span([x,y+3.12,z],[x-dir*.57,y+3.12,z],.055,iron,true)
        lamp(b,x-dir*.57,y+2.85,z)
        yield
      }
    }
  }
}
function quay(s:Section,start:number,end:number){
  drain(quaySteps(s,start,end))
}
function* lampSteps(b:Batch,x:number,y:number,z:number,c=gold):Generator<void,void,void>{
  b.post(x,y+.13,z,.17,.075,black,true)
  b.post(x,y,z,.119,.26,c)
  b.post(x,y-.136,z,.135,.055,iron)
  b.glow(x,y,z,1.69,c===gold?'#ff7632':'#ff2874',.88)
  yield
  b.glow(x,y,z-.118,.53,c===gold?'#ffbe4c':'#ff3286',.67)
  yield
}
function lamp(b:Batch,x:number,y:number,z:number,c=gold){
  drain(lampSteps(b,x,y,z,c))
}
function bridge(b:Batch,z:number,y:number){
  b.box(0,y,z,22,.45,2.8,black)
  for(const j of [-1,1]){
    const q=z+j*1.44
    for(const h of [0,.54,1.13,2.98])b.box(0,y+h,q,22,h===0||h>2?.21:.044,.14,beams)
    for(let i=-5;i<5;i++){
      b.box(i*2.23,y+1.54,q,.17,3.17,.25,iron)
      b.span([i*2.23,y+(i%2?0:3),q],[i*2.23+2.23,y+(i%2?3:0),q],.09,beams,true)
      b.box(i*2.23+1.1,y+2.8,q-j*.25,1.15,.11,.18,white)
      b.glow(i*2.23+1.1,y+2.81,q,2,'#ff8734',.56)
    }
    b.box(j*6.8,y*.5,z,.39,y,1.92,iron)
    b.span([j*6.8,y-2.13,z],[j*4.2,y-.21,z],.18,metal,true)
  }
  for(let i=-7;i<8;i+=2){
    b.box(i,y-.21,z,.18,.2,3,metal)
    b.box(i,y-.36,z,.097,.08,1.43,white)
  }
  b.box(0,y+3.14,z,22,.27,3.1,iron)
}


function* bannerSteps(b:Batch,x:number,y:number,z:number,w:number,h:number,color:string):Generator<void,void,void>{
  b.box(x,y,z,w,h,.031,color)
  yield
  for(let i=0;i<2;i++){
    const j=y-h*.18-i*.135
    b.span([x-w*.46,j,z-.03],[x,j+.145,z-.03],.034,linen,true)
    b.span([x+w*.46,j,z-.03],[x,j+.145,z-.03],.034,linen,true)
    yield
  }
  b.box(x,y+h/2,z,w+.28,.084,.087,black)
  yield
}
function banner(b:Batch,x:number,y:number,z:number,w:number,h:number,color:string){
  drain(bannerSteps(b,x,y,z,w,h,color))
}
function lantern(s:Section){
  const b=s.hull
  brothStand(b,s.letters)
  bridge(b,15.9,8.3)
  b.wire([-7,5.3,5],[6.8,6.11,8.8],1.4,.033,black)
  b.wire([-7,5.1,5],[6.8,6.04,8.8],1.72,.013,black,18)
  b.wire([-7.1,8.8,3],[6.8,9.55,14.4],1.2,.018,black)
  b.wire([-7.1,4.8,6],[6.8,6.6,9],1.02,.012,black)
  b.wire([-6.5,5.3,5],[-6.5,8.8,15.5],1.7,.026,black)
  b.post(-6.72,2.8,5,.13,5.6,black)
  for(const z of [2.9,5.1,14.72,18.2]){
    b.box(6.82,5,z,.58,10,.54,iron)
    b.post(6.43,4,z,.13,8,beams)
    for(let i=0;i<4;i++)b.post(6.43,i*2+.4,z,.15,.12,brass)
    lamp(b,6.27,3.3,z)
  }
  for(const y of [3.8,5.76,8.9]){
    b.span([6.8,y,-4],[6.8,y,19],.18,beams)
    for(let z=-2;z<19;z+=2)b.span([6.8,y,z],[6.8,y,z+.12],.225,iron)
  }
  for(let z=0;z<19;z+=3){
    b.box(6.8,6.9,z,.8,.47,1.9,black)
    b.box(6.38,6.89,z,.046,.21,1.25,brass)
    if(z%2===0)banner(b,5.98,5.25,z,1.01,2.27,redPaint)
  }
  b.box(6.99,1.6,10,.4,3.4,9.86,'#9b4329')
  for(const y of [1.53,2.13,2.84]){
    b.box(6.62,y,10,.44,.08,9.54,brass)
    b.box(6.61,y-.067,10,.09,.044,9.55,white)
    for(let i=0;i<24;i++){
      const h=.13+rnd()*.22
      const z=5.61+i*.384
      b.box(6.61,y+.06+h/2,z,.17,h,.18,pick([brass,iron,'#a43a16','#653a31','#fbd6a2']))
      b.box(6.61,y+h+.08,z,.095,.1,.085,brass)
    }
  }
  for(let i=0;i<10;i++){
    const z=5.49+i
    b.box(5.51,3.18,z,3.77,.09,1.01,i%2?'#881132':'#c82051',0,.185)
    b.box(3.7,2.74,z,.08,.32,.974,i%2?'#b51443':'#e53056')
    b.box(3.64,2.61,z,.024,.045,.999,pink)
    b.span([3.69,2.79,z-.45],[6.8,2.33,z-.45],.031,brass,true)
    b.box(4.6,2.86,z,.082,.095,.94,white)
    if(i%2===0){
      lamp(b,4.12,2.43,z)
      b.glow(5.05,1.32,z,2.2,'#ff991c',.36)
    }
  }
  for(const z of [5.15,14.86]){
    b.box(4.31,1.48,z,.076,2.96,.088,brass)
    b.box(6.16,1.15,z,.18,2.3,.18,rust)
  }
  // Projecting sign catches the approach, the long second sign faces the boardwalk.
  const a=-.76
  b.box(5.36,4.14,10.37,5.54,1.42,.18,dark,a)
  sign(s.letters,0,5.29,4.14,10.29,5.44,1.34,a)
  b.glow(4.78,4.21,10.24,5.32,'#ff0762',.42)
  b.span([4,4.61,11.07],[6.75,5.71,11.1],.068,black,true)
  b.span([4,3.6,11.07],[6.72,3.32,11.1],.062,black,true)
  emblem(s.badges,1,4.02,5.63,11.13,1.82,-.48)
  b.glow(3.99,5.63,11.06,2.92,'#ff1762',.36)
  sign(s.letters,0,6.17,3.99,10,8.35,1.16,-side)
  for(const z of [6.28,7.86,9.52,12.26,13.86]){
    b.post(4.1,.37,z,.049,.73,beams)
    b.post(4.1,.074,z,.19,.087,black)
    b.post(4.1,.71,z,.225,.12,redPaint)
    b.post(4.47,1.12,z,.108,.115,linen)
    b.post(4.84,1.21,z+.26,.068,.32,brass)
  }
  person(b,5.51,.06,7.54,brass,1)
  // The broker and the other quest characters are articulated in People.
  person(b,5.37,.06,13.05,slate,1)
  sign(s.letters,1,0,8.38,14.22,5.15,1.03)
  emblem(s.badges,3,-5.89,3.81,12.74,1.39,.17)
  b.span([-5.7,2.76,12.91],[-5.7,4.28,12.91],.095,black)
  for(let z=-2;z<5;z+=2.17){
    b.post(6.15,.38,z,.41,.76,iron)
    b.post(6.15,.59,z,.428,.15,brass)
    b.post(6.15,.1,z,.45,.15,metal)
  }
}
function person(b:Batch,x:number,y:number,z:number,coat:string,dir:number){
  for(const s of [-1,1]){
    b.span([x,y+.06,z+s*.17],[x+.03,y+.93,z+s*.087],.093,black)
    b.box(x-dir*.045,y+.08,z+s*.17,.27,.18,.16,iron)
    b.span([x,y+1.43,z+s*.22],[x-dir*.16,y+1.1,z+s*.32],.092,coat)
    b.span([x-dir*.16,y+1.1,z+s*.32],[x-dir*.37,y+1.22,z+s*.18],.08,iron)
    b.ball(x-dir*.37,y+1.2,z+s*.18,.15,.19,.15,linen)
  }
  b.ball(x,y+1.13,z,.56,.84,.68,coat)
  b.ball(x,y+1.53,z,.55,.51,.51,dark)
  b.ball(x-dir*.12,y+1.62,z,.39,.43,.36,'#b27a5b')
  b.ball(x-dir*.064,y+1.75,z,.47,.29,.41,iron)
  b.box(x-dir*.27,y+1.657,z,.085,.052,.32,black)
  b.box(x-dir*.31,y+1.66,z,.025,.024,.21,ice)
}
function clock(s:Section){
  const b=s.hull
  const x=-9.61,z=32.87
  b.box(x,3.5,z,4.56,11.5,4.17,slate)
  b.box(x,9.74,z,5,4.24,4.86,iron)
  for(const off of [-1,1]){
    for(const f of [-1,1]){
      const rx=x+off*2.25,rz=z+f*2.26
      b.box(rx,5.14,rz,.58,13.77,.69,beams)
      b.box(rx,10.07,rz,.81,3.45,.78,iron)
      b.post(rx,12.17,rz,.22,1.93,metal,true)
      b.ball(rx,13.23,rz,.14,.14,.14,gold)
    }
    for(const y of [2.2,4.58,7.35,11.92]){
      b.box(x,y,z,5.48,.24,5.16,black)
      b.box(x,y+.13,z,5.42,.052,5.14,brass)
    }
  }
  b.box(x,12.32,z,2.92,.76,3.24,beams)
  b.post(x,13.07,z,1.25,1.58,slate,true)
  b.post(x,14.54,z,.065,3.25,black)
  b.ball(x,16.1,z,.19,.22,.19,red)
  b.glow(x,16.11,z,2,'#ff4523')
  for(let i=0;i<4;i++){
    const a=side*i
    const sx=x+Math.sin(a)*2.62,sz=z-Math.cos(a)*2.62
    emblem(s.badges,0,sx,9.79,sz,4.03,a)
    b.glow(sx,9.79,sz,7,'#ff944e',.29)
    if(i>1)continue
    b.box(sx,3.8,sz,.96,6.98,.25,dark,a)
    const x0=sx+Math.sin(a)*.15,z0=sz-Math.cos(a)*.15
    b.box(x0,3.94,z0,.088,6.51,.043,ice,a)
    for(let j=0;j<25;j++)b.box(x0,.94+j*.25,z0,j%4?.35:.92,.04,.055,ice,a)
    b.glow(x0,4.2,z0,4.66,'#00d5ff',.55)
  }
  b.box(x,6.1,z-2.9,1.56,3.73,.36,dark)
  for(let i=0;i<13;i++)b.box(x,4.2+i*.28,z-3.1,i%3===0?1.33:.72,.071,.054,ice)
  b.box(x,5.88,z-3.1,.14,3.6,.071,ice)
  b.wire([x,7.46,z],[6.83,5.52,21.3],2.15,.02,black,21)
  b.wire([x,7.4,z],[6.84,6.5,22],2.85,.038,black)
  for(const t of [20,27.8,32.9]){
    b.box(7.32,2.8,t,1.2,6,7,iron)
    b.box(6.7,1.76,t,.16,2.1,4.4,metal)
    for(let j=0;j<9;j++)b.box(6.57,1+j*.2,t,.08,.03,4.33,black)
    sign(s.letters,t===20?10:t>30?8:9,6.61,3.68,t,4.65,1,-side)
    lamp(b,6.46,2.37,t-2.35)
    banner(b,5.91,4.58,t-2.54,.95,2.54,'#a4243f')
  }
  sign(s.letters,8,-4.5,2.36,35.42,3.28,.8)
  b.box(-4.54,1.24,35.62,.087,2.45,.15,metal)
}
function barricade(s:Section,x:number,z:number,w:number,y:number,water=false){
  const b=s.hull,c=water?ice:red
  for(const k of [-1,1]){
    b.box(x+k*(w/2-.14),y+.84,z,.22,1.68,.22,iron)
    b.box(x+k*(w/2-.14),y+1.68,z,.24,.17,.24,c)
    b.glow(x+k*(w/2-.14),y+1.68,z,1.43,water?'#13cfff':'#ff4e26')
  }
  for(let i=0;i<4;i++)b.box(x,y+.18+i*.38,z,w,.023,.044,c)
  for(let i=-1;i<=1;i++)b.box(x+i*.22,y+1.34,z,.11,.36,.049,c,0,-.36)
}


function* crateSteps(s:Section,o:Block):Generator<void,void,void>{
  const {x,z,w,h,d,kind}=o
  const b=s.hull,y=floor(x,z),mid=y+h/2,face=z-d/2
  const c=pick([rust,beams,'#354859','#516362',metal])
  b.box(x,mid,z,w-.07,h-.08,d-.07,c);yield
  for(const j of [-1,1]){
    b.box(x,mid+j*(h/2-.083),z,w,.16,d,iron);yield
    b.box(x+j*(w/2-.08),mid,z,.128,h-.08,d,metal);yield
    b.box(x,mid+j*(h/2-.18),z,w-.32,.04,d-.04,black);yield
    b.box(x+j*(w*.25),mid,z,.056,h+.012,d+.012,black);yield
    b.box(x,mid+.03,z+j*(d/2-.012),w*.36,h*.31,.052,black);yield
    const cargo=kind==='planter'?'seed':z>=74&&z<96||x< -13&&z>48?'cold':'freight'
    const idWidth=Math.min(w*.35,h*.58)
    label(s.letters,cargo,x,mid+.03,z+j*(d/2+.02),idWidth,idWidth*.5,j>0?Math.PI:0);yield
    b.box(x+j*w*.25,mid+h*.37,face-.014,.116,.072,.027,brass);yield
    b.box(x+j*w*.25,mid-h*.36,face-.014,.116,.046,.027,metal);yield
    if(w>1.5){
      b.box(x+j*(w/2-.08),mid,face-.014,.083,h*.34,.037,cargo==='cold'?mint:brass);yield
      b.box(x+j*(w/2-.08),mid+h*.264,face-.014,.081,h*.048,.037,black);yield
    }
  }
  b.box(x-w*.27,mid+h*.27,face,.18,.043,.017,gold);yield
  if(kind==='crate'&&d>=1.2)for(const j of [-1,1]){
    const width=Math.min(h*.83,d*.67)
    b.box(x+j*(w/2-.004),mid,z,.041,width*.5,width,iron);yield
    label(s.letters,z>70&&z<95?'cold':'freight',x+j*(w/2+.02),mid,z,width*.9,width*.44,j*side);yield
  }
}
function prop(s:Section,o:Block){
  const {x,z,w,h,d,kind}=o
  const b=s.hull, y=floor(x,z),mid=y+h/2
  const face=z-d/2
  const dir=Math.sign(x)||1
  const c=pick([rust,beams,'#354859','#516362',metal])
  if(kind==='crate'||kind==='planter'){
    b.box(x,mid,z,w-.07,h-.08,d-.07,c)
    for(const j of [-1,1]){
      b.box(x,mid+j*(h/2-.083),z,w,.16,d,iron)
      b.box(x+j*(w/2-.08),mid,z,.128,h-.08,d,metal)
      b.box(x,mid+j*(h/2-.18),z,w-.32,.04,d-.04,black)
      b.box(x+j*(w*.25),mid,z,.056,h+.012,d+.012,black)
      b.box(x,mid+.03,z+j*(d/2-.012),w*.36,h*.31,.052,black)
      const cargo=kind==='planter'?'seed':z>=74&&z<96||x< -13&&z>48?'cold':'freight'
      const idWidth=Math.min(w*.35,h*.58)
      label(s.letters,cargo,x,mid+.03,z+j*(d/2+.02),idWidth,idWidth*.5,j>0?Math.PI:0)
      b.box(x+j*w*.25,mid+h*.37,face-.014,.116,.072,.027,brass)
      b.box(x+j*w*.25,mid-h*.36,face-.014,.116,.046,.027,metal)
      if(w>1.5){
        b.box(x+j*(w/2-.08),mid,face-.014,.083,h*.34,.037,cargo==='cold'?mint:brass)
        b.box(x+j*(w/2-.08),mid+h*.264,face-.014,.081,h*.048,.037,black)
      }
    }
    b.box(x-w*.27,mid+h*.27,face,.18,.043,.017,gold)
    if(kind==='crate'&&d>=1.2)for(const j of [-1,1]){
      const width=Math.min(h*.83,d*.67)
      b.box(x+j*(w/2-.004),mid,z,.041,width*.5,width,iron)
      label(s.letters,z>70&&z<95?'cold':'freight',x+j*(w/2+.02),mid,z,width*.9,width*.44,j*side)
    }
    if(kind==='planter')plants(b,x,y+h,z,w,d)
  }else if(kind==='counter'){
    b.box(x,mid,z,w-.06,h-.12,d-.035,z<15?'#863b28':beams)
    b.box(x,y+h-.036,z,w,.08,d,z<16?brass:'#869797')
    b.box(x,mid,z,w-.031,h*.13,d+.015,iron)
    b.box(x,y+h-.17,z,w-.011,.028,d+.012,z<16?gold:mint)
    for(let j=face+.35;j<z+d/2;j+=.62)b.box(x,mid,j,w-.023,h-.15,.065,iron)
  }else if(kind==='sign'){
    const color=z>100?gold:ice
    b.box(x,mid,z,w*.79,h,d,iron)
    b.box(x,mid-.11,z,w*.6,h*.48,d*1.01,metal)
    b.box(x,mid-.1,z,w*.42,h*.27,d*1.02,black)
    b.box(x,y+h*.76,z,w,.54,d+.028,black)
    b.box(x,y+h*.76,z,w*.87,.42,d+.032,'#16475b')
    for(let i=0;i<6;i++){
      const length=w*(i%3===0?.65:.42)
      b.box(x-w*.36+length/2,y+h*.86-i*.059,z,length,.017,d+.044,i%3===0?color:linen)
    }
    b.box(x,y+h-.06,z,w,.054,d+.04,color)
    b.glow(x,y+h,face-.02,1.82,z>100?'#ffaa42':'#23dfff',.73)
    b.box(x,y+.14,z,w,.28,d,metal)
    if(z===66.28)emblem(s.badges,3,x,y+2.19,z,.93)
  }else if(kind==='bay'){
    const curtain=z>80&&z<90
    const main=curtain?'#398581':z<100?'#638284':metal
    b.box(x,mid,z,w-.1,h,d-.05,main)
    const n=Math.ceil(Math.max(w,d)/(curtain?.22:.52))
    for(let i=0;i<n;i++){
      const f=(i+.5)/n-.5
      const drop=curtain?.046*(1+Math.cos(i*1.71)):0
      b.box(x+(w>d?f*w:0),mid+drop,z+(w>d?0:f*d),w>d?.076:w,h-drop*2,d>w?.076:d,curtain?i%2?'#30636c':'#448280':iron)
    }
    if(curtain){
      b.box(x,mid*.37,z,w+.014,.115,d+.014,'#c1c7ac')
      b.box(x,mid*.52,z,w+.014,.039,d+.014,'#de8349')
      b.box(x,h+.038,z,w+.019,.076,d+.016,beams)
    }
    for(const f of [-1,1])b.box(x,mid+f*h*.431,z,w+.012,.11,d+.025,iron)
    b.box(x,mid+h*.32,z,w+.012,.048,d+.025,z<100?mint:gold)
    if(z<80)emblem(s.badges,2,x,mid,face-.026,1.5)
  }else if(kind==='wall'){
    b.box(x,mid,z,w,h,d,slate)
    b.box(x,h,z,w+.1,.18,d+.17,metal)
    sign(s.letters,13,x,2.84,face-.01,3.4,.81)
    for(let k=0;k<5;k++){
      const zz=face+2.13+k*4.2
      b.box(x,mid,zz,w+.16,h+.34,.18,metal)
      for(const j of [-1,1]){
        b.box(x+j*w/2,h-.25,zz,.13,.047,3.5,k%2?pink:ice)
        b.box(x+j*w/2,.17,zz,.13,.095,3.1,ice)
        // A facing sign should describe this walk, not point to the roof.
        const xx=x+j*(w/2+.031)
        label(s.letters,j<0?(k%2?'ferry':'tide'):k%2?'freight':'broth',xx,2.21,zz+1.01,1.55,.76,j*side)
        for(const q of [1.01,1.31,1.61]){
          b.box(xx+j*.038,q,zz-.87,.076,.111,1.31,iron)
          for(const t of [-1,1])b.box(xx+j*.043,q,zz-.87+t*.47,.092,.127,.066,k%2?brass:metal)
        }
      }
      b.box(x,h+.13,zz,w+.24,.28,4.09,iron)
      if(k%2===0)b.box(x,h+1.33,zz,3.55,2.2,4.13,c)
    }
    for(let i=0;i<4;i++){
      b.box(x-w*.4+i*.22,1.21,face,.12,2.42,.16,metal)
      b.box(x+w*.4-i*.22,1.21,face,.12,2.42,.16,metal)
    }
    b.box(x,1.14,face,.8,.2,.044,ice)
    b.glow(x,1.14,face-.045,2.28,'#23daff',.57)
  }else if(kind==='stall'){
    const paint=z<20?'#8b5833':pick(['#185466','#931c45','#8a4424'])
    b.box(x,.52,z,w,1,d,paint)
    b.box(x,.2,z,w+.04,.24,d+.04,iron)
    b.box(x,1.03,z,w+.07,.12,d+.09,brass)
    for(const j of [-1,1]){
      for(const k of [-1,1]){
        b.box(x+j*w*.46,h*.5,z+k*d*.45,.083,h,.083,beams)
      }
      b.span([x,h+.25,z+j*d*.45],[x-w*.61,h-.2,z+j*d*.45],.045,iron,true)
    }
    for(const j of [-1,1]){
      b.box(x+j*w*.29,h,z,w*.65,.105,d+.48,paint,0,-.35*j)
      b.box(x+j*w*.59,h-.28,z,.04,.23,d+.42,paint)
      b.box(x+j*w*.593,h-.39,z,.044,.04,d+.46,z<20?gold:pink)
    }
    b.box(x+dir*w*.47,h*.51,z,.15,h*.98,d,iron)
    if(z!==40)person(b,x,0,z,paint,dir)
    for(const j of [-1,1])lamp(b,x-dir*w*.44,2.36,z+j*d*.3,z<20?gold:pink)
    for(let i=0;i<10;i++){
      const y=1.14+rnd()*.08
      b.ball(x-dir*w*.37,y,z+i*d*.09-d*.39,.28,(y-1.07)*2,.29,pick([rust,brass,linen,redPaint]))
    }
    if(z>=35)sign(s.letters,z>50?10:12,x-dir*w*.6,2.92,z,2.49,.62,-dir*side)
  }else {
    b.box(x,mid,z,w,h,d,metal)
    b.box(x,mid,z,w+.05,.58,d+.08,linen)
    b.box(x,mid+.41,z,w+.06,.1,d+.11,mint)
  }
}
function sealed(b:Batch,x:number,y:number,z:number){
  b.box(x,y,z,1.15,.44,.66,rust)
  b.box(x,y+.19,z,1.21,.12,.71,brass)
  b.box(x,y,z,1.21,.06,.72,gold)
  b.box(x,y-.18,z,1.21,.11,.71,metal)
  for(const j of [-1,1])b.box(x+j*.41,y,z,.12,.52,.74,iron)
  b.box(x,y,z-.357,.32,.27,.043,black)
  b.box(x,y,z-.385,.18,.086,.046,ice)
  b.glow(x,y+.17,z-.28,2.35,'#ff5c16',.5)
}
function* plantsSteps(b:Batch,x:number,y:number,z:number,w:number,d:number):Generator<void,void,void>{
  for(let i=0;i<20;i++){
    const h=.21+rnd()*.59
    b.ball(x+w*(rnd()-.5),y+h*.3,z+d*(rnd()-.5),.36+rnd()*.54,h,.49,pick(['#217a60','#29746b','#426b52','#599543','#284838']))
    if(i%4===3)yield
  }
}
function plants(b:Batch,x:number,y:number,z:number,w:number,d:number){
  drain(plantsSteps(b,x,y,z,w,d))
}
function market(s:Section){
  const b=s.hull
  bridge(b,36.18,5.82)
  sign(s.letters,2,0,5.75,34.55,6.54,1.32)
  for(let z=38;z<62;z+=4.6){
    b.wire([-7,5.54,z+1.2],[7,6.12,z-1.5],1.58,.026,black,16)
    b.wire([-7,5.71,z+1.3],[7,6.34,z-1.4],1.39,.021,black)
    b.post(-6.58,2.64,z,.071,6.49,metal)
    b.box(-6.56,1.15,z,.2,.22,.21,ice)
    b.glow(-6.51,1.16,z,1.66,'#00aaff',.75)
    banner(b,4.65,4.52,z+1,.81,1.52,rust)
    b.span([-6.58,5.57,z],[.09,5.81,z],.08,beams,true)
  }
  for(let i=0;i<2;i++)b.span([-6.56,5.54-i*.43,36.25],[-6.56,5.54-i*.43,63.24],.16,metal)
  b.box(0,5.1,63,15,.16,.25,iron)
  sign(s.letters,7,0,4.81,62.7,4.22,.99)
}


function clinic(s:Section){
  const b=s.hull
  triage(b,s.letters)
  b.box(0,6.9,85,15,.34,22.23,slate)
  b.box(0,5.32,74.85,14,2.69,1.1,metal)
  sign(s.letters,3,0,5.22,74.18,5.95,1.39)
  for(const j of [-1,1]){
    b.box(j*2.76,2.02,74.16,.095,4.03,.09,mint)
    b.glow(j*2.76,2.4,74.05,4.7,'#46ffcb',.32)
    b.box(j*6.98,3.37,85,.44,6.9,22,'#47717c')
    b.box(j*5.46,3.76,85.1,2.78,.31,21.2,iron)
    for(const y of [4,4.84])b.box(j*4.1,y,85,.082,.062,21,beams)
    b.box(j*4.09,3.75,85,.047,.073,20.8,mint)
    for(let z=75;z<96;z+=2)b.box(j*4.1,4.34,z,.062,.99,.081,beams)
    for(let z=76;z<96;z+=4){
      b.box(j*6.64,3.1,z,.24,6.2,.37,slate)
      b.box(j*6.58,2.42,z+1.93,.22,1.46,2.94,iron)
      b.box(j*6.46,2.42,z+1.93,.06,1.11,2.46,'#2f6376')
      wardWindows(b,s.letters,j,z)
      b.box(j*6.56,5.14,z+1.94,.19,1.24,3.14,slate)
      b.box(j*6.49,5.6,z+1.95,.13,.16,2.91,white)
      b.box(j*6.45,.26,z+1.91,.11,.082,2.36,mint)
      b.box(j*1.95,6.41,z,.37,.09,2.53,white)
      b.glow(j*1.95,6.32,z,4.07,'#7efadc',.37)
      if(j>0)b.box(0,6.61,z,14,.19,.31,beams)
    }
    b.span([j*3.8,6.51,75],[j*3.8,6.51,96],.14,metal)
  }
  b.wire([-5,5.91,82],[5,5.91,85],1.6,.05,black)
  b.wire([-5,5.91,82],[5,5.91,85],1.23,.025,black)
  emblem(s.badges,2,2.43,3.26,87.27,1.3)
  sign(s.letters,5,0,4.72,95.6,5.56,1.12)
  // Teo can leave the clinic during the quest.
  for(const z of [78.4,88.91,92.04]){
    b.box(-6.23,.81,z,.63,1.63,1.53,'#6a918f')
    b.box(-5.9,1.72,z,.15,.91,1.45,iron)
    b.box(-5.8,1.72,z,.068,.4,1.19,mint)
  }
  b.box(0,4,95.76,13.75,.24,.29,metal)
  b.box(0,3.86,95.78,13.75,.035,.16,white)
}
function* gardenSteps(s:Section):Generator<void,void,void>{
  const b=s.hull
  for(let z=98;z<125;z+=6){
    const y=base(z)
    for(const j of [-1,1]){
      const x=j*width(z)
      b.box(x,y+2.38,z,.19,4.8,.23,beams);yield
      b.box(x,y+1.03,z,.26,1.86,.28,iron);yield
      b.box(x,y+.93,z,.33,.15,.33,gold);yield
      b.span([x,y+2.96,z],[j*2.05,y+4.62,z],.093,metal,true);yield
      b.span([x,y-1.27,z],[j*1.32,y-.14,z],.18,metal,true);yield
      yield* lampSteps(b,j*(width(z)-.2),y+2.54,z)
      yield* bannerSteps(b,j*(width(z)+.46),y+3.58,z,.76,1.93,redPaint)
      if(z>99&&z<123&&!(j>0&&Math.abs(z-111.5)<5)){
        b.box(x+j*.55,y+.25,z,1.08,.47,4.52,metal);yield
        yield* plantsSteps(b,x+j*.53,y+.56,z,1.12,4.51)
        if(j<0||z===104||z===122){
          yield* canopySteps(b,x+j*.84,y+.49,z+.91,2.63+(z%5)*.23,z%4===0)
          b.glow(x+j*.59,y+1.23,z+.91,2.5,'#67ffad',.29);yield
        }
      }
      if(z>98)yield* wireSteps(b,[j*width(z-6),base(z-6)+4.73,z-6],[x,y+4.68,z],.56,.025,iron)
    }
    b.box(0,y+4.66,z,width(z)*2+.4,.13,.26,beams);yield
    yield* wireSteps(b,[-width(z),y+4.52,z],[width(z),y+4.52,z],.82,.016,iron,12)
  }
}
function* dockSteps(s:Section):Generator<void,void,void>{
  const b=s.hull
  b.box(0,5.39,155.21,14,6.3,1.1,iron)
  b.box(0,5.17,154.63,4.3,4.09,.14,black)
  yield
  for(const j of [-1,1]){
    b.box(j*1.05,5.14,154.51,2.02,3.82,.12,beams)
    for(const y of [3.64,5.54,6.99])b.box(j*1.05,y,154.41,2.06,.11,.11,brass)
    b.box(j*2.18,5.22,154.38,.071,4,.12,mint)
    b.glow(j*2.14,5.3,154.18,2.74,'#36fca8',.47)
    b.box(j*6.5,6.53,138,.43,6.65,.38,metal)
    b.box(j*6.5,6.44,138,.54,6.25,.44,iron)
    b.box(j*6.47,5.88,138,.59,2.45,.48,gold)
    b.span([j*6.51,3.58,137.85],[j*6.5,9.61,142],.16,metal,true)
    b.span([j*6.51,3.58,137.85],[j*6.5,9.61,133],.16,metal,true)
    banner(b,j*4.97,7.79,137.74,1.41,3.48,'#ad4730')
    for(const z of [130,144.3,152.6]){
      b.box(j*6.48,6.5,z,.26,6.68,.2,beams)
      b.span([j*6.46,9.82,z],[j*6.46,9.82,138],.09,metal,true)
      b.box(j*6.2,8.05,z,.52,.37,.7,white)
      b.glow(j*6.15,8.07,z-.19,4.6,'#ff872d',.59)
    }
    yield
  }
  b.box(0,9.65,138,13.3,.35,.43,beams)
  b.box(0,9.31,138,13.3,.13,.32,gold)
  b.box(0,8.94,138,7.13,1.86,.48,iron)
  sign(s.letters,6,0,8.96,137.72,6.98,1.72)
  sign(s.letters,15,0,7.83,154.35,4.53,1.16)
  sign(s.letters,14,-5.47,5.53,145.71,2.13,.62)
  yield
  for(const j of [-1,1]){
    b.wire([-6.46,9.21,138+j*5],[6.46,8.46,138+j*9],1.83,.05,black)
    b.wire([-6.46,9.21,138+j*5],[6.46,8.46,138+j*9],1.5,.021,black)
    yield
  }
}


// Build the side districts from the collision plan, including the connecting ramps.
function outpost(s:Section,a:Annex){
  const b=s.hull,dir=a.side,y=a.y,join=dir*width(a.entry),inner=dir*a.inner,outer=dir*a.outer
  const start=base(a.entry),w=a.outer-a.inner,x=(inner+outer)*.5
  const accent=a.id==='yard'?gold:a.id==='ward'?mint:'!#f575a7'
  const tint=a.id==='yard'?'#ffa545':a.id==='ward'?'#00ff9c':'#fe4194'
  const plate=a.id==='yard'?16:a.id==='ward'?18:20
  const rim=(x1:number,z1:number,x2:number,z2:number)=>{
    const n=Math.ceil(Math.hypot(x1-x2,z1-z2)/3.6)
    for(let i=0;i<=n;i++)rail(b,x1+(x2-x1)*i/n,y,z1+(z2-z1)*i/n)
    for(const k of [.19,.85])b.span([x1,y+k,z1],[x2,y+k,z2],.05,k<.6?beams:iron,true)
    for(let i=0;i<n;i++){
      const u=(i+.16)/n,v=(i+.84)/n
      b.span([x1+(x2-x1)*u,y+.907,z1+(z2-z1)*u],[x1+(x2-x1)*v,y+.907,z1+(z2-z1)*v],.013,accent,true)
    }
  }
  for(const f of [-1,1]){
    const z=a.entry+f*aisle
    for(const h of [.21,.93])b.span([join,start+h,z],[inner,y+h,z],.049,metal,true)
    for(let i=0;i<5;i++){
      const u=(i+.07)/5,v=(i+.93)/5
      b.span([join+(inner-join)*u,start+(y-start)*u+.993,z],
        [join+(inner-join)*v,start+(y-start)*v+.993,z],.018,accent,true)
      const xx=join+(inner-join)*(i+.5)/5,yy=start+(y-start)*(i+.5)/5
      b.box(xx,yy+.214,z,.17,.13,.134,iron)
      b.box(xx,yy+.216,z,.084,.059,.144,gold)
    }
    for(let i=0;i<=5;i++)rail(b,join+(inner-join)*i/5,start+(y-start)*i/5,z)
    b.span([join,start-.17,z],[inner,y-.17,z],.17,black,true)
    b.box(join+dir*.27,start+1.89,z,.21,3.8,.22,metal)
    b.box(join+dir*.14,start+2,z,.045,1.94,.071,accent)
    b.glow(join,start+2,z,1.47,tint,.77)
  }
  const signAt=(n:number,xx:number,yy:number,zz:number,d:number)=>{
    b.box(xx+dir*.079,yy,zz,d+.1,1.32,.16,black,dir*side)
    sign(s.letters,n,xx-dir*.018,yy,zz,d,1.18,dir*side)
    sign(s.letters,n,xx+dir*.176,yy,zz,d,1.18,dir*side)
    b.glow(xx-dir*.15,yy,zz,3.4,tint,.36)
  }
  signAt(plate,join+.14*dir,start+3.43,a.entry,4.6)
  rim(inner,a.min,outer,a.min);rim(inner,a.max,outer,a.max)
  rim(outer,a.min,outer,a.max);rim(inner,a.min,inner,a.entry-aisle);rim(inner,a.entry+aisle,inner,a.max)
  b.box(x,y-.23,(a.min+a.max)*.5,w,.4,a.max-a.min,metal)
  for(let z=a.min+1;z<a.max;z+=5.5){
    b.box(outer,y+2.1,z,.24,4.2,.26,beams)
    lamp(b,outer-dir*.24,y+3.5,z,a.roof?mint:gold)
    b.glow(outer-dir*.14,y+3.3,z,3.42,tint,.46)
    if(a.id==='yard'){
      b.post(outer,y+5,z,.075,10,iron)
      b.wire([outer,y+7.5,z],[inner,y+6.4,z+2],1.97,.025,black,20)
      b.box(inner,y+3.24,z+2,.18,6.51,.18,beams)
      banner(b,outer-dir*.4,y+5.4,z,.98,2.76,rust)
    }else if(a.id==='ward'){
      for(let k=0;k<4;k++){
        const xx=inner+dir*(k+.5)*w/4
        b.box(xx,y+5.29,z,3.45,.18,.52,iron)
        b.box(xx,y+5.15,z,3.17,.06,.18,k%2?mint:white)
        b.glow(xx,y+5,z,4.6,tint,.32)
      }
      b.box(outer-dir*.2,2.13,z,.59,4.26,2.3,slate)
      b.box(outer-dir*.55,2.17,z,.15,1.45,1.9,'#306968')
      b.box(outer-dir*.66,2.17,z,.077,.076,1.84,mint)
    }else{
      b.wire([outer,y+4.11,z],[inner,y+3.62,z],1.13,.02,black,20)
      b.post(inner,y+1.89,z,.073,3.78,iron)
      for(const j of [inner+dir*.85,outer-dir*.85]){
        const h=rnd()*1.08+2.25
        if(Math.abs(z-a.entry)<3||Math.abs(z-a.entry)<5&&j<20)continue
        canopy(b,j,y,z,h,(z+j)%4<1.84)
      }
    }
  }
  if(a.id==='ward'){
    b.box(x,5.75,67.5,w,.32,37,iron)
    for(const xx of [outer,inner]){
      if(xx===outer)b.box(xx,2.83,67.5,.37,5.67,37,slate)
      else for(const zz of [57,78])b.box(xx,2.83,zz,.34,5.65,16.4,metal)
      for(const yy of [3.8,4.12,4.49])b.box(xx-dir*.43,yy,67.5,.16,.17,37,beams)
    }
    for(const zz of [a.min,a.max]){
      b.box(x,2.74,zz,w,5.61,.39,'#385d62')
      b.box(x,3.26,zz+(zz===a.min?.24:-.24),w,.15,.1,mint)
      for(let i=0;i<6;i++)b.box(inner+dir*(i*4.7+1),2.4,zz,.27,4.81,1,iron)
    }
    emblem(s.badges,2,-35,3.7,55,1.46)
    signAt(19,-38.8,3.2,55,4.15)
    signAt(18,-38.8,3.1,68,5.8)
  }else if(a.id==='roof'){
    for(const [xx,zz] of [[16,103.2],[31.3,120.25],[32,99.9]]){
      b.post(xx,y+4,zz,.077,8,iron)
      for(let j=0;j<4;j++)b.box(xx,y+5+j*.69,zz,.17,.119,2-j*.37,accent)
      b.ball(xx,y+8,zz,.19,.19,.19,red)
      b.glow(xx,y+8,zz,1.67,'#ff2c58')
    }
    signAt(21,19.24,y+2.68,117.5,3.72)
    b.box(18.7,y+3.38,117.5,4.7,.22,4.5,slate)
  }else{
    signAt(17,-39,y+3.45,27.5,5)
    b.box(-36,y+3.74,29,7,.19,7,metal)
    for(const xx of [-39,-33])for(const zz of [26,32])b.post(xx,y+1.86,zz,.11,3.72,brass)
    b.wire([-34,3.5,29],[-21,6.72,24],1.34,.057,black,13)
    b.box(-21,3.46,24,.36,6.92,.37,beams)
  }
}
