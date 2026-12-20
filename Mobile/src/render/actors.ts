import * as T from 'three'
import {metal,black,brass,iron,red,white,gold,ice,random,Batch} from './kit.ts'
import {enamel} from './paint.ts'
import {bearing,dist,floor,clamp} from '../sim/layout.ts'
import {airborne,mod} from '../sim/state.ts'
import {awake} from '../sim/encounters.ts'
import {weapons} from '../sim/data.ts'
import type {Game,Drone} from '../sim/game.ts'
const carbon='#15212c',blue='#374c62',bone='#e7be86',copper='#aa6332'
const ink=new T.MeshBasicMaterial({vertexColors:true})
const up=new T.Vector3(0,1,0)
const axis=new T.Vector3()
const startPoint=new T.Vector3(),endPoint=new T.Vector3()

class Beam{
  map=new T.MeshBasicMaterial({color:'#ff492a',blending:T.AdditiveBlending,depthWrite:false,transparent:true})
  shape=new T.Mesh(new T.CylinderGeometry(1,1,1,6),this.map)
  constructor(group:T.Scene){
    group.add(this.shape)
    this.shape.visible=false
  }
  trace(a:T.Vector3,b:T.Vector3,thickness:number,alpha:number,color:string){
    this.shape.visible=true
    this.map.opacity=alpha
    this.map.color.set(color)
    this.shape.position.copy(a).lerp(b,.5)
    axis.copy(b).sub(a)
    this.shape.scale.set(thickness,axis.length(),thickness)
    this.shape.quaternion.setFromUnitVectors(up,axis.normalize())
  }
}
function sparrow(mat:T.Material){
  const kit=new T.Group()
  const b=new Batch(true)
  // Frame, recoil buffer and squared muzzle.
  b.box(0,0,.051,.061,.046,.217,carbon)
  b.box(0,-.026,.078,.049,.047,.176,blue)
  b.box(0,-.042,.088,.045,.024,.14,black)
  b.box(0,-.008,.153,.071,.083,.047,copper)
  for(let i=0;i<4;i++)b.box(0,-.056,.104+i*.012,.054,.007,.008,iron)
  b.box(0,-.088,-.005,.048,.126,.06,black,0,0,.23)
  b.box(0,-.11,-.005,.053,.075,.063,blue,0,0,.22)
  b.box(0,-.147,-.012,.064,.018,.076,copper,0,0,.16)
  b.box(0,-.084,.039,.025,.007,.075,carbon)
  b.box(0,-.056,.071,.021,.064,.012,black,0,0,-.08)
  // Gloves taper into the forearm, which exits below the frame.
  b.span([.023,-.122,-.028],[.132,-.244,-.179],.048,black)
  b.span([.061,-.165,-.079],[.125,-.236,-.167],.057,blue)
  for(let i=0;i<4;i++){
    const f=i*.018
    b.span([.052+f*.74,-.156-f*.86,-.069-f],[.059+f*.74,-.164-f*.86,-.079-f],.059,i===0?brass:carbon)
  }
  b.ball(.027,-.093,-.019,.099,.122,.13,carbon)
  b.ball(.018,-.086,-.054,.098,.089,.065,black)
  for(let i=0;i<3;i++){
    const f=-.086-i*.021
    b.box(-.001,f,.026,.084,.021,.038,iron)
    b.ball(-.031,f,.009,.036,.028,.059,carbon)
    b.box(-.042,f,.012,.007,.013,.038,blue)
  }
  b.span([-.008,-.092,-.057],[-.041,-.06,-.017],.017,metal)
  b.span([-.041,-.06,-.017],[-.044,-.052,.046],.015,black)
  b.ball(-.043,-.052,.044,.032,.032,.041,blue)
  b.span([.05,-.071,.006],[.024,-.065,.064],.013,metal)
  b.span([.024,-.065,.064],[0,-.06,.046],.011,black)
  b.box(0,-.032,-.045,.054,.053,.023,blue)
  b.box(0,-.03,-.059,.042,.029,.008,black)
  for(const j of [-1,1])b.box(j*.011,-.029,-.064,.006,.014,.003,ice)
  // Off-hand grips the guard.
  b.span([-.11,-.26,-.135],[-.043,-.12,.026],.05,iron)
  b.span([-.094,-.229,-.102],[-.052,-.15,-.006],.056,blue)
  b.span([-.066,-.167,-.023],[-.059,-.153,-.01],.058,brass)
  b.ball(-.047,-.112,.026,.088,.104,.117,black)
  b.box(-.072,-.114,.006,.027,.053,.07,metal,.2,-.35)
  b.box(-.076,-.115,-.002,.026,.047,.044,carbon,.2,-.35)
  b.box(-.079,-.114,-.027,.012,.027,.004,gold,0,-.35)
  b.span([-.056,-.109,.016],[-.06,-.077,.071],.018,black)
  b.ball(-.06,-.071,.081,.039,.042,.058,metal)
  kit.add(b.mesh(mat))
  const top=new Batch(true)
  top.box(0,.023,.064,.069,.041,.245,bone)
  top.box(0,.044,.061,.051,.015,.225,copper)
  top.box(0,.051,.056,.043,.006,.208,blue)
  top.box(0,.031,-.014,.074,.046,.064,bone)
  top.box(0,.024,-.057,.069,.056,.023,metal)
  top.box(0,.024,-.07,.056,.044,.006,black)
  for(let j=0;j<3;j++)top.box(0,.013+j*.009,-.074,.035,.004,.004,brass)
  top.box(0,.022,.161,.073,.047,.046,iron)
  top.span([0,.019,.15],[0,.019,.206],.024,black)
  top.span([0,.019,.18],[0,.019,.2],.026,copper)
  top.box(0,.034,.11,.07,.011,.063,carbon)
  for(const j of [-1,1]){
    for(let i=0;i<6;i++)top.box(j*.037,.024,-.04+i*.008,.004,.033,.004,carbon,0,0,-.28)
    top.box(j*.035,.024,.054,.005,.024,.066,copper)
    for(let i=-1;i<2;i++)top.box(j*.038,.021,.054+i*.01,.002,.016,.005,black,0,0,-.29)
    top.box(j*.036,.016,.114,.004,.007,.049,ice)
    top.box(j*.022,.058,-.028,.016,.022,.026,black)
    top.box(j*.021,.062,-.042,.008,.009,.003,ice)
    top.box(j*.021,.066,-.026,.005,.004,.025,ice)
    top.box(j*.019,.053,.096,.005,.005,.068,bone)
  }
  top.box(0,.054,.156,.014,.026,.015,black)
  top.box(0,.062,.148,.008,.011,.002,ice)
  const slide=top.mesh(mat)
  kit.add(slide)
  const blast=new Batch(true)
  for(let i=0;i<6;i++)blast.box(0,.019,.27,.026,.13,.123,i%2?gold:white,0,i*1.06)
  blast.span([0,.019,.187],[0,.019,.425],.022,white)
  const muzzle=blast.mesh(ink)
  kit.add(muzzle)
  const rifle=new Batch(true)
  rifle.box(0,.036,.24,.089,.11,.37,carbon)
  rifle.box(0,.081,.23,.094,.029,.36,blue)
  rifle.box(0,.099,.167,.052,.019,.19,metal)
  rifle.box(0,-.087,.198,.066,.19,.078,black,0,0,.15)
  for(let i=0;i<9;i++)rifle.box(0,.043,.16+i*.026,.098,.042,.013,i===2?ice:metal)
  rifle.span([0,.021,.4],[0,.021,.56],.027,iron)
  rifle.span([0,.021,.48],[0,.021,.51],.032,brass)
  rifle.box(0,.105,.15,.08,.08,.047,black)
  rifle.box(0,.11,.124,.063,.043,.006,ice)
  const scatter=new Batch(true)
  for(const side of [-1,1]){
    scatter.span([side*.034,.04,.06],[side*.034,.04,.53],.033,iron)
    scatter.span([side*.034,.04,.46],[side*.034,.04,.53],.036,copper)
  }
  scatter.box(0,-.015,.32,.145,.063,.221,'#a43029')
  scatter.box(0,.038,.056,.146,.134,.206,metal)
  for(let i=0;i<5;i++)scatter.box(0,.08,.16+i*.04,.143,.017,.015,brass)
  scatter.box(0,.112,.06,.054,.014,.16,gold)
  const edge=new Batch(true)
  edge.box(.01,.066,.03,.21,.041,.062,black)
  edge.box(.01,.35,.058,.093,.576,.034,iron,0,0,.1)
  edge.box(-.037,.35,.058,.014,.578,.041,ice,0,0,.1)
  edge.box(.044,.35,.055,.007,.568,.042,gold,0,0,.1)
  edge.span([-.033,.631,.089],[.04,.733,.102],.009,ice)
  edge.span([.042,.639,.09],[.04,.735,.102],.008,white)
  edge.box(0,.36,.023,.011,.53,.02,ice,0,0,.1)
  const rattle=rifle.mesh(mat),bellows=scatter.mesh(mat),blade=edge.mesh(mat)
  kit.add(rattle,bellows,blade)
  return {kit,slide,muzzle,rattle,bellows,blade}
}

export class Hands{
  world=new T.Scene()
  camera=new T.PerspectiveCamera(58,1,.016,2)
  gun:ReturnType<typeof sparrow>
  bullet:Beam
  constructor(scene:T.Scene,noise:T.Texture){
    this.bullet=new Beam(scene)
    this.gun=sparrow(enamel(noise,new T.Color('#263850'),9))
    this.world.add(this.gun.kit)
  }
  show(g:Game,aspect:number,camera:T.PerspectiveCamera){
    const {kit,slide,muzzle,rattle,bellows,blade}=this.gun
    const {opts,recoil,s}=g
    const mirror=opts.leftHand?-1:1
    const narrow=clamp((1.12-aspect)/.67,0,1)
    const t=opts.still?0:s.time
    const sway=opts.still?0:g.stride
    const swing=Math.sin(g.walk*1.86)*.014*sway
    const vertical=Math.sin(g.walk*3.72)*.009*sway+Math.sin(t*1.72)*.003
    const reload=Math.max(Math.sin(Math.min(1,g.reload/(weapons[s.weapon].load||1))*Math.PI),g.weaponSwap*3.6)
    const kick=recoil*(opts.still?.12:1)*weapons[s.weapon].kick*(mod(s,2)?.55:1)
    const scan=g.scan>0?.036:0
    if(this.camera.aspect!==aspect){
      this.camera.aspect=aspect
      this.camera.fov=55+22*narrow
      this.camera.updateProjectionMatrix()
    }
    kit.scale.set(mirror,1,1)
    kit.rotation.set(.11+kick*.18-.45*reload,.21*mirror+reload*.56*mirror,(.016+reload*.72-swing)*mirror,'YXZ')
    kit.position.set(mirror*(.17-.088*narrow+swing-.09*reload),-.158+vertical-.074*narrow-reload*.102+kick*.023-scan,-.406-.061*narrow+kick*.056)
    slide.position.z=recoil*.032
    slide.visible=s.weapon==='sparrow'
    rattle.visible=s.weapon==='rattle';bellows.visible=s.weapon==='bellows';blade.visible=s.weapon==='arc_blade'
    if(g.aiming){kit.position.x*=.13;kit.rotation.y*=.11;kit.position.y+=.045}
    if(blade.visible){
      kit.rotation.set(-.85+kick,-.18,-.22+(opts.still?0:Math.sin(recoil*3.14159)*1.45)*mirror,'YXZ')
      kit.position.x+=mirror*(.057-(opts.still?0:Math.sin(recoil*3.14159)*.35))
    }
    muzzle.position.z=slide.visible?0:-.346
    this.bullet.shape.visible=false
    muzzle.visible=g.ready&&recoil>.68&&!opts.still
    if(muzzle.visible&&g.shotRay){
      kit.updateMatrixWorld()
      const start=startPoint.set(0,.019,slide.visible?-.23:-.54).applyMatrix4(kit.matrixWorld)
      start.project(this.camera)
      start.unproject(camera)
      const {x,y,z}=g.shotRay
      this.bullet.trace(start,endPoint.set(x,y,-z),.005,recoil*.45,s.round==='shock'?'#7ffbff':s.round==='piercing'?'#ffb167':'#ffe688')
    }
  }
  draw(renderer:T.WebGLRenderer){
    renderer.clearDepth()
    renderer.render(this.world,this.camera)
  }
}


function airframe(warden:boolean){
  const b=new Batch(true),bronze=warden?brass:'#d1b392'
  b.ball(0,0,0,.81,.63,.62,black)
  b.box(0,.11,.02,.67,.24,.43,bronze)
  b.box(0,.2,0,.46,.16,.32,carbon)
  b.box(0,.269,0,.31,.063,.27,bronze)
  b.box(0,.311,0,.193,.063,.15,black)
  b.span([0,0,-.21],[0,0,-.33],.22,carbon)
  b.span([0,0,-.31],[0,0,-.35],.187,metal)
  b.span([0,0,-.33],[0,0,-.37],.155,black)
  b.box(0,-.228,0,.42,.18,.37,iron)
  b.box(0,-.238,-.189,.39,.096,.06,bronze)
  for(const j of [-1,1]){
    b.box(.27*j,.046,-.18,.12,.22,.19,carbon,0,-j*.22)
    b.box(.28*j,.035,-.282,.088,.14,.037,bronze,0,-j*.22)
    b.box(.284*j,.043,-.305,.059,.043,.017,red)
    b.span([j*.21,.05,0],[j*.67,.16,0],.058,black,true)
    b.span([j*.13,.09,0],[j*.52,.22,0],.054,bronze,true)
    b.post(.636*j,.186,0,.224,.12,carbon)
    b.post(.636*j,.23,0,.238,.058,bronze)
    b.post(.636*j,.119,0,.19,.034,blue)
    b.post(.636*j,.085,0,.12,.046,ice)
    b.post(.636*j,.275,0,.112,.04,iron)
    b.box(.636*j,.196,-.231,.16,.042,.039,black)
    b.box(.636*j,.197,-.254,.1,.023,.012,red)
    b.span([.212*j,-.23,.04],[.31*j,-.34,-.27],.074,black)
    b.span([.31*j,-.34,-.271],[.32*j,-.36,-.33],.065,metal)
    b.span([.32*j,-.36,-.33],[.33*j,-.368,-.347],.039,gold)
    if(warden){
      b.box(.43*j,-.072,.087,.21,.39,.31,brass,0,.35*j)
      b.box(.43*j,.29,0,.029,.49,.06,black)
      b.box(.43*j,.51,0,.022,.081,.048,red)
    }
  }
  return b.mesh(new T.MeshBasicMaterial({vertexColors:true,color:0xffffff}))
}
const sample=random(114)
function sparks(){
  const b=new Batch(true)
  for(let i=0;i<46;i++){
    const a=sample()*Math.PI*2,r=.16+sample()*.9
    b.box(Math.cos(a)*r,(sample()-.5)*1.8,Math.sin(a)*r,.019,.066+sample()*.135,.027,i%3?gold:white,0,a)
  }
  return b.mesh(ink)
}
class Sentinel{
  root=new T.Group()
  hull:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  lens:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  laser:Beam
  sparks=sparks()
  glow:T.Points
  constructor(scene:T.Scene,halo:T.ShaderMaterial,warden:boolean){
    this.laser=new Beam(scene)
    this.hull=airframe(warden)
    this.lens=new T.Mesh(new T.SphereGeometry(.118,10,8),new T.MeshBasicMaterial({color:'#ff1809'}))
    this.lens.position.set(0,0,.374)
    const lamps=new Batch()
    lamps.glow(0,0,-.549,2.2,'#ff3517',1.12)
    for(const j of [-1,1])lamps.glow(j*.64,.043,0,.95,'#02deff',.76)
    this.glow=lamps.halos(halo)
    this.root.add(this.hull,this.lens,this.glow)
    scene.add(this.root,this.sparks)
  }
  hide(){
    this.root.visible=this.laser.shape.visible=this.sparks.visible=false
  }
  update(d:Drone,g:Game,camera:T.PerspectiveCamera){
    this.hide()
    if(dist(d,g.s)>42)return
    const y=floor(d.x,d.z)+d.height
    if(!d.hp){
      if(d.burst>0){
        const t=1-d.burst/.68
        this.sparks.visible=true
        this.sparks.scale.setScalar((1-(1-t)**3)*1.3)
        this.sparks.position.set(d.x,y+1.71*t-3.94*t*t,-d.z)
      }
      return
    }
    const t=g.opts.still?0:g.s.time
    const aim=d.alert>=1&&!d.ally?bearing(g.s,d):d.yaw-Math.PI
    this.root.visible=true
    this.root.position.set(d.x,y,-d.z)
    const stun=d.blind||d.stun
    const flinch=g.opts.still?0:d.flash
    this.root.rotation.set(stun?.35:Math.sin(t*2)*.1+flinch,-aim,
      Math.sin(t*2.02+d.id)*.11+(stun?.35:0)-flinch*1.7,'YXZ')
    this.root.scale.setScalar(d.kind==='Prime'?1.22:1)
    const charge=d.cooldown<.58&&d.alert>=1&&!d.blind
    this.hull.material.color.set(d.ally?'#45ffca':d.stun||d.blind?'#5cabdb':d.flash?'#ff654f':'#ffffff')
    this.lens.material.color.set(d.ally?'#7affb9':d.shield?'#48ceff':d.stun||d.blind?'#16ffee':d.flash||charge?'#ffffcd':d.alert>.4?'#ff1804':'#ff7934')
    this.lens.scale.setScalar(charge?1.21+.3*Math.sin(t*26):1)
    this.glow.visible=d.blind<=0
    if((charge||d.beam>0)&&!d.blind&&!d.stun&&!d.ally){
      const impact=d.beam>0
      const origin=startPoint.set(d.x,y,-d.z)
      const target=endPoint.set(.13,-.146,-.42).applyMatrix4(camera.matrixWorld)
      this.laser.trace(origin,target,impact?.047:.006,impact?.9:.4,impact?'#ff963a':'#ff2b23')
    }
  }
}

export class Actors{
  hands:Hands
  scene:T.Scene
  glow:T.ShaderMaterial
  sentinels=new Map<number,Sentinel>()
  constructor(scene:T.Scene,glow:T.ShaderMaterial,noise:T.Texture){
    this.scene=scene;this.glow=glow
    this.hands=new Hands(scene,noise)
  }
  place(g:Game,camera:T.PerspectiveCamera){
    this.hands.show(g,camera.aspect,camera)
    for(const fx of this.sentinels.values())fx.hide()
    for(const d of g.s.drones){
      if(!airborne(d)||d.hp&&!awake(g.s,d))continue
      if((!d.hp&&d.burst<=0)||dist(d,g.s)>42)continue
      if(!this.sentinels.has(d.id))this.sentinels.set(d.id,new Sentinel(this.scene,this.glow,d.kind==='Prime'))
      this.sentinels.get(d.id)!.update(d,g,camera)
    }
  }
}
