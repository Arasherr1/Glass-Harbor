import {blocked,dist} from '../sim/layout.ts'
import type {Point} from '../sim/layout.ts'
import type {Game} from '../sim/game.ts'
import {citizenWorld,type CitizenSnapshot,type CitizenWorldClient} from '../net/citizen-world.ts'

const jacket=['#cb4653','#c39236','#6e9ab1','#53afa2','#ab657c','#c65329','#80a4d9','#9bab87']
// This class is a presentation cache only. Citizen decisions, movement and
// persistence arrive from the district Durable Object; there is no local AI.
type Walker=CitizenSnapshot&{
  distance:number;detail:boolean;afraid:number;threat:Point;refuge:number
}
const closestFirst=(a:Walker,b:Walker)=>a.distance-b.distance||a.id-b.id

export class Crowd{
  people:Walker[]=[]
  visible:Walker[]=[]
  private readonly feed:Pick<CitizenWorldClient,'sample'|'simulationTime'>
  constructor(feed:Pick<CitizenWorldClient,'sample'|'simulationTime'>=citizenWorld){
    this.feed=feed
  }
  place(g:Game,low:boolean,now=performance.now()){
    const s=g.s
    const snapshots=this.feed.sample(now)
    if(snapshots.length===40){
      if(this.people.length!==40){
        this.people=snapshots.map(c=>({
          ...c,name:jacket[c.id%jacket.length],
          distance:0,detail:false,afraid:0,
          threat:c.alarm?{x:c.alarm.x,z:c.alarm.z}:{x:0,z:0},refuge:0
        }))
      }else{
        for(const c of snapshots){
          const p=this.people[c.id]
          if(!p)continue
          const renderName=p.name
          Object.assign(p,c,{name:renderName})
        }
      }
    }
    this.visible.length=0
    const worldTime=this.feed.simulationTime
    for(const p of this.people){
      p.afraid=p.goal==='flee'||p.afraidUntil>worldTime?worldTime+1:0
      if(p.alarm){p.threat.x=p.alarm.x;p.threat.z=p.alarm.z}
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
