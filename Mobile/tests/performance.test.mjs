import test from 'node:test'
import assert from 'node:assert/strict'
import {Frames} from '../src/performance.ts'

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
  for(let i=0;i<48000;i++)f.sample(1000/30,105)
  assert.equal(f.running,false)
  assert.equal(f.samples,36000)
  assert.match(f.summary(),/Low · 1200.0 s/)
})
