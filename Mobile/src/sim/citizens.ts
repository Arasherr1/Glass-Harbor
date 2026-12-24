// Citizens of Glass Harbor: locally simulated, autonomous agents. Nothing here
// touches the saved State, so every existing save keeps loading unchanged. The
// population is rebuilt from a fixed seed and the saved clock (s.time), and the
// live run then reacts to what the player and the district do.
//
// One game day is compressed into DAY seconds of play. Citizens score their
// options (utility AI) from needs, emotions, personality, the hour, money,
// memories and the people around them, then walk the district with the same
// collision and path planner the courier uses.
import {angle,bearing,blocked,clearLine,dist,path} from './layout.ts'
import type {Barrier,Point} from './layout.ts'
import type {State} from './state.ts'
export type Bang=Point&{range:number;time:number}
import {awake} from './awake.ts'

export const DAY=480
export const SEED=913
const STEP=1/30, DECIDE=.5
export const activities=['sleep','rest','eat','work','shop','socialize','seek','wander','errand','flee','watch'] as const
export type Activity=typeof activities[number]
export type PlaceKind='home'|'work'|'food'|'shop'|'social'|'board'
export type Place=Point & {id:number;kind:PlaceKind;name:string;low?:Point}
export type MemoryKind='gunfire'|'harm'|'clash'|'threat'|'kindness'|'tide'|'chat'|'bought'|'hired'
export type Memory={kind:MemoryKind;at:number;who:number;x:number;z:number;strength:number}
export type Traits={sociable:number;diligent:number;brave:number;thrifty:number;appetite:number;energy:number;temper:number}
export type Needs={hunger:number;fatigue:number;social:number;happiness:number;stress:number;fear:number}
export type CognitionFocus=Exclude<Activity,'flee'>
export type CitizenCognition={focus:CognitionFocus;bias:number;confidence:number;emotion:string;reflection:string;expiresAt:number}
export type Citizen=Point & {
  id:number;name:string;traits:Traits;needs:Needs;money:number;earned:number;spent:number;
  cognition?:CitizenCognition|null;
  job:number;home:number;shift:'day'|'night'|'market';activity:Activity;goal:Activity;place:number;
  doing:boolean;timer:number;route:Point[];next:number;dest:Point;yaw:number;speed:number;walk:number;
  partner:number;talk:number;decideAt:number;memory:Memory[];bonds:Map<number,number>;friends:number[];
  trust:number;wary:number;alarm:{x:number;z:number}|null;paid:boolean;stuck:number;replans:number;lastX:number;lastZ:number;
  wage:number;phase:number;scale:number;vendor:boolean;cower:number;afraidUntil:number;fleeFor:number;hires:number;buys:number;meals:number
}
export type CityEvent={kind:MemoryKind|'shot'|'help';x:number;z:number;at:number;radius:number;sequence?:number;participants?:number[]}

// Math.hypot is slow for two arguments; distances here are small and well scaled.
const len=(x:number,y:number)=>Math.sqrt(x*x+y*y)
const clamp=(v:number,a=0,b=1)=>Math.min(b,Math.max(a,v))
export type RandomStream=(()=>number)&{state:number}
export function random(seed:number):RandomStream{
  let next:RandomStream
  next=(()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;next.state=seed;return seed/4294967296}) as RandomStream
  next.state=seed>>>0
  return next
}
// Everything is reachable in the finished district; story gates only hide people.
const open:Barrier={job:true,cargo:true,ending:'deliver',high:true}

export const names=['Mara','Ivo','Sena','Tobin','Rhee','Anouk','Pell','Juno','Casimir','Odalys',
  'Bram','Tamsin','Kofi','Lior','Vesna','Hollis','Nerys','Idris','Petra','Soren',
  'Asha','Quill','Mireille','Dov','Esme','Rafe','Linnea','Oren','Zuri','Callum',
  'Ines','Tam','Rosalind','Emeka','Saoirse','Wren','Basil','Nadia','Corin','Yara']

// Homes, workplaces, eateries, shops and meeting places. Market stall fronts
// (ids 15-20 of the old crowd) keep their tide shifts through "low".
const placeList:[PlaceKind,string,number,number,number?,number?][]=[
  ['home','Row bunks',-5.6,2],['home','Kettle lodging',5.4,4],['home','Row stair',-5.4,24.6],
  ['home','Lift house',4.6,24],['home','Dock rooms',-5.4,138.75],['home','Dock rooms east',5.2,145.25],
  ['home','Yard cabin',-36,11.25],['home','Yard cabin north',-33,32.5],['home','Ward cot',-36,54],
  ['home','Ward cot west',-24,84],['home','Garden shed',15,120],['home','Garden lodge',33,124],
  ['home','Clinic bunk',-5.4,90],['home','Span room',5.2,92],
  ['work','Kettle & Static bar',3.6,8.2],['work','Row stall',-3.15,13.8],['work','Job board desk',-3.4,17.6],
  ['work','Cargo lift',2.4,25.4],['work','Market stall A',3.9,40],['work','Market stall B',3.9,46.5],
  ['work','Market stall C',3.9,53],['work','Market stall D',3.9,59.5],['work','Relay desk',-3.2,65.5],
  ['work','Chem clinic',4.2,71.1],['work','Clinic bay',-3.6,73.7],['work','Case counter',2.4,85.6],
  ['work','Dry dock winch',-20.3,12.4],['work','Dry dock ledger',-34,28.7],['work','Yard stacks',-15.4,22.5],
  ['work','Ward Nine breaker',-24.8,77.6],['work','Ward stacks',-18,57],['work','Garden beds',20,112],
  ['work','Garden repeater',27,102.8],['work','Dock radio',-2.8,122.4],['work','Uplink deck',2.6,136.8],
  ['work','Exit lift',0,136.5],
  ['food','Kettle counter',3.6,12.4],['food','Noodle stall',-3.1,11.4],['food','Market kitchen',3.9,43.4],
  ['food','Market kitchen north',3.9,56.4],['food','Clinic canteen',-3.6,70],['food','Garden tea',17,116],
  ['shop','Row goods',-3.25,16.2],['shop','Market goods',3.9,49.6],['shop','Yard chandler',-25.4,28],
  ['shop','Ward dispensary',3.2,67.3],['shop','Dock chandler',5.4,130],
  ['social','Kettle tables',1.2,7.2],['social','Row square',0,20],['social','Market square',-1,62.5],
  ['social','Clinic steps',0,78],['social','Yard corner',-30,20],['social','Ward yard',-27,60],
  ['social','Garden lawn',24,118],['social','Dock plaza',0,140],
  ['board','Quay job board',-4.3,18.8]
]
export const places:Place[]=placeList.map(([kind,name,x,z],id)=>({id,kind,name,x,z}))
// The four market stalls move to the upper walk at low tide, as the vendors did before.
for(const p of places)if(p.kind==='work'&&p.z>=40&&p.z<=59.5&&p.x>3)p.low={x:p.x,z:p.z+17}
export const spot=(p:Place,high:boolean):Point=>!high&&p.low?p.low:p
const of=(kind:PlaceKind)=>places.filter(p=>p.kind===kind)

export const hourOf=(time:number)=>((time/DAY)*24+7)%24
const night=(hour:number)=>hour>=22.5||hour<6

function traits(rng:()=>number):Traits{
  return {sociable:rng(),diligent:.25+rng()*.75,brave:rng(),thrifty:rng(),appetite:.3+rng()*.7,
    energy:.3+rng()*.7,temper:rng()}
}

export class City{
  citizens:Citizen[]=[]
  time=0
  events:CityEvent[]=[]
  eventSequence=0
  ledger={wages:0,sales:0,hires:0,meals:0,purchases:0,chats:0,friendships:0,flees:0}
  high=true
  shots=0;kills=0;hp=100
  private bangAt=-1
  private run:State|null=null
  private clock=0
  private pendingTime=0
  private paths=0
  private pending:CityEvent[]=[]
  private wasHigh=true
  constructor(seed=SEED){this.seed=seed;this.reset()}
  seed:number

  /** Durable clock/counter cursor. Individual agents persist in separate rows. */
  runtimeState(){
    return {
      seed:this.seed,time:this.time,high:this.high,shots:this.shots,kills:this.kills,hp:this.hp,eventSequence:this.eventSequence,
      ledger:{...this.ledger},rngState:this.rng.state
    }
  }

  /** Reattach restored agents to the district's server-owned world context. */
  resume(s:State,meta?:ReturnType<City['runtimeState']>){
    if(meta){
      this.seed=meta.seed
      this.time=meta.time
      this.high=this.wasHigh=meta.high
      this.shots=meta.shots;this.kills=meta.kills;this.hp=meta.hp
      this.eventSequence=Number.isSafeInteger(meta.eventSequence)?meta.eventSequence:0
      this.ledger={...meta.ledger}
      this.rng=random(meta.rngState)
      this.eventSequence=Number.isSafeInteger(meta.eventSequence)?meta.eventSequence:0
    }
    this.pending.length=0
    this.events.length=0
    this.pendingTime=0
    this.clock=s.time
    this.run=s
  }

  reset(){
    const rng=random(this.seed)
    const homes=of('home'),works=of('work')
    this.citizens=names.map((name,id)=>{
      const u=rng(),t=traits(rng)
      // Four citizens start without work and look for it at the job board.
      const job=id%10===7?-1:works[(id*7)%works.length].id
      // People live near their work, so a commute does not cross the whole district.
      const anchor=job>=0?places[job]:homes[id%homes.length]
      const home=homes.slice().sort((a,b)=>dist(a,anchor)-dist(b,anchor)||a.id-b.id)[Math.floor(rng()*2)]
      const shift:'day'|'night'|'market'=job>=0&&places[job].low?'market':id%6===5?'night':'day'
      const start=job>=0&&shift!=='night'?spot(places[job],true):home
      const c:Citizen={id,name,traits:t,needs:{hunger:.2+rng()*.3,fatigue:.1+rng()*.25,social:rng()*.4,
        happiness:.45+rng()*.3,stress:rng()*.2,fear:0},
        money:14+Math.floor(rng()*30),earned:0,spent:0,job,home:home.id,shift,
        activity:'rest',goal:'rest',place:-1,doing:false,timer:0,route:[],next:0,dest:{x:start.x,z:start.z},
        yaw:rng()*Math.PI*2,speed:0,walk:0,partner:-1,talk:0,decideAt:(id%8)*DECIDE/8,
        memory:[],bonds:new Map(),friends:[],trust:0,wary:0,alarm:null,cognition:null,paid:false,stuck:0,replans:0,lastX:start.x,lastZ:start.z,
        wage:5+Math.floor(rng()*4),cower:0,afraidUntil:0,fleeFor:0,phase:id*2.4,scale:.88+u*.15,vendor:shift==='market',hires:0,buys:0,meals:0,
        x:start.x+(rng()-.5)*.6,z:start.z+(rng()-.5)*.6}
      if(blocked(c.x,c.z,open,.2)){c.x=start.x;c.z=start.z}
      return c
    })
    // Spread workers so no workplace holds a crowd at the start.
    const taken=new Map<number,number>()
    for(const c of this.citizens){
      if(c.job<0)continue
      let tries=0
      while((taken.get(c.job)??0)>=2&&tries++<works.length)c.job=works[(works.findIndex(w=>w.id===c.job)+1)%works.length].id
      taken.set(c.job,(taken.get(c.job)??0)+1)
      if(places[c.job].low)c.shift='market'
      const start=c.shift!=='night'?spot(places[c.job],true):places[c.home]
      c.x=start.x;c.z=start.z
      // Colleagues sharing a workplace start a step apart.
      search:for(const k of [.7,.5])for(let turn=0;turn<8;turn++){
        const a=c.id*2.39996+turn*Math.PI/4
        const q={x:start.x+Math.cos(a)*k,z:start.z+Math.sin(a)*k}
        if(!blocked(q.x,q.z,open,.22)&&!this.citizens.some(o=>o!==c&&len(o.x-q.x,o.z-q.z)<.6)){c.x=q.x;c.z=q.z;break search}
      }
      c.dest={x:c.x,z:c.z}
    }
    this.rng=random(this.seed*7+1)
    this.time=0;this.clock=0;this.pendingTime=0;this.events.length=0;this.pending.length=0
    this.ledger={wages:0,sales:0,hires:0,meals:0,purchases:0,chats:0,friendships:0,flees:0}
    this.high=this.wasHigh=true;this.shots=0;this.kills=0;this.hp=100;this.eventSequence=0;this.run=null
  }

  /** Rebuild the population as it would be after "time" seconds of quiet play. */
  warm(time:number,s?:State){
    const eventSequence=this.eventSequence
    this.reset()
    // Rebuilding the deterministic population must not reuse durable event IDs.
    this.eventSequence=eventSequence
    const until=Math.max(0,Math.min(time,DAY*3))
    const quiet=s?{...s,shots:this.shots,kills:this.kills}:undefined
    while(this.time<until-1e-9)this.step(Math.min(.25,until-this.time),quiet,true)
    if(s){this.shots=s.shots;this.kills=s.kills;this.hp=s.hp;this.high=this.wasHigh=s.high}
    this.run=s??null
  }

  /** Advance with the live game. Detects a new run, a reload or a clock reset. */
  follow(s:State,still:boolean,bang?:Bang|null){
    const t=still?0:s.time
    if(this.run!==s||t<this.clock-1e-6||still&&this.clock!==0){
      this.warm(t,s)
      this.clock=t
      this.bangAt=bang?.time??-1
      return
    }
    const dt=t-this.clock
    this.clock=t
    if(still||dt<=0)return
    this.observe(s,bang)
    // Fixed simulation steps, independent of frame rate. Long gaps (a
    // suspended tab) are caught up by at most 20 s of simulated time.
    this.pendingTime+=Math.min(dt,20)
    while(this.pendingTime>=STEP-1e-9){this.step(STEP,s,false);this.pendingTime-=STEP}
  }

  /** Turn changes in the saved counters into world events citizens can perceive. */
  observe(s:State,bang?:Bang|null){
    // Loud noises (PR #10): player gunfire and enemy shots raise a bang on the Game.
    // It is not saved, so it is only read live. Blades and sparking hacks stay quiet.
    if(bang!==undefined){
      if(bang&&bang.time!==this.bangAt&&s.time-bang.time<.5)
        this.emit({kind:'shot',x:bang.x,z:bang.z,at:this.time,radius:Math.max(12,bang.range*1.7)})
      this.bangAt=bang?.time??-1
    }else if(s.shots>this.shots)this.emit({kind:'shot',x:s.x,z:s.z,at:this.time,radius:34})
    if(s.kills>this.kills)this.emit({kind:'help',x:s.x,z:s.z,at:this.time,radius:22})
    if(s.hp<this.hp-4)this.emit({kind:'clash',x:s.x,z:s.z,at:this.time,radius:20})
    this.shots=s.shots;this.kills=s.kills;this.hp=s.hp
    if(s.high!==this.wasHigh){
      this.wasHigh=s.high
      for(const c of this.citizens){
        this.remember(c,{kind:'tide',at:this.time,who:-1,x:c.x,z:c.z,strength:.5})
        if(c.vendor&&c.job>=0&&c.goal==='work')this.go(c,c.job,s)
        else if(!c.doing&&c.route.length)this.route(c,c.dest,s)
      }
    }
    this.high=s.high
  }
  emit(e:CityEvent){const event={...e,sequence:++this.eventSequence};this.pending.push(event);this.events.push(event);if(this.events.length>40)this.events.shift()}

  remember(c:Citizen,m:Memory){
    const same=c.memory.find(o=>o.kind===m.kind&&o.who===m.who)
    if(same){same.at=m.at;same.x=m.x;same.z=m.z;same.strength=Math.min(1,same.strength+m.strength*.6);return}
    c.memory.push(m)
    if(c.memory.length>10){
      let weakest=0
      for(let i=1;i<c.memory.length;i++)if(c.memory[i].strength<c.memory[weakest].strength)weakest=i
      c.memory.splice(weakest,1)
    }
  }
  recall(c:Citizen,kind:MemoryKind){
    let sum=0
    for(const m of c.memory)if(m.kind===kind)sum+=m.strength
    return sum
  }

  private perceive(s:State|undefined){
    for(const e of this.pending){
      for(const c of this.citizens){
        const d=dist(c,e)
        if(d>e.radius)continue
        const near=1-d/e.radius
        const heard=e.kind==='shot'||s===undefined||clearLine(c,e,1.6,1.6)||d<6
        if(e.kind==='shot'){
          // Gunfire. Brave citizens are startled; timid ones bolt.
          c.needs.fear=clamp(c.needs.fear+(.35+.55*(1-c.traits.brave))*near*(heard?1:.6))
          c.needs.stress=clamp(c.needs.stress+.3*near)
          this.remember(c,{kind:'gunfire',at:this.time,who:-2,x:e.x,z:e.z,strength:near})
          const toPlayer=s?dist(c,s):99
          if(s&&toPlayer<9&&(clearLine(c,s,1.6,1.6)||toPlayer<3)){
            c.trust=clamp(c.trust-.25*near,-1,1)
            this.remember(c,{kind:'harm',at:this.time,who:-2,x:s.x,z:s.z,strength:near})
          }
          c.alarm={x:e.x,z:e.z}
          c.afraidUntil=this.time+7+c.id%5
          if(c.needs.fear>.45)this.startFlee(c,e,s)
        }else if(e.kind==='clash'&&heard){
          c.needs.fear=clamp(c.needs.fear+.3*near*(1.2-c.traits.brave))
          c.needs.stress=clamp(c.needs.stress+.2*near)
          this.remember(c,{kind:'clash',at:this.time,who:-2,x:e.x,z:e.z,strength:near})
          c.alarm={x:e.x,z:e.z}
        }else if(e.kind==='help'&&heard){
          // A patrol put down nearby: relief, and goodwill toward the courier.
          c.needs.fear*=.6;c.needs.happiness=clamp(c.needs.happiness+.12*near)
          c.trust=clamp(c.trust+.2*near,-1,1)
          this.remember(c,{kind:'kindness',at:this.time,who:-2,x:e.x,z:e.z,strength:near})
        }
      }
    }
    this.pending.length=0
    if(!s)return
    // Hostile machines in sight frighten citizens who can see them.
    for(const d of s.drones){
      if(!d.hp||d.ally||!awake(s,d)||d.alert<.5)continue
      for(const c of this.citizens){
        const r=dist(c,d)
        if(r>11||r>4&&!clearLine(c,d,1.6,d.height))continue
        const k=(1-r/11)*STEP
        c.needs.fear=clamp(c.needs.fear+k*.5*(1.2-c.traits.brave))
        if(c.needs.fear>.5&&c.goal!=='flee'){
          this.remember(c,{kind:'threat',at:this.time,who:d.id,x:d.x,z:d.z,strength:.6})
          c.alarm={x:d.x,z:d.z};this.startFlee(c,d,s)
        }
      }
    }
  }

  private startFlee(c:Citizen,from:Point,s:State|undefined){
    if(c.goal!=='flee')this.ledger.flees++
    c.goal=c.activity='flee';c.doing=false;c.partner=-1;c.talk=0
    c.alarm={x:from.x,z:from.z}
    // Run home if home is away from the danger, otherwise to the far side.
    const home=places[c.home]
    let target:Point=home
    if(dist(home,from)<dist(c,from)+4){
      const dx=c.x-from.x,dz=c.z-from.z,l=len(dx,dz)||1
      target={x:c.x+dx/l*14,z:c.z+dz/l*14}
    }
    this.route(c,target,s)
    c.timer=6+4*(1-c.traits.brave)
    c.fleeFor=0
  }

  private route(c:Citizen,to:Point,s:State|undefined){
    // Citizens keep to routes that stay dry at high tide, so nobody is caught
    // on the service walk when the water comes in.
    const barrier:Barrier=s?{...s,high:true}:open
    c.dest={x:to.x,z:to.z}
    this.paths++
    // The planner needs .37 m of clearance. Someone standing in a narrow spot
    // starts from the nearest cell the planner accepts and walks there first.
    let from:Point=c
    const lead:Point[]=[]
    if(blocked(c.x,c.z,barrier,.37)){
      let best=Infinity
      for(let ring=1;ring<=6&&best===Infinity;ring++)for(let k=0;k<12;k++){
        const a=k*Math.PI/6,q={x:c.x+Math.cos(a)*ring*.25,z:c.z+Math.sin(a)*ring*.25}
        if(!blocked(q.x,q.z,barrier,.37)&&ring*.25<best){best=ring*.25;from=q}
      }
      if(best<Infinity)lead.push(from)
    }
    const route=lead.concat(path(from,to,barrier))
    // Keep a little distance from walls at the destination itself.
    if(blocked(to.x,to.z,barrier,.2)){
      const last=route[route.length-1]
      if(last)c.dest={x:last.x,z:last.z}
    }
    route.push(c.dest)
    c.route=route;c.next=0;c.stuck=0
  }

  private go(c:Citizen,place:number,s:State|undefined){
    c.place=place
    const p=places[place],centre=spot(p,s?s.high:this.high),barrier=s??open
    // Spread shared destinations across a small deterministic ring. Reserve
    // both the space citizens occupy and the destination of anyone already
    // travelling there, so arrivals do not stack at a stall or social spot.
    const marketStall=p.name.startsWith('Market stall ')
    const rings=marketStall?[1.35,1.1,.9,.7,.5,0]:p.kind==='home'?[.3,.15,0]:[.55,.275,0]
    const gap=marketStall?.76:p.kind==='home'?.3:.42,phase=c.id*2.39996
    let to:Point=centre,best:Point=centre,bestClearance=-1,found=false
    for(const radius of rings){
      for(let turn=0;turn<12;turn++){
        const a=phase+turn*Math.PI/6
        const q=radius===0?centre:{x:centre.x+Math.cos(a)*radius,z:centre.z+Math.sin(a)*radius}
        if(blocked(q.x,q.z,barrier,.22))continue
        let clearance=Infinity
        for(const other of this.citizens)if(other!==c){
          clearance=Math.min(clearance,len(q.x-other.x,q.z-other.z))
          if(!other.doing&&other.route.length>other.next)
            clearance=Math.min(clearance,len(q.x-other.dest.x,q.z-other.dest.z))
        }
        if(clearance>bestClearance){best=q;bestClearance=clearance}
        if(clearance>=gap){to=q;found=true;break}
      }
      if(found)break
    }
    if(!found&&bestClearance>=0)to=best
    c.doing=false
    this.route(c,to,s)
  }

  private onShift(c:Citizen,hour:number){
    if(c.job<0)return false
    if(c.shift==='night')return hour>=21||hour<6
    if(c.shift==='market')return hour>=7&&hour<19
    return hour>=7.5&&hour<12||hour>=13&&hour<18
  }

  /** Utility scores for every option. Highest wins. */
  scores(c:Citizen,hour:number,s?:State){
    const n=c.needs,t=c.traits,out={} as Record<Activity,number>
    const asleep=night(hour)
    out.sleep=(asleep?.75:.05)+n.fatigue*(asleep?1.1:.75)+(n.fatigue>.85?.35:0)-t.energy*.15
    if(c.shift==='night')out.sleep=(!asleep&&hour>=7&&hour<15?.8:.05)+n.fatigue*(hour>=7&&hour<15?1.1:.7)
    out.rest=.12+n.fatigue*.45+n.stress*.35
    const meal=hour>=6.5&&hour<9||hour>=12&&hour<14||hour>=19&&hour<21.5
    out.eat=n.hunger*(.9+.5*t.appetite)+(meal?.28:0)-(c.money<3?.5:0)
    const shift=this.onShift(c,hour)
    out.work=c.job<0?0:(shift?.62:.08)+t.diligent*.3+(c.money<10?.2:0)-n.fatigue*.35-n.hunger*.2
    const shops=hour>=8&&hour<21
    out.shop=shops&&c.money>=8?(.08+(hour>=17&&hour<20?.25:0)+(1-t.thrifty)*.15+Math.min(.2,c.money/300)):0
    const social=hour>=11&&hour<23.5
    out.socialize=social?n.social*(.55+.6*t.sociable)+.08+c.friends.length*.02-(asleep?.3:0):n.social*.15*t.sociable
    out.seek=c.job<0?(hour>=7&&hour<19?.55+(c.money<15?.25:0):.05):0
    out.wander=.1+t.energy*.08+(c.goal==='wander'?.05:0)
    out.errand=0
    out.flee=n.fear>.42?n.fear*1.4+.3:0
    out.watch=0
    // Places remembered as dangerous lose their appeal for a while.
    if(s){
      const wary=this.recall(c,'gunfire')+this.recall(c,'clash')
      if(wary>0&&dist(c,s)<12)out.socialize-=wary*.2
    }
    // Mood: stressed citizens withdraw, happy ones go out.
    out.socialize+=(n.happiness-.5)*.2-n.stress*.25
    out.rest+=n.stress*.1
    // Commitment: keep doing what you started unless something is clearly better.
    if(c.doing||c.timer>0)out[c.goal]+=.18
    // A bounded server-side cognition appraisal may slightly bias a future
    // utility choice. It never overrides needs, schedules, fear or movement.
    if(c.cognition&&c.cognition.expiresAt>this.time){
      out[c.cognition.focus]+=clamp(c.cognition.bias,-.18,.18)*clamp(c.cognition.confidence)
    }
    return out
  }

  private choose(c:Citizen,hour:number,s:State|undefined,rng:()=>number){
    const score=this.scores(c,hour,s)
    let best:Activity=c.goal,top=-Infinity
    for(const a of activities){
      const v=score[a]+rng()*.04
      if(v>top){top=v;best=a}
    }
    if(best===c.goal&&(c.doing||c.route.length>c.next))return
    if(best==='flee'){if(c.goal!=='flee')this.startFlee(c,c.alarm??s??c,s);return}
    c.goal=best;c.activity=best;c.partner=-1;c.talk=0;c.paid=false
    const pick=(kind:PlaceKind,preferFriend=false)=>{
      if(preferFriend&&c.friends.length){
        const f=this.citizens[c.friends[Math.floor(rng()*c.friends.length)]]
        if(f.doing&&(f.goal==='socialize'||f.goal==='rest'))return -100-f.id
      }
      const list=of(kind)
      // Preference: nearer places, but personality and memory vary the choice.
      let bestPlace=list[0],bestScore=-Infinity
      for(const p of list){
        const q=spot(p,s?s.high:this.high)
        let v=-dist(c,q)*.02+rng()*.6
        for(const m of c.memory)if((m.kind==='gunfire'||m.kind==='clash')&&len(m.x-q.x,m.z-q.z)<10)v-=m.strength*.8
        if(v>bestScore){bestScore=v;bestPlace=p}
      }
      return bestPlace.id
    }
    if(best==='sleep'||best==='rest')this.go(c,c.home,s)
    else if(best==='work'&&c.job>=0)this.go(c,c.job,s)
    else if(best==='eat')this.go(c,pick('food'),s)
    else if(best==='shop')this.go(c,pick('shop'),s)
    else if(best==='seek')this.go(c,places.findIndex(p=>p.kind==='board'),s)
    else if(best==='socialize'){
      const p=pick('social',true)
      if(p<=-100){
        const f=this.citizens[-100-p]
        c.place=-1;c.doing=false;this.route(c,{x:f.x+.7,z:f.z},s)
      }else this.go(c,p,s)
    }else{
      // Wander to a nearby open place.
      const list=places
      for(let k=0;k<6;k++){
        const p=list[Math.floor(rng()*list.length)],q=spot(p,s?s.high:this.high)
        if(dist(c,q)<30){c.place=-1;c.doing=false;this.route(c,q,s);break}
      }
    }
    c.timer=best==='wander'?8:0
  }

  private arrive(c:Citizen){
    c.doing=true;c.route.length=0;c.next=0
    c.timer={sleep:0,rest:25,eat:22,work:0,shop:14,socialize:40,seek:12,wander:6,errand:5,flee:0,watch:4}[c.goal]
    if(c.goal==='work')c.timer=0
  }

  private act(c:Citizen,dt:number,hour:number){
    const n=c.needs,day=dt/DAY*24 // hours of the compressed day per step
    // Needs drift continuously.
    n.hunger=clamp(n.hunger+day*.055*c.traits.appetite*(c.goal==='sleep'&&c.doing?.4:1))
    if(!(c.goal==='sleep'&&c.doing))n.fatigue=clamp(n.fatigue+day*.03/(.55+.45*c.traits.energy)*(c.goal==='work'?1.25:1))
    n.social=clamp(n.social+day*.06*(.5+c.traits.sociable))
    n.fear=clamp(n.fear-dt*(.05+.06*c.traits.brave))
    n.stress=clamp(n.stress+dt*(n.fear*.05+n.hunger*.002-(n.stress>.1?.004:.0)))
    n.happiness=clamp(n.happiness+dt*((.55-n.stress*.4-n.hunger*.2-n.fear*.5)-n.happiness)*.02)
    for(const m of c.memory)m.strength-=dt/DAY*.9
    c.memory=c.memory.filter(m=>m.strength>.03)
    c.wary=Math.max(0,c.wary-dt*.01)
    if(c.goal==='flee'){
      c.timer-=dt
      c.fleeFor+=dt
      // After a short dash to safety, frightened citizens duck and watch instead of running on.
      if(!c.doing&&c.fleeFor>2.2&&(!c.alarm||dist(c,c.alarm)>5)){c.route.length=0;c.next=0;c.doing=true}
      else if(c.doing&&c.alarm&&dist(c,c.alarm)<3.5){c.doing=false;this.startFlee(c,c.alarm,undefined)}
      if(c.timer<=0&&n.fear<.35||c.timer<-8){c.goal='rest';c.doing=false;c.decideAt=this.time;c.alarm=null}
      if(c.doing||dist(c,c.dest)<.5){c.doing=true}
      return
    }
    if(!c.doing)return
    c.timer-=dt
    switch(c.goal){
      case 'sleep':
        n.fatigue=clamp(n.fatigue-day*.15)
        n.stress=clamp(n.stress-day*.05)
        break
      case 'rest':
        n.fatigue=clamp(n.fatigue-day*.06);n.stress=clamp(n.stress-day*.08)
        break
      case 'eat':
        if(!c.paid){
          c.paid=true
          const price=Math.min(c.money,4)
          c.money-=price;c.spent+=price;this.ledger.sales+=price;this.ledger.meals++;c.meals++
          this.remember(c,{kind:'bought',at:this.time,who:c.place,x:c.x,z:c.z,strength:.3})
        }
        n.hunger=clamp(n.hunger-dt*.06)
        n.happiness=clamp(n.happiness+dt*.01)
        if(n.hunger<.08)c.timer=Math.min(c.timer,0)
        break
      case 'work':{
        const wage=c.wage*day*.5
        c.money+=wage;c.earned+=wage;this.ledger.wages+=wage
        if(!this.onShift(c,hour)&&c.shift!=='market'||c.shift==='market'&&!this.onShift(c,hour))c.decideAt=this.time
        break
      }
      case 'shop':
        if(!c.paid&&c.timer<8){
          c.paid=true
          const price=Math.min(c.money,6+Math.round((1-c.traits.thrifty)*8))
          c.money-=price;c.spent+=price;c.buys++;this.ledger.sales+=price;this.ledger.purchases++
          n.happiness=clamp(n.happiness+.08)
        }
        break
      case 'seek':
        if(c.job<0)this.hire(c,hour)
        break
      case 'socialize':
        n.happiness=clamp(n.happiness+dt*.004)
        break
    }
    if(c.timer<=0&&c.goal!=='sleep'&&c.goal!=='work'){c.doing=false;c.decideAt=Math.min(c.decideAt,this.time)}
  }

  private hire(c:Citizen,hour:number){
    if(hour<7||hour>=19)return
    const staff=new Map<number,number>()
    for(const o of this.citizens)if(o.job>=0)staff.set(o.job,(staff.get(o.job)??0)+1)
    const free=of('work').filter(w=>(staff.get(w.id)??0)<2)
    if(!free.length)return
    free.sort((a,b)=>dist(c,a)-dist(c,b)||a.id-b.id)
    c.job=free[0].id;c.hires++;this.ledger.hires++
    if(places[c.job].low)c.shift='market'
    c.money+=6;c.earned+=6
    this.remember(c,{kind:'hired',at:this.time,who:c.job,x:c.x,z:c.z,strength:.6})
    c.needs.happiness=clamp(c.needs.happiness+.15)
    c.doing=false;c.goal='work';c.decideAt=this.time
  }

  /** Neighbours talk when both are free and standing close; bonds grow. */
  private socialize(dt:number,rng:()=>number){
    const list=this.citizens
    for(let i=0;i<list.length;i++){
      const a=list[i]
      if(a.partner>=0){
        const b=list[a.partner]
        a.talk-=dt
        if(a.talk<=0||dist(a,b)>2.2||a.goal==='flee'||b.goal==='flee'){
          a.partner=-1;continue
        }
        const grow=dt*.035*(.5+(a.traits.sociable+b.traits.sociable)/2)
        const bond=Math.min(1,(a.bonds.get(b.id)??0)+grow)
        a.bonds.set(b.id,bond)
        a.needs.social=clamp(a.needs.social-dt*.08)
        a.needs.happiness=clamp(a.needs.happiness+dt*.01)
        if(bond>=.5&&(b.bonds.get(a.id)??0)>=.5&&!a.friends.includes(b.id)){
          // Friendship is mutual: both sides count the other as a friend.
          a.friends.push(b.id)
          if(!b.friends.includes(a.id))b.friends.push(a.id)
          this.ledger.friendships++
        }
        continue
      }
      const free=(c:Citizen)=>(c.doing&&(c.goal==='socialize'||c.goal==='rest'||c.goal==='eat'||c.goal==='shop'||c.goal==='wander'))||
        !c.doing&&c.goal==='socialize'&&false
      if(!free(a)||a.needs.fear>.3)continue
      for(let j=i+1;j<list.length;j++){
        const b=list[j]
        if(b.partner>=0||!free(b)||b.needs.fear>.3||dist(a,b)>1.9)continue
        const bond=a.bonds.get(b.id)??0
        const chance=(.25+.6*(a.traits.sociable+b.traits.sociable)/2+bond*.3)*dt*.8
        if(rng()>chance)continue
        const length=5+rng()*7
        a.partner=b.id;b.partner=a.id;a.talk=b.talk=length
        this.ledger.chats++
        this.remember(a,{kind:'chat',at:this.time,who:b.id,x:b.x,z:b.z,strength:.3})
        this.remember(b,{kind:'chat',at:this.time,who:a.id,x:a.x,z:a.z,strength:.3})
        this.emit({
          kind:'chat',x:(a.x+b.x)/2,z:(a.z+b.z)/2,at:this.time,radius:3,
          participants:[a.id,b.id]
        })
        break
      }
    }
  }

  private rng=random(SEED*7+1)
  step(dt:number,s:State|undefined,quiet:boolean){
    this.time+=dt
    this.paths=0
    if(!quiet)this.perceive(s)
    else this.pending.length=0
    const hour=hourOf(this.time)
    let decisions=0
    for(const c of this.citizens){
      if(this.time>=c.decideAt&&c.goal!=='flee'){
        c.decideAt=this.time+DECIDE
        // Decisions are cheap, but stagger route planning to bound path searches.
        // Someone walking to a goal keeps it unless a need turns urgent.
        const travelling=!c.doing&&c.route.length>c.next&&c.needs.fear<.42&&c.needs.hunger<.85&&c.needs.fatigue<.9
        if(travelling)c.decideAt=this.time+DECIDE
        else if(decisions<3||c.place<0&&c.route.length===0){this.choose(c,hour,s,this.rng);decisions++}
        else c.decideAt=this.time
      }
      this.act(c,dt,hour)
    }
    this.socialize(dt,this.rng)
    this.move(dt,s)
  }

  private move(dt:number,s:State|undefined){
    const barrier:Barrier=s?{...s,high:true}:open
    const list=this.citizens
    // All walkers read the same tick-start positions. This avoids order bias
    // where later citizens otherwise react to already-updated neighbours.
    const positions=list.map(c=>({x:c.x,z:c.z}))
    for(let index=0;index<list.length;index++){
      const c=list[index],origin=positions[index]
      const fleeing=c.goal==='flee'
      let vx=0,vz=0,want=0
      const to=c.route[c.next]
      if(to&&!c.doing){
        const dx=to.x-c.x,dz=to.z-c.z,l=len(dx,dz)
        if(l<.28){c.next++;}
        else{
          const pace=(fleeing?1.55:1.12)*(1-.25*c.needs.fatigue)*(.9+.2*c.traits.energy)
          want=Math.min(pace,l/dt*.5+.3)
          vx=dx/l;vz=dz/l
        }
      }else if(!c.doing&&c.route.length){c.doing=false;this.arrive(c)}
      // Local avoidance: separate from neighbours, stronger when closing in.
      let sx=0,sz=0,crowd=0
      for(let j=0;j<list.length;j++){
        if(j===index)continue
        const o=list[j],other=positions[j]
        const dx=origin.x-other.x,dz=origin.z-other.z,d2=dx*dx+dz*dz
        if(d2>1.5*1.5)continue
        let ux:number,uz:number,d:number
        if(d2<1e-8){
          // Coincident agents still need a stable, opposite separation vector.
          const a=(Math.min(c.id,o.id)+1)*2.39996+(Math.max(c.id,o.id)+1)*.754877666
          const sign=c.id<o.id?1:-1
          ux=Math.cos(a)*sign;uz=Math.sin(a)*sign;d=0
        }else{
          d=Math.sqrt(d2);ux=dx/d;uz=dz/d
        }
        crowd++
        const push=(1.5-d)/1.5
        // Oncoming neighbours pass on the right.
        const side=vx*(-uz)+vz*ux
        sx+=ux*push+(d<1.1?-vz*push*.35*(side>0?1:-1):0)
        sz+=uz*push+(d<1.1?vx*push*.35*(side>0?1:-1):0)
      }
      if(s){
        const dx=c.x-s.x,dz=c.z-s.z,d=len(dx,dz)
        const avoid=c.trust<-.2||c.needs.fear>.4?2.6:1.1
        if(d<avoid&&d>1e-6){const push=(avoid-d)/avoid*(avoid>1.2?1.6:.8);sx+=dx/d*push;sz+=dz/d*push}
      }
      if(crowd>=3)want*=.72
      // Startled citizens who did not bolt stop and duck where they stand until the fright passes.
      const ducking=c.goal!=='flee'&&c.afraidUntil>this.time
      if(ducking){vx=0;vz=0;want=0}
      let mx=vx*want+sx*1.1,mz=vz*want+sz*1.1
      if(c.talk>0&&c.partner>=0&&c.doing){mx*=.2;mz*=.2}
      // Standing people who overlap step apart instead of staying merged.
      if(want===0&&crowd)for(let j=0;j<list.length;j++){
        if(j===index)continue
        const o=list[j],other=positions[j]
        const dx=origin.x-other.x,dz=origin.z-other.z,d=len(dx,dz)
        if(d<.6){
          const a=(Math.min(c.id,o.id)+1)*2.39996+(Math.max(c.id,o.id)+1)*.754877666
          const sign=c.id<o.id?1:-1
          const ux=d>1e-4?dx/d:Math.cos(a)*sign,uz=d>1e-4?dz/d:Math.sin(a)*sign
          mx+=ux*.6;mz+=uz*.6
        }
      }
      const speed=len(mx,mz),cap=fleeing?1.55:1.35
      if(speed>cap){mx*=cap/speed;mz*=cap/speed}
      let nx=c.x+mx*dt,nz=c.z+mz*dt
      // Someone standing where the world closed (water over the service walk)
      // may walk out, but not deeper into the closed area.
      const stuckHere=blocked(c.x,c.z,barrier,.19)
      const dryWorld=stuckHere&&barrier.high?{...barrier,high:false}:barrier
      const shut=(x:number,z:number)=>blocked(x,z,barrier,.19)&&!(stuckHere&&!blocked(x,z,dryWorld,.19))
      if(shut(nx,nz)){
        if(!shut(nx,c.z))nz=c.z
        else if(!shut(c.x,nz))nx=c.x
        else{nx=c.x;nz=c.z}
      }
      // Never step inside a neighbour.
      for(let j=0;j<list.length;j++){
        if(j===index)continue
        const other=positions[j]
        const nextGap=len(nx-other.x,nz-other.z),oldGap=len(origin.x-other.x,origin.z-other.z)
        if(nextGap<.42&&nextGap<oldGap){nx=origin.x;nz=origin.z;break}
      }
      const moved=len(nx-c.x,nz-c.z)
      // Frightened citizens who have reached cover duck and watch the danger.
      const hiding=(c.goal==='flee'&&moved<dt*.2||ducking)&&c.alarm!==null
      c.cower+=(Number(hiding)-c.cower)*Math.min(1,dt*6)
      c.x=nx;c.z=nz
      c.speed=moved/dt
      c.walk+=(Math.min(1,c.speed/1.1)-c.walk)*Math.min(1,dt*8)
      c.phase+=moved*4.35/c.scale
      let yaw=moved>.002?Math.atan2(mx,mz):c.yaw
      if(c.partner>=0&&c.talk>0)yaw=bearing(c,list[c.partner])
      else if(s&&moved<.01&&c.goal!=='sleep'&&dist(c,s)<2.6&&c.needs.fear<.35&&c.trust>-.2)yaw=bearing(c,s)
      else if(c.cower>.3&&c.alarm&&moved<.01)yaw=bearing(c,c.alarm)
      else if(s&&c.needs.fear>.45&&dist(c,s)<8&&moved<.01)yaw=bearing(c,s)
      else if(c.doing&&c.place>=0&&moved<.01){
        const p=spot(places[c.place],s?s.high:this.high)
        if(places[c.place].kind==='work'||places[c.place].kind==='shop'||places[c.place].kind==='food')yaw=bearing(c,p)
      }
      const turn=angle(yaw-c.yaw),limit=dt*7*.7
      c.yaw+=clamp(turn*Math.min(1,dt*7),-limit,limit)
      // Stuck detection: replan if not progressing.
      if(to&&!c.doing){
        if(moved<dt*.12)c.stuck+=dt;else c.stuck=Math.max(0,c.stuck-dt)
        if(c.stuck>2.5){
          c.stuck=0
          if(dist(c,c.dest)<1.6)this.arrive(c)
          else if(c.replans<3){c.replans++;this.route(c,c.dest,s)}
          else{c.replans=0;this.arrive(c)}
        }
      }
      if(!c.doing&&c.next>=c.route.length&&c.route.length)this.arrive(c)
      if(c.doing&&c.goal!=='flee'&&c.route.length===0&&dist(c,c.dest)>2.2){c.doing=false}
    }
  }

  /** Serializable view for tests and development builds. */
  inspect(){
    return {time:this.time,hour:hourOf(this.time),ledger:{...this.ledger},
      citizens:this.citizens.map(c=>({id:c.id,name:c.name,x:c.x,z:c.z,activity:c.activity,goal:c.goal,doing:c.doing,
        job:c.job,jobName:c.job>=0?places[c.job].name:null,home:places[c.home].name,shift:c.shift,money:+c.money.toFixed(2),
        earned:+c.earned.toFixed(2),spent:+c.spent.toFixed(2),needs:Object.fromEntries(Object.entries(c.needs).map(([k,v])=>[k,+v.toFixed(3)])),
        traits:Object.fromEntries(Object.entries(c.traits).map(([k,v])=>[k,+v.toFixed(3)])),
        friends:c.friends.map(f=>this.citizens[f].name),partner:c.partner>=0?this.citizens[c.partner].name:null,
        trust:+c.trust.toFixed(3),memory:c.memory.map(m=>({...m,at:+m.at.toFixed(1),strength:+m.strength.toFixed(3)}))}))}
  }
}
