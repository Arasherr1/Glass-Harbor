import * as T from 'three'
import {Batch,black,iron,ice,brass,metal,red} from './kit.ts'
import {Crowd} from './crowd.ts'
import type {Visibility} from './visibility.ts'
import {dist,floor,clamp} from '../sim/layout.ts'
import {airborne} from '../sim/state.ts'
import {awake} from '../sim/encounters.ts'
import type {Game} from '../sim/game.ts'
import type {Point} from '../sim/layout.ts'

const steel='#496078', ivory='#dfdfc4', charcoal='#192638'
const tmp=new T.Object3D(),local=new T.Object3D(),matrix=new T.Matrix4()
const beamFrom=new T.Vector3(),beamTo=new T.Vector3()
const colors=new Map<string,T.Color>()
const simple=new T.MeshBasicMaterial({vertexColors:true})
const shade=new T.MeshBasicMaterial({color:0x010408,transparent:true,opacity:.46,depthWrite:false})
class Pool{
  mesh:T.InstancedMesh
  constructor(scene:T.Scene,source:Batch|T.BufferGeometry,material:T.Material=simple,n=64){
    const geom=source instanceof Batch?source.mesh(simple).geometry:source
    this.mesh=new T.InstancedMesh(geom,material,n)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled=false
    this.mesh.count=0;scene.add(this.mesh)
  }
  piece(x:number,y:number,z:number,swing=0,color='#ffffff',bend=0,yaw=0){
    local.position.set(x,y,z);local.rotation.set(swing,yaw,bend,'YXZ');local.updateMatrix()
    const i=this.mesh.count++
    this.mesh.setMatrixAt(i,matrix.multiplyMatrices(tmp.matrix,local.matrix))
    if(this.mesh.material===simple){
      let value=colors.get(color)
      if(!value){value=new T.Color(color);colors.set(color,value)}
      this.mesh.setColorAt(i,value)
    }
  }
  send(){
    this.mesh.visible=this.mesh.count>0
    if(!this.mesh.visible)return
    // Only the active prefix changes. Clear stale ranges even when Three
    // culled this batch in the previous reflection or main pass.
    for(const attr of [this.mesh.instanceMatrix,this.mesh.instanceColor])if(attr){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,this.mesh.count*attr.itemSize)
      attr.needsUpdate=true
    }
  }
}
function torso(soldier:boolean){
  const b=new Batch(true)
  b.round(0,1.061,0,.463,.58,.366,ivory)
  b.round(0,1.265,0,.52,.54,.373,ivory)
  b.trimThreshold=.099
  b.box(0,1.22,.17,.051,.49,.051,black)
  b.box(0,.84,0,.428,.114,.352,charcoal)
  for(const dir of [-1,1]){
    b.box(dir*.145,1.2,.136,.067,.56,.093,metal,0,-dir*.13)
    b.box(dir*.141,.919,.188,.15,.156,.082,iron)
    b.box(dir*.14,.973,.232,.098,.014,.012,brass)
  }
  if(soldier){
    b.box(0,1.285,.175,.415,.257,.077,iron)
    b.box(0,1.343,.22,.224,.035,.026,red)
    b.box(0,1.38,-.217,.4,.43,.2,steel)
    b.box(0,1.55,-.286,.032,.53,.028,black)
    b.box(.085,1.286,.43,.129,.183,.49,metal)
    for(const d of [-1,1]){
      b.box(d*.23,1.398,.058,.146,.125,.27,steel,0,d*.18)
      b.box(d*.248,1.418,.195,.093,.037,.023,red)
      b.box(d*.21,.947,-.075,.125,.18,.162,iron)
    }
    b.box(.09,1.316,.705,.082,.085,.19,black)
    b.box(.09,1.32,.793,.108,.108,.052,brass)
    b.box(.09,1.41,.453,.053,.083,.083,red)
    b.box(.082,1.155,.372,.089,.198,.098,black)
  }else{
    // A storm collar, rolled hood and reflective raincoat piping.
    b.post(0,1.45,0,.215,.16,ivory,true)
    b.round(0,1.432,-.144,.365,.18,.268,steel)
    b.post(0,1.514,.008,.153,.076,charcoal)
    b.post(0,.901,0,.259,.189,ivory)
    b.post(0,.852,0,.261,.029,brass)
    for(const d of [-1,1]){
      b.span([d*.18,1.445,.094],[d*.083,1.305,.174],.018,brass,true)
      b.box(.21*d,1.01,.063,.09,.173,.105,iron)
    }
    b.box(0,1.23,-.206,.394,.46,.236,charcoal)
    b.box(0,1.333,-.332,.26,.034,.026,ice)
    b.box(0,1.155,-.342,.25,.167,.041,steel)
    for(const i of [-1,1])b.box(i*.131,1.229,-.358,.034,.296,.029,metal)
    b.box(0,1.083,-.37,.108,.021,.019,brass)
    b.span([-.198,1.4,.107],[.195,.942,.128],.032,black,true)
  }
  return b
}
function head(soldier:boolean){
  const b=new Batch(true)
  b.post(0,-.16,0,.09,.19,iron)
  b.round(0,0,0,.316,.386,.318,soldier?steel:'#ac7456')
  b.round(0,.091,-.023,.35,.259,.361,soldier?metal:charcoal)
  b.trimThreshold=.075
  if(soldier){
    b.box(0,.109,.112,.336,.058,.179,iron)
    b.box(.126,.175,.003,.045,.14,.071,metal)
  }else{
    b.box(.117,.087,.123,.053,.117,.093,brass)
    b.box(.16,-.027,-.032,.041,.019,.121,ice)
    b.span([0,.043,-.141],[0,-.109,-.16],.104,charcoal)
    b.round(0,-.112,-.055,.367,.142,.36,steel)
  }
  b.box(0,.006,.145,.296,.106,.068,black)
  b.box(0,.025,.181,.227,.022,.011,soldier?red:ice)
  b.box(0,-.085,.121,.168,.096,.075,iron)
  for(const d of [-1,1])b.box(.158*d,0,-.026,.043,.146,.12,black)
  return b
}
// Unit lengths are shared by the meshes and the two-link leg solver.
const thighLength=.396
function limb(part:'thigh'|'shin'|'boot'|'sleeve'|'glove'){
  const b=new Batch(true)
  if(part==='thigh'){
    b.span([0,0,0],[0,-thighLength,0],.097,iron)
    b.trimThreshold=.055
    b.post(0,-.214,0,.103,.041,charcoal)
    b.box(0,-.224,-.068,.147,.133,.108,metal)
    b.box(0,-.252,-.126,.107,.018,.015,steel)
  }else if(part==='shin'){
    b.span([0,.015,0],[0,-thighLength,0],.074,charcoal)
    b.trimThreshold=.055
    b.round(0,-.001,.027,.179,.172,.185,iron)
    b.box(0,-.018,.102,.13,.113,.053,steel)
    b.box(0,-.138,.071,.102,.162,.05,metal)
    b.post(0,-.295,0,.087,.031,steel)
  }else if(part==='boot'){
    b.box(0,.002,.051,.157,.116,.263,black)
    b.trimThreshold=.04
    b.box(0,-.047,.055,.166,.048,.276,charcoal)
    b.box(0,.015,.142,.153,.068,.08,metal)
    b.box(0,-.003,-.086,.075,.016,.012,brass)
  }else if(part==='sleeve'){
    b.round(0,-.035,0,.226,.236,.235,ivory)
    b.span([0,-.016,0],[0,-.31,0],.086,ivory)
    b.trimThreshold=.06
    b.post(0,-.198,0,.091,.042,steel)
    b.post(0,-.232,0,.091,.016,brass)
    b.ball(0,-.312,0,.17,.158,.174,charcoal)
  }else{
    b.span([0,0,0],[0,-.252,0],.074,steel)
    b.trimThreshold=.05
    b.post(0,-.174,0,.081,.049,iron)
    b.post(0,-.2,0,.08,.015,brass)
    b.round(0,-.274,.019,.128,.175,.14,black)
    b.box(0,-.276,.062,.115,.073,.04,metal)
  }
  return b
}

export class People{
  pools:Pool[]=[]
  chest:Pool[];heads:Pool[];legs:Pool;arms:Pool;shadows:Pool;tracers:Pool;distant:Pool
  shins:Pool;boots:Pool;gloves:Pool;distantLegs:Pool
  crowd:Crowd
  constructor(scene:T.Scene,crowd=new Crowd()){
    this.crowd=crowd
    const make=(src:Batch|T.BufferGeometry,mat?:T.Material,n?:number)=>{
      const pool=new Pool(scene,src,mat,n);this.pools.push(pool);return pool
    }
    this.chest=[make(torso(false)),make(torso(true))]
    this.heads=[make(head(false)),make(head(true))]
    // An imported v1 save can contain 48 combatants plus 20 close pedestrians.
    const count=2*(48+20)
    this.legs=make(limb('thigh'),simple,count);this.shins=make(limb('shin'),simple,count)
    this.boots=make(limb('boot'),simple,count)
    this.arms=make(limb('sleeve'),simple,count);this.gloves=make(limb('glove'),simple,count)
    this.shadows=make(new T.CircleGeometry(.42,12).rotateX(-Math.PI/2),shade,count/2)
    const low=new Batch(true)
    low.box(0,1.17,0,.466,.69,.319,ivory)
    low.box(0,1.35,0,.58,.245,.36,ivory)
    low.box(0,1.22,-.184,.343,.37,.124,iron)
    low.ball(0,1.61,0,.328,.381,.315,steel)
    this.distant=make(low)
    const stride=new Batch(true)
    stride.box(0,-.415,0,.16,.83,.158,iron)
    stride.box(0,-.781,.047,.17,.115,.225,black)
    this.distantLegs=make(stride,simple,80)
    this.tracers=make(new T.BoxGeometry(.011,.011,1),new T.MeshBasicMaterial({color:'#ff5948',transparent:true,opacity:.84}))
  }
  place(g:Game,low:boolean,visibility?:Visibility){
    const s=g.s,t=g.opts.still?0:s.time
    for(const p of this.pools)p.mesh.count=0
    const body=(p:Point,yaw:number,color:string,phase:number,walk:number,armed=false,scale=1,dead=false,stun=false,far=false,hit=0,cower=0)=>{
      const base=floor(p.x,p.z)
      if(visibility&&!visibility.item(p.x,base+.91*scale,p.z,dead?2.32:1.31*scale))return
      tmp.position.set(p.x,base+.009,-p.z)
      tmp.rotation.set(0,-yaw,0);tmp.scale.set(scale,scale*(1-.34*cower),scale);tmp.updateMatrix()
      if(dead){tmp.rotation.z=1.55;tmp.position.y+=.222;tmp.updateMatrix()}
      if(far){
        const swing=Math.sin(phase)*walk*.26
        this.distant.piece(0,0,0,0,color)
        this.distantLegs.piece(.107,.834,0,swing)
        this.distantLegs.piece(-.107,.834,0,-swing)
        return
      }
      const breathing=Math.sin(t*2.1+p.x*1.9)*.006
      if(dead||stun||g.opts.still)walk=0
      const wave=Math.sin(phase),bob=Math.cos(phase*2)
      const v=stun?-.155:-(.016-.013*bob)*walk+breathing
      const flinch=g.opts.still?0:Math.min(1,hit*9)
      const lean=stun?-.22:flinch*.135-walk*.059
      const sway=wave*.022*walk
      if(!dead)this.shadows.piece(0,0,0)
      // The torso pivots at the waist. The reticle and hit volumes stay in
      // simulation space while a hit briefly shifts the shoulders and face.
      this.chest[+armed].piece(.81*sway,v,-lean*.81,lean,color,sway)
      this.heads[+armed].piece(-.8*sway,v+1.633,.81*lean,
        stun?-.36:lean*.6+Math.sin(t*2.4+p.x)*.039,'#ffffff',sway,armed?0:Math.sin(t*.85+p.z)*.14)
      for(const sign of [-1,1]){
        const f=wave*sign*walk
        const lift=Math.max(0,Math.cos(phase)*sign)*walk
        // Plant the supporting boot. Solve both knee angles to the moving
        // ankle rather than swinging a rigid leg through the pavement.
        const x=sign*.111,hipY=.837+v,ankleY=.072+.108*lift,stepZ=-f*.213
        const drop=hipY-ankleY,aim=Math.atan2(-stepZ,drop)
        const knee=Math.acos(clamp(Math.hypot(drop,stepZ)/(2*thighLength),0,1))
        const upper=aim+knee
        this.legs.piece(x,hipY,0,upper)
        this.shins.piece(x,hipY-thighLength*Math.cos(upper),-thighLength*Math.sin(upper),aim-knee)
        this.boots.piece(x,ankleY,stepZ,-.19*lift)
        // Counter-swing while walking. Rifle users keep their hands on the
        // grip and fore-end, with a small reaction on impact.
        const shoulderX=sign*.263-.58*sway,shoulderY=1.369+v+sign*.011*f
        const swing=stun?-.12:armed?.52+flinch*.18:-f*.42-.07
        const twist=armed?sign*.064:sign*.116
        const elbowY=shoulderY-.31*Math.cos(swing)
        const elbowZ=.57*lean-.31*Math.sin(swing)
        this.arms.piece(shoulderX,shoulderY,.57*lean,swing,color,twist)
        this.gloves.piece(shoulderX+.31*Math.sin(twist),elbowY,elbowZ,
          stun?.34:armed?1.98+.15*flinch:Math.max(.12,swing+.41), '#ffffff',0,armed?sign*(sign>0?.65:.92):sign*.27)
      }
    }
    this.crowd.place(g,low)
    for(const p of this.crowd.visible){
      const color=s.complete&&p.id%3===0?(s.ending==='free'?'#8affd9':s.ending==='destroy'?'#e59133':'#dce2fe'):p.name
      body(p,p.yaw,color,p.phase,p.walk,false,p.scale,false,false,!p.detail,0,p.cower)
    }
    for(const d of s.drones){
      if(airborne(d)||(!awake(s,d)&&!d.burst)||dist(s,d)>35)continue
      const dye=d.blind||d.stun?'#60ddff':d.flash?'#ff3b22':d.kind==='Guard'?'#a8beca':d.kind==='Scrapper'?'#e19551':d.kind==='Torchbearer'?'#ec5731':'#656872'
      body(d,d.yaw,dye,d.stride,d.move,true,d.kind==='Suppressor'?1.23:1,!d.hp,d.stun>0||d.blind>0,false,d.flash)
      if((d.beam>0||d.cooldown<.36&&d.alert>=1)&&d.hp&&!d.blind&&!d.stun){
        const start=beamFrom.set(d.x,floor(d.x,d.z)+1.32,-d.z)
        const end=beamTo.set(s.x,floor(s.x,s.z)+g.eye-.22,-s.z)
        tmp.position.lerpVectors(start,end,.5);tmp.lookAt(start)
        tmp.scale.setScalar(d.beam>0?3:1);tmp.scale.z=start.distanceTo(end);tmp.updateMatrix()
        this.tracers.piece(0,0,0)
      }
    }
    for(const p of this.pools)p.send()
  }
}
