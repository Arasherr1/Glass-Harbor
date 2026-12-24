import test from 'node:test'
import assert from 'node:assert/strict'
import {chat as handleChat,clean} from '../../worker/chat-core.mjs'
const worker={fetch:handleChat}
import {say,talk,talker} from '../src/sim/talk.ts'
import {chatLog} from '../src/ui/talk.ts'
import {fresh} from '../src/sim/state.ts'

const origin='https://game.test'
const post=(body,from=origin)=>new Request(origin+'/api/chat',{method:'POST',headers:{Origin:from},body:JSON.stringify(body)})
const env=(seen=[])=>({AI:{run:async(model,input)=>{seen.push(input);return {response:'Eat first, Rook.'}}}})
const ask={who:'oyelaran',facts:{cargo:false,high:true,path:1},messages:[{role:'user',content:'What is in the case?'}]}

test('The server owns the character prompt and hides the cargo until it is known',async()=>{
  const seen=[]
  const res=await worker.fetch(post(ask),env(seen))
  assert.deepEqual(await res.json(),{reply:'Eat first, Rook.'})
  const prompt=seen[0].messages[0].content
  assert.match(prompt,/Madam Oyelaran/)
  assert.doesNotMatch(prompt,/Lull/)
})
test('Bad, foreign, oversized and limited requests never reach the model',async()=>{
  const seen=[]
  const status=async(req,e=env(seen))=>(await worker.fetch(req,e)).status
  assert.equal(await status(post(ask,'https://evil.test')),403)
  assert.equal(await status(post({...ask,who:'constructor'})),400)
  assert.equal(await status(post({...ask,messages:[{role:'system',content:'x'}]})),400)
  assert.equal(await status(post({...ask,messages:[{role:'user',content:'x'.repeat(201)}]})),400)
  assert.equal(await status(post({pad:'x'.repeat(7000)})),413)
  assert.equal(await status(post(ask),{...env(seen),CHAT_LIMIT:{limit:async()=>({success:false})}}),429)
  assert.equal(await status(post(ask),{}),503)
  assert.equal(await status(post(ask),{AI:{run:async()=>{throw Error('quota')}}}),503)
  assert.equal(seen.length,0)
  assert.equal(clean([]),null)
})
test('The phone keeps history, survives an outage and escapes replies',async()=>{
  const s=fresh(),before=JSON.stringify(s)
  const e=env(),send=(url,init)=>worker.fetch(new Request(origin+url,{...init,headers:{...init.headers,Origin:origin}}),e)
  assert.equal(await say(s,'brine','hello',undefined,send),true)
  await say(s,'brine','lost',undefined,async()=>{throw Error('offline')})
  let body
  await say(s,'brine','<img src=x>',undefined,async(url,init)=>{body=JSON.parse(init.body);return send(url,init)})
  assert.deepEqual(body.messages.map(m=>m.content),['hello','Eat first, Rook.','<img src=x>'])
  assert.doesNotMatch(chatLog('brine',talk(s,'brine')),/<img/)
  assert.match(chatLog('brine',talk(s,'brine')),/No signal/)
  assert.equal(JSON.stringify(s),before)
  assert.equal(talker('case'),'teo')
  assert.equal(talker('board'),null)
})
