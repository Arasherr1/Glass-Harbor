import * as T from 'three'
import {Batch,brass,black,iron,metal,ice,gold,red} from './kit.ts'
import {devices} from '../sim/devices.ts'
import {dist,floor} from '../sim/layout.ts'
import type {Game} from '../sim/game.ts'

function structure(kind:string){
  const b=new Batch(true)
  if(kind==='winch'){
    b.box(0,0,0,1.19,.82,1.07,brass)
    for(const x of [-.47,.47]){
      b.box(x,0,0,.094,.871,1.11,black)
      b.box(x,.465,0,.104,.106,.11,metal)
    }
    for(let i=-1;i<=1;i++)b.box(.222*i,0,-.55,.099,.49,.038,black,0,-.3)
    b.box(0,.263,-.56,.746,.057,.024,gold)
    b.box(0,-.333,0,1.166,.056,1.12,red)
  }else if(kind==='camera'){
    b.box(0,.293,.088,.086,.596,.11,metal)
    b.box(0,0,0,.54,.341,.462,brass)
    b.box(0,.188,-.05,.584,.096,.57,metal)
    b.box(0,-.05,-.185,.354,.26,.296,black)
    b.span([0,0,-.308],[0,0,-.37],.109,metal)
    b.span([0,0,-.37],[0,0,-.394],.085,red)
    b.box(.22,.02,-.23,.04,.164,.026,gold)
  }else if(kind==='relay'){
    b.box(0,0,0,.556,.53,.418,iron)
    b.box(0,-.239,0,.62,.095,.488,metal)
    for(const x of [-.24,0,.24]){
      b.post(x,.12,0,.058,.64,black)
      b.post(x,.257,0,.071,.203,ice)
      b.post(x,.4,0,.069,.049,brass)
    }
    b.box(0,.016,-.223,.288,.26,.045,brass)
    b.box(0,.021,-.257,.052,.193,.035,ice,0,-.32)
  }else{
    b.box(0,0,0,.466,.54,.357,metal)
    for(const dir of [-1,1]){
      b.box(.206*dir,0,0,.036,.594,.405,brass)
      b.post(.177*dir,.343,.04,.014,.354,iron)
    }
    for(let i=0;i<6;i++)b.box(0,-.173+.057*i,-.193,.339,.028,.022,black)
    b.box(0,.182,-.203,.305,.045,.043,ice)
  }
  return b
}
export class Machinery{
  items:{model:T.Mesh;rig:T.Mesh|null;ring:T.Mesh|null}[]=[]
  dim=new T.MeshBasicMaterial({vertexColors:true,color:'#383d45'})
  lit=new T.MeshBasicMaterial({vertexColors:true})
  flash=new T.MeshBasicMaterial({vertexColors:true,color:'#67dcff'})
  constructor(scene:T.Scene){
    const ring=new T.RingGeometry(2.74,2.78,34).rotateX(-Math.PI/2)
    const alert=new T.MeshBasicMaterial({color:'#ffbf31',transparent:true,opacity:.85,depthWrite:false})
    const cable=new Batch(true)
    for(const x of [-.47,.47])cable.span([x,.48,0],[x,3.24,0],.022,iron)
    cable.box(0,3.36,0,6.89,.348,.47,metal)
    cable.box(0,3.22,0,6.73,.107,.499,brass)
    const frames=new Map<string,T.Mesh>()
    for(const d of devices){
      if(!frames.has(d.kind))frames.set(d.kind,structure(d.kind).mesh(this.lit))
      const model=frames.get(d.kind)!.clone()
      const base=floor(d.x,d.z)
      model.position.set(d.x,base+d.height,-d.z)
      const rig=d.kind==='winch'?cable.mesh(this.lit):null
      const zone=rig?new T.Mesh(ring,alert):null
      if(rig&&zone){
        rig.position.copy(model.position)
        zone.position.set(d.x,base+.034,-d.z)
        scene.add(rig,zone)
      }
      this.items.push({model,rig,ring:zone});scene.add(model)
    }
  }
  place(g:Game){
    for(const [i,{model,rig,ring}] of this.items.entries()){
      const device=devices[i],status=g.s.deviceTimes[i],active=g.fallId===i&&g.fallTime>0
      const near=dist(g.s,device)<31
      if(rig&&ring){
        rig.visible=near
        ring.visible=near&&(!status||active)
        if(active)model.position.y=floor(device.x,device.z)+device.height*(1-(1-g.fallTime/.78)**2)
        else model.position.y=rig.position.y
      }
      if(device.kind==='camera'&&!status)model.rotation.y=Math.sin(g.s.time*1.31)*.32
      model.visible=near&&(device.kind!=='winch'||!status||active)
      if(model.visible)model.material=g.channel===i?this.flash:status&&!active?this.dim:this.lit
    }
  }
}
