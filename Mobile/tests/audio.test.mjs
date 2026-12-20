import test from 'node:test'
import assert from 'node:assert/strict'
import {HarborAudio} from '../src/audio.ts'
import {Game} from '../src/sim/game.ts'
import {hostiles} from '../src/sim/encounters.ts'

// Deterministic interruption and routing observations. Real Web Audio startup,
// suspend and recreation run in lifecycle_browser.py.
const param=()=>({
  value:0,cancelScheduledValues(){},
  setValueAtTime(n){this.value=n},
  setTargetAtTime(n){this.value=n},
  linearRampToValueAtTime(n){this.value=n},
  exponentialRampToValueAtTime(n){this.value=n}
})
class Node {
  gain=param();frequency=param();pan=param()
  connected=false
  connect(target){this.connected=true;return target}
  disconnect(){this.connected=false}
  start(){this.started=true}
  stop(){assert.ok(this.started);this.stopped=true}
}
class Context {
  currentTime=0;sampleRate=8000;destination=new Node()
  state='suspended'
  sources=[];panners=[]
  async suspend(){this.state='suspended'}
  async resume(){this.state='running'}
  async close(){this.state='closed'}
  createGain(){return new Node()}
  createDynamicsCompressor(){return Object.assign(new Node(),{threshold:param(),knee:param(),ratio:param()})}
  createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)}}
  createBiquadFilter(){return new Node()}
  createBufferSource(){const n=new Node();this.sources.push(n);return n}
  createOscillator(){return this.createBufferSource()}
  createStereoPanner(){const n=new Node();this.panners.push(n);return n}
}
globalThis.AudioContext=Context
globalThis.document={hidden:false}

test('No autoplay, queued shots during a call, or stale voices on resume',async()=>{
  const game=new Game(),a=new HarborAudio()
  a.start({...game.opts,sound:false})
  assert.equal(a.ctx,null)
  document.hidden=true;a.start(game.opts);document.hidden=false
  assert.equal(a.ctx,null)
  a.start(game.opts)
  const c=a.ctx
  a.play('shotgun')
  assert.equal(c.sources.length,6)
  c.state='interrupted';c.onstatechange()
  assert.ok(c.sources.slice(1).every(s=>!s.connected&&s.stopped))
  assert.ok(c.sources[0].connected,'rain source reused')
  a.play('shotgun');a.step(game,true)
  assert.equal(c.sources.length,6)
  a.start(game.opts);a.play('jump')
  assert.equal(c.sources.length,7)
  a.stop()
  assert.equal(c.state,'suspended')
  assert.equal(a.master.gain.value,0)
  await c.resume();c.onstatechange()
  assert.equal(c.state,'suspended','a delayed resume after blur cannot start sound')
  await c.close()
  a.play('reload');a.settings(game.opts)
  assert.equal(c.sources.length,7)
  a.start(game.opts)
  assert.notEqual(a.ctx,c)
  assert.equal(a.ctx.state,'running')
  assert.equal(a.ctx.sources.length,1)
})
test('Raised metal, shelter and exposed road have distinct footfalls and rain cutoff',()=>{
  const a=new HarborAudio(),game=new Game()
  a.start(game.opts)
  const c=a.ctx
  for(const [x,z,cutoff,count] of [[0,5,3200,2],[0,80,760,1],[-23,72,760,1],[0,109,3200,2]]){
    Object.assign(game.s,{x,z})
    c.currentTime+=1
    a.step(game,true)
    assert.equal(a.low.frequency.value,cutoff)
    const before=c.sources.length
    a.play('step',game)
    assert.equal(c.sources.length-before,count)
    if(z===109)assert.equal(c.sources.at(-1).type,'triangle')
    for(const s of c.sources.slice(before)){
      s.onended()
      assert.equal(s.connected,false)
    }
  }
  assert.ok(c.panners.every(n=>!n.connected))
})
test('Charge warning follows the shooter and overlapping warnings share one cue',()=>{
  const game=new Game(),a=new HarborAudio(),s=game.s
  s.job=true
  const guard=s.drones.find(d=>d.id===10)
  s.drones=[guard]
  game.sound=(key,pan)=>a.play(key,game,pan)
  a.start(game.opts)
  const c=a.ctx
  for(const dir of [-1,1]){
    Object.assign(guard,{x:dir*1.4,z:5,alert:1,cooldown:.56})
    hostiles(game,.03)
    assert.equal(Math.sign(c.panners.at(-1).pan.value),dir)
    const count=c.sources.length
    a.play('warn',game,dir*.6)
    assert.equal(c.sources.length,count)
    c.currentTime+=1
  }
  assert.equal(c.sources.length,5)
  a.settings({...game.opts,mono:true})
  assert.equal(a.master.channelCount,1)
})
