import {angle,bearing,blocked,clamp,dist,path} from '../sim/layout.ts'
import type {Point} from '../sim/layout.ts'
import type {Game} from '../sim/game.ts'
import {random} from './kit.ts'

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

// Plan each walk along the *connected* part of a lane containing the
// character's home. A walk never crosses a crate to reach open ground on
// the far side. All tide-dependent commuters live on the upper walkway.
const open={job:true,cargo:true,ending:'deliver' as const,high:true}
function lane(x:number,z:number,radius:number){
  function end(sign:number){
    let last=z
    for(let i=1;i<=Math.ceil(radius/.08);i++){
      const next=z+sign*Math.min(radius,i*.08)
      if(blocked(x,next,open,.19))break
      last=next
    }
    return last
  }
  const a=end(-1),b=end(1)
  return {x,z:(a+b)/2,span:(b-a)/2}
}
function pedestrians(){
  const rng=random(913)
  return cast.map(([x,z,range],id)=>{
    const u=rng(),high=lane(x,z,range*.8)
    const low=id>=15&&id<21?lane(x,z+17,range*.8):high
    return {x,z,id,name:jacket[id%8],high,low,target:high,
      route:[] as Point[],next:0,scale:.88+u*.15,rate:Math.min(.46+u*.22,1.48/range),
      yaw:0,phase:id*2.4,walk:0,distance:0,detail:false}
  })
}
type Walker=ReturnType<typeof pedestrians>[number]
const closestFirst=(a:Walker,b:Walker)=>a.distance-b.distance||a.id-b.id

export class Crowd{
  people=pedestrians()
  visible:Walker[]=[]
  private run?:Game['s']
  private time=0
  place(g:Game,low:boolean){
    const s=g.s,t=g.opts.still?0:s.time
    const load=this.run!==s||t<this.time
    const dt=load?0:clamp(t-this.time,0,.25)
    this.run=s;this.time=t;this.visible.length=0
    for(const p of this.people){
      const lane=s.high?p.high:p.low,turn=t*p.rate+p.id*2.81
      const z=lane.z+Math.sin(turn)*lane.span
      if(load||g.opts.still){
        p.target=lane;p.x=lane.x;p.z=z;p.route.length=0;p.next=0
        p.yaw=Math.cos(turn)>0?0:Math.PI
        p.phase=z*4.2;p.walk=g.opts.still?0:Math.min(1,Math.abs(Math.cos(turn))*lane.span*p.rate)
      }else if(dt>0){
        if(p.target!==lane){
          // At a tide change walk between the two market shifts instead of
          // relocating six people by 17 m in one frame.
          p.target=lane;p.route=path(p,lane,open);p.route.push(lane);p.next=0
        }
        const to=p.route[p.next]
        const dx=(to?.x??lane.x)-p.x,dz=(to?.z??z)-p.z
        const length=Math.hypot(dx,dz)
        const amount=Math.min(dt*1.55,length)
        const portion=length>0?amount/length:0
        const x=p.x+dx*portion,nextZ=p.z+dz*portion
        const free=!blocked(x,nextZ,open,.19)
        if(free){p.x=x;p.z=nextZ}
        if(to&&length<=amount+.001)p.next++
        const stride=free?amount:0
        p.phase+=stride*4.35/p.scale
        p.walk+=(Math.min(1,stride/dt)-p.walk)*Math.min(1,dt*8)
        const yaw=dist(p,s)<2.3&&p.walk<.25?bearing(p,s):stride>.0001?Math.atan2(dx,dz):p.yaw
        p.yaw+=angle(yaw-p.yaw)*Math.min(1,dt*7)
      }
      p.detail=false
      p.distance=dist(s,p)
      if(p.distance>(low?24:35)||p.distance<.75||p.id===9&&!s.lifted||p.id===34&&s.doc==='kill'||
         blocked(p.x,p.z,s,.16))continue
      this.visible.push(p)
    }
    this.visible.sort(closestFirst)
    for(let i=0;i<Math.min(this.visible.length,low?12:20);i++){
      const p=this.visible[i]
      p.detail=p.distance<=(low?9:16)
    }
  }
}
