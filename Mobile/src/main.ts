import {frames,Pacer,Resolution} from './performance.ts'
import './ui/style.css'
import './ui/hud.css'
import {Game} from './sim/game.ts'
import {defaults,gear,ammoTypes} from './sim/data.ts'
import {siteKeys} from './sim/layout.ts'
import {isGig} from './sim/campaign.ts'
import type {State} from './sim/state.ts'
import {Saves} from './storage.ts'
import {PREFS,inspectSlot,parseOptions,snapshot,restore,read,write} from './sim/save.ts'
import type {Slot} from './sim/save.ts'
import {View} from './render/view.ts'
import {citizenWorld} from './net/citizen-world.ts'
import type {CitizenSnapshot,ResidentTopic} from './net/citizen-world.ts'
import {warmup} from './render/warmup.ts'
import {HarborAudio} from './audio.ts'
import {Hud} from './ui/hud.ts'
import {theme,zone,InputDeck} from './ui/input.ts'
import {panel,gate,logo} from './ui/panels.ts'
import type {Confirmation,Panel} from './ui/panels.ts'
import {bindings} from './ui/guide.ts'
import {LayoutEditor} from './ui/layout_editor.ts'
import {chatLog} from './ui/talk.ts'
import {say,talk,talker} from './sim/talk.ts'
import type {Persona} from './sim/talk.ts'

import {gameAddress,mobileBrowser} from './device.ts'
import code from '../art/open-on-phone.svg'

const hints=(navigator as Navigator&{userAgentData?:{mobile?:boolean}}).userAgentData
if(mobileBrowser(navigator.userAgent,navigator.maxTouchPoints,navigator.platform,hints?.mobile))boot()
else{
  const root=document.querySelector<HTMLElement>('#glass-harbor-game')!
  root.dataset.screen='handoff'
  root.innerHTML=`<div class="cover transfer"><div class="rain-veil"></div>
    <div class="brand">${logo}<div class="edition">Lullaby for a Dead Server</div></div>
    <div class="transfer-inner"><img src="${code}" alt="Scan to open Glass Harbor on your phone">
    <div><strong>Play on your phone</strong><p>Scan with your iPhone or Android camera. Open in Safari or Chrome and turn sideways.</p>
    <button class="second" id="copy">Copy game link</button></div></div>
    <span class="transfer-url">${gameAddress.slice(8,-1)}</span></div>`
  document.querySelector<HTMLButtonElement>('#copy')!.onclick=async e=>{
    const button=e.currentTarget as HTMLButtonElement
    try{
      await navigator.clipboard.writeText(gameAddress)
      button.textContent='Link copied'
    }catch{
      const selection=getSelection()
      selection?.selectAllChildren(document.querySelector('.transfer-url')!)
      button.textContent='Copy the address below'
    }
  }
}

function boot(){
const root=document.querySelector<HTMLElement>('#glass-harbor-game')!
const canvas=document.querySelector<HTMLCanvasElement>('#world')!
const menu=document.querySelector<HTMLElement>('#menu')!
const hud=new Hud(document.querySelector<HTMLElement>('#hud')!)
const blocker=document.createElement('section'),info=document.createElement('div')
blocker.id='gate';info.id='toast';info.setAttribute('role','status')
blocker.hidden=info.hidden=true
root.append(blocker,info)
let toastId=0
function toast(line:string){
  info.textContent=line;info.hidden=false
  clearTimeout(toastId)
  toastId=window.setTimeout(()=>info.hidden=true,3200)
}
citizenWorld.onState(state=>{
  clearTimeout(toastId)
  const messages={
    idle:'',
    connecting:'Connecting to the citizen network. Pedestrians are frozen until the server responds.',
    connected:'Citizen network online · 40 agents synchronized.',
    reconnecting:'Reconnecting to the citizen network. Citizen simulation is paused.',
    unavailable:'Citizen network unavailable. Reconnecting… no local AI fallback.'
  } satisfies Record<typeof state,string>
  const message=messages[state]
  if(!message){info.hidden=true;return}
  info.textContent=message;info.hidden=false
  if(state==='connected')toastId=window.setTimeout(()=>info.hidden=true,2600)
})
citizenWorld.onInteraction(result=>{
  if(!inGame||!residentTarget||result.citizenId!==residentTarget.citizenId||!result.interactionId||result.interactionId!==residentInteractionId)return;
  residentPending=false;
  residentInteractionId=null;
  residentRequest++;
  if(!result.ok){
    const messages:Record<string,string>={
      too_far:'Move closer to speak with them.',
      resident_unavailable:'They are too frightened or busy to talk right now.',
      cooldown:'Give them a moment before speaking again.',
      player_identity:'Your resident profile needs to reconnect.',
      interaction_replay:'That interaction could not be verified.',
      player_presence_stale:'The harbor is still locating you. Try again shortly.',
      daily_limit:'You have reached today’s resident conversation limit.'
    };
    residentError=messages[result.code??'']??'The resident could not hear you.';
    if(current==='resident')refresh()
    else game.note('Halo',residentError,2.4);
    return;
  }
  residentTarget={...residentTarget!,name:result.name??residentTarget?.name??'Resident'};
  residentReply=result.line??'Hello.';
  residentTrust=result.trust??residentTrust;
  residentRapport=result.rapport??residentRapport;
  residentRelationshipKnown=typeof result.trust==='number'&&Number.isFinite(result.trust)&&typeof result.rapport==='number'&&Number.isFinite(result.rapport);
  residentError='';
  if(current==='resident')refresh()
  else game.note(result.name??'Resident',result.line??'Hello.',4.5);
})
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches
const prefs=parseOptions(read(PREFS),reduce)
const audio=new HarborAudio()
const vault=new Saves(toast)
const slots=vault.slots
let talkWith:Persona='lull'
let residentTarget:CitizenSnapshot|null=null
let residentReply='',residentError='',residentPending=false,residentTrust=0,residentRapport=0,residentRelationshipKnown=false,residentRequest=0,residentInteractionId:string|null=null
let current:Panel='title',armed='',reason='',busy=false,inGame=false
let confirm:Confirmation={title:'',body:'',label:'',confirm:''}
let game=new Game(undefined,prefs),view:View|null=null
let saveAt=0,blocked=false
const pacer=new Pacer(),resolution=new Resolution()
let openedScene=game.scene
let interruptedDuringLoad=false
const history:Panel[]=[]
const residentState=()=>residentTarget?({
  citizenId:residentTarget.citizenId,name:residentTarget.name,reply:residentReply,
  trust:residentTrust,rapport:residentRapport,pending:residentPending,known:residentRelationshipKnown,error:residentError
}):null
const live=()=>!blocked&&!busy&&current==='play'&&!document.hidden
const input=new InputDeck(hud.touch,()=>game,live,action)
input.onLayoutSettled=rejected=>editor.settle(rejected)
const editor:LayoutEditor=new LayoutEditor(hud.root,hud.touch,layout=>{input.layoutPreview=layout;input.refresh()},
  (save,layout)=>{input.editing=false;if(save){prefs.hudLayout=layout;write(PREFS,prefs)}input.layoutPreview=null;show('settings')})
const fullscreen=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else if(document.fullscreenEnabled)await document.documentElement.requestFullscreen({navigationUI:'hide'})
  }catch{toast('Use your browser’s fullscreen option.')}
}
const low=()=>{
  if(prefs.graphics!=='auto')return prefs.graphics==='low'
  const memory=(navigator as Navigator&{deviceMemory?:number}).deviceMemory
  return (memory!==undefined&&memory<=4)||navigator.hardwareConcurrency<6
}
let pendingResize=true
function setSize(){
  hud.reading=null
  pendingResize=true
}
function draw(world:View,run:Game){
  // setSize clears the WebGL drawing buffer. Resize immediately before a
  // rendered frame so a browser bar or a quality adjustment cannot blank it.
  if(pendingResize){
    world.size(root.clientWidth,root.clientHeight,low(),resolution.ratio)
    pendingResize=false
  }
  world.render(run)
}
function refresh(){
  const node=menu.querySelector('.scroll'),top=node?.scrollTop||0
  const focus=(document.activeElement as HTMLElement|null)?.dataset.act
  menu.innerHTML=panel(current,game,slots,inGame,confirm,armed,reason,vault.status,talkWith,residentState())
  const now=menu.querySelector('.scroll')
  if(now)now.scrollTop=top
  if(focus)menu.querySelector<HTMLButtonElement>(`[data-act="${CSS.escape(focus)}"]`)?.focus({preventScroll:true})
}
function show(name:Panel,saveHistory=true){
  if((name==='title'||name==='failed')&&!inGame)citizenWorld.disconnect()
  if(name==='play'||name==='story'||name==='title'||name==='failed'||name==='loading'||name==='pause')history.length=0
  else if(saveHistory&&current!==name)history.push(current)
  if(name==='story'&&game.scene==='call'&&openedScene!=='call')store(snapshot(game),5)
  current=name;armed='';openedScene=game.scene
  menu.hidden=name==='play'
  hud.root.hidden=!menu.hidden
  root.dataset.screen=name
  input.reset()
  menu.innerHTML=panel(name,game,slots,inGame,confirm,armed,reason,vault.status,talkWith,residentState())
  theme(root,prefs)
  if(name==='play'){
    input.refresh()
    // The GPU may delay the next frame. Reveal a populated HUD with the
    // scene, including after a save change, without a flash of damage UI.
    if(view)hud.render(game,view,input)
    pacer.reset();resolution.reset(true)
  }
}
function checkScreen(){
  // A phone keyboard may shrink the page while typing. Keep the chat usable.
  const typing=current==='chat'&&document.activeElement?.id==='chat-input'&&innerWidth>innerHeight
  const error=typing?null:zone(root).error
  blocked=!!error;blocker.hidden=!blocked
  blocker.innerHTML=error?gate(error):''
  hud.root.inert=menu.inert=blocked
  if(blocked&&busy)interruptedDuringLoad=true
  if(blocked&&current==='play'){save();show('pause')}
  if(!blocked){
    theme(root,prefs)
    input.refresh(true)
    setSize()
  }
}
function store(slot:Slot,index=0){
  void vault.save(slot,index).then(stored=>{
    if(current==='saves')refresh()
    if(!stored)return
    if(index===4)toast('Quick save created.')
    else if(index>0&&index<4)toast('Saved to slot '+index+'.')
  })
}
function save(){
  if(!inGame||busy)return
  store(snapshot(game))
  saveAt=game.s.time
}
function options(){
  write(PREFS,prefs)
  theme(root,prefs)
  audio.settings(prefs)
  input.refresh()
}
function release(){
  if(busy)interruptedDuringLoad=true
  if(current==='play'&&inGame){
    show('pause')
  }else input.reset()
  save()
}
function failed(message:string){
  save()
  reason=message
  busy=false;inGame=false
  show('failed')
}
function connect(next:Game){
  game=next
  citizenWorld.connect(()=>({x:game.s.x,z:game.s.z,high:game.s.high}))
  game.persist=save
  game.sound=(key,pan)=>{
    audio.play(key,game,pan)
    if(key==='hurt'&&prefs.rumble>0&&navigator.vibrate)navigator.vibrate(Math.round(70*prefs.rumble))
  }
}
const nextPaint=()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))
async function launch(slot:Slot|null){
  if(busy)return
  audio.start(prefs);audio.play('open')
  busy=true;interruptedDuringLoad=false
  show('loading')
  await Promise.all([restored,nextPaint()])
  if(blocked||document.hidden){busy=false;show(inGame?'pause':'title');return}
  try{
    if(!view){
      if(!window.WebGL2RenderingContext||!canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})){
        failed('The browser could not start 3D graphics. Your existing saves are still available.');return
      }
      await document.fonts.load('700 24px "Barlow Condensed"')
      view=new View(canvas)
    }
    const next=restore(slot,prefs)
    resolution.reset()
    setSize()
    if(!slot)next.note('Rook','Oyelaran’s at the bar. Drag the stick to walk. Swipe to look.',6)
    next.tick(1/60,{side:0,forward:0,shooting:false,run:false,quiet:false})
    draw(view,next)
    const gl=view.renderer.getContext() as WebGL2RenderingContext
    await warmup(gl)
    if(!busy)return
    if(gl.isContextLost()){
      failed('Graphics memory was reclaimed. Close other tabs and reload.')
      return
    }
    // WebKit can discard a canvas buffer under an opaque loading page.
    // Submit the scene with the HUD in the same paint, using the current size.
    const paused=interruptedDuringLoad||blocked||document.hidden
    if(!paused)draw(view,next)
    connect(next)
    busy=false;inGame=true
    save()
    show(paused?'pause':game.scene?'story':'play')
  }catch(error){
    console.error(error)
    failed('The harbor could not finish loading. Try the Low graphics setting.')
  }
}
function back(){
  if(armed){armed='';refresh();return}
  if(current==='story'){
    if(game.interviewing){game.decide('back');show('story');return}
    if(game.scene&&['end','down','lull'].includes(game.scene))return
    game.decide('back');show('play');return
  }
  if(current==='pause'){audio.start(prefs);show(game.scene?'story':'play');return}
  if(current==='play'){release();return}
  if(history.length)show(history.pop()!,false)
}
function ask(title:string,body:string,label:string,answer:string){
  confirm={title,body,label,confirm:answer}
  show('confirm')
}
function enterTitle(){
  save();inGame=false;show('title')
}
function writeFile(i:number){
  if(!slots[i])return
  download('glass-harbor-'+(i?'slot-'+i:'autosave')+'.json',JSON.stringify(slots[i]),'application/json')
}
function download(name:string,text:string,type:string){
  const href=URL.createObjectURL(new Blob([text],{type}))
  const link=document.createElement('a')
  link.href=href;link.download=name
  document.body.append(link);link.click();link.remove()
  window.setTimeout(()=>URL.revokeObjectURL(href),45000)
}
let incoming:Slot|null=null
function readFile(){
  const input=document.createElement('input')
  input.type='file';input.accept='application/json,.json'
  input.addEventListener('change',async()=>{
    const f=input.files?.[0]
    if(!f)return
    try{
      if(f.size>512000)throw Error('Too large')
      const result=inspectSlot(JSON.parse(await f.text()))
      if(!result)throw Error('Invalid')
      incoming=result.value
      const warning=result.repair?'Partial recovery ('+result.repair+'). Keep the original file. ':''
      ask(result.repair?'Recover this file?':'Load this file?',warning+'This replaces the autosave. Your three manual saves will stay intact.','Load','restore-import')
    }catch{toast('Choose a valid Glass Harbor save file.')}
  })
  input.click()
}
function sendChat(){
  const box=menu.querySelector<HTMLInputElement>('#chat-input')
  if(!box||current!=='chat')return
  const run=game.s,who=talkWith,text=box.value
  if(!text.trim()||talk(run,who).busy)return
  box.value=''
  void say(run,who,text,()=>{
    // Repaint the log alone so the keyboard and a half-typed line stay.
    const log=menu.querySelector('#chat-log')
    if(log&&current==='chat'&&game.s===run&&talkWith===who)log.innerHTML=chatLog(who,talk(run,who))
  })
}
function storyAction(id:string){
  if(id==='retry'||id==='easier'){
    if(id==='easier'){prefs.story=true;prefs.hard=false;options()}
    game.revive()
  }else if(id==='roam'){
    game.scene=null
    game.arrive(.5,5)
    game.reset(game.s)
    game.note('Rook','Back where I started. Different city.',3)
    game.savePoint()
  }else if(id==='rewind')game.rewind()
  else game.decide(id)
  if(game.scene===openedScene&&id!=='ask'&&id!=='return')refresh()
  else show(game.scene?'story':'play')
  save()
}
function action(id:string){
  if(id==='full'){void fullscreen();return}
  if(blocked||busy)return
  if(current!=='failed')audio.start(prefs)
  if(id==='back'){back();return}
  if(id==='home'){enterTitle();return}
  if(id==='chat'||id==='chat-lull'){
    const who=id==='chat'?talker(game.scene):'lull'
    if(who){talkWith=who;show('chat')}
    return
  }
  if(id==='chat-send'){sendChat();return}
  if(id==='resident'){
    const target=citizenWorld.nearestCitizen(game.s.x,game.s.z,2.8)
    if(!target){game.note('Halo','No resident is close enough to talk.',2);return}
    residentTarget=target;residentReply='';residentError='';residentPending=false
    residentRequest++;residentInteractionId=null;residentTrust=0;residentRapport=0;residentRelationshipKnown=false
    show('resident');return
  }
  if(id.startsWith('resident-topic-')){
    const topic=id.slice('resident-topic-'.length) as ResidentTopic
    if(!residentTarget||residentPending)return
    residentPending=true;residentError=''
    const request=++residentRequest
    const interactionId=citizenWorld.requestResidentInteraction(residentTarget.citizenId,topic)
    if(!interactionId){
      residentPending=false
      residentError='The citizen network is reconnecting. Try again shortly.'
    }else{
      residentInteractionId=interactionId
      window.setTimeout(()=>{
        if(!residentPending||residentRequest!==request||residentInteractionId!==interactionId)return
        residentPending=false;residentInteractionId=null
        residentError='No reply yet. Check the connection and try again.'
        if(current==='resident')refresh()
      },9_000)
    }
    refresh();return
  }
  if(current==='story'){storyAction(id);return}
  if(id==='pause'){release();return}
  if(id==='face'){input.action('face');return}
  if(id==='equipment'){show('equipment');return}
  if(id==='layout-editor'){
    current='settings';menu.hidden=true;hud.root.hidden=false;root.dataset.screen='editor'
    input.refresh()
    input.editing=true;input.refresh()
    editor.show(prefs.hudLayout)
    return
  }
  if(id.startsWith('equip-')){game.switchWeapon(id.slice(6) as typeof gear[number]);refresh();return}
  if(id.startsWith('round-')){game.setAmmo(id.slice(6) as typeof ammoTypes[number]);refresh();return}
  if(id.startsWith('power-')){
    // Use the ability in play, then return so its effect is visible.
    const key=id.slice(6)
    show('play')
    input.action(key,'tap')
    if(['sprint','crouch','aim','fire','halo_scan'].includes(key))input.action(key,'end')
    return
  }
  if(id==='heal'){
    if(game.s.hp>=100||!game.s.gels)game.note('Halo',game.s.hp>=100?'Health full.':'Out of gel. Visit the chem clinic.',1.8)
    else game.heal()
    if(current==='pause')refresh()
    return
  }
  if(id==='confirm'){action(confirm.confirm);return}
  if(id==='start'||id==='fresh'){
    if(id==='fresh')void launch(null)
    else void restored.then(()=>{if(current==='title'&&!busy)void launch(slots[0])})
    return
  }
  if(id==='new'){ask('New game?','Starting over replaces the autosave. Manual saves are kept.','Start over','fresh');return}
  if(id==='reopen'){prefs.graphics='low';options();location.reload();return}
  if(id==='checkpoint'){ask('Return to checkpoint?','Progress since your last checkpoint will be lost.','Retry','retry');return}
  if(id==='retry'){game.revive();save();show('play');return}
  if(id==='import'){readFile();return}
  if(id==='start-report'){
    if(frames.samples)ask('Start a new recording?','This clears your current frame report. Export a copy first to keep it.','Start','replace-report')
    else{frames.start(low());refresh()}
    return
  }
  if(id==='replace-report'){frames.start(low());back();return}
  if(id==='stop-report'){frames.stop();refresh();return}
  if(id==='download-report'){download('glass-harbor-'+frames.tier.toLowerCase()+'-frames.csv',frames.csv(),'text/csv');return}
  if(id==='protect'){void vault.protect();return}
  if(id==='quick'&&inGame){store(snapshot(game),4);refresh();return}
  if(id==='restore-import'&&incoming){void launch(incoming);incoming=null;return}
  if(id.startsWith('export-')){writeFile(Number(id.slice(7)));return}
  if(id.startsWith('save-')&&inGame){
    const i=Number(id.slice(5))
    if(slots[i])ask('Overwrite save '+i+'?','The current game will replace the old save in this slot.','Overwrite','write-'+i)
    else{store(snapshot(game),i);refresh()}
    return
  }
  if(id.startsWith('write-')&&inGame){store(snapshot(game),Number(id.slice(6)));back();return}
  if(id.startsWith('load-')){
    const n=id.slice(5)
    if(!inGame&&n==='0')void launch(slots[0])
    else ask('Load this save?','This replaces the current autosave. Manual saves are kept.','Load','restore-'+n)
    return
  }
  if(id.startsWith('restore-')){const slot=slots[Number(id.slice(8))];if(slot)void launch(slot);return}
  if(id.startsWith('track-')){
    const pin=id.slice(6) as State['pin']
    if(pin&&!isGig(pin)&&!siteKeys.includes(pin))return
    game.s.pin=pin;game.murmur=12;game.routeDelay=0
    game.note('Journal',game.objective().title+' · '+game.objective().text,3)
    save();show('play');game.face();return
  }
  if(id==='sound')id='option-sound'
  if(id.startsWith('option-')){
    const key=id.slice(7) as keyof typeof prefs
    if(key==='gyro'){
      if(prefs.gyro){input.motion.disable();prefs.gyro=false}
      else{
        void input.motion.enable().then(ok=>{
          if(ok===null)return
          prefs.gyro=ok;options();refresh()
          if(!ok)toast('Motion aiming needs a secure page and motion permission.')
        });return
      }
    }else if(typeof prefs[key]==='boolean')Object.assign(prefs,{[key]:!prefs[key]})
    if(key==='sound'){
      if(prefs.sound)audio.start(prefs)
      else audio.stop()
    }
    options();refresh();return
  }
  if(id.startsWith('bind-')){armed=id.slice(5);refresh();return}
  if(id==='defaults'){
    input.motion.disable()
    frames.stop()
    Object.assign(prefs,defaults,{keys:{},still:reduce})
    resolution.reset();options();setSize();refresh();return
  }
  if(['map','journal','guide','settings','keys','saves','credits','performance'].includes(id)){
    if(live()){release()}
    audio.play('open')
    show(id as Panel)
  }
}

function listen(e:Event){
  const el=(e.target as Element)?.closest<HTMLButtonElement>('button[data-act]')
  if(el&&!el.disabled)action(el.dataset.act!)
}
for(const el of [blocker,menu,hud.root])el.addEventListener('click',listen)
menu.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&(e.target as Element).id==='chat-input'){e.preventDefault();sendChat()}
})
menu.addEventListener('input',e=>{
  const el=e.target as HTMLSelectElement|HTMLInputElement
  const key=el.dataset?.setting
  if(!key)return
  if(key==='mode'){
    prefs.hard=el.value==='hard';prefs.story=el.value==='story'
  }else if(key in prefs){
    const field=key as keyof typeof prefs
    if(typeof prefs[field]==='number'){
      Object.assign(prefs,{[key]:Number(el.value)})
      if(el.nextElementSibling)el.nextElementSibling.textContent=String(Number(el.value))
    }else Object.assign(prefs,{[key]:el.value})
    if(key==='graphics'){frames.stop();resolution.reset();setSize()}
  }
  write(PREFS,prefs);theme(root,prefs);audio.settings(prefs)
})
window.addEventListener('keydown',e=>{
  if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return
  if(armed){
    e.preventDefault()
    if(e.key!=='Escape'){
      if(!/^[a-zA-Z0-9]+$/.test(e.code)||e.code.startsWith('Arrow')||['Tab','Enter','F5','F11','F12'].includes(e.code)){
        toast('Choose a letter, number, Shift or Space.');return
      }
      const remap={...bindings,...prefs.keys}
      const conflict=Object.keys(remap).find(k=>remap[k]===e.code)
      if(conflict)prefs.keys[conflict]=remap[armed]
      prefs.keys[armed]=e.code;options()
    }
    armed='';refresh();return
  }
  if(e.key==='Escape'){e.preventDefault();action('back')}
  else if(e.key==='Enter'&&current==='title'&&!(document.activeElement instanceof HTMLButtonElement))action('start')
})
window.addEventListener('resize',checkScreen)
window.addEventListener('orientationchange',()=>{release();checkScreen()})
document.addEventListener('fullscreenchange',()=>{
  checkScreen()
  if(current==='pause'||current==='title')refresh()
})
window.addEventListener('blur',()=>{release();audio.stop()})
window.addEventListener('pagehide',()=>{release();audio.stop()})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){release();audio.stop()}else checkScreen()
})
document.addEventListener('pointerdown',()=>{if(audio.ctx&&audio.ctx.state!=='running')audio.start(prefs)},{passive:true})
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();failed('Graphics memory was reclaimed. Close other tabs, then reload. Your last save is available below.')
})
function frame(now:number){
  requestAnimationFrame(frame)
  if(document.hidden||busy||blocked)return
  const pad=input.gamepad()
  audio.step(game,live())
  if(!live())return
  if(game.scene){show('story');return}
  if(!view)return
  const elapsed=pacer.advance(now)
  if(elapsed===null)return
  const dt=Math.min(.125,elapsed/1000)
  try{
    game.tick(dt,input.poll(dt,pad))
    if(game.scene){show('story');return}
    draw(view,game)
    if(frames.running)frames.sample(elapsed,view.renderer.info.render.calls)
    hud.render(game,view,input)
  }catch(error){
    console.error(error);failed('The game stopped while drawing the harbor. A copy of your run is available in Save files.');return
  }
  if(game.s.time-saveAt>=10||game.s.time<saveAt)save()
  if(resolution.adjust(elapsed,view.fast))setSize()
}
show('title')
const restored=vault.recover().then(changed=>{
  if(changed&&(current==='title'||current==='saves'))refresh()
})
checkScreen()
requestAnimationFrame(frame)
if(import.meta.env.DEV){
  Object.assign(window,{harbor:{get game(){return game},get view(){return view},get panel(){return current},input,action,save,show}})
}
if(import.meta.env.PROD&&location.protocol!=='file:'){
  const manifest=document.createElement('link')
  manifest.rel='manifest';manifest.href='./manifest.webmanifest';document.head.append(manifest)
  const icon=document.createElement('link')
  icon.rel='apple-touch-icon';icon.href='./gh-192.png';document.head.append(icon)
  if('serviceWorker'in navigator)void navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{})
}

}
