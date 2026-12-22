import assert from 'node:assert/strict'
import {Game,emptyInput,validState} from '../src/sim/game.ts'
import {path,sites,dist,bearing} from '../src/sim/layout.ts'
import {relativePitch} from '../src/sim/encounters.ts'
import {snapshot,parseSlot,restore} from '../src/sim/save.ts'

export function step(g,seconds,control={}){
  const input={...emptyInput(),...control}
  for(let n=0;n<Math.round(seconds*30);n++)g.tick(1/30,input)
}
export function roundTrip(g){
  const raw=JSON.parse(JSON.stringify(snapshot(g)))
  const slot=parseSlot(raw)
  assert.ok(slot,'saved slot should parse')
  assert.deepEqual(slot,raw,'did not fall back to checkpoint')
  return restore(slot,g.opts)
}
// Travel using normal stick movement, collision and the in-game route. No
// teleports, damage suppression or skipping combat/quest triggers.
export function visit(g,key,...replies){
  const s=g.s,site=sites[key]
  assert.equal(g.scene,null,'must leave the last conversation before '+key)
  assert.ok(g.active(key),'inactive '+key)
  const route=path(s,site,s)
  for(const to of route){
    if(g.nearby===key&&dist(s,site)<1.95)break
    for(let i=0;i<20&&dist(s,to)>.085;i++){
      s.yaw=bearing(s,to)
      const input={...emptyInput(),forward:Math.min(1,dist(s,to)*5),run:true}
      g.tick(1/30,input)
      assert.equal(g.scene,null,'interrupted on the way to '+key)
    }
    assert.ok(dist(s,to)<.2,`blocked at ${s.x}, ${s.z} towards ${key} · ${JSON.stringify(to)}`)
  }
  s.yaw=bearing(s,site);s.pitch=0
  assert.equal(g.nearby,key,`${key} from ${s.x},${s.z}${s.high?' high':' low'} tide`)
  g.use()
  for(const answer of replies){
    assert.ok(g.scene,'expected a conversation before '+answer)
    g.decide(answer)
  }
  assert.ok(validState(s),'save after '+key)
}
export function shoot(g,seconds){
  for(let i=0;i<seconds*30&&!g.scene;i++){
    const s=g.s
    const d=g.awake.filter(d=>!d.ally&&g.visible(d)).sort((a,b)=>dist(a,s)-dist(b,s))[0]
    if(d){
      s.yaw=bearing(s,d);s.pitch+=relativePitch(g,d)
    }
    if(s.hp<42&&s.gels)g.heal()
    // GH-UI-002: new profiles reload manually (Auto Reload OFF), so the test player taps reload.
    if(!g.opts.autoReload&&g.ready&&!s.ammo&&!g.reload)g.load()
    g.tick(1/30,{...emptyInput(),shooting:!!d})
  }
}
export function depart(path='cadet',answer='truth'){
  const g=new Game()
  visit(g,'bar',path,answer)
  visit(g,'lift','ride')
  return g
}
export function cross(g){
  visit(g,'call')
  if(g.scene==='intercept'){
    g.decide('fight')
    g.ability('lullaby')
    g.use()
  }
  assert.equal(g.scene,'call')
  g.decide('pylon')
}
export function dock(){
  const g=depart()
  visit(g,'brine','talk')
  visit(g,'pylon','trust')
  visit(g,'warden','turn')
  visit(g,'case','spare','open')
  cross(g)
  visit(g,'dock')
  return g
}
