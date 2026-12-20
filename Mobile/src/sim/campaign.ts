import {angle,bearing,caches,clamp,clearLine,dist,echoes,sites,siteKeys,district} from './layout.ts'
import type {Point,SiteKey} from './layout.ts'
import {eachGig,echoNotes,gigs,gear,mods,weapons,leaseNames} from './data.ts'
import type {Gig,Scene} from './data.ts'
import {cleared,finishedGig,makeDrone,sync,tier,maxCharges,magSize,specialist} from './state.ts'
import type {State} from './state.ts'
import type {Game} from './game.ts'

export type Objective=Point & {key:SiteKey;text:string;title:string;lift:number}
const intel:SiteKey[]=['tap','card','brine']
export const isGig=(k:string):k is Gig=>eachGig.includes(k as Gig)
export function active(s:State,k:SiteKey){
  if(s.ending&&!s.complete)return k==='exit'&&s.ending==='deliver'
  if(echoes.includes(k))return !s.echoes.includes(k)
  if(caches.includes(k))return !s.loot.includes(k)
  switch(k){
    case 'bar':return !s.job||s.complete
    case 'lift':case 'board':case 'lock':case 'lease':case 'rest':return s.job
    case 'tap':case 'brine':case 'card':return s.lifted&&!s.intel
    case 'pylon':return s.lifted
    case 'med':return s.lifted&&s.doc!=='kill'
    case 'warden':return !!s.intel&&!s.prime&&!s.power&&!s.cargo
    case 'archive':return s.job&&s.echoes.length>=5&&!finishedGig(s,'ward')
    case 'isolation':return !!s.intel&&!s.power&&!s.prime&&!s.cargo
    case 'antenna':return s.cargo&&!s.cleanLine&&!s.contact
    case 'case':return !!s.intel&&!s.cargo
    case 'call':return s.cargo&&!s.contact
    case 'dock':return !!s.contact&&!s.ending
    case 'exit':return s.complete
    default:return s.job&&eachGig.some(j=>gigs[j].steps[s.gigs[j]]===k)
  }
}
export function proximity(s:State):SiteKey|null{
  let score=Infinity,chosen:SiteKey|null=null
  for(const k of siteKeys){
    const target=sites[k]
    const r=dist(s,target)
    if(r>(['bar','case','dock','brine'].includes(k)?3.35:2.55)||!active(s,k))continue
    const rank=r+.64*Math.abs(angle(bearing(s,target)-s.yaw))
    if(rank>=score||!clearLine(s,target,1.78,1.9))continue
    score=rank; chosen=k
  }
  return chosen
}
export function objective(s:State):Objective{
  function at(k:SiteKey,title:string,text=sites[k].name){return {...sites[k],key:k,title,text}}
  if(!s.job)return at('bar','Meet Oyelaran')
  if(s.ending&&!s.complete){
    if(s.ending==='deliver')return at('exit','Escape the dock')
    if(s.ending==='free')return at('dock','Protect Pylon · '+Math.ceil(Math.max(0,120-s.phase))+'s','Uplink')
    const foes=s.drones.filter(d=>d.id>=30&&d.hp>0)
    if(foes.length)return {...at('dock','Hold the dock · '+foes.length+' left','Tidewatch'),x:foes[0].x,z:foes[0].z}
  }
  const mainIntel=()=>{
    const closest=intel.slice().sort((a,b)=>dist(s,sites[a])-dist(s,sites[b]))[0]
    return at(closest,'Get intel · talk, hack or steal')
  }
  // Preserve the player's pin across prerequisites. Never lead a courier to
  // a flooded walkway, a sealed ward, or the far side of a locked gate.
  function accessible(k:SiteKey,title:string):Objective{
    const low=k==='echo2'||k==='manifest'||k==='archive'
    if(!s.lifted&&(sites[k].z>28.7||low&&s.high))return at('lift','Ride the cargo lift')
    if(!s.intel&&sites[k].z>73.45)return mainIntel()
    if(!s.cargo&&sites[k].z>95.6)return at('case','Open the skybridge')
    if(!s.contact&&sites[k].z>126.6)return at('call','Cross Garden Span')
    if(low&&s.high)return at('lock','Wait for low tide')
    if(k.startsWith('choir')&&!s.high)return at('rest','Wait for high tide')
    return at(k,title)
  }
  if(s.pin){
    if(isGig(s.pin)){
      const gig=gigs[s.pin],k=gig.steps[s.gigs[s.pin]]
      if(k){
        if(s.pin==='ward'&&s.echoes.length<5){
          const near=echoes.filter(k=>active(s,k)).sort((a,b)=>dist(s,sites[a])-dist(s,sites[b]))[0]
          if(near)return accessible(near,'Find five Echoes · '+s.echoes.length+'/5')
        }
        return accessible(k,gig.name)
      }
    }else if(active(s,s.pin))return accessible(s.pin,s.pin==='antenna'?'Reroute the radio':s.pin==='isolation'?'Cut power to Prime':s.pin==='warden'?'Override Warden Prime':'Pinned location')
  }
  if(s.complete)return s.debriefed?at('exit','Explore or return by lift'):at('bar','Return to Oyelaran')
  if(!s.lifted)return at('lift','Reach the cargo lift')
  if(!s.intel)return mainIntel()
  if(!s.cargo){
    if(!s.prime&&!s.power&&!s.doc){
      if(s.intel==='talk')return at('isolation','Cut power to Prime')
      if(s.intel==='hack')return at('warden','Override Warden Prime')
      return at('case','Crouch with the stolen pass')
    }
    return at('case','Recover the case')
  }
  if(!s.contact)return at('call','Cross Garden Span')
  return at('dock','Choose Lull’s fate')
}
export function choices(s:State){
  return {free:s.trust&&sync(s)>=3,destroy:s.rep[1]>0,deliver:true}
}
export function price(s:State,n:number){
  const discount=(s.truth?.1:0)+(s.doc==='hire'?.15:0)+(s.complete?(s.ending==='deliver'?.15:s.ending==='destroy'?.35:0):0)
  return Math.round(n*(1-discount))
}
export function reward(g:Game,money:number,xp:number){
  g.s.xp+=xp;g.s.money+=money
  if(money>0)g.recents='+'+money+' scrip'
  else if(xp>0)g.recents='+'+xp+' XP'
  g.rewardTime=2.3
}
function install(g:Game,what:string){
  const s=g.s
  const [type,number]=what.split('-'),i=Number(number)
  const buy=(n:number)=>{const cost=price(s,n);if(s.money<cost){g.feedback='Need '+(cost-s.money)+' more scrip.';return false}
    s.money-=cost;g.feedback='Installed · '+cost+' scrip';g.sound('link');return true}
  if(type==='aug'&&i>=0&&i<3&&s.aug[i]<2&&buy(s.aug[i]?800:350))s.aug[i]++
  if(type==='coat'&&i>=0&&i<3&&s.jacket!==i&&buy([250,200,300][i]))s.jacket=i
  if(type==='gel'&&s.gels>=9)g.feedback='Gel pouch full.'
  if(type==='gel'&&s.gels<9&&buy(35)){s.gels++;g.feedback='Gel restores 55 HP. Use from the pause menu.'}
  if(type==='ammo'&&s.weapon!=='arc_blade'&&buy(20)){s.reserve=Math.min(999,s.reserve+magSize(s)*2);g.feedback='Two spare magazines added.'}
  if(type==='mod'&&mods[i]&&s.weapon!=='arc_blade'){
    if(i===0&&s.weapon==='sparrow'&&finishedGig(s,'ward'))return
    const m=s.weaponMods[gear.indexOf(s.weapon)]
    if(m.includes(i)){
      m.splice(m.indexOf(i),1)
      const extra=Math.max(s.ammo-magSize(s),0);s.ammo-=extra;s.reserve=Math.min(999,s.reserve+extra)
      s.money+=Math.floor(price(s,mods[i][1])*.5)
      g.feedback='Part sold for half price.'
    }else if(m.length===2)g.feedback='Both slots full. Sell one part first.'
    else if(buy(mods[i][1]))m.push(i)
  }
  s.magazines[gear.indexOf(s.weapon)]=s.ammo
  s.reserves[gear.indexOf(s.weapon)]=s.reserve
  g.persist()
}
function gigStep(g:Game,k:Gig){
  const s=g.s
  if(finishedGig(s,k))return
  s.gigs[k]++
  if(finishedGig(s,k)){
    if(s.pin===k)s.pin=''
    if(k==='choir'){s.rep[2]=Math.min(2,s.rep[2]+1);s.trust=true;s.sideSync++}
    if(k==='ward'){
      s.sideSync++
      // Hush's integral suppressor does not consume either purchased slot.
      const old=s.weaponMods[0]
      if(old.includes(0)){
        old.splice(old.indexOf(0),1)
        s.money+=price(s,mods[0][1])
      }
    }
    reward(g,k==='dry'?200:k==='choir'?150:0,160)
    g.note(gigs[k].name,'Job complete. '+gigs[k].reward,4)
  }else{
    s.pin=k
    g.note(gigs[k].name,'Signal linked. Next stop, '+sites[gigs[k].steps[s.gigs[k]]].name+'.')
  }
  g.sound('loot');g.savePoint()
}
// An active patrol guards the case and the dock frequency. The same
// conditions drive the interaction and the in-world prompt.
export function caseReady(g:Game){
  const s=g.s,p=s.drones.find(d=>d.id===3)
  if(s.doc||s.prime||s.power||!p||!p.hp||p.blind>0||p.stun>0)return true
  return g.crouch&&(s.intel==='steal'||p.alert<.8)
}
export function signalClear(g:Game){
  if(g.s.cleanLine||finishedGig(g.s,'choir'))return true
  return !g.s.drones.some(d=>(d.id===4||d.id===5)&&d.hp>0&&d.blind<=0&&d.stun<=0&&
    (!g.crouch||d.alert>=.8))
}
export function use(g:Game,k:SiteKey){
  const s=g.s
  if(!active(s,k))return
  if(echoes.includes(k)){
    s.echoes.push(k);reward(g,0,40);g.sound('echo')
    g.note(sites[k].name,echoNotes[echoes.indexOf(k)],6);g.reply=s.echoes.length===1||g.canLull
    if(s.pin===k)s.pin=''
    g.savePoint();return
  }
  if(caches.includes(k)){
    s.loot.push(k);reward(g,50,10);s.gels=Math.min(9,s.gels+1);g.sound('loot')
    s.shield=Math.min(100,s.shield+20)
    g.note('Salvage','50 scrip, one gel and 20 armor recovered.',2.8)
    if(s.pin===k)s.pin=''
    g.savePoint();return
  }
  switch(k){
    case 'exit':if(s.complete)g.say('travel');else g.finish();return
    case 'lift':g.say(s.lifted?'travel':'lift');return
    case 'bar':g.say(s.complete?'aftermath':s.path===-1?'path':'bar');return
    case 'dock':g.dockSave=JSON.parse(JSON.stringify(s));g.savePoint();g.say('dock');return
    case 'case':g.say(s.doc?'lull':caseReady(g)?'case':'guarded');return
    case 'call':g.say(signalClear(g)?'call':'intercept');return
    case 'breaker':gigStep(g,'dry');return
    case 'manifest':
      if(s.high){g.note('Union','The ledger is underwater. Wait at the sluice for low tide.');return}
      gigStep(g,'dry');return
    case 'choir1':case 'choir2':case 'choir3':
      if(!s.high){g.note('Pylon','The signal needs high tide. Wait at the safehouse.');return}
      gigStep(g,'choir');return
    case 'archive':
      if(s.high||s.echoes.length<5){g.note('Ward Nine','Locked. Bring five Echoes at low tide.');return}
      g.say('archive');return
    case 'pylon':g.say(s.trust?'travel':'pylon');return
    default:g.say(k as Scene)
  }
}
function changeTide(g:Game,fast:boolean){
  const s=g.s
  if(s.x< -3.2&&s.x> -7&&s.z>36&&s.z<61){g.feedback='Leave the trench before flooding it.';return false}
  if(fast&&(!finishedGig(s,'dry')||s.sluice>0))return false
  s.high=!s.high;s.tide=0;s.sluice=fast?120:0;g.sound('wash')
  if(!fast){s.hp=100;s.bw=100;s.charges=maxCharges(s);s.heat=0}
  g.note('Tidewatch',s.high?'High tide. The market service walk is submerged.':'Low tide. Follow the blue lights down the service walk.')
  return true
}
export function decide(g:Game,answer:string){
  const s=g.s,scene=g.scene
  if(!scene)return
  g.feedback=''
  if(answer==='back'){g.scene=null;return}
  switch(scene){
    case 'path':
      if(!['runner','union','cadet'].includes(answer))return
      s.path=['runner','union','cadet'].indexOf(answer)
      if(s.path===1)s.shield=15
      g.say('bar');return
    case 'bar':
      s.job=true;s.truth=answer==='truth';reward(g,100,60)
      if(!s.truth)s.shield+=35
      g.note('Oyelaran',s.truth?'A hundred up front. I’ll get you a discount. The cargo lift is under the clock.':'You’ll want this jacket. Take the cargo lift under the clock.',5.4)
      break
    case 'aftermath':
      if(!s.complete||!s.ending||answer!=='stay'&&answer!=='depart')return
      if(answer==='stay'){
        s.hp=100;s.bw=100;s.charges=maxCharges(s)
        g.note('Oyelaran',s.truth?'Keep the bowl, Rook. You paid me back years ago.':'You still owe me the truth, Rook. But the noodles are free.',5)
      }else g.note('Rook','The tide was turning. There was still work on the board.',4)
      s.debriefed=true;break
    case 'lift':
      s.lifted=true;g.sound('wash')
      s.x=1.05;s.z=30.45;s.yaw=.05;s.pitch=0;g.travelTime=1.15
      g.note('Varga','Your lease is overdue, Rook. Bring the case to Meridian Dock and we’ll settle it.',5.6)
      break
    case 'brine':case 'card':case 'tap':
      if(s.intel)return
      if(scene==='tap'&&s.bw<20&&!g.opts.unlimited){g.feedback='Need 20 Bandwidth. Disconnect and recharge.';return}
      s.intel=scene==='brine'?'talk':scene==='tap'?'hack':'steal'
      if(scene==='brine') {
        s.rep[1]++;s.sideSync+=s.path===1?1:0
        g.note('Brine','I’ll call off my crew. Cut the breaker in Ward Nine or slip past the clinic drone.',5)
      }else if(scene==='tap'){
        g.spend(20);s.trust=true;s.hacks++;g.trace()
        g.note('Pylon','I’ve copied you a pass. Find the override left of the ward. You can turn the drone.',5)
      }else{
        s.rep[1]--;s.shield=Math.min(100,s.shield+30)
        g.note('Halo','Staff pass copied. Crouch at the case so Prime reads the badge before scanning your eye.')
      }
      reward(g,100,110)
      break
    case 'pylon':
      if(answer!=='trust')return
      s.trust=true;s.rep[2]++;s.bw=100
      g.note('Pylon','Three Sync will get her out. Listen to the violet recordings. They matter to her.',5)
      reward(g,0,60);break
    case 'guarded':case 'intercept':{
      if(scene==='guarded'&&(answer==='isolation'||answer==='warden')||scene==='intercept'&&answer==='antenna'){
        s.pin=answer as SiteKey
      }else if(answer==='fight')s.pin=scene==='guarded'?'case':'call'
      else return
      g.scene=null;g.immunity=1.6;g.routeDelay=0;g.murmur=10
      if(answer==='fight')g.note('Halo',scene==='guarded'?'Blind or stun Prime, then open the case.':'Lose the patrol and crouch or knock out both pursuers.',3.2)
      else{g.face();g.note('Halo','Follow the lights. Use the terminal to bypass the lock.',3.2)}
      return
    }
    case 'isolation':{
      if(answer!=='cut'||s.power||s.prime||s.cargo)return
      s.power=true
      const drone=s.drones.find(d=>d.id===3)
      if(drone){drone.alert=0;drone.blind=18}
      g.note('Teo','The sleeping ward’s still lit. You found the right cable. Come to the case.',4)
      s.pin='';g.murmur=14
      reward(g,60,90);break
    }
    case 'antenna':{
      if(answer!=='relay'||s.cleanLine||s.contact)return
      s.cleanLine=true;s.hacks++;s.heat=Math.max(0,s.heat-1)
      // The weather burst also blinds the receivers on the two pursuers.
      for(const d of s.drones)if(d.id===4||d.id===5){
        d.alert=0;d.search=0;d.blind=20
      }
      g.note('Lull','The garden is singing louder than the patrol. The dock radio’s safe.',4)
      s.pin='';g.murmur=14
      reward(g,40,75);break
    }
    case 'warden':{
      if(answer!=='turn')return
      const drone=s.drones.find(d=>d.id===3&&d.hp)
      if(!drone)return
      const cost=s.intel==='hack'||specialist(s,2)?15:35
      if(!g.spend(cost)){g.feedback='Bandwidth depleted. Disconnect and recharge.';return}
      drone.ally=true;drone.alert=0;s.prime='turned';s.hacks++
      g.note('Halo','Warden linked. It will cover your crossing on Garden Span.')
      reward(g,60,90)
      break
    }
    case 'case':{
      if(!['spare','hire','kill'].includes(answer))return
      if(answer==='hire'&&s.money<100)return
      s.doc=answer as State['doc']
      s.saints=answer!=='kill';s.rep[1]=clamp(s.rep[1]+(s.saints?1:-1),-2,2)
      if(answer==='hire'){s.money-=100;s.sideSync++;s.gels=Math.min(9,s.gels+2)}
      if(!s.saints){s.sideSync--;s.shield=Math.min(100,s.shield+35);g.trace()}
      g.say('lull');return
    }
    case 'lull':
      s.cargo=true;s.received=true;s.hp=100;s.bw=100;s.charges=maxCharges(s)
      if(!s.prime){s.prime='avoided';s.heat=Math.max(0,s.heat-1)}
      s.ammo=magSize(s);s.reserve=Math.max(s.reserve,weapons[s.weapon].clip*3);g.reload=0;g.immunity=4
      for(const d of s.drones)if(d.id===3||d.id===19)d.blind=18
      reward(g,250,180)
      g.note('Lull','I can see the bridge. Follow my voice. Tap Lull, then Route if you lose me.',5)
      break
    case 'call':
      if(!['oyelaran','varga','pylon','solo'].includes(answer))return
      s.contact=answer as State['contact']
      if(answer==='pylon'&&s.trust){s.sideSync++;s.bw=100}
      if(answer==='varga'){s.rep[0]++;s.shield=Math.min(100,s.shield+25)}
      if(answer==='oyelaran'){if(s.truth)s.shield=Math.min(100,s.shield+50);else g.trace()}
      s.pin=''
      g.note('Halo','The uplink is ahead. You can replay the handoff after the ending.')
      break
    case 'dock':{
      if(answer!=='deliver'&&answer!=='free'&&answer!=='destroy'||!choices(s)[answer])return
      s.ending=answer;s.phase=0;s.wave=0;s.hp=100;s.bw=100;s.charges=maxCharges(s);s.pin=''
      s.ammo=magSize(s);s.reserve=Math.max(s.reserve,weapons[s.weapon].clip*4)
      g.reload=0;g.immunity=3
      for(const d of s.drones)if(d.z>95&&Math.abs(d.x)<10)d.hp=0
      if(answer==='deliver'){
        s.drones.push(makeDrone(30,1.62,146,'Guard'),makeDrone(31,-3.6,150,'Warden'))
        g.note('Varga','I signed the waiver. The patrol missed the memo. Take the lift, Rook.')
      }else{
        g.reinforce()
        g.note(answer==='free'?'Pylon':'Brine',answer==='free'?'Two minutes. Stay within twelve meters of the uplink. We’re sending her out.':'Tidewatch wants the case back. Hold them off while I burn the last copy.')
      }
      break
    }
    case 'lease':
      if(answer==='pay'){
        if(s.money<300||cleared(s))return
        s.paid++;s.money-=300
        g.note('Meridian',cleared(s)?'Lease cleared. Your signal now fades twice as fast.':leaseNames[tier(s)-1]+' online. '+(1200-300*s.paid)+' scrip outstanding.')
      }else if(answer==='bypass'&&s.cargo&&s.bypasses<2&&tier(s)<3){
        s.bypasses++;g.trace();g.note('Lull','A lock for a memory. I wish you’d told me it would hurt.')
      }else return
      break
    case 'med':install(g,answer);return
    case 'board':
      if(isGig(answer)){s.pin=answer;g.note('Journal',gigs[answer].brief,6)}else s.pin=''
      break
    case 'notice':
      if(answer==='pay'){if(s.money<70)return;s.money-=70;s.rep[1]=Math.min(2,s.rep[1]+1);s.sideSync++}
      else if(answer==='forge'){s.hacks++;s.money+=100;g.trace()}
      else if(answer==='fight'){if(s.drones.some(d=>(d.id===10||d.id===11)&&d.hp))return;s.money+=100;s.rep[1]=Math.min(2,s.rep[1]+1)}
      else return
      gigStep(g,'lost');break
    case 'archive':gigStep(g,'ward');break
    case 'rest':case 'lock':
      if(answer==='travel'){g.say('travel');return}
      if(answer==='rest'){s.hp=100;s.bw=100;s.shield=Math.min(100,s.shield+25);s.heat=0;s.charges=maxCharges(s);g.note('Rook','Five minutes with the rain. That’ll do.')}
      else if(!changeTide(g,answer==='force'))return
      break
    case 'travel':{
      const stops={row:[1.25,10],market:[-1,65],garden:[.1,113],dock:[0,131.5]}
      if(!(answer in stops)||(['garden','dock'].includes(answer)&&!s.cargo)||answer==='dock'&&!s.contact)return
      ;[s.x,s.z]=stops[answer as keyof typeof stops];s.yaw=0;s.pitch=0;g.travelTime=.92;g.immunity=4
      g.note('Freight line',district(s.z),2)
      break
    }
    default:return
  }
  for(let i=0;i<s.rep.length;i++)s.rep[i]=clamp(s.rep[i],-2,2)
  if(s.pin&&!isGig(s.pin)&&!active(s,s.pin))s.pin=''
  g.scene=null;g.scan=0;g.sound('link');g.savePoint()
}
