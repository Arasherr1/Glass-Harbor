import test from 'node:test'
import assert from 'node:assert/strict'
import {MotionLook} from '../../Web/Phone/motion.mjs'

function harness(){
  const turns=[],requests=[]
  let playing=true
  globalThis.isSecureContext=true
  globalThis.window=new EventTarget()
  globalThis.screen={orientation:{angle:90}}
  globalThis.document=new EventTarget()
  window.DeviceMotionEvent={requestPermission:()=>new Promise(done=>requests.push(done))}
  const motion=new MotionLook((x,y)=>turns.push([x,y]),()=>playing)
  const sample=(timeStamp,beta=12,gamma=10)=>{
    const e=new Event('devicemotion')
    Object.defineProperties(e,{timeStamp:{value:timeStamp},rotationRate:{value:{beta,gamma}}})
    window.dispatchEvent(e)
  }
  return {motion,turns,requests,sample,live:on=>playing=on}
}
test('Reset during the OS prompt discards that request even if granted later',async()=>{
  const {motion,turns,requests,sample}=harness()
  const ready=motion.enable()
  motion.disable()
  requests[0]('granted')
  await ready
  sample(100);sample(116)
  assert.deepEqual(turns,[])
  assert.ok(!motion.listeners)
})
test('Overlapping permission prompts never leave a second motion handler',async()=>{
  const {motion,turns,requests,sample}=harness()
  const a=motion.enable(),b=motion.enable()
  requests[1]('granted');assert.equal(await b,true)
  requests[0]('granted');assert.equal(await a,null)
  sample(100);sample(116)
  assert.equal(turns.length,1)
  motion.disable()
  sample(132);sample(149)
  assert.equal(turns.length,1)
})
test('Both landscape rotations, pause, sensor jitter and missing samples leave aim finite',async()=>{
  const {motion,turns,requests,sample,live}=harness()
  const ready=motion.enable();requests[0]('granted')
  assert.equal(await ready,true)
  sample(10);sample(26)
  assert.ok(turns[0].every(x=>x<0))
  screen.orientation.angle=270
  window.dispatchEvent(new Event('orientationchange'))
  sample(42);sample(58)
  assert.ok(turns[1].every(x=>x>0))
  live(false);sample(74);live(true);sample(90)
  sample(106,.23,.15);sample(122,NaN)
  sample(1900);sample(NaN);sample(2020);sample(2220)
  assert.equal(turns.length,2)
  motion.disable()
})
