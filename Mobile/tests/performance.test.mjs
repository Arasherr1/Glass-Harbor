import test from 'node:test'
import assert from 'node:assert/strict'
import {Frames,Pacer,Resolution} from '../src/performance.ts'

test('Local opt-in captures real intervals across menus and excludes the pause',()=>{
  const f=new Frames()
  f.sample(99,111)
  assert.equal(f.summary(),'')
  f.start(true)
  f.sample(0,88)
  f.sample(20,97)
  f.sample(30,80)
  f.sample(0,70) // resumed with a fresh timing origin
  f.sample(60,92)
  f.stop()
  f.sample(33,94)
  assert.equal(f.csv(),'frame_ms,draw_calls\n20.000000,88\n30.000000,97\n60.000000,70\n')
  assert.match(f.summary(),/27.3 FPS · 1% low 16.7 FPS · p99 60.0 ms · 1 over 50 ms · 97 peak draw calls/)
})
test('Frame captures are bounded, restartable, and use nearest rank and mean of slowest 1%',()=>{
  const f=new Frames()
  f.start(false)
  f.sample(0,188)
  for(let i=0;i<198;i++)f.sample(20,90)
  f.sample(40,122)
  f.sample(50,122)
  assert.match(f.summary(),/Medium.*1% low 22.2 FPS · p99 20.0 ms · 0 over/)
  f.start(true)
  assert.equal(f.samples,0)
  for(let i=0;i<=54000;i++)f.sample(1000/30,105)
  assert.equal(f.running,true)
  assert.equal(f.samples,54000)
  assert.match(f.summary(),/Low · 1800.0 s/)
  for(let i=0;i<8000;i++)f.sample(1000/30,105)
  assert.equal(f.running,false)
  assert.equal(f.samples,60000)
  assert.match(f.summary(),/Low · 2000.0 s/)
})

test('A steady 60, 90 or 120 Hz stream schedules 30 frames per second with accurate gaps',()=>{
  for(const hz of [60,90,120]){
    const timer=new Pacer(),times=[]
    for(let i=0;i<120*hz;i++){
      const elapsed=timer.advance(i*1000/hz)
      if(elapsed!==null)times.push(elapsed)
    }
    assert.equal(times.length,3600)
    assert.equal(times[0],0)
    assert.ok(times.slice(1).every(t=>Math.abs(t-1000/30)<.001))
    assert.ok(timer.advance(121000)>1000)
    assert.equal(timer.advance(121010),null)
    timer.reset()
    assert.equal(timer.advance(180000),0)
  }
})

test('Resolution reacts to sustained p99 misses, respects tier floors and avoids isolated spikes',()=>{
  for(const low of [true,false]){
    const r=new Resolution()
    for(let i=0;i<360;i++)assert.equal(r.adjust(i%40===0?110:33,low),false)
    assert.equal(r.ratio,1)
    for(let i=0;i<12;i++)r.adjust(41,low)
    assert.equal(r.ratio,.9)
    for(let i=0;i<500;i++)r.adjust(75,low)
    const floor=low?.7:.75
    assert.equal(r.ratio,floor)
    r.reset(true)
    for(let i=0;i<314;i++)r.adjust(33.4,low)
    assert.equal(r.ratio,floor)
    assert.equal(r.adjust(33.4,low),true)
    assert.ok(Math.abs(r.ratio-floor-.1)<1e-5)
    r.reset()
    assert.equal(r.ratio,1)
  }
})
