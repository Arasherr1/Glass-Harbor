import test from 'node:test'
import assert from 'node:assert/strict'
import {conversations,exchange} from '../src/sim/contacts.ts'
import {Game,validState} from '../src/sim/game.ts'
import {story} from '../src/ui/story.ts'
import {journal} from '../src/ui/chart.ts'
import {visit,roundTrip} from './helpers.mjs'

test('Three backgrounds provide unique questions and answers for every recorded contact.',()=>{
  const questions=new Set(),answers=new Set()
  const g=new Game()
  assert.equal(exchange('toString',1),null)
  assert.equal(exchange('bar',-1),null)
  for(const key of Object.keys(conversations)){
    for(let i=0;i<3;i++){
      g.s.path=i
      g.say(key)
      const [q,a]=exchange(key,i)
      assert.ok(story(g).includes(q),key)
      assert.ok(!story(g).includes(a))
      assert.ok((story(g).match(/class="choice"/g)||[]).length<=4,key)
      g.decide('ask')
      assert.ok(story(g).includes(a),key)
      g.decide('return')
      questions.add(q)
      answers.add(a)
    }
  }
  assert.equal(questions.size,51);assert.equal(answers.size,51)
})
test('Asking Rook’s question once adds a journal entry, with no commitment or repeat XP.',()=>{
  let g=new Game()
  visit(g,'bar','union')
  g.decide('ask')
  assert.equal(g.s.xp,15)
  g.decide('truth')
  assert.equal(g.s.job,false)
  g.decide('return')
  g.decide('ask')
  g.decide('return')
  g.decide('lie')
  assert.equal(g.s.truth,false)
  assert.equal(g.s.xp,75)
  g=roundTrip(g)
  assert.deepEqual(g.s.heard,['bar'])
  assert.ok(journal(g).includes('strike kitchen'))
  for(const heard of [['__proto__'],['bar','bar'],[12],null]){
    assert.equal(validState({...g.s,heard}),false)
  }
})

import {ambient,after,radio} from '../src/sim/radio.ts'
import {dock,shoot} from './helpers.mjs'

test('Eight neighbourhoods and three epilogues have 120 distinct local messages.',()=>{
  const lines=[...Object.values(ambient),...Object.values(after)].flat()
  assert.equal(lines.length,120)
  assert.equal(new Set(lines.map(([who,line])=>line)).size,120)
  const g=new Game()
  Object.assign(g.s,{path:2,job:true,x:0,z:105})
  for(let i=0;i<13;i++){
    g.s.time+=23;g.notice=null;radio(g)
    assert.ok(g.notice)
    assert.notEqual(g.notice.who,'Lull')
  }
})
test('Every ending changes the conversation back at the bar. The last visit is saved.',()=>{
  const lines=[]
  for(const ending of ['deliver','destroy','free']){
    let g=dock()
    g.decide(ending)
    if(ending==='deliver')visit(g,'exit')
    else{
      g.switchWeapon('rattle');g.setAmmo('shock')
      shoot(g,123)
    }
    assert.equal(g.scene,'end')
    g=roundTrip(g)
    g.reset({...g.s,x:.5,z:5,yaw:0,pitch:0})
    assert.equal(g.objective().key,'bar')
    visit(g,'bar')
    assert.equal(g.scene,'aftermath')
    lines.push(story(g))
    g.decide('stay')
    assert.equal(g.s.debriefed,true)
    assert.equal(roundTrip(g).objective().key,'exit')
  }
  assert.equal(new Set(lines).size,3)
})
