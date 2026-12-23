import {angle,bearing,blocked,clamp,clearLine,coverHeight,deckReach,dist,floor,sites,path,nextTurn,lastZ} from './layout.ts'
import type {Point,SiteKey} from './layout.ts'
import {activate,aimSignal,devices,machines} from './devices.ts'
import {exchange,isContact} from './contacts.ts'
import {radio,echoReply} from './radio.ts'
import {gear,defaults,hackCost,resultLines,weapons} from './data.ts'
import type {Options,Scene,Sound,Weapon,Round,Hack} from './data.ts'
import {airborne,copy,fresh,makeDrone,maxCharges,mod,magSize,specialist,sync,tier} from './state.ts'
import type {Drone,State,Unit} from './state.ts'
import {active,decide,objective,proximity,reward,use} from './campaign.ts'
import {awake,hostiles,loud,relativePitch} from './encounters.ts'
import {WorldManager} from './world.ts'
import {migrateState} from './migrate.ts'
export {defaults,resultLines,weapons,gear}
export {echoNotes,ACTIONS} from './data.ts'
export {copy,fresh,makeDrone,sync,validState} from './state.ts'
export type {Drone,State,Scene,Sound,Options}
export type {Objective} from './campaign.ts'
export type Input={side:number;forward:number;shooting:boolean;run:boolean;quiet:boolean;aim?:boolean}
export const emptyInput=():Input=>({side:0,forward:0,shooting:false,run:false,quiet:false,aim:false})

export class Game{
  s:State
  opts:Options
  world=new WorldManager()
  scene:Scene|null=null
  feedback=''
  interviewing=false
  notice:{who:string;line:string;time:number}|null=null
  sound:(key:Sound,pan?:number)=>void=()=>{}
  persist:()=>void=()=>{}
  checkpoint:State
  dockSave:State|null=null
  scan=0;reload=0;gunWait=0;hit=0;hurt=0;damageAngle=0;recoil=0;upload=0
  channel=-1;cameraTime=0;fallTime=0;fallId=-1
  hacking:Drone|null=null
  hackType:Hack='overload'
  walk=0;stride=0;immunity=0;danger=0;quiet=0;noise=0;air=0;vertical=0;jumps=0;slide=0
  crouch=false;aiming=false;thermal=false;zoomed=false
  turnPoint:Point|null=null
  route:Point[]=[];routeDelay=0;murmur=0;travelTime=0;recents='';rewardTime=0
  private routeFrom:{x:number;z:number;gx:number;gz:number;gate:number;high:boolean}|null=null
  voices:Record<string,number>={}
  hold=0;lastHit=0;weaponSwap=0;lastBark=0;turning=false;reply=false;tutorial=0
  shotRay:Point&{y:number}|null=null
  // The latest gunfire, for residents. Never saved.
  bang:Point&{range:number;time:number}|null=null
  constructor(initial=fresh(),opts={...defaults}){
    this.s=copy(initial);this.checkpoint=copy(initial);this.opts=opts
    // The live state carries its world block from birth, so a restored run
    // and its next snapshot agree field for field. Movement does not read
    // it yet; snapshot() re-anchors position and clock each time.
    this.s.world=migrateState(this.s);this.checkpoint.world=migrateState(this.checkpoint)
    this.air=coverHeight(initial.x,initial.z)
    this.world.update(initial)
    this.world.promote(initial)
  }
  get uploading(){return this.channel>=0||!!this.hacking}
  signal(foe=this.aim(true)){
    const found=aimSignal(this,!foe)
    if(!foe||!found)return found
    // A foreground combatant occludes distant machinery in the same sight.
    const r=dist(this.s,foe)
    const offset=Math.hypot(angle(bearing(this.s,foe)-this.s.yaw),relativePitch(this,foe)*.66)
    if(r<dist(this.s,found.node)&&offset<Math.atan(.55/r)+.028)return null
    return found
  }
  get eye(){return this.air+(this.slide>0?.89:this.crouch?1.08:1.58)}
  get nearby(){return proximity(this.s)}
  get ready(){return this.s.weapon!=='arc_blade'}
  get awake(){return this.s.drones.filter(d=>awake(this.s,d))}
  get canLull(){return this.s.cargo&&!(this.s.complete&&this.s.ending!=='free')}
  get target(){
    return this.turnPoint??this.objective()
  }
  objective(){return objective(this.s)}
  active(k:SiteKey){return active(this.s,k)}
  note(who:string,line:string,seconds=4){this.notice={who,line,time:seconds}}
  say(scene:Scene){
    this.interviewing=false
    this.scene=scene;this.notice=null;this.feedback='';this.reply=false
    this.sound('open');this.hacking=null;this.channel=-1;this.scan=0;this.zoomed=this.thermal=false;this.turning=false
  }
  reset(to:State){
    const old=this.dockSave,fn=this.persist,sound=this.sound
    Object.assign(this,new Game(to,this.opts))
    this.persist=fn;this.sound=sound;this.dockSave=old;this.immunity=3
  }
  savePoint(){
    if(this.s.hp<=0)return
    this.checkpoint=copy(this.s);this.routeDelay=0;this.persist()
  }
  revive(){
    this.reset(this.checkpoint)
    this.s.hp=100;this.s.ammo=magSize(this.s)
    this.s.reserve=Math.max(24,this.s.reserve)
    this.note('Halo','Signal restored.',1.6)
  }
  rewind(){
    if(!this.dockSave)return
    this.reset(this.dockSave);this.savePoint();this.say('dock')
  }
  setLook(dx:number,dy:number){
    if(this.scene)return
    const mult=this.opts.sensitivity*(this.aiming||this.zoomed?.58:1)
    this.s.yaw=angle(this.s.yaw+dx*mult)
    this.s.pitch=clamp(this.s.pitch+dy*mult*(this.opts.invert?-1:1),-1.04,1.12)
    if(Math.abs(dx)+Math.abs(dy)>.0002)this.turning=false
  }
  face(){if(!this.scene){this.routeDelay=0;this.turning=true}}
  use(){
    if(this.scene)return
    const s=this.s,k=this.nearby,back=this.takedown()
    if(back){
      this.hitUnit(back,back.max+1)
      this.note('Rook','Quiet. Keep moving.',2);this.sound('blade');return
    }
    if(!k){this.face();this.note('Halo','Follow the amber signal. Use it when you are close.',2.5);return}
    if(k==='med'&&!this.ready)this.switchWeapon('sparrow')
    if(s.pin===k)s.pin=''
    use(this,k);this.routeDelay=0
  }
  takedown(){
    const s=this.s
    return s.drones.find(d=>!airborne(d)&&!d.ally&&awake(s,d)&&dist(s,d)<2.35&&
      Math.abs(angle(bearing(d,s)-d.yaw))>1.68&&this.visible(d)&&d.alert<1)
  }
  decide(answer:string){
    if(answer==='ask'&&isContact(this.scene)&&exchange(this.scene,this.s.path)){
      this.interviewing=true;this.sound('open')
      if(!this.s.heard.includes(this.scene)){
        this.s.heard.push(this.scene)
        reward(this,0,15)
        this.persist()
      }
      return
    }
    if(this.interviewing){
      if(answer==='return'||answer==='back')this.interviewing=false
      return
    }
    decide(this,answer);this.routeDelay=0
  }
  trace(){
    const s=this.s
    if(s.path===2&&s.xp>=250)return
    s.heat=Math.min(3,s.heat+1);s.heatClock=0
  }
  reinforce(){
    const s=this.s,n=s.wave,i=30+n*2
    const kind:Unit[]=s.ending==='destroy'?['Warden','Warden']:['Guard','Warden','Scrapper','Torchbearer','Suppressor','Warden','Guard','Suppressor']
    const front=n%3!==1
    for(const dir of [-1,1]){
      const d=makeDrone(i+(dir===1?1:0),dir*2.25,front?142+dir:126.7+dir,kind[(n*2+(dir===1?1:0))%kind.length])
      d.lastX=s.x;d.lastZ=s.z;d.search=20;d.yaw=front?Math.PI:0
      s.drones.push(d)
    }
    s.wave++;this.sound('warn')
    if(n)this.note('Pylon',front?'Two from the lift.':'Behind you, on the bridge.',2)
  }
  finish(){
    const s=this.s
    if(!s.ending||s.complete)return
    s.complete=true;s.hp=100;s.heat=0
    if(s.ending==='free'){s.charges=3;s.drones.push(makeDrone(28,.75,118,'Guard'))}
    if(s.ending==='deliver'){s.paid=4;s.drones.push(makeDrone(27,.5,23,'Warden'))}
    if(s.ending==='destroy')s.rep[1]=2
    reward(this,250,240);this.say('end');this.sound('end');this.savePoint()
  }
  visible(d:Drone){
    return awake(this.s,d)&&dist(this.s,d)<39&&clearLine(this.s,d,this.eye,d.height)
  }
  aim(forHack=false):Drone|null{
    const s=this.s,o=this.opts
    let best=Infinity,target:Drone|null=null,centered=false
    for(const d of s.drones){
      if(d.ally||!this.visible(d))continue
      const range=dist(s,d)
      if(range>(forHack?25+4*s.aug[0]:weapons[s.weapon].range+(mod(s,5)?6:0)))continue
      const yaw=angle(bearing(s,d)-s.yaw),pitch=relativePitch(this,d)
      const off=Math.hypot(yaw,pitch*(airborne(d)?.8:.55))
      const spread=Math.atan((airborne(d)?.54:.43)/Math.max(.18,range))
      const allowance=forHack?.62:!this.ready?.78:(o.assist?.255*o.assistStrength:.009)+(mod(s,3)?.04:0)+(s.weapon==='bellows'?.075:0)
      if(Math.abs(yaw)>1.25||off>spread+allowance)continue
      // A body under the sights takes precedence over every assisted
      // near miss. Within that group the closest body still blocks the shot.
      // Keep the existing wide acquisition cones for hacking and melee.
      const direct=!forHack&&this.ready&&off<=spread
      const priority=Math.max(0,off-spread)+range*.008
      if(direct&&!centered||direct===centered&&priority<best){
        target=d;best=priority;centered=direct
      }
    }
    return target
  }
  pulse(){
    if(this.scene)return
    if(this.scan>0){this.scan=0;this.zoomed=false;this.thermal=false;return}
    this.scan=10
    this.sound('pulse')
    const target=this.signal()
    this.note('Halo',target?target.node.hint+'. Tap Surge.':this.aim(true)?'Target acquired. Surge stuns. Blind breaks sight.':'Face a hostile or a square device. Tap a hack to upload.',2.7)
  }
  spend(n:number){
    if(this.opts.unlimited)return true
    if(this.s.bw<n){this.note('Halo','Bandwidth is recharging.',1.6);return false}
    this.s.bw-=n;return true
  }
  hack(kind:Hack='overload'){
    if(this.scene||this.uploading||this.scan<=0)return
    const s=this.s,d=this.aim(true),device=this.signal(d)
    const cost=Math.ceil(hackCost[kind]*(s.path===2?.8:1))
    if(!device&&!d&&kind!=='echo_ping'){this.note('Halo','No target in sight. Scan and face a hostile.',2);return}
    if(!this.spend(cost))return
    if(kind==='echo_ping'){
      for(const f of this.awake)if(dist(f,s)<(tier(s)>=3?37.5:25))f.tag=8
      this.murmur=8;this.scan=6;s.hacks++;this.sound('pulse')
      this.note('Halo','Patrols tagged. Follow the light trail.',2);return
    }
    this.channel=device?.id??-1
    this.hacking=device?null:d;this.upload=0;this.hackType=kind
    this.scan=Math.max(this.scan,1.2);this.sound('link')
  }
  optics(mode:'thermal'|'zoom'){
    if(tier(this.s)<(mode==='zoom'?1:2)){this.note('Halo','Lease locked. Visit the terminal near the bar.',2);return}
    if(mode==='zoom')this.zoomed=!this.zoomed
    else this.thermal=!this.thermal
    this.scan=30;this.sound('link')
  }
  ability(which:'murmur'|'lullaby'|'wake'){
    const s=this.s
    if(!this.canLull){this.note('Halo',s.cargo?'No carrier signal.':'The case is still sealed.',2);return}
    const need={murmur:0,lullaby:2,wake:3}[which]
    if(sync(s)<need&&!s.complete){this.note('Lull','I need '+need+' Sync. Listen to an Echo.',2.4);return}
    if(!s.charges){this.note('Lull','Give me a minute to find the note.',2);return}
    s.charges--;this.sound('echo')
    if(which==='murmur'){this.murmur=25;this.face();this.note('Lull','Follow these lights. I’ll lead you there.',3)}
    else{
      for(const d of this.awake)if(dist(s,d)<30&&(which==='lullaby'||airborne(d))){
        d.blind=which==='wake'?12:20;d.alert=0;d.tag=10;d.search=0
        if(which==='wake')d.shield=0
      }
      if(which==='wake')devices.forEach((node,i)=>{
        if(dist(s,node)<30&&s.deviceTimes[i]===0&&node.kind==='camera')s.deviceTimes[i]=25
      })
      this.note('Lull',which==='wake'?'All the machines are listening.':'Sleep, little harbor.',2.5)
    }
  }
  switchWeapon(w:Weapon){
    if(this.scene||this.s.weapon===w)return
    const s=this.s,i=gear.indexOf(s.weapon),j=gear.indexOf(w)
    s.magazines[i]=s.ammo;s.reserves[i]=s.reserve
    s.weapon=w;s.ammo=s.magazines[j];s.reserve=s.reserves[j]
    this.reload=0;this.weaponSwap=.27;this.gunWait=.15;this.sound('reload')
    if(this.opts.autoReload&&this.ready&&!s.ammo)this.load()
  }
  setAmmo(k:Round){
    this.s.round=k;this.sound('link')
    this.note(weapons[this.s.weapon].name,k==='shock'?'Shock rounds. Strong against machines and wet targets.':k==='piercing'?'AP rounds. Punch through heavy armor.':'Standard rounds.',2)
  }
  load(){
    const s=this.s
    if(this.scene||this.reload>0||s.ammo>=magSize(s)||!s.reserve)return
    this.reload=weapons[s.weapon].load;this.sound('reload')
  }
  hitUnit(d:Drone,n:number){
    if(!d.hp)return
    const s=this.s
    const absorb=Math.min(d.shield,n)
    d.shield-=absorb
    if(absorb&&d.shield<=0)this.note('Halo','Shield down. Prime is speeding up.',2)
    d.hp=Math.max(0,d.hp-Math.round(n-absorb));d.flash=.13;this.hit=.19
    d.alert=1;d.lastX=s.x;d.lastZ=s.z;d.search=20
    if(!d.hp){
      d.burst=.68;s.kills++;this.sound('fall')
      if(d.kind==='Prime'){s.prime='destroyed';s.round='piercing';this.note('Halo','Warden down. AP rounds loaded.',3)}
      if(d.kind==='Guard'||d.kind==='Suppressor')this.trace()
      reward(this,d.kind==='Prime'?100:28,(!s.alerted?50:30))
      if(this.ready&&s.reserve<240)s.reserve=Math.min(240,s.reserve+Math.max(4,Math.floor(magSize(s)/2)))
    }else this.sound('hit')
  }
  chain(d:Drone,power:number){
    for(const f of this.s.drones){
      if(f!==d&&awake(this.s,f)&&!f.ally&&dist(d,f)<4)this.hitUnit(f,power)
    }
  }
  fire(){
    const s=this.s,w=weapons[s.weapon]
    if(this.scene||this.gunWait>0||this.reload>0||this.uploading||this.travelTime>.2)return
    if(this.ready&&!s.ammo){if(this.opts.autoReload)this.load();else this.note(weapons[s.weapon].name,'Magazine empty. Tap the ammo counter to reload.',1.4);return}
    const d=this.aim()
    if(this.ready){s.ammo--;s.shots++}
    this.recoil=1;this.gunWait=w.delay
    this.sound(s.weapon==='bellows'?'shotgun':s.weapon==='rattle'?'burst':this.ready?'fire':'blade')
    this.shotRay={x:s.x+28*Math.sin(s.yaw),y:floor(s.x,s.z)+this.eye+Math.tan(s.pitch)*28,z:s.z+28*Math.cos(s.yaw)}
    loud(this,!this.ready?4:mod(s,0)?12:35)
    if(d){
      this.shotRay={x:d.x,z:d.z,y:floor(d.x,d.z)+d.height}
      const wet=s.high&&d.z>36&&d.z<62
      const electro=s.round==='shock'||mod(s,6)
      const hit=w.power*(this.ready?1:1+s.aug[2]*.35)*(s.path===1?1.15:1)*
        (s.weapon==='bellows'?clamp(8/dist(s,d),.44,1.42):1)*
        (d.kind==='Suppressor'?(s.round==='piercing'?1.45:.64):1)*
        (electro&&(airborne(d)||wet)?1.5:1)*(mod(s,7)&&d.tag>0?1.55:1)*
        (d.blind||d.stun?1.35:1)
      this.hitUnit(d,hit)
      if(electro&&(wet||mod(s,6))||!this.ready&&s.aug[2]===2&&this.lastHit>0)this.chain(d,hit*.62)
      this.lastHit=.95
    }
    if(this.opts.autoReload&&this.ready&&s.ammo===0&&s.reserve)this.load()
  }
  damage(d:Drone|null){
    if(this.immunity>0||this.s.hp<=0)return
    const s=this.s
    let amount=d?({Guard:12,Scrapper:12,Suppressor:16,Warden:11,Prime:18,Torchbearer:17})[d.kind]:8
    amount=Math.ceil(amount*(this.opts.story?.42:this.opts.hard?1.38:1)*(s.jacket===0?.7:s.jacket===1&&d?.kind==='Torchbearer'?.3:1))
    const protect=Math.min(amount,s.shield)
    s.shield-=protect;s.hp=Math.max(0,s.hp-amount+protect)
    this.hurt=.46;this.immunity=.42;this.damageAngle=d?angle(bearing(s,d)-s.yaw):0
    this.sound('hurt')
    if(this.uploading){this.hacking=null;this.channel=-1;loud(this,6);this.note('Halo','Upload interrupted.',1.8)}
    if(s.hp===0)this.say('down')
  }
  heal(){
    const s=this.s
    if(s.gels<=0||s.hp>=100)return
    s.gels--;s.hp=Math.min(100,s.hp+55);this.sound('loot');this.persist()
  }
  jump(){
    if(this.scene||this.jumps>=(this.s.aug[1]>0?2:1))return
    this.vertical=6.95;this.jumps++;this.slide=0;this.sound('jump')
  }
  arrive(x:number,z:number,yaw=0){
    const s=this.s
    s.x=x;s.z=z;s.yaw=yaw;s.pitch=0
    if(s.world){s.world.x=x;s.world.z=z;s.world.clock=s.time}
    this.air=coverHeight(x,z)
    this.vertical=this.jumps=this.slide=0
    this.routeDelay=0;this.turnPoint=null;this.routeFrom=null
    delete s.supportY
  }
  private move(dt:number,input:Input){
    const s=this.s
    if(input.run&&input.quiet&&!this.crouch&&this.air<.1)this.slide=s.aug[1]>=2?.75:.48
    this.crouch=input.quiet
    this.aiming=!!input.aim&&this.ready
    const speed=this.slide>0?7.2:input.quiet?2:this.aiming?2.4:input.run?6:3.5
    const n=Math.max(1,Math.hypot(input.side,input.forward)),c=Math.cos(s.yaw),sn=Math.sin(s.yaw)
    const forward=this.slide>0?1:input.forward
    const x=s.x+speed*dt*(forward*sn+input.side*c)/n,z=s.z+speed*dt*(forward*c-input.side*sn)/n
    const ox=s.x,oz=s.z
    this.vertical-=17.4*dt
    this.air=Math.max(0,this.air+this.vertical*dt)
    if(!blocked(x,s.z,s,.32,this.air))s.x=x
    if(!blocked(s.x,z,s,.32,this.air))s.z=z
    const ground=coverHeight(s.x,s.z)
    // Only a chained jump needs this extra v1 field. Never trust a height
    // from disk for placement. Restore derives the deck from the collision map.
    if(ground>deckReach(s.aug[1]>0))s.supportY=ground
    else if(s.supportY!==undefined)delete s.supportY
    if(this.air<=ground){
      if(this.vertical< -5)this.sound('step')
      this.air=ground;this.jumps=0;this.vertical=0
    }
    const moved=Math.hypot(s.x-ox,s.z-oz)
    const old=Math.floor(this.walk/1.69)
    this.walk+=moved
    this.stride+=(Math.min(1,moved/(dt*3+.000001))-this.stride)*Math.min(1,dt*12)
    if(Math.floor(this.walk/1.69)!==old&&this.air<.05)this.sound('step')
    this.noise=moved<.001?0:this.slide>0?12:this.crouch?3:input.run?16:8
  }
  private uploadHack(dt:number){
    const s=this.s,d=this.hacking
    if(this.channel>=0){
      const node=devices[this.channel]
      if(dist(node,s)>25+4*s.aug[0]||!clearLine(s,node,this.eye,node.height)){
        this.channel=-1;this.note('Halo','Signal lost.',1.6)
      }else if((this.upload+=dt*(specialist(s,2)?1.3:1))>=1){
        activate(this,this.channel,this.hackType)
        this.channel=-1;s.hacks++;this.sound('loot')
      }
      return
    }
    if(!d)return
    if(!this.visible(d)||dist(s,d)>25+s.aug[0]*4){
      this.hacking=null;this.note('Halo','Signal lost.',1.6)
    }else if((this.upload+=dt*(specialist(s,2)?1.3:1))>=1){
      if(this.hackType==='blind'){d.blind=airborne(d)?8:6;d.search=0}
      else{
        d.stun=airborne(d)?5:3;d.shield=0
        if(s.high&&d.z>36&&d.z<62)this.chain(d,60)
        this.hitUnit(d,airborne(d)?85:40)
      }
      if(!['Scrapper','Torchbearer'].includes(d.kind))this.trace()
      this.hacking=null;s.hacks++;this.sound('loot');reward(this,0,10)
      this.note('Halo',!d.hp?'Signal terminated.':d.blind?'Optics offline.':'Surge delivered. Target stunned.',2)
    }
  }
  tick(dt:number,input:Input){
    if(this.scene||dt<=0)return
    if(dt>1/30+.0000001){
      const count=Math.ceil(Math.min(.25,dt)*60)
      for(let i=0;i<count;i++)this.tick(Math.min(.25,dt)/count,input)
      return
    }
    const s=this.s
    s.time+=dt
    // Keep the save block anchored on the live position so snapshot and
    // restore round-trip the whole State exactly (see migrate.ts).
    if(s.world){s.world.x=s.x;s.world.z=s.z;s.world.clock=s.time}
    // Streaming: refresh chunk states for the new position, then fill any
    // free active slots from nearby queued chunks (bounded, see world.ts).
    this.world.update(s)
    this.world.promote(s)
    for(const k of ['immunity','hurt','hit','scan','gunWait','slide','lastHit','murmur','rewardTime','travelTime','weaponSwap'] as const)
      this[k]=Math.max(0,this[k]-dt)
    this.recoil=Math.max(0,this.recoil-dt*6)
    this.danger=Math.max(0,this.danger-dt*1.6)
    if(this.notice&&(this.notice.time-=dt)<=0){
      this.notice=null
      if(this.reply){
        this.reply=false
        this.note(this.canLull?'Lull':'Rook',echoReply(this),3.6)
      }
    }
    const oldZ=s.z
    this.move(dt,input)
    if((this.routeDelay-=dt)<=0){
      const goal=this.objective(),prev=this.routeFrom,gate=lastZ(s)
      // Keep the half-metre route while stationary, even during repeated
      // objective taps. A new target, moving enemy, gate or tide invalidates it.
      if(!prev||s.x!==prev.x||s.z!==prev.z||goal.x!==prev.gx||goal.z!==prev.gz||
         prev.high!==s.high||prev.gate!==gate){
        this.routeFrom={x:s.x,z:s.z,gx:goal.x,gz:goal.z,gate,high:s.high}
        this.route=path(s,goal,s)
        this.turnPoint=nextTurn(s,goal,this.route,s)
      }
      this.routeDelay=.46
    }
    if(this.turning){
      const turn=angle(bearing(s,this.target)-s.yaw)
      s.yaw=angle(s.yaw+clamp(turn,-dt*5,dt*5))
      s.pitch+=(-.035-s.pitch)*Math.min(1,dt*12)
      if(Math.abs(turn)<.025)this.turning=false
    }
    if(this.reload>0&&(this.reload=Math.max(0,this.reload-dt))===0){
      const count=Math.min(magSize(s)-s.ammo,s.reserve)
      s.ammo+=count;s.reserve-=count
      this.sound('link')
    }
    if(this.ready&&!s.reserve&&!s.ammo&&!this.reload){
      s.reserve=magSize(s);this.reload=s.complete&&s.ending==='free'?.45:3.3
    }
    this.uploadHack(dt)
    if(input.shooting)this.fire()
    machines(this,dt)
    if(!this.scene)hostiles(this,dt)
    if(this.scene)return
    s.bw=Math.min(100,s.bw+dt*(this.danger>.5?2:8)*(s.aug[0]===2?1.5:1))
    this.quiet=this.danger>.3?0:this.quiet+dt
    if(this.quiet>6&&s.hp<100)s.hp=Math.min(100,s.hp+dt*5)
    if(this.canLull&&s.charges<maxCharges(s)&&this.danger<.3&&(s.chargeTime+=dt)>=60){
      s.chargeTime=0;s.charges++
    }
    if(!this.scan){this.thermal=false;this.zoomed=false}
    s.tide+=dt;s.sluice=Math.max(0,s.sluice-dt)
    if(s.tide>=360&&!(s.x< -3.2&&s.x> -7&&s.z>36&&s.z<61)){
      s.tide=0;s.high=!s.high;this.routeDelay=0;this.sound('wash')
      this.note('Tidewatch',s.high?'High tide. Service walk submerged.':'Low tide. Service walk open.',3)
    }
    if(s.ending==='free'&&!s.complete){
      if(dist(s,sites.dock)<12)s.phase+=dt
      else if(!this.notice)this.note('Pylon','Stay within 12 m of the uplink.',2)
      if(s.phase>=s.wave*18&&s.wave<7){
        this.reinforce()
        s.hp=Math.min(100,s.hp+25)
        if(s.wave===4||s.wave===6)this.savePoint()
      }
      if(s.phase>=120)this.finish()
    }else if(s.ending==='destroy'&&!s.complete&&!s.drones.some(d=>d.id>=30&&d.hp>0))this.finish()
    if(!s.ending&&s.cargo&&oldZ<123&&s.z>=123&&!s.visitedDock){
      s.visitedDock=true;s.hp=100;this.savePoint();this.note('Varga','Walk to the radio, Rook. I can make that debt disappear.')
    }
    if(s.job&&!s.lifted&&s.z>15&&!this.tutorial){
      this.tutorial=1
      if(!this.notice)this.note('Halo','Job board on the left. The lift is straight ahead.',3.5)
    }
    if(s.lifted&&!s.intel&&s.z>31&&this.tutorial<2){
      this.tutorial=2
      this.note('Halo','Hack the blue terminal, talk to Brine on the right or steal a pass.',5)
    }
    if(s.lifted&&s.intel&&s.drones[0].hp>0&&s.intel!=='talk'&&s.z>38&&this.tutorial<3){
      this.tutorial=3
      this.note('Halo','Hold Fire and drag to track. Or tap Halo, then Blind.',3.4)
    }
    radio(this)
    if(s.cargo&&!s.contact&&oldZ<102&&s.z>=102&&!s.cleanLine){
      this.note('Lull','They’re listening. Evade the patrol, silence it or use the repeater in the rooftop garden.',5)
    }
    if(s.intel&&!s.cargo&&!s.visitedClinic&&Math.abs(s.x)<7&&s.z>=74&&oldZ<74){
      s.visitedClinic=true
      this.savePoint()
      this.note('Halo',s.power?'Prime offline. Teo’s at the case.':s.intel==='steal'?'Your pass works at the case. Crouch before you use it.':'Prime guards the case. Blind it, use the override on the left or slip past quietly.',4.8)
    }
  }
}
