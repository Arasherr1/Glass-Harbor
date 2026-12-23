import {blocked,dist} from '../sim/layout.ts'
import type {Point} from '../sim/layout.ts'
import type {Game} from '../sim/game.ts'
import {random} from './kit.ts'
import {City,places,spot} from '../sim/citizens.ts'
import type {Citizen} from '../sim/citizens.ts'

const jacket=['#cb4653','#c39236','#6e9ab1','#53afa2','#ab657c','#c65329','#80a4d9','#9bab87']
// The rendered crowd is the visible side of the citizen simulation: each of
// the 40 identities is one autonomous citizen with needs, a routine, memories
// and relationships. Rendering only reads positions and poses from it.

type Walker=ReturnType<typeof pedestrians>[number]
const closestFirst=(a:Walker,b:Walker)=>a.distance-b.distance||a.id-b.id

function pedestrians(city:City){
  const rng=random(913)
  return city.citizens.map(c=>{
    const u=rng(),home=places[c.home]
    const lane={x:home.x,z:home.z,span:0}
    return {x:c.x,z:c.z,id:c.id,name:jacket[c.id%8],high:lane,low:lane,target:lane,
      route:[] as Point[],next:0,scale:c.scale,rate:Math.min(.46+u*.22,1.48),yaw:c.yaw,phase:c.phase,walk:0,
      distance:0,detail:false,citizen:c as Citizen,
      afraid:0,cower:0,threat:{x:0,z:0},refuge:0}
  })
}
export class Crowd{
  city=new City()
  people=pedestrians(this.city)
  visible:Walker[]=[]
  place(g:Game,low:boolean){
    const s=g.s
    this.city.follow(s,g.opts.still,g.bang)
    // A reload or a new run rebuilds the citizens, so rebind the rendered people.
    if(this.people[0].citizen!==this.city.citizens[0])
      for(const p of this.people)p.citizen=this.city.citizens[p.id]
    this.visible.length=0
    for(const p of this.people){
      const c=p.citizen
      p.x=c.x;p.z=c.z;p.yaw=c.yaw;p.phase=c.phase
      p.walk=g.opts.still?0:c.walk
      // PR #10 pose: frightened citizens duck once they stop, facing the danger.
      p.cower=g.opts.still?0:c.cower
      p.afraid=c.goal==='flee'||c.afraidUntil>this.city.time?s.time+1:0
      if(c.alarm){p.threat.x=c.alarm.x;p.threat.z=c.alarm.z}
      // Market vendors keep their tide shift: the stall fronts move up the walk at low tide.
      if(c.vendor&&c.job>=0){const q=spot(places[c.job],s.high);p.target={x:q.x,z:q.z,span:0}}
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
