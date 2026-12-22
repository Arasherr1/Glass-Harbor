import {angle,blocked,clearLine,dist} from './layout.ts'
import type {Point} from './layout.ts'
import {airborne} from './state.ts'
import type {Game} from './game.ts'
import type {Drone} from './state.ts'

// Squad behavior. Like detours, this is transient: nothing here is saved, so
// existing v1 runs load unchanged and every choice is deterministic.
export type Plan={x:number;z:number;speed:number}
type Mind={spot:Point|null;until:number;hp:number;pressed:number;sweep:number;wait:number;known:Point;bodies:Set<number>}
const minds=new WeakMap<Drone,Mind>()
function mind(d:Drone){
  let m=minds.get(d)
  if(!m){
    m={spot:null,until:0,hp:d.hp,pressed:0,sweep:0,wait:0,known:{x:d.lastX,z:d.lastZ},bodies:new Set()}
    minds.set(d,m)
  }
  return m
}
export const inCombat=(d:Drone)=>d.alert>=1&&d.search>0
const rushes=(d:Drone)=>d.kind==='Scrapper'||d.kind==='Torchbearer'
// Patrols hold their own ground. The dock waves are free to cross it.
const leashed=(d:Drone,p:Point)=>d.id<30&&dist(d.anchor,p)>14

function open(g:Game,d:Drone,p:Point){
  return !blocked(p.x,p.z,g.s,.34,airborne(d)?1.66:0)&&!leashed(d,p)
}
// A firing position keeps the chest visible over cover while the legs are hidden.
function coverSpot(g:Game,d:Drone){
  const s=g.s
  let best:Point|null=null,score=Infinity
  for(const radius of [0,1,2,3.2,4.5])for(let i=0;i<(radius?12:1);i++){
    const a=i*Math.PI/6+d.id
    const p={x:d.x+Math.sin(a)*radius,z:d.z+Math.cos(a)*radius}
    const range=dist(s,p)
    if(range<4||range>16||radius>=score||!open(g,d,p))continue
    if(!clearLine(s,p,g.eye,d.height)||clearLine(s,p,g.eye,.45))continue
    best=p;score=radius
  }
  return best
}
function flankSpot(g:Game,d:Drone,side:number){
  const s=g.s,from=Math.atan2(d.x-s.x,d.z-s.z)
  for(const turn of [1.25,.95,.65,-1.25,-.95])for(const range of [7,5.2,9]){
    const a=from+turn*side
    const p={x:s.x+Math.sin(a)*range,z:s.z+Math.cos(a)*range}
    if(open(g,d,p)&&clearLine(s,p,g.eye,d.height))return p
  }
  return null
}
// Lowest id holds the front. Everyone else works around the sides.
function squadRank(g:Game,d:Drone){
  let rank=0,size=1
  for(const f of g.s.drones){
    if(f===d||!f.hp||f.ally||f.stun>0||f.blind>0||!inCombat(f)||dist(f,d)>18)continue
    size++
    if(f.id<d.id)rank++
  }
  return {rank,size}
}
function fight(g:Game,d:Drone,m:Mind,r:number):Plan|null{
  const s=g.s
  // Story difficulty keeps the simple hold-and-shoot behavior.
  if(g.opts.story)return null
  const {rank,size}=squadRank(g,d),side=d.id%2?1:-1
  if(airborne(d)){
    const a=Math.atan2(d.x-s.x,d.z-s.z)+.55*side,range=Math.max(5,Math.min(9,r))
    const p={x:s.x+Math.sin(a)*range,z:s.z+Math.cos(a)*range}
    return open(g,d,p)?{...p,speed:1.6}:null
  }
  if(rushes(d)){
    if(size<2||rank===0||r<4.5)return null
    const a=Math.atan2(d.x-s.x,d.z-s.z)
    const p={x:s.x+Math.sin(a+.8*side)*3,z:s.z+Math.cos(a+.8*side)*3}
    return open(g,d,p)?{...p,speed:2.9}:null
  }
  if(d.kind==='Suppressor'){
    if(r<=7)return {x:d.x,z:d.z,speed:0}
    return {x:s.x,z:s.z,speed:.8}
  }
  const hurt=m.pressed>s.time||d.hp<d.max*.45
  if(s.time>=m.until||(m.spot&&leashed(d,m.spot))){
    m.spot=hurt?coverSpot(g,d):rank>0?flankSpot(g,d,rank%2?side:-side):coverSpot(g,d)
    m.until=s.time+(m.spot?2.6:1.1)
  }
  return m.spot?{x:m.spot.x,z:m.spot.z,speed:hurt?2.3:rank?2.4:1.8}:null
}
// Check the last known position first, then fan out around it. Each id takes
// a different bearing, so a squad does not stack on one tile.
function search(g:Game,d:Drone,m:Mind,dt:number):Plan{
  if(Math.hypot(m.known.x-d.lastX,m.known.z-d.lastZ)>1.5){
    m.known={x:d.lastX,z:d.lastZ};m.sweep=0;m.wait=0;m.spot=null
  }
  const calm=d.alert<.6
  if(!m.sweep){
    const goal={x:d.lastX,z:d.lastZ}
    if(dist(d,goal)>.7)return {...goal,speed:calm?1.1:1.55}
    m.sweep=1;m.spot=null
  }
  if(!m.spot){
    for(let i=0;i<6&&!m.spot;i++){
      const a=d.id*2.4+m.sweep*2.1+i*1.05,range=2.4+(m.sweep%2)*1.4
      const p={x:m.known.x+Math.sin(a)*range,z:m.known.z+Math.cos(a)*range}
      if(open(g,d,p))m.spot=p
    }
    if(!m.spot)return {x:d.x,z:d.z,speed:0}
    m.wait=0
  }
  m.wait+=dt
  if(dist(d,m.spot)<.5||m.wait>5){
    // Stop and look around before moving on.
    if(m.wait<6){m.wait=Math.max(m.wait,5)+dt;return {x:d.x,z:d.z,speed:0}}
    m.sweep++;m.spot=null
    return {x:d.x,z:d.z,speed:0}
  }
  return {...m.spot,speed:calm?1.1:1.45}
}
export function plan(g:Game,d:Drone,dt:number,r:number,watching:boolean):Plan|null{
  if(d.ally)return null
  const m=mind(d)
  if(d.hp<m.hp){m.pressed=g.s.time+4;m.until=0}
  m.hp=d.hp
  if(d.alert>=1&&watching){
    m.sweep=0
    return fight(g,d,m,r)
  }
  if(d.search>0)return search(g,d,m,dt)
  m.sweep=0;m.spot=null;m.until=0
  return null
}
export function searchingAround(d:Drone){
  const m=minds.get(d)
  return !!m&&m.sweep>0&&m.wait>=5
}
// A patrol that sees a fallen ally starts looking for whoever did it.
export function findBody(g:Game,d:Drone){
  if(d.ally||d.alert>=1||airborne(d))return
  for(const f of g.s.drones){
    if(f===d||f.hp||f.ally||airborne(f)||dist(d,f)>9)continue
    const m=mind(d)
    if(m.bodies.has(f.id))continue
    if(Math.abs(angle(Math.atan2(f.x-d.x,f.z-d.z)-d.yaw))>.88||!clearLine(d,f,1.32,.25))continue
    m.bodies.add(f.id)
    d.search=15;d.lastX=f.x;d.lastZ=f.z;d.alert=Math.max(d.alert,.55)
    g.s.alerted=true
    if(!g.notice)g.note('Halo','They found a body. Stay out of sight.',2.4)
  }
}
