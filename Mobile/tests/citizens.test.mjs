import test from 'node:test'
import assert from 'node:assert/strict'
import {City,DAY,hourOf,places,spot,activities} from '../src/sim/citizens.ts'
import {Game,fresh,validState} from '../src/sim/game.ts'
import {blocked} from '../src/sim/layout.ts'
import {snapshot,parseSlot,restore} from '../src/sim/save.ts'
import {Crowd} from '../src/render/crowd.ts'

const marketState=()=>({...fresh(),x:2,z:43,job:true,path:0,lifted:true,intel:'hack',cargo:true,contact:'solo'})
function run(city,seconds,s,step=1/30){
  for(let t=0;t<seconds-1e-9;t+=step){
    if(s){s.time+=step;city.follow(s,false)}
    else city.step(step,undefined,true)
  }
}
const digest=city=>JSON.stringify(city.citizens.map(c=>[c.x.toFixed(4),c.z.toFixed(4),c.goal,c.doing,c.money.toFixed(3),
  c.job,c.friends.length,c.memory.length,...Object.values(c.needs).map(v=>v.toFixed(4))]))
const share=(city,pred)=>city.citizens.filter(pred).length/city.citizens.length

test('Durable event sequence survives resume and quiet warm rebuilds',()=>{
  const source=new City()
  source.emit({kind:'chat',x:2,z:10,at:source.time,radius:3,participants:[0,1]})
  const game=new Game(fresh())
  const restored=new City()
  restored.resume(game.s,source.runtimeState())
  assert.equal(restored.eventSequence,1)
  restored.warm(1,game.s)
  assert.equal(restored.eventSequence,1)
})

test('Daily routines: work by day, meals at mealtimes, shopping and socialising in the evening, sleep at night',()=>{
  const city=new City()
  const bins={}
  for(let i=0;i<30*DAY;i++){
    city.step(1/30,undefined,true)
    const hour=Math.floor(hourOf(city.time))
    const b=bins[hour]??={n:0}
    b.n++
    for(const c of city.citizens){
      const key=c.goal+(c.doing?'':'~')
      b[key]=(b[key]??0)+1
    }
  }
  const frac=(hours,key)=>hours.reduce((a,h)=>a+(bins[h][key]??0),0)/hours.reduce((a,h)=>a+bins[h].n*40,0)
  const any=(hours,prefix)=>hours.reduce((a,h)=>a+Object.entries(bins[h]).filter(([k])=>k.startsWith(prefix)).reduce((x,[,v])=>x+v,0),0)/
    hours.reduce((a,h)=>a+bins[h].n*40,0)
  assert.ok(frac([10,11],'work')>.4,'most day workers are at work mid-morning '+frac([10,11],'work'))
  assert.ok(any([7,8],'eat')>.35,'breakfast '+any([7,8],'eat'))
  assert.ok(any([12,13],'eat')>.2,'lunch '+any([12,13],'eat'))
  assert.ok(any([19,20],'shop')>.1,'evening shopping '+any([19,20],'shop'))
  assert.ok(any([18,19,20,21],'socialize')>.15,'evening socialising '+any([18,19,20,21],'socialize'))
  assert.ok(frac([2,3,4],'sleep')>.6,'asleep at night '+frac([2,3,4],'sleep'))
  // Every activity is reachable and nobody is stuck outside the known set.
  const seen=new Set()
  for(const b of Object.values(bins))for(const k of Object.keys(b))if(k!=='n')seen.add(k.replace('~',''))
  for(const a of seen)assert.ok(activities.includes(a),a)
  for(const a of ['sleep','eat','work','shop','socialize'])assert.ok(seen.has(a),a)
})

test('Needs steer choices: hunger sends people to eat, fatigue to sleep, fear to flee',()=>{
  const city=new City()
  run(city,60)
  const hour=10
  const c=city.citizens.find(c=>c.job>=0&&c.shift==='day')
  const base=city.scores(c,hour)
  c.needs.hunger=.95
  const hungry=city.scores(c,hour)
  assert.ok(hungry.eat>base.eat+.4)
  assert.ok(hungry.eat>hungry.work,'a very hungry worker chooses food over work')
  c.needs.hunger=.1
  c.needs.fatigue=.95
  const tired=city.scores(c,hour)
  assert.ok(tired.sleep>tired.work,'an exhausted worker chooses sleep')
  c.needs.fatigue=.2
  c.needs.fear=.8
  assert.equal(Object.entries(city.scores(c,hour)).sort((a,b)=>b[1]-a[1])[0][0],'flee')
  // Social need and sociability raise the value of socialising.
  const d=city.citizens.find(o=>o!==c)
  d.needs.social=.1;const lowSocial=city.scores(d,19).socialize
  d.needs.social=.95;const highSocial=city.scores(d,19).socialize
  assert.ok(highSocial>lowSocial+.2)
})

test('Personalities differ and shape behaviour',()=>{
  const city=new City()
  const keys=Object.keys(city.citizens[0].traits)
  for(const k of keys){
    const values=new Set(city.citizens.map(c=>c.traits[k].toFixed(3)))
    assert.ok(values.size>20,k+' varies between citizens')
  }
  assert.equal(new Set(city.citizens.map(c=>c.name)).size,40)
  assert.ok(city.citizens.some(c=>c.shift==='night')&&city.citizens.some(c=>c.shift==='market'))
  run(city,200)
  const hour=10
  const a=city.citizens[0]
  const saved={...a.traits}
  a.traits.brave=0;a.needs.fear=.5
  const timid=city.scores(a,hour).flee
  a.traits.brave=1
  const bold=city.scores(a,hour).flee
  assert.ok(timid>=bold)
  Object.assign(a.traits,saved)
  // Different citizens end up with different days.
  run(city,DAY)
  const profiles=new Set(city.citizens.map(c=>[c.job,c.shift,c.home,c.meals,c.buys].join(':')))
  assert.ok(profiles.size>15)
})

test('Gunfire frightens nearby citizens, some flee, and they remember the courier who fired',()=>{
  const s=marketState(),city=new City()
  city.follow(s,false)
  run(city,150,s)
  const near=city.citizens.filter(c=>Math.hypot(c.x-s.x,c.z-s.z)<12)
  assert.ok(near.length>=2,'citizens near the market')
  const fearBefore=near.map(c=>c.needs.fear)
  s.shots+=3
  s.time+=1/30
  city.follow(s,false)
  const scared=near.filter((c,i)=>c.needs.fear>fearBefore[i]+.1)
  assert.ok(scared.length>=1,'nearby citizens are startled')
  assert.ok(city.citizens.some(c=>c.memory.some(m=>m.kind==='gunfire')))
  assert.ok(near.some(c=>c.trust<0&&c.memory.some(m=>m.kind==='harm')),'close witnesses lose trust in the courier')
  assert.ok(city.ledger.flees>=1,'someone runs')
  const far=city.citizens.filter(c=>Math.hypot(c.x-s.x,c.z-s.z)>40)
  for(const c of far)assert.ok(!c.memory.some(m=>m.kind==='gunfire'),'distant citizens do not hear it')
})

test('Memory changes later behaviour: distrust keeps a citizen away from the courier, and help earns trust',()=>{
  const s=marketState(),city=new City()
  city.follow(s,false)
  run(city,40,s)
  const c=city.citizens.find(c=>Math.hypot(c.x-s.x,c.z-s.z)>3)??city.citizens[0]
  // Put the courier beside a calm citizen and measure the gap they keep.
  // Stand the courier 0.6 m from a citizen who is resting, and watch the gap.
  const gap=()=>{
    const samples=[]
    for(let i=0;i<30*5;i++){
      s.time+=1/30
      c.goal='rest';c.doing=true;c.route.length=0;c.needs.fear=0
      if(i===0){s.x=c.x+.6;s.z=c.z}
      city.follow(s,false)
      if(i>30*2)samples.push(Math.hypot(c.x-s.x,c.z-s.z))
    }
    return samples.reduce((a,b)=>a+b,0)/samples.length
  }
  c.trust=0
  const trusted=gap()
  c.trust=-.6
  const distrusted=gap()
  assert.ok(distrusted>trusted+.3,'distrustful citizen keeps more distance '+trusted.toFixed(2)+' vs '+distrusted.toFixed(2))

  const city2=new City(),s2=marketState()
  city2.follow(s2,false)
  run(city2,30,s2)
  const close=city2.citizens.filter(o=>Math.hypot(o.x-s2.x,o.z-s2.z)<22)
  s2.kills++
  s2.time+=1/30
  city2.follow(s2,false)
  assert.ok(close.length&&close.some(o=>o.trust>0&&o.memory.some(m=>m.kind==='kindness')),'defeating a patrol nearby earns goodwill')
})

test('Tide changes are noticed and market vendors walk to the other shift',()=>{
  const s=marketState(),city=new City()
  city.follow(s,false)
  run(city,12,s)
  s.high=false
  s.time+=1/30
  city.follow(s,false)
  assert.ok(city.citizens.every(c=>c.memory.some(m=>m.kind==='tide')))
  run(city,30,s)
  const vendors=city.citizens.filter(c=>c.vendor&&c.goal==='work'&&c.doing)
  assert.ok(vendors.length>=2)
  for(const v of vendors){
    const low=spot(places[v.job],false)
    assert.ok(Math.hypot(v.x-low.x,v.z-low.z)<2.5,'vendor moved to the low-tide stall front')
  }
})

test('Social contact builds relationships and friendships over several days',()=>{
  const city=new City()
  run(city,DAY*.25)
  const early=city.ledger.friendships
  run(city,DAY*2.75)
  assert.ok(city.ledger.friendships>early,'friendships grow with time '+early+' -> '+city.ledger.friendships)
  assert.ok(city.ledger.chats>50,'conversations happen '+city.ledger.chats)
  assert.ok(city.ledger.friendships>=3,'friendships form '+city.ledger.friendships)
  const friends=city.citizens.filter(c=>c.friends.length)
  assert.ok(friends.length>=3)
  for(const c of friends)for(const f of c.friends){
    assert.ok((c.bonds.get(f)??0)>=.5)
    assert.ok(city.citizens[f].friends.includes(c.id),'friendship is mutual')
  }
  assert.ok(city.citizens.some(c=>c.memory.some(m=>m.kind==='chat')))
})

test('Economy: wages are earned at work, meals and goods cost money, job seekers get hired',()=>{
  const city=new City()
  const unemployed=city.citizens.filter(c=>c.job<0)
  assert.ok(unemployed.length>=3)
  run(city,DAY*2)
  assert.ok(city.ledger.wages>100)
  assert.ok(city.ledger.meals>20&&city.ledger.sales>50)
  assert.ok(city.ledger.hires>=2,'job seekers found work '+city.ledger.hires)
  for(const c of unemployed)assert.ok(c.job>=0||c.hires===0)
  for(const c of city.citizens){
    assert.ok(c.money>=0,'no negative money')
    assert.ok(Math.abs(c.money-(c.money>=0?c.money:0))<1e-9)
  }
  const workers=city.citizens.filter(c=>c.earned>0)
  assert.ok(workers.length>30)
  assert.ok(city.citizens.some(c=>c.spent>0))
  // Broke citizens cannot shop.
  const c=city.citizens[0]
  c.money=0
  assert.equal(city.scores(c,18).shop,0)
})

test('Shared market destinations reserve deterministic personal space',()=>{
  const s=marketState(),city=new City()
  city.follow(s,false)
  const stall=places.find(p=>p.name==='Market stall A')
  assert.ok(stall)
  const group=city.citizens.slice(0,8)
  for(const c of group)city.go(c,stall.id,s)
  let closest=Infinity
  for(let i=0;i<group.length;i++){
    const c=group[i]
    assert.equal(blocked(c.dest.x,c.dest.z,s,.22),false,'reserved destination stays on open ground')
    for(let j=i+1;j<group.length;j++){
      const d=Math.hypot(c.dest.x-group[j].dest.x,c.dest.z-group[j].dest.z)
      closest=Math.min(closest,d)
    }
  }
  assert.ok(closest>=.55,'market arrivals keep a walking gap: '+closest.toFixed(3)+'m')

  const replay=new City(),s2=marketState()
  replay.follow(s2,false)
  const second=replay.citizens.slice(0,8)
  for(const c of second)replay.go(c,stall.id,s2)
  assert.deepEqual(second.map(c=>c.dest),group.map(c=>c.dest),'destination reservations are deterministic')
})

test('Crowds keep personal space and never stand inside walls or each other',()=>{
  const s=marketState(),city=new City()
  city.follow(s,false)
  let close=0,pairs=0,minD=9
  for(let i=0;i<30*DAY;i++){
    s.time+=1/30
    city.follow(s,false)
    if(i%5)continue
    const cs=city.citizens
    for(let a=0;a<cs.length;a++){
      assert.equal(blocked(cs[a].x,cs[a].z,s,.16),false,'citizen '+a+' inside geometry')
      for(let b=a+1;b<cs.length;b++){
        const d=Math.hypot(cs[a].x-cs[b].x,cs[a].z-cs[b].z)
        minD=Math.min(minD,d);pairs++
        if(d<.45)close++
      }
    }
  }
  assert.ok(minD>=.38,'closest pair '+minD)
  assert.ok(close/pairs<.003,'overlap fraction '+close/pairs)
})

test('Citizens route around obstacles instead of walking through them',()=>{
  const city=new City()
  let crossed=0,samples=0
  let prev=city.citizens.map(c=>({x:c.x,z:c.z}))
  for(let i=0;i<30*DAY;i++){
    city.step(1/30,undefined,true)
    city.citizens.forEach((c,k)=>{
      const p=prev[k],d=Math.hypot(c.x-p.x,c.z-p.z)
      if(d>.001){
        samples++
        for(let t=0;t<=1;t+=.25)if(blocked(p.x+(c.x-p.x)*t,p.z+(c.z-p.z)*t,{job:true,cargo:true,ending:'deliver',high:true},.12))crossed++
      }
      prev[k]={x:c.x,z:c.z}
    })
  }
  assert.ok(samples>1000)
  assert.equal(crossed,0)
})

test('Determinism: the same seed and game history give the same citizens',()=>{
  const play=()=>{
    const s=marketState(),city=new City()
    city.follow(s,false)
    for(let i=0;i<30*300;i++){
      s.time+=1/30
      if(i===30*100)s.shots+=2
      if(i===30*200)s.high=false
      city.follow(s,false)
    }
    return digest(city)
  }
  assert.equal(play(),play())
  const other=new City(914)
  const base=new City()
  assert.notEqual(JSON.stringify(other.citizens.map(c=>c.traits)),JSON.stringify(base.citizens.map(c=>c.traits)))
  // Frame pacing does not change the outcome: the clock, not the frame count, drives the simulation.
  const a=new City(),b=new City()
  const sa=marketState(),sb=marketState()
  a.follow(sa,false);b.follow(sb,false)
  for(let i=0;i<60*50;i++){sa.time+=1/60;a.follow(sa,false)}
  for(let i=0;i<30*50;i++){sb.time+=1/30;b.follow(sb,false)}
  assert.equal(digest(a),digest(b))
})

test('Campaign save compatibility is unchanged and offline crowd rendering never invents citizens',()=>{
  const g=new Game(marketState()),crowd=new Crowd()
  for(let i=0;i<30*90;i++){
    g.tick(1/30,{side:0,forward:0,shooting:false,run:false,quiet:false})
    crowd.place(g,false)
  }
  const before=JSON.stringify(g.s)
  crowd.place(g,false)
  assert.equal(JSON.stringify(g.s),before)
  assert.equal(crowd.people.length,0)
  assert.equal(crowd.visible.length,0)
  const raw=JSON.parse(JSON.stringify(snapshot(g)))
  assert.ok(!('citizens' in raw.state))
  const slot=parseSlot(raw)
  assert.ok(slot&&validState(slot.state))
  const loaded=restore(slot,g.opts)
  const first=new Crowd(),second=new Crowd()
  first.place(loaded,false);second.place(restore(parseSlot(raw),g.opts),false)
  assert.deepEqual(first.people,[])
  assert.deepEqual(second.people,[])
  for(let i=0;i<30*20;i++){
    loaded.s.time+=1/30
    first.place(loaded,false);second.place(loaded,false)
  }
  assert.deepEqual(first.visible,[])
  assert.deepEqual(second.visible,[])
  const legacy=JSON.parse(JSON.stringify(snapshot(new Game(fresh()))))
  assert.ok(parseSlot(legacy))
})


test('Inspection exposes citizen state for tests',()=>{
  const city=new City()
  run(city,30)
  const view=city.inspect()
  assert.equal(view.citizens.length,40)
  assert.ok('ledger' in view&&'hour' in view)
  assert.ok('needs' in view.citizens[0]&&'memory' in view.citizens[0]&&'traits' in view.citizens[0])
  void share
})

test('A reused crowd stays empty after reload until a server snapshot arrives',()=>{
  const reused=new Crowd()
  const a=new Game(marketState())
  for(let i=0;i<30*200;i++){
    a.s.time+=1/30
    if(i===900)a.s.shots++
    reused.place(a,false)
  }
  const loaded=new Game({...marketState(),time:150})
  reused.place(loaded,false)
  const freshCrowd=new Crowd()
  freshCrowd.place(new Game({...marketState(),time:150}),false)
  assert.deepEqual(reused.people,[])
  assert.deepEqual(freshCrowd.people,[])
})
