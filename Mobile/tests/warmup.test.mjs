import test from 'node:test'
import assert from 'node:assert/strict'
import {warmup} from '../src/render/warmup.ts'

function context(replies,options={}){
  const stats={frames:0,polls:0,releases:0,flushes:0}
  const fence={}
  const gl={
    SYNC_GPU_COMMANDS_COMPLETE:9,
    TIMEOUT_EXPIRED:13,
    fenceSync(condition,flags){
      assert.equal(condition,9)
      assert.equal(flags,0)
      return options.nullFence?null:fence
    },
    flush(){stats.flushes++},
    isContextLost(){return options.lost},
    clientWaitSync(item,flags,timeout){
      assert.equal(item,fence)
      assert.equal(flags,0)
      assert.equal(timeout,0)
      assert.equal(stats.flushes,1)
      stats.polls++
      assert.ok(stats.frames>=stats.polls,'yield before each nonblocking poll')
      return replies.shift()??this.TIMEOUT_EXPIRED
    },
    deleteSync(item){
      assert.equal(item,fence)
      stats.releases++
    }
  }
  return {stats,gl,frame:async()=>{stats.frames++}}
}
test('Entering the harbor keeps the cover up while the graphics queue is busy',async()=>{
  const {stats,gl,frame}=context([13,13,13,41])
  await warmup(gl,frame)
  assert.deepEqual(stats,{frames:5,polls:4,releases:1,flushes:1})
})
test('A lost context or unavailable fence never traps a player on the loading page',async()=>{
  const missing=context([],{nullFence:true})
  await warmup(missing.gl,missing.frame)
  assert.deepEqual(missing.stats,{frames:2,polls:0,releases:0,flushes:0})
  const lost=context([],{lost:true})
  await warmup(lost.gl,lost.frame)
  assert.deepEqual(lost.stats,{frames:1,polls:0,releases:1,flushes:1})
  const pending=context([])
  await warmup(pending.gl,pending.frame)
  assert.equal(pending.stats.releases,1)
  assert.ok(pending.stats.polls>0&&pending.stats.polls<=120)
})
