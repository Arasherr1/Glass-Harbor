import {waterSwitch} from './devices.ts'
import {angle,bearing,blocked,clamp,dist,clearLine,floor,path} from './layout.ts'
import type {Point} from './layout.ts'
import {findBody,plan,searchingAround} from './tactics.ts'
import {airborne,cleared,makeDrone,specialist} from './state.ts'
import type {Game} from './game.ts'
import type {Drone,State} from './state.ts'

export function awake(s:State,d:Drone){
  if(!d.hp)return false
  if(d.id===1||d.id===2)return s.lifted&&s.intel!=='talk'
  if(d.id===3)return !!s.intel&&(!s.cargo||d.ally)&&(!s.power||d.ally)
  if(d.id===19)return !!s.intel&&s.intel==='steal'&&!s.cargo
  if(d.id===4||d.id===5||d.id===20)return s.cargo&&!s.ending
  if(d.id>=30)return !!s.ending&&!s.complete
  if(d.id===25)return s.heat>=2&&!s.ending
  if(d.id===26)return s.heat>=3&&!s.ending
  if(d.id===27)return s.complete&&s.ending==='deliver'
  if(d.id===28)return s.complete&&s.ending==='free'
  return s.job
}

// Search routes are transient. New games and restored drones have no
// stale waypoints. Direct steering stays cheap until a patrol stops advancing.
type Detour={route:Point[];index:number;wait:number;retry:number;high:boolean;goal:Point}
const detours=new WeakMap<Drone,Detour>()
function patrol(g:Game,d:Drone,dt:number,r:number,watching:boolean){
  const s=g.s
  const t=s.time*(.4+.025*(d.id%5))+d.id
  const air=airborne(d),rush=d.kind==='Scrapper'||d.kind==='Torchbearer'
  const hunting=d.search>0,combat=d.alert>=1&&watching
  const tactic=plan(g,d,dt,r,watching)
  let tx=d.anchor.x+Math.sin(t)*(air?1.58:1.13),tz=d.anchor.z+Math.cos(t*.76)*(air?1.8:2.1)
  if(d.ally){
    tx=s.x-1.55;tz=s.z-1.2
  }else if(hunting){
    tx=d.lastX;tz=d.lastZ
    if(combat&&!rush&&r<10){
      tx=d.anchor.x+Math.sin(t*2)*2
      tz=d.anchor.z+Math.cos(t)*1.8
    }
  }
  if(tactic){tx=tactic.x;tz=tactic.z}
  const gx=tx,gz=tz,routed=!d.ally&&(tactic?tactic.speed>0:hunting&&!combat)
  let nav=detours.get(d)
  if(nav&&(!routed||nav.high!==s.high||Math.hypot(nav.goal.x-tx,nav.goal.z-tz)>2)){
    detours.delete(d);nav=undefined
  }
  if(nav){
    while(nav.index<nav.route.length&&dist(d,nav.route[nav.index])<.105)nav.index++
    const next=nav.route[nav.index]
    if(next){tx=next.x;tz=next.z}
  }
  const length=Math.hypot(tx-d.x,tz-d.z)
  const amount=Math.min(length,dt*(d.ally?6.2:tactic?tactic.speed:combat?(rush?2.8:1.25):hunting?1.45:.85))
  const ox=d.x,oz=d.z
  if(amount>0&&length>.055&&(!combat||r>(rush?1.55:2.2))){
    const dx=(tx-d.x)*amount/length,dz=(tz-d.z)*amount/length
    if(!blocked(d.x+dx,d.z,s,.28,air?1.66:0))d.x+=dx
    if(!blocked(d.x,d.z+dz,s,.28,air?1.66:0))d.z+=dz
  }
  const step=Math.hypot(d.x-ox,d.z-oz)
  if(routed&&amount>0&&length>.14){
    if(!nav){
      nav={route:[],index:0,wait:0,retry:0,high:s.high,goal:{x:gx,z:gz}}
      detours.set(d,nav)
    }
    const progress=length-Math.hypot(tx-d.x,tz-d.z)
    nav.wait=progress<amount*.18?nav.wait+dt:0
    if(nav.wait>=.28&&s.time>=nav.retry){
      nav.goal.x=gx;nav.goal.z=gz
      nav.route=path(d,nav.goal,s,1600)
      nav.index=0;nav.wait=0;nav.retry=s.time+1.2
    }
  }
  d.stride+=step*4.5;d.move+=((step>.001?1:0)-d.move)*Math.min(1,dt*8)
  const goal=combat?bearing(d,s):step>.001?Math.atan2(d.x-ox,d.z-oz):
    d.ally?0:searchingAround(d)?d.yaw+Math.sin(s.time*1.7+d.id):hunting?Math.atan2(d.lastX-d.x,d.lastZ-d.z):Math.PI+Math.sin(t)*1.1
  d.yaw+=angle(goal-d.yaw)*Math.min(1,dt*6)
}
export function loud(g:Game,range:number){
  // Blades and sparking hacks stay quiet enough for the crowd to miss.
  if(range>=10)g.bang={x:g.s.x,z:g.s.z,range:Math.min(20,range*.6),time:g.s.time}
  for(const d of g.s.drones){
    if(!awake(g.s,d)||d.ally||d.blind>0||d.stun>0||dist(g.s,d)>range)continue
    d.search=20;d.lastX=g.s.x;d.lastZ=g.s.z
    d.alert=Math.max(d.alert,.52)
  }
}
export function hostiles(g:Game,dt:number){
  const s=g.s, o=g.opts
  const hidden=g.crouch||g.slide>0
  for(const d of s.drones){
    for(const k of ['blind','tag','burst','stun','flash','beam'] as const)d[k]=Math.max(0,d[k]-dt)
    if(!awake(s,d))continue
    const r=dist(s,d)
    if(r>39&&!d.ally){d.alert=0;d.search=0;continue}
    d.search=Math.max(0,d.search-dt)
    const air=airborne(d),boss=d.kind==='Prime'
    d.height=air?1.97+.2*Math.sin(s.time*2.32+d.id)+(boss?.32:0)-(d.stun||d.blind?.68:0):1.32
    if(d.stun>0||d.blind>0){d.move=0;d.alert=0;d.cooldown=1;continue}
    if(d.ally){
      if(!s.cargo||s.complete)continue
      if(r>18&&!blocked(s.x,s.z-1,s,.28,1.66)){d.x=s.x;d.z=s.z-1}
      patrol(g,d,dt,r,true)
      d.cooldown-=dt
      if(d.cooldown<=0){
        const target=s.drones.find(f=>!f.ally&&awake(s,f)&&dist(d,f)<17&&clearLine(d,f,d.height,f.height))
        if(target){g.hitUnit(target,36);d.cooldown=1.9;d.beam=.16;d.lastX=target.x;d.lastZ=target.z}
      }
      continue
    }
    const hearing=g.noise*(s.jacket===2?.5:1)*(specialist(s,0)?.7:1)
    if(r<hearing&&d.search<1){
      d.lastX=s.x;d.lastZ=s.z;d.search=3;d.alert=Math.max(.18,d.alert)
    }
    const cone=Math.abs(angle(bearing(d,s)-d.yaw))<.88||d.alert>=.98||r<3||d.id>=30
    const light=s.x< -3.25&&s.z<62?.52:s.x>3?1.22:1
    const reach=d.alert>.8||d.id>=30?23:20*light*(hidden?.5:1)
    const engaged=r<reach&&cone&&g.visible(d)
    if(!engaged)findBody(g,d)
    patrol(g,d,dt,r,engaged)
    if(!engaged){
      d.alert=Math.max(0,d.alert-dt*(d.search?.14:.68))
      d.cooldown=Math.max(.84,d.cooldown)
      continue
    }
    const factor=(o.story?.5:o.hard?1.34:1)*o.detection*(hidden?.56:1)*(specialist(s,0)?.85:1)
    const newly=d.alert<1
    d.alert=Math.min(1,d.alert+dt*factor*clamp(8.5/Math.max(1,r),.44,1.99))
    g.danger=Math.max(g.danger,d.alert)
    if(d.alert>=1){
      d.search=20;d.lastX=s.x;d.lastZ=s.z
      if(newly){
        s.alerted=true
        for(const other of s.drones)if(other!==d&&awake(s,other)&&!other.ally&&!other.stun&&!other.blind&&dist(other,d)<20){
          other.search=20;other.lastX=s.x;other.lastZ=s.z
        }
      }
      if(d.kind==='Scrapper'&&r>5.8||d.kind==='Torchbearer'&&r>6.9)continue
      const prev=d.cooldown;d.cooldown-=dt
      if(prev>.55&&d.cooldown<=.55)g.sound('warn',.78*Math.sin(bearing(s,d)-s.yaw))
      if(d.cooldown<=0){
        // The shot is aimed at the chest, so cover that hides the chest stops it.
        if(!g.visible(d)||!clearLine(s,d,g.eye-.22,d.height)){d.cooldown=.84;continue}
        d.cooldown=(boss?(d.shield?1.7:1.18):d.kind==='Suppressor'?1.25:2.2)*(o.story?1.38:o.hard?.85:1)
        g.bang={x:d.x,z:d.z,range:14,time:s.time}
        d.beam=.16;g.damage(d)
        if(g.scene)return
      }
    }
  }
  if(s.heat>0){
    if(g.danger<.15||s.z>36&&s.z<94)s.heatClock+=dt
    if(s.heatClock>=(cleared(s)?60:120)*(s.ending==='deliver'?1.55:1)){s.heat--;s.heatClock=0}
    if(s.heat>=2&&!s.drones.some(d=>d.id===25))s.drones.push(makeDrone(25,2,68,'Guard'))
    if(s.heat>=3&&!s.drones.some(d=>d.id===26))s.drones.push(makeDrone(26,-1,102,'Warden'))
  }
  if(s.high&&!s.deviceTimes[waterSwitch]&&s.z>49.2&&s.z<50.45&&s.x>2&&s.x<4.55&&g.air<.12&&g.immunity<=0&&s.jacket!==1){
    g.damage(null);g.immunity=1.5;g.note('Halo','Live water. Jump across or take the inside lane.',2)
  }
}
export function relativePitch(g:Game,d:Drone){
  const s=g.s
  return Math.atan2(floor(d.x,d.z)+d.height-floor(s.x,s.z)-g.eye,dist(s,d))-s.pitch
}
