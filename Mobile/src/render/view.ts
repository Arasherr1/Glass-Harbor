import {Machinery} from './machinery.ts'
import {waterSwitch} from '../sim/devices.ts'
import {Cast} from './characters.ts'
import {People} from './people.ts'
import {Actors} from './actors.ts'
import * as T from 'three'
import {haloMaterial} from './kit.ts'
import {Port} from './port.ts'
import {ChunkStreamer} from './chunk-streamer.ts'
import {Visibility} from './visibility.ts'
import {Surface,sky,rain} from './surface.ts'
import {clamp,floor,lastZ} from '../sim/layout.ts'
import {mod} from '../sim/state.ts'
import type {Game} from '../sim/game.ts'
import type {Point} from '../sim/layout.ts'
import type {WorldManager} from '../sim/world.ts'

const tmp=new T.Vector3()
export class View{
  renderer:T.WebGLRenderer
  scene=new T.Scene()
  camera=new T.PerspectiveCamera(64,1,.055,150)
  glow=haloMaterial()
  port:Port
  actors:Actors
  people:People
  cast:Cast
  machinery:Machinery
  quality=1
  zoom=1
  ground=new Surface()
  sky=sky(this.ground.uniforms.haze.value)
  rain=rain()
  w=1
  h=1
  fast=false
  private visibility=new Visibility()
  private run?:Game['s']
  private world?:WorldManager
  private streamer?:ChunkStreamer
  private streamFailure:Error|null=null
  constructor(canvas:HTMLCanvasElement){
    this.renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance'})
    this.renderer.autoClear=false
    this.renderer.info.autoReset=false
    this.scene.fog=new T.FogExp2(this.ground.uniforms.haze.value,.021)
    this.scene.add(this.sky,this.ground.mesh,this.rain)
    this.port=new Port(this.scene,this.glow,this.ground.uniforms.grain.value,this.ground.uniforms.haze.value)
    this.people=new People(this.scene)
    this.cast=new Cast(this.scene)
    this.machinery=new Machinery(this.scene)
    this.actors=new Actors(this.scene,this.glow,this.ground.uniforms.grain.value)
    this.ground.collect(this.scene)
    this.port.onChunkChange=()=>this.ground.collect(this.scene)
  }
  private bindWorld(world:WorldManager){
    if(this.world===world)return
    this.streamer?.dispose()
    this.world=world
    this.streamFailure=null
    this.streamer=new ChunkStreamer(world,(id,signal)=>this.port.loadChunk(id,signal),
      id=>this.port.unloadChunk(id),error=>{
        this.streamFailure=error instanceof Error?error:new Error(String(error))
      })
  }
  async prepare(g:Game){
    this.bindWorld(g.world)
    await this.streamer!.prepare()
    if(this.streamFailure){
      const error=this.streamFailure
      this.streamFailure=null
      throw error
    }
  }
  size(w:number,h:number,fast:boolean,quality=1){
    if(this.w===w&&this.h===h&&this.fast===fast&&this.quality===quality)return
    this.quality=quality
    this.w=w;this.h=h;this.fast=fast
    const ratio=w/h
    this.camera.aspect=ratio
    this.camera.fov=clamp(65+Math.max(0,1.58-ratio)*29-Math.max(0,ratio-1.8)*5,60,101)
    this.camera.updateProjectionMatrix()
    const scale=Math.min(window.devicePixelRatio,1280/w,720/h)*(fast?.75:1)*quality
    this.renderer.setSize(Math.floor(w*scale),Math.floor(h*scale),false)
    this.ground.size(w*scale,h*scale,fast)
    this.rain.geometry.setDrawRange(0,fast?1280:4200)
  }
  project(p:Point,lift:number){
    tmp.set(p.x,floor(p.x,p.z)+lift,-p.z).project(this.camera)
    return {x:this.w*(tmp.x*.5+.5),y:this.h*(.5-tmp.y*.5),front:tmp.z>=-1&&tmp.z<1}
  }
  render(g:Game){
    this.bindWorld(g.world)
    this.streamer!.sync()
    if(this.streamFailure){
      const error=this.streamFailure
      this.streamFailure=null
      throw error
    }
    const {camera,renderer,glow,scene,port}=this
    const {s,opts}=g
    const t=opts.still?0:s.time
    const ground=floor(s.x,s.z)
    const sway=opts.still||!opts.bob?0:g.stride
    const bob=Math.sin(g.walk*3.72)*sway*.031+Math.sin(t*1.9)*.006
    this.zoom+=((g.zoomed?2.27:g.aiming?mod(s,4)?1.93:1.38:1)-this.zoom)*(opts.still?1:.42)
    camera.fov=2*Math.atan(Math.tan(opts.fov*Math.PI/360)/clamp(camera.aspect,1.35,1.81)/this.zoom)*180/Math.PI
    camera.updateProjectionMatrix()
    camera.position.set(s.x,ground+g.eye+(opts.bob?bob:0),-s.z)
    camera.rotation.set(s.pitch+g.recoil*(opts.still||!opts.shake||!g.ready?0:mod(s,2)?.009:.02),-s.yaw,Math.sin(g.walk*1.86)*sway*.008,'YXZ')
    camera.updateMatrixWorld()
    this.visibility.update(camera,ground)
    this.sky.position.copy(camera.position)
    for(const c of port.sections)c.group.visible=s.z>c.start-66&&s.z<c.end+66&&this.visibility.section(c.bounds)
    for(const gate of port.gates)gate.visible=gate.userData.limit>lastZ(s)
    port.hazard.visible=s.high&&!s.deviceTimes[waterSwitch]
    port.hazard.position.y=opts.still?0:Math.sin(t*37)*.048
    port.hand.rotation.z=-Math.PI*((s.high?1:0)+s.tide/360)
    port.chests.place(s.loot,s,0,this.visibility)
    const color=s.complete?(s.ending==='free'?'#22685f':s.ending==='deliver'?'#9a4e32':'#672e55'):'#315f74'
    this.ground.uniforms.haze.value.set(color)
    ;(scene.fog as T.FogExp2).color.copy(this.ground.uniforms.haze.value)
    port.report(s.complete?s.ending:null)
    port.box.visible=!s.cargo
    port.flood.visible=s.high
    port.signals.place(s.echoes,s,t*1.49,this.visibility)
    this.rain.visible=!opts.still&&!(s.z>74&&s.z<96&&Math.abs(s.x)<7)&&!(s.x< -12&&s.z>49&&s.z<86)
    this.rain.material.uniforms.clock.value=t
    renderer.info.reset()
    this.actors.place(g,camera)
    this.people.place(g,this.fast,this.visibility)
    this.cast.place(g)
    this.machinery.place(g)
    this.ground.update(renderer,scene,camera,glow,this.fast,t,ground,s.high,this.run!==s,g.turning)
    this.run=s
    glow.uniforms.screenH.value=renderer.domElement.height
    renderer.clear()
    renderer.render(scene,camera)
    this.actors.hands.draw(renderer)
  }
}
