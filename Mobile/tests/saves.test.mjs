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
