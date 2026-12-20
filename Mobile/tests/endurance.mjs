// Run with node tests/endurance.mjs. These are fixed simulation steps,
// separate from a real-time browser traversal or a physical phone test.
import assert from 'node:assert/strict'
import {dock,visit,shoot,roundTrip} from './helpers.mjs'
import {emptyInput} from '../src/sim/game.ts'
import {gear,ammoTypes} from '../src/sim/data.ts'
import {snapshot,inspectSlot} from '../src/sim/save.ts'
import {path,bearing,sites,dist,angle} from '../src/sim/layout.ts'

function postgame(ending){
  let game=dock()
  game.decide(ending)
  if(ending==='deliver')visit(game,'exit')
  else{
    game.switchWeapon('rattle')
    game.setAmmo('shock')
    shoot(game,123)
  }
  assert.equal(game.scene,'end')
  game=roundTrip(game)
  // Follow the same return-to-district action as the ending screen.
  game.scene=null
  game.arrive(.5,5)
  game.reset(game.s)
  game.savePoint()
  visit(game,'bar','stay')
  game.opts.story=true
  game.opts.detection=.25
  return game
}

function traverse(ending){
  let game=postgame(ending)
  const input=emptyInput()
  const targets=[sites.exit,sites.bar]
  let high=game.s.high,changes=0,arrivals=0,retries=0,travel=0,checks=0,resumes=0
  let route=[]
  const ticks=30*60*30
  for(let i=0;i<ticks;){
    if(game.scene==='down'){
      game.revive()
      retries++
      route=[]
    }
    assert.equal(game.scene,null)
    const s=game.s,goal=targets[arrivals%2]
    if(dist(s,goal)<2.4){
      arrivals++
      route=[]
      continue
    }
    if(!route.length||i%150===0)route=path(s,goal,s)
    while(route.length&&dist(s,route[0])<.15)route.shift()
    const point=route[0]??goal
    game.setLook(angle(bearing(s,point)-s.yaw),-s.pitch)
    const before={x:s.x,z:s.z}
    if(i%180===0){
      game.switchWeapon(gear[(i/180)%gear.length])
      game.setAmmo(ammoTypes[Math.floor(i/180)%3])
    }
    if(i%241===0)game.jump()
    if(i%600===0)game.pulse()
    if(i%155===0)game.hack('blind')
    if(i%111===0)game.heal()
    input.forward=Math.min(1,dist(s,point)*5)
    input.shooting=i%120<15
    input.quiet=i%432<25
    input.run=!input.quiet
    game.tick(1/30,input)
    travel+=dist(s,before)
    if(high!==s.high){changes++;high=s.high;route=[]}
    // Check a file-shaped snapshot every ten seconds, including saves made
    // in motion. Reload into a fresh Game once per simulated minute.
    if(i%300===72){
      const slot=inspectSlot(JSON.parse(JSON.stringify(snapshot(game))))
      assert.equal(slot?.repair,null,`${ending} save at step ${i} at ${s.x},${s.z}`)
      assert.equal(slot.value.state.ending,ending)
      assert.equal(slot.value.state.debriefed,true)
      checks++
      if(i%1800===72){
        game=roundTrip(game)
        assert.equal(game.s.ending,ending)
        resumes++
        route=[]
      }
    }
    i++
  }
  assert.equal(checks,180)
  assert.equal(resumes,30)
  assert.ok(changes>=2,'Both tide transitions must be exercised')
  assert.ok(arrivals>=60&&travel>=9000,'A traversal stopped making progress')
  assert.ok(game.s.complete&&game.s.debriefed)
  assert.equal(roundTrip(game).s.ending,ending)
  console.log(ending,{ticks,arrivals,metres:Math.round(travel),changes,retries,checks,resumes})
}

for(const ending of ['deliver','destroy','free'])traverse(ending)
