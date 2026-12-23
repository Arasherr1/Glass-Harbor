import {isContact} from './contacts.ts'
import type {Contact} from './contacts.ts'
import {devices} from './devices.ts'
import {canResume,clamp,echoes,caches,siteKeys} from './layout.ts'
import type {Point,SiteKey,Ending} from './layout.ts'
import {gear,ammoTypes,mods,eachGig,gigs,weapons} from './data.ts'
import type {Weapon,Gig,Round} from './data.ts'
import {worldConsistent} from './migrate.ts'
import type {WorldSave} from './migrate.ts'

export const units=['Warden','Prime','Scrapper','Torchbearer','Guard','Suppressor'] as const
export type Unit=typeof units[number]
export type Drone=Point & {
  id:number;kind:Unit;anchor:Point;hp:number;max:number;cooldown:number;alert:number;blind:number;flash:number;
  height:number;burst:number;beam:number;yaw:number;search:number;tag:number;stun:number;shield:number;ally:boolean;
  lastX:number;lastZ:number;stride:number;move:number
}
export const airborne=(d:Drone)=>d.kind==='Warden'||d.kind==='Prime'
export function makeDrone(id:number,x:number,z:number,kind:Unit='Warden'):Drone{
  const hp={Warden:70,Prime:320,Scrapper:80,Torchbearer:130,Guard:155,Suppressor:260}[kind]
  return {id,x,z,kind,anchor:{x,z},hp,max:hp,cooldown:1.05,alert:0,blind:0,flash:0,beam:0,
    burst:0,height:kind==='Prime'?2.29:kind==='Warden'?1.94:1.34,yaw:Math.PI,
    search:0,stun:0,tag:0,shield:kind==='Prime'?170:0,ally:false,lastX:x,lastZ:z,stride:0,move:0}
}
export function fresh(){
  return {
    x:0,z:0,yaw:0,pitch:-.025,hp:100,shield:0,ammo:12,reserve:48,bw:100,weapon:'sparrow' as Weapon,round:'standard' as Round,
    magazines:[12,30,6,0],reserves:[48,120,28,0],weaponMods:[[],[],[],[]] as number[][],
    path:-1,job:false,truth:false,trust:false,cargo:false,saints:false,high:true,lifted:false,
    intel:'' as ''|'talk'|'hack'|'steal',doc:'' as ''|'spare'|'kill'|'hire',prime:'' as ''|'turned'|'destroyed'|'avoided',
    contact:'' as ''|'oyelaran'|'pylon'|'varga'|'solo',ending:null as Ending|null,complete:false,debriefed:false,
    heard:[] as Contact[],echoes:[] as SiteKey[],loot:[] as SiteKey[],time:0,tide:0,sluice:0,phase:0,wave:0,kills:0,hacks:0,shots:0,
    money:120,paid:0,bypasses:0,heat:0,heatClock:0,charges:1,chargeTime:0,xp:0,jacket:-1,aug:[0,0,0],
    gigs:{dry:0,choir:0,lost:0,ward:0} as Record<Gig,number>,pin:'' as Gig|SiteKey|'',power:false,cleanLine:false,
    sideSync:0,rep:[0,0,0],gels:2,alerted:false,visitedDock:false,visitedClinic:false,received:false,
    deviceTimes:devices.map(()=>0),
    drones:[
      makeDrone(1,3,45,'Scrapper'),makeDrone(2,1.9,56,'Torchbearer'),makeDrone(3,1.8,84.3,'Prime'),
      makeDrone(4,.15,111,'Guard'),makeDrone(5,-1.2,121,'Warden'),
      makeDrone(10,-19,19.8,'Guard'),makeDrone(11,-31,20,'Scrapper'),makeDrone(12,-32.5,31,'Warden'),
      makeDrone(13,-16,69,'Torchbearer'),makeDrone(14,-29,61,'Guard'),makeDrone(15,-34,73,'Warden'),
      makeDrone(16,22.2,102.7,'Warden'),makeDrone(17,26,113,'Suppressor'),makeDrone(18,30,121,'Guard'),
      makeDrone(19,-3.55,85,'Scrapper'),makeDrone(20,3.5,130,'Guard')
    ]
  }
}
export type State=ReturnType<typeof fresh>&{supportY?:number;world?:WorldSave}
export const copy=(s:State):State=>JSON.parse(JSON.stringify(s))
export const sync=(s:State)=>clamp(Number(s.truth)+Number(s.saints)+Number(s.trust)+
  Math.floor((s.echoes.length+2)/3)+s.sideSync-s.bypasses,0,5)
export const cleared=(s:State)=>s.paid===4||s.ending==='deliver'
export const tier=(s:State)=>cleared(s)?4:Math.min(4,s.paid+s.bypasses)
export const maxCharges=(s:State)=>s.ending==='free'&&s.complete?3:Math.max(1,Math.min(3,sync(s)))
export const mod=(s:State,i:number)=>s.weaponMods[gear.indexOf(s.weapon)].includes(i)||
  i===0&&s.weapon==='sparrow'&&finishedGig(s,'ward')
export const magSize=(s:State)=>weapons[s.weapon].clip*(mod(s,1)?1.5:1)
export const finishedGig=(s:State,k:Gig)=>s.gigs[k]===gigs[k].steps.length
export const level=(s:State)=>1+Math.floor(s.xp/250)
export const specialist=(s:State,i:number)=>s.path===i||level(s)>=5
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
const bounded=(n:unknown)=>finite(n)&&Math.abs(n)<=1e8
const inDistrict=(x:unknown,z:unknown)=>finite(x)&&finite(z)&&Math.abs(x)<45&&z>=-6&&z<160
const timers=['blind','tag','stun','flash','beam','burst','search'] as const
const fields=Object.entries(fresh())
const numeric=Object.entries(makeDrone(0,0,0)).filter(([,v])=>typeof v==='number').map(([k])=>k as keyof Drone)
export function validState(v:unknown):v is State{
  if(!v||typeof v!=='object')return false
  const s=v as State
  for(const [key,init] of fields){
    const val=s[key as keyof State]
    if(typeof init==='number'&&!bounded(val))return false
    if(typeof init==='boolean'&&typeof val!=='boolean')return false
  }
  if(!gear.includes(s.weapon)||!ammoTypes.includes(s.round)||!['','hack','talk','steal'].includes(s.intel)||
    !['','hire','spare','kill'].includes(s.doc)||!['','turned','destroyed','avoided'].includes(s.prime)||
    !['','oyelaran','pylon','varga','solo'].includes(s.contact)||!['',...eachGig,...siteKeys].includes(s.pin)||
    ![null,'free','destroy','deliver'].includes(s.ending)||s.hp<=0||s.hp>100||s.money<0||
    !Number.isInteger(s.path)||s.path< -1||s.path>2||s.heat<0||s.heat>3||
    !Number.isInteger(s.ammo)||s.ammo<0||s.reserve<0||s.bw<0||s.bw>100||
    s.cargo&&!s.job||s.ending&&!s.cargo||s.complete&&!s.ending||s.debriefed&&!s.complete)return false
  for(const [list,keys] of [[s.echoes,echoes],[s.loot,caches]] as const)
    if(!Array.isArray(list)||!list.every(k=>keys.includes(k))||new Set(list).size!==list.length)return false
  if(!Array.isArray(s.heard)||!s.heard.every(isContact)||new Set(s.heard).size!==s.heard.length||
    (s.heard.length>0&&s.path<0))return false
  if(!s.gigs||!eachGig.every(k=>Number.isInteger(s.gigs[k])&&s.gigs[k]>=0&&s.gigs[k]<=gigs[k].steps.length))return false
  if(!Array.isArray(s.weaponMods)||s.weaponMods.length!==4||!s.weaponMods.every(m=>Array.isArray(m)&&m.length<=2&&new Set(m).size===m.length&&m.every(i=>Number.isInteger(i)&&!!mods[i])))return false
  if(s.ammo>magSize(s))return false
  for(const values of [s.aug,s.rep,s.magazines,s.reserves]){
    if(!Array.isArray(values)||values.length!==(values===s.aug||values===s.rep?3:4)||!values.every(n=>Number.isInteger(n)&&n>=-2&&n<=999))return false
  }
  if(!s.aug.every(n=>n>=0&&n<=2)||!s.rep.every(n=>n>=-2&&n<=2)||
    !s.magazines.every((n,i)=>n>=0&&n<=weapons[gear[i]].clip*(s.weaponMods[i].includes(1)?1.5:1))||
    !s.reserves.every(n=>n>=0)||s.time<0||s.tide<0||s.phase<0||s.phase>121||s.sluice<0||s.sluice>120||
    Math.abs(s.pitch)>1.13||Math.abs(s.yaw)>Math.PI+.001||s.chargeTime<0||s.chargeTime>60.1||
    s.doc&&!s.intel||s.intel&&!s.lifted||s.lifted&&!s.job||s.contact&&!s.cargo||s.ending&&!s.contact||
    s.ending==='free'&&!s.trust||s.job&&s.path===-1)return false
  for(const [n,max] of [[s.paid,4],[s.bypasses,2],[s.charges,3],[s.heat,3],[s.wave,7],[s.gels,9],
    [s.shield,100],[s.reserve,999],[s.money,100000000],[s.xp,100000000]]){
    if(!Number.isInteger(n)||n<0||n>max)return false
  }
  if(!Number.isInteger(s.jacket)||s.jacket< -1||s.jacket>2)return false
  if(!Array.isArray(s.deviceTimes)||s.deviceTimes.length!==devices.length||
    !s.deviceTimes.every(n=>finite(n)&&(n===-1||n>=0&&n<=30)))return false
  // Expanded-world saves carry their position in the optional `world`
  // block (see migrate.ts). Inside the compact district the v1 checks are
  // unchanged; outside it, the block must agree with the v1 fields.
  const compact=inDistrict(s.x,s.z)
  if(compact){
    if(!canResume(s.x,s.z,s,s.aug[1]>0,s.supportY))return false
  }else if(!worldConsistent(s))return false
  // Expanded saves place drones anywhere in the declared world bounds;
  // compact saves keep the original district envelope exactly.
  const droneIn=(x:unknown,z:unknown)=>compact?inDistrict(x,z):
    finite(x)&&finite(z)&&Math.abs(x)<=750&&z>=-500&&z<=1000
  return Array.isArray(s.drones)&&s.drones.length>0&&s.drones.length<=48&&s.drones.every(d=>d&&units.includes(d.kind)&&
    typeof d.ally==='boolean'&&numeric.every(k=>bounded(d[k]))&&
    droneIn(d.anchor?.x,d.anchor?.z)&&droneIn(d.lastX,d.lastZ)&&droneIn(d.x,d.z)&&
    d.height>0&&d.height<4&&d.alert>=0&&d.alert<=1&&d.move>=0&&d.move<=1&&
    timers.every(k=>d[k]>=0&&d[k]<=30)&&Number.isInteger(d.id)&&d.id>=1&&d.id<=43&&
    d.max>0&&d.max<=320&&d.hp>=0&&d.hp<=d.max&&d.shield>=0&&d.shield<=170)&&
    new Set(s.drones.map(d=>d.id)).size===s.drones.length
}
