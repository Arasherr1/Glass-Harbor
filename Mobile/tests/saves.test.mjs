import test from 'node:test'
import assert from 'node:assert/strict'
import {Game,fresh,validState,emptyInput} from '../src/sim/game.ts'
import {SLOT,inspectSlot,parseSlot,snapshot,restore} from '../src/sim/save.ts'
import {Saves} from '../src/storage.ts'

function revision(time,savedAt){
  const g=new Game()
  g.s.time=time;g.s.money+=time;g.s.shots=1;g.s.ammo--
  return {...snapshot(g),savedAt}
}
function bank(local=null,primary=null,previous=null){
  const data=new Map(),messages=[]
  if(local)data.set(SLOT,JSON.stringify(local))
  globalThis.localStorage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
  const vault=new Saves(text=>messages.push(text))
  const rows=new Map()
  const bytes=value=>new TextEncoder().encode(JSON.stringify(value))
  if(primary)rows.set('auto',bytes(primary))
  if(previous)rows.set('prior-auto',bytes(previous))
  vault.db.readRaw=async(name,prior)=>rows.get((prior?'prior-':'')+name)??null
  vault.db.write=async(name,b)=>rows.set(name,b)
  return {vault,data,messages,rows}
}
test('A Spring landing on tall Dry Dock cargo survives autosave, checkpoint and retry',()=>{
  const g=new Game({...fresh(),x:-18,z:13.7,job:true,path:0,lifted:true,aug:[0,1,0]})
  for(let i=0;i<65;i++){
    if(i===0||i===12)g.jump()
    g.tick(1/30,{...emptyInput(),forward:g.s.z<16?1:0})
    assert.ok(validState(g.s),'tick '+i)
  }
  assert.equal(g.air,1.8)
  g.savePoint()
  const before=snapshot(g),after=restore(parseSlot(JSON.parse(JSON.stringify(before))),g.opts)
  assert.equal(after.air,1.8)
  assert.deepEqual(after.s,g.s)
  after.revive()
  assert.equal(after.air,1.8)
  assert.equal(validState({...g.s,aug:[0,0,0]}),false)
  assert.equal(validState({...g.s,x:-1.47,z:48.5}),false)
})
test('Newer damaged local state never hides intact primary or previous records',async()=>{
  const bad=revision(105,300);bad.state.ammo=-1
  for(const primary of [revision(70,200),bad,null]){
    const {vault,data,messages}=bank(bad,primary,revision(60,104))
    assert.ok(await vault.recover())
    const chosen=primary&&primary!==bad?70:60
    assert.equal(vault.slots[0].state.time,chosen)
    assert.equal(JSON.parse(data.get(SLOT)).state.time,chosen)
    assert.equal(data.get(SLOT+'.unreadable'),JSON.stringify(bad))
    assert.match(messages.join(' '),/damaged/i)
    assert.equal(vault.status[0],'Recovered')
  }
})
test('A valid revision wins by timestamp and interrupted writes use either mirror',async()=>{
  for(const local of [null,revision(23,300),revision(60,92)]){
    const {vault}=bank(local,revision(42,101),revision(30,100))
    await vault.recover()
    assert.equal(vault.slots[0].state.time,local?.savedAt===300?23:42)
  }
})
test('When only one part survives, recovery is explicit and the original is retained',async()=>{
  const bad=revision(20,500);bad.state.hp=-1
  const {vault,data}=bank(bad)
  await vault.recover()
  assert.equal(vault.status[0],'Recovered checkpoint')
  assert.deepEqual(vault.slots[0].state,bad.checkpoint)
  assert.equal(data.get(SLOT+'.unreadable'),JSON.stringify(bad))
  const chk=revision(41,88);chk.checkpoint.weapon='bad'
  assert.equal(inspectSlot(chk).repair,'rebuilt checkpoint')
  assert.deepEqual(parseSlot(chk).state,chk.state)
  assert.notEqual(parseSlot(chk).checkpoint,chk.state)
  assert.equal(parseSlot({...chk,state:null}),null)
})
test('Equal state and checkpoint times cannot turn an invalid save into a successful write',async()=>{
  const {vault,data}=bank(revision(60,2))
  await vault.recover()
  const before=data.get(SLOT)
  const bad=revision(0,9);bad.state.ammo=-1
  assert.equal(await vault.save(bad),false)
  assert.equal(data.get(SLOT),before)
  assert.equal(vault.slots[0].state.time,60)
})
test('Save status distinguishes pending, durable, and memory-only writes on every slot',async()=>{
  const {vault,messages}=bank()
  globalThis.localStorage.setItem=()=>{throw Error('quota')}
  for(let i=0;i<6;i++){
    let done
    vault.db.write=()=>new Promise(resolve=>{done=resolve})
    const saving=vault.save(revision(44,i),i)
    assert.equal(vault.status[i],'Saving…')
    done()
    assert.equal(await saving,true)
    assert.equal(vault.status[i],'On device')
    vault.db.write=async()=>{throw Error('quota')}
    assert.equal(await vault.save(revision(55,i),i),false)
    assert.equal(vault.status[i],'In memory only')
    assert.equal(vault.slots[i].state.time,55)
    assert.match(messages.at(-1),/Export/)
  }
})
test('A failed IDB write preserves synchronous progress and late completions cannot win',async()=>{
  const {vault,data}=bank()
  let done
  vault.db.write=()=>new Promise(resolve=>{done=resolve})
  const old=vault.save(revision(1,1))
  vault.db.write=async()=>{throw Error('blocked')}
  assert.equal(await vault.save(revision(2,2)),true)
  done()
  assert.equal(await old,false)
  assert.equal(vault.slots[0].state.time,2)
  assert.equal(JSON.parse(data.get(SLOT)).state.time,2)
})

test('Chained jumps from cargo restore above the original jump height without permitting arbitrary air saves',()=>{
  for(const [x,z,yaw,run,height] of [
    [1.12,42,-1.57,false,3.9],[3.55,51,1.57,false,3.1],
    [1.3,80.7,-1.57,false,2.8],[-4.6,8,0,true,2.9]
  ]){
    const g=new Game({...fresh(),path:0,job:true,lifted:true,intel:'hack',x,z,yaw,aug:[0,1,0]})
    assert.ok(validState(g.s))
    g.immunity=8
    for(let i=0;i<58;i++){
      if(i===0||i===12)g.jump()
      g.tick(1/30,{...emptyInput(),forward:i<31?1:0,run})
      assert.ok(validState(g.s),'invalid at frame '+i)
    }
    assert.equal(g.air,height)
    assert.equal(g.s.supportY,height)
    g.savePoint()
    const copy=restore(parseSlot(JSON.parse(JSON.stringify(snapshot(g)))),g.opts)
    assert.deepEqual(copy.s,g.s)
    copy.revive()
    assert.equal(copy.air,height)
    for(const bad of [{supportY:height+.01},{supportY:undefined},{x:48},{z:160}]){
      assert.equal(validState({...copy.s,...bad}),false)
    }
    copy.say('travel');copy.decide('row')
    assert.equal(copy.air,0)
    assert.equal(copy.s.supportY,undefined)
    assert.ok(validState(copy.s))
    assert.ok(validState(copy.checkpoint))
  }
})

test('A stale tab retains an exportable run without replacing a newer save in either mirror',async()=>{
  for(const mode of ['both','idb','local']){
    const {vault,data,messages,rows}=bank(revision(22,11),revision(22,11))
    const bytes=x=>new TextEncoder().encode(JSON.stringify(x))
    let writes=0
    vault.db.write=async(name,b,keep,ok,unchanged)=>{
      writes++
      assert.ok(keep)
      if(!unchanged(rows.get(name)))throw Error('Conflict')
      rows.set(name,b)
    }
    await vault.recover()
    const other=revision(193,212)
    if(mode!=='idb')data.set(SLOT,JSON.stringify(other))
    if(mode!=='local')rows.set('auto',bytes(other))
    for(const time of [40,42,45]){
      assert.equal(await vault.save(revision(time,15)),false)
      assert.match(vault.status[0],/Other tab/)
      assert.equal(vault.slots[0].state.time,time)
      assert.equal(JSON.parse(data.get(SLOT)).state.time,193)
      const current=JSON.parse(new TextDecoder().decode(rows.get('auto')))
      assert.equal(current.state.time,mode==='local'?22:193)
    }
    assert.equal(writes,mode==='idb'?1:0)
    assert.equal(messages.filter(x=>x.includes('Another tab')).length,1)
  }
})
test('Writing the same slot twice and saving other slots remain independent',async()=>{
  const {vault,data,rows}=bank(revision(20,16),revision(20,16))
  await vault.recover()
  vault.db.write=async(name,b,keep,ok,unchanged)=>{
    assert.ok(unchanged(rows.get(name)))
    rows.set(name,b)
  }
  for(const t of [24,28,32])assert.ok(await vault.save(revision(t,42)))
  data.set(SLOT,JSON.stringify(revision(40,55)))
  assert.equal(await vault.save(revision(35,61)),false)
  for(let n=1;n<6;n++)assert.ok(await vault.save(revision(35,61),n))
  assert.equal(JSON.parse(data.get(SLOT)).state.time,40)
})
test('Recovery cannot write over another tab while it waits for IndexedDB',async()=>{
  const {vault,data}=bank(revision(21,20),revision(23,21))
  const done=vault.recover()
  data.set(SLOT,JSON.stringify(revision(35,50)))
  await done
  assert.equal(JSON.parse(data.get(SLOT)).state.time,35)
  assert.match(vault.status[0],/Other tab/)
})

test('Two queued saves cannot obscure the newer revision, even during a visibility change',async()=>{
  for(const changedAgain of [false,true]){
    const {vault,data,rows}=bank(revision(24,1),revision(24,1))
    await vault.recover()
    rows.set('auto',new TextEncoder().encode(JSON.stringify(revision(193,2))))
    const checks=[]
    vault.db.write=async(name,b,keep,ok,unchanged)=>{
      await Promise.resolve()
      const allowed=unchanged(rows.get(name))
      checks.push(allowed)
      if(!allowed)throw Error('Conflict')
      rows.set(name,b)
    }
    const pending=[vault.save(revision(44,3)),vault.save(revision(45,4))]
    if(changedAgain)data.set(SLOT,JSON.stringify(revision(200,5)))
    assert.deepEqual(await Promise.all(pending),[false,false])
    assert.deepEqual(checks,[false,false])
    assert.equal(vault.slots[0].state.time,45)
    assert.equal(JSON.parse(data.get(SLOT)).state.time,changedAgain?200:193)
    assert.equal(JSON.parse(new TextDecoder().decode(rows.get('auto'))).state.time,193)
  }
})

test('Damaged enemy values cannot reach matrices or patrol navigation through a v1 import',()=>{
  for(const patch of [{height:1e300},{anchor:{x:1e180,z:2}},{lastX:1e190},
    {blind:-50},{alert:1e220},{stun:1e20},{move:2},{search:1e200}]){
    const damaged=revision(25,51)
    Object.assign(damaged.state.drones[0],patch)
    assert.equal(validState(damaged.state),false)
    const result=inspectSlot(damaged)
    assert.equal(result.repair,'checkpoint only')
    assert.deepEqual(result.value.state,damaged.checkpoint)
    Object.assign(damaged.checkpoint.drones[0],patch)
    assert.equal(inspectSlot(damaged),null)
  }
  const longRun=revision(7200,52)
  Object.assign(longRun.state.drones[2],{ally:true,cooldown:-7000,stride:25000})
  assert.ok(validState(longRun.state))
})

test('A stalled database read cannot block Continue, erase a save or apply a late reply',async()=>{
  for(const delayed of [false,true]){
    const {vault,rows,data,messages}=bank(revision(12,1),revision(240,2))
    const before=data.get(SLOT)
    const read=vault.db.readRaw
    let resume
    vault.db.readRaw=(name,prior)=>name==='auto'&&prior===delayed
      ?new Promise(r=>{resume=r}):read(name,prior)
    assert.equal(await vault.recover(5),true)
    assert.equal(vault.slots[0].state.time,delayed?240:12)
    assert.equal(await vault.save(revision(38,3)),false)
    assert.match(vault.status[0],/Storage busy/)
    assert.equal(messages.length,1)
    assert.match(messages[0],/Export/)
    assert.equal(data.get(SLOT),before)
    const original=rows.get('auto')
    assert.equal(JSON.parse(new TextDecoder().decode(original)).state.time,240)
    resume(original)
    await Promise.resolve()
    assert.equal(vault.slots[0].state.time,38)
    assert.equal(await vault.save(revision(38,4),2),true)
  }
})

// GH-UI-002 preference migration: new profiles get the adaptive defaults, existing profiles keep what they played with.
test('Adaptive HUD preferences migrate existing profiles without overriding explicit choices',async()=>{
  const {parseOptions}=await import('../src/sim/save.ts')
  const fresh=parseOptions(null)
  assert.equal(fresh.autoReload,false)
  assert.equal(fresh.autoSprint,false)
  assert.equal(fresh.size,'large')
  assert.equal(fresh.opacity,.55)
  assert.equal(fresh.labels,false)
  assert.deepEqual(fresh.hudLayout,{})
  const legacy=parseOptions({sensitivity:1.2,leftHand:true})
  assert.equal(legacy.autoReload,true,'profiles saved before the adaptive HUD keep automatic reload')
  assert.equal(legacy.size,'regular')
  assert.equal(legacy.opacity,.82)
  assert.equal(legacy.labels,true)
  assert.equal(legacy.leftHand,true)
  const chosen=parseOptions({size:'compact',opacity:.7,labels:false,autoReload:false})
  assert.equal(chosen.size,'compact')
  assert.equal(chosen.opacity,.7)
  assert.equal(chosen.labels,false)
  assert.equal(chosen.autoReload,false)
  const current=parseOptions({hudVersion:2,autoReload:false,size:'large'})
  assert.equal(current.autoReload,false)
  const again=parseOptions(JSON.parse(JSON.stringify(legacy)))
  assert.equal(again.autoReload,true,'migration is stable once saved again')
  const damaged=parseOptions({hudVersion:2,hudLayout:{jump:{dx:'x',dy:3},fire:{dx:1e9,dy:-1e9,scale:9},'<bad>':{dx:1,dy:1},aim:null},sprintAt:7})
  assert.deepEqual(Object.keys(damaged.hudLayout),['fire'])
  assert.deepEqual(damaged.hudLayout.fire,{dx:2000,dy:-2000,scale:1.5})
  assert.equal(damaged.sprintAt,fresh.sprintAt)
  for(const bad of ['text',42,[1,2]])assert.equal(parseOptions(bad).autoReload,false)
})
