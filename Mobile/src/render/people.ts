import * as T from 'three'
import {Batch,black,iron,ice,brass,metal,red,random} from './kit.ts'
import {dist,floor,bearing,blocked} from '../sim/layout.ts'
import {airborne} from '../sim/state.ts'
import {awake} from '../sim/encounters.ts'
import type {Game} from '../sim/game.ts'
import type {Point} from '../sim/layout.ts'

const steel='#496078', ivory='#dfdfc4', charcoal='#192638'
const jacket=['#cb4653','#c39236','#6e9ab1','#53afa2','#ab657c','#c65329','#80a4d9','#9bab87']
const cast=[
  [2.6,6.4,3.1],[-1.85,11,8.2],[2.96,18.3,4.4],[-.97,15.1,6.7],[1.48,19.6,4.1],[-4.66,3,2.8],
  [3,25.7,2.3],[-2.1,24.5,2.2],[-3.25,10.5,1.4],[5.23,18.6,.8],[-5.76,25,1.8],[1.15,7.25,3.7],
  [-5.78,30.8,2.4],[3.89,31,2.8],[.24,33.9,2.1],[1.8,39.1,1.35],[3.33,44.1,3.2],
  [1.42,47.4,2.25],[4.17,47.2,2],[2.43,55,3.15],[3.88,57,3.82],[1.57,61.3,2],[4.46,64,1.6],
  [-1.62,63.9,2.18],[-5.5,64,1.7],[2.17,68,3.54],[3.75,71.7,1.5],[-5.35,70.6,1.6],
  [-15.4,22.55,4.42],[-34.8,13.58,1.81],[-25.4,28,3.3],[-32.3,16,2.2],
  [-18,57,2.43],[-25,77,2.1],[-3.37,91.5,2],[13.94,112,3.2],[20.1,115.3,2.6],[31,101,1.54],
  [-4.7,136.8,1.2],[5.4,135.9,1.55]
]
const tmp=new T.Object3D(),local=new T.Object3D(),matrix=new T.Matrix4()
const simple=new T.MeshBasicMaterial({vertexColors:true})
const shade=new T.MeshBasicMaterial({color:0x010408,transparent:true,opacity:.46,depthWrite:false})
class Pool{
  mesh:T.InstancedMesh
  constructor(scene:T.Scene,source:Batch|T.BufferGeometry,material:T.Material=simple,n=64){
    const geom=source instanceof Batch?source.mesh(simple).geometry:source
    this.mesh=new T.InstancedMesh(geom,material,n)
    this.mesh.frustumCulled=false
    this.mesh.count=0;scene.add(this.mesh)
  }
  piece(x:number,y:number,z:number,swing=0,color='#ffffff',bend=0){
    local.position.set(x,y,z);local.rotation.set(swing,0,bend);local.updateMatrix()
    const i=this.mesh.count++
    this.mesh.setMatrixAt(i,matrix.multiplyMatrices(tmp.matrix,local.matrix))
    this.mesh.setColorAt(i,new T.Color(color))
  }
  send(){
    this.mesh.visible=this.mesh.count>0
    this.mesh.instanceMatrix.needsUpdate=true
    if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true
  }
}
function torso(soldier:boolean){
  const b=new Batch(true)
  b.round(0,1.061,0,.463,.58,.366,ivory)
  b.round(0,1.265,0,.57,.54,.373,ivory)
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
    b.box(.09,1.316,.705,.082,.085,.19,black)
    b.box(.09,1.32,.793,.108,.108,.052,brass)
    b.box(.09,1.41,.453,.053,.083,.083,red)
    b.box(.082,1.155,.372,.089,.198,.098,black)
  }else{
    b.post(0,1.45,0,.23,.195,ivory,true)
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
  if(soldier){
    b.box(0,.109,.112,.336,.058,.179,iron)
    b.box(.126,.175,.003,.045,.14,.071,metal)
  }else{
    b.span([0,.043,-.141],[0,-.109,-.16],.104,charcoal)
    b.round(0,-.112,-.055,.367,.142,.36,steel)
  }
  b.box(0,.006,.145,.296,.106,.068,black)
  b.box(0,.025,.181,.227,.022,.011,soldier?red:ice)
  b.box(0,-.085,.121,.168,.096,.075,iron)
  for(const d of [-1,1])b.box(.158*d,0,-.026,.043,.146,.12,black)
  return b
}
function limb(leg:boolean){
  const b=new Batch(true)
  if(leg){
    b.span([0,0,0],[0,-.413,.04],.099,iron)
    b.span([0,-.396,.035],[0,-.75,0],.08,charcoal)
    b.box(0,-.38,.094,.155,.198,.081,steel)
    b.box(0,-.76,.052,.161,.142,.28,black)
  }else{
    b.ball(0,-.025,0,.235,.255,.265,ivory)
    b.span([0,0,0],[0,-.323,.02],.089,ivory)
    b.span([0,-.303,.015],[0,-.568,.128],.073,steel)
    b.ball(0,-.59,.156,.136,.184,.156,black)
    b.span([0,-.47,.086],[0,-.511,.104],.084,brass)
  }
  return b
}

export class People{
  pools:Pool[]=[]
  chest:Pool[];heads:Pool[];legs:Pool;arms:Pool;shadows:Pool;tracers:Pool;distant:Pool
  crowd=cast.map(([x,z,range],i)=>({x,z,home:z,range,id:i,name:jacket[i%8]}))
  constructor(scene:T.Scene){
    const make=(src:Batch|T.BufferGeometry,mat?:T.Material,n?:number)=>{
      const pool=new Pool(scene,src,mat,n);this.pools.push(pool);return pool
    }
    this.chest=[make(torso(false)),make(torso(true))]
    this.heads=[make(head(false)),make(head(true))]
    this.legs=make(limb(true),simple,128);this.arms=make(limb(false),simple,128)
    this.shadows=make(new T.CircleGeometry(.47,12).rotateX(-Math.PI/2),shade)
    const low=new Batch(true)
    low.box(0,1.17,0,.466,.69,.319,ivory)
    low.ball(0,1.61,0,.328,.381,.315,steel)
    for(const j of [-1,1])low.box(.11*j,.44,0,.16,.88,.158,iron)
    this.distant=make(low)
    this.tracers=make(new T.BoxGeometry(.011,.011,1),new T.MeshBasicMaterial({color:'#ff5948',transparent:true,opacity:.84}))
  }
  place(g:Game,low:boolean){
    const s=g.s,t=g.opts.still?0:s.time
    for(const p of this.pools)p.mesh.count=0
    const body=(p:Point,yaw:number,color:string,phase:number,walk:number,armed=false,scale=1,dead=false,stun=false,far=false)=>{
      tmp.position.set(p.x,floor(p.x,p.z)+.009,-p.z)
      tmp.rotation.set(0,-yaw,0);tmp.scale.setScalar(scale);tmp.updateMatrix()
      if(dead){tmp.rotation.z=1.55;tmp.position.y+=.222;tmp.updateMatrix()}
      if(far){this.distant.piece(0,0,0,0,color);return}
      const v=stun?-.17:Math.sin(phase*2)*.035*walk
      if(!dead)this.shadows.piece(0,0,0)
      this.chest[+armed].piece(0,v,0,stun?.17:0,color,.025*Math.cos(phase)*walk)
      this.heads[+armed].piece(0,v+1.62,0,stun?.37:Math.sin(t*2.4+p.x)*.055)
      for(const sign of [-1,1]){
        const f=Math.sin(phase)*sign*walk
        this.legs.piece(sign*.116,.824+v,.0,f*.54)
        this.arms.piece(sign*.275,1.372+v,0,armed?1.03:-f*.45,color,armed?-sign*.33:sign*.06)
      }
    }
    const rng=random(913)
    let count=0
    for(const person of this.crowd){
      const i=person.id,u=rng(),turn=t*(.46+u*.22)+i*2.81
      const targetZ=person.home+Math.sin(turn)*person.range*.8
      person.z=blocked(person.x,targetZ,s,.19)?person.home:targetZ
      if(!s.high&&i>=15&&i<21)person.z=person.home+17
      if(blocked(person.x,person.z,s,.16))continue
      if(i===9&&!s.lifted)continue
      const range=dist(s,person)
      if(range>(low?24:35)||range<.75||s.doc==='kill'&&i===34)continue
      const color=s.complete&&i%3===0?(s.ending==='free'?'#8affd9':s.ending==='destroy'?'#e59133':'#dce2fe'):person.name
      const yaw=range<2.8?bearing(person,s):Math.cos(turn)>0?0:Math.PI
      body(person,yaw,color,person.z*4.2,range<2.8?.08:Math.abs(Math.cos(turn)),false,.88+u*.15,false,false,range>(low?9:16)||count++>=(low?12:20))
    }
    for(const d of s.drones){
      if(airborne(d)||(!awake(s,d)&&!d.burst)||dist(s,d)>35)continue
      const dye=d.blind||d.stun?'#60ddff':d.flash?'#ff3b22':d.kind==='Guard'?'#a8beca':d.kind==='Scrapper'?'#e19551':d.kind==='Torchbearer'?'#ec5731':'#656872'
      body(d,d.yaw,dye,d.stride,d.move,true,d.kind==='Suppressor'?1.23:1,!d.hp,d.stun>0||d.blind>0)
      if((d.beam>0||d.cooldown<.36&&d.alert>=1)&&d.hp&&!d.blind&&!d.stun){
        const start=new T.Vector3(d.x,floor(d.x,d.z)+1.32,-d.z)
        const end=new T.Vector3(s.x,floor(s.x,s.z)+g.eye-.22,-s.z)
        tmp.position.lerpVectors(start,end,.5);tmp.lookAt(start)
        tmp.scale.setScalar(d.beam>0?3:1);tmp.scale.z=start.distanceTo(end);tmp.updateMatrix()
        this.tracers.piece(0,0,0)
      }
    }
    for(const p of this.pools)p.send()
  }
}
