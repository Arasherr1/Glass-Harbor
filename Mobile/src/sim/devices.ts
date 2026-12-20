import {angle,bearing,clearLine,dist,floor} from './layout.ts'
import type {Point} from './layout.ts'
import type {Game} from './game.ts'
import type {Hack} from './data.ts'

type Device=Point&{kind:'speaker'|'winch'|'relay'|'camera';name:string;height:number;hint:string}
export const devices:Device[]=[
  {kind:'speaker',name:'Pier radio',hint:'Lure guards',x:-17.8,z:16,height:2.05},
  {kind:'winch',name:'Salvage crane',hint:'Drop cargo',x:-31.3,z:21.2,height:3.6},
  {kind:'speaker',name:'Night ferry',hint:'Lure guards',x:1.12,z:42,height:1.97},
  {kind:'relay',name:'Grid switch',hint:'Drain live water',x:3.55,z:51,height:1.85},
  {kind:'camera',name:'Ward camera',hint:'Cut alarm',x:-21.8,z:64.4,height:3.05},
  {kind:'speaker',name:'Ward intercom',hint:'Lure guards',x:-35.8,z:58.8,height:2.03},
  {kind:'camera',name:'Clinic camera',hint:'Cut alarm',x:2.96,z:74.1,height:2.53},
  {kind:'relay',name:'Drone charger',hint:'EMP blast',x:1.3,z:80.7,height:1.58},
  {kind:'speaker',name:'Garden radio',hint:'Lure guards',x:21,z:109.6,height:1.95},
  {kind:'winch',name:'Service crane',hint:'Drop cargo',x:1.4,z:110,height:3.9},
  {kind:'relay',name:'Lift relay',hint:'EMP blast',x:3.98,z:132.5,height:1.86},
  {kind:'winch',name:'Freight crane',hint:'Drop cargo',x:1.1,z:143.4,height:3.92}
]
export const waterSwitch=devices.findIndex(d=>d.name==='Grid switch')
export type Signal={id:number;node:Device;off:number}
export function aimSignal(g:Game,includeLoose=false):Signal|null{
  const s=g.s
  let best:Signal|null=null
  for(let i=0;i<devices.length;i++){
    const node=devices[i],r=dist(node,s)
    if(s.deviceTimes[i]||r>25+4*s.aug[0]||r<.34)continue
    const y=floor(node.x,node.z)+node.height-floor(s.x,s.z)-g.eye
    const yaw=angle(bearing(s,node)-s.yaw),pitch=Math.atan2(y,r)-s.pitch
    const off=Math.hypot(yaw,pitch)
    const spread=Math.atan(.35/r)+(includeLoose?.21:.067)
    if(off>spread||best&&best.off<=off||!clearLine(s,node,g.eye,node.height))continue
    best={id:i,node,off}
  }
  return best
}
export function activate(g:Game,id:number,hack:Hack){
  const s=g.s,device=devices[id]
  if(s.deviceTimes[id]!==0)return
  g.sound('link')
  if(hack==='blind'){
    s.deviceTimes[id]=20
    g.note('Halo',device.name+' offline for 20 seconds.',2)
    return
  }
  s.deviceTimes[id]=-1
  const foes=g.awake.filter(d=>!d.ally)
  switch(device.kind){
    case 'camera':
      g.note('Halo','Feed cut. Patrols lose your trail.',2.5)
      for(const d of foes)if(dist(d,device)<16){d.search=0;d.alert=0;d.blind=Math.max(d.blind,3)}
      break
    case 'speaker':
      g.sound('warn')
      for(const d of foes)if(dist(d,device)<14){
        d.lastX=device.x;d.lastZ=device.z;d.search=10;d.alert=.3;d.tag=9
      }
      s.deviceTimes[id]=30
      g.note('Halo','Broadcasting a false alarm. Move while they investigate.',3)
      break
    case 'winch':
      g.fallId=id;g.fallTime=.78;g.sound('wash')
      g.note('Halo','Load released. Clear the yellow ring.',1.6)
      break
    case 'relay':
      g.sound('pulse')
      for(const d of foes)if(dist(device,d)<8){d.stun=5;d.shield=0;g.hitUnit(d,85)}
      g.note('Halo',id===waterSwitch?'Grid cut. The market water is safe.':'Pulse discharged. Machines in range are stunned.',2.8)
      break
  }
}
export function machines(g:Game,dt:number){
  const s=g.s
  for(let i=0;i<devices.length;i++){
    if(s.deviceTimes[i]>0)s.deviceTimes[i]=Math.max(0,s.deviceTimes[i]-dt)
    const node=devices[i]
    if(node.kind!=='camera'||s.deviceTimes[i]||!s.intel||s.cargo||s.intel==='steal'||s.intel==='talk')continue
    if(dist(s,node)<8&&s.z<node.z&&!g.crouch&&clearLine(s,node,g.eye,node.height)){
      g.danger=Math.max(g.danger,.48)
      g.cameraTime+=dt*(g.opts.story?.53:1)*g.opts.detection
      if(g.cameraTime>.18&&!g.notice)g.note('Halo','Camera tracking. Crouch or blind it.',1.6)
      if(g.cameraTime>=2){
        g.trace();g.cameraTime=0;s.deviceTimes[i]=22;g.sound('warn');g.note('Meridian','Unauthorized movement in the ward.',2)
        for(const d of g.awake)if(!d.ally&&dist(s,d)<19){d.search=20;d.lastX=s.x;d.lastZ=s.z}
      }
    }
  }
  if(g.fallTime>0&&(g.fallTime-=dt)<=0){
    const site=devices[g.fallId]
    for(const d of g.awake)if(!d.ally&&dist(d,site)<5)g.hitUnit(d,235)
    if(dist(s,site)<3)g.damage(null)
    g.sound('shotgun')
  }
}
