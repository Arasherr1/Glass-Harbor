import {TouchDeck,appearance,boundsFor} from '../../../Web/Phone/controls.mjs'
import {MotionLook} from '../../../Web/Phone/motion.mjs'
import spec from '../../.generated/touch.json'
import {Game,emptyInput} from '../sim/game.ts'
import {ammoTypes,gear} from '../sim/data.ts'
import {citizenWorld} from '../net/citizen-world.ts'
import type {Options} from '../sim/data.ts'
import {bindings} from './guide.ts'
import {Radial} from './radial.ts'
import type {RadialKind} from './radial.ts'

export const zone=(root:HTMLElement)=>boundsFor(root,spec)
function prefs(o:Options){
  return {
    size:o.size,left:o.leftHand,opacity:o.opacity,labels:o.labels,highContrast:o.contrast,
    deadZone:o.deadZone,vision:o.vision,uiScale:o.uiScale,rtl:o.rtl,
    toggles:[o.aimToggle?'aim':'',o.crouchToggle?'crouch':'',o.sprintToggle?'sprint':''].filter(Boolean)
  }
}
export function theme(root:HTMLElement,o:Options){
  appearance(root,prefs(o),zone(root))
  root.classList.toggle('still',o.still)
  root.style.setProperty('--subs',spec.subtitles[o.subs]+'px')
  root.style.setProperty('--backing',String(o.subtitleOpacity))
}
export class InputDeck{
  pad:TouchDeck
  input=emptyInput()
  pressed=new Set<string>()
  motion:MotionLook
  buttons:boolean[]=[]
  hold=0;holding=false;skip=false
  controller=false
  lane={left:0,right:0,top:0,bottom:0,safeLeft:0,safeRight:0}
  constructor(publicRoot:HTMLElement,getGame:()=>Game,live:()=>boolean,select:(name:string)=>void){
    this.getGame=getGame;this.live=live;this.select=select
    this.touch=publicRoot
    this.pad=new TouchDeck(publicRoot,spec,e=>this.action(e.action,e.phase,e.x,e.y),prefs(getGame().opts))
    Object.assign(this.pad,{freeLook:true,adaptive:true})
    this.radial=new Radial(publicRoot.parentElement!,()=>this.getGame(),(kind,key)=>this.radialChoice(kind,key))
    this.motion=new MotionLook((x,y)=>getGame().setLook(x,y),live)
    this.refresh()
    const area=publicRoot.parentElement!
    area.addEventListener('contextmenu',e=>e.preventDefault())
    publicRoot.addEventListener('pointerdown',e=>this.holdStart(e),{capture:true})
    publicRoot.addEventListener('pointermove',e=>this.holdMove(e),{capture:true})
    for(const t of ['pointerup','pointercancel'])publicRoot.addEventListener(t,e=>this.holdEnd(e as PointerEvent),{capture:true})
    // Manual sprint gesture: push the stick fully up and hold it there briefly.
    publicRoot.addEventListener('pointerup',()=>queueMicrotask(()=>{if(this.stickUpAt)this.stickUpEnd()}),{capture:true})
    publicRoot.addEventListener('pointercancel',()=>{this.stickUpAt=0},{capture:true})
    // Tapping the ammo counter reloads. The status row sits above the touch layer.
    area.addEventListener('pointerdown',e=>{
      const gun=(e.target as Element).closest?.('.gun[data-act]')
      if(gun&&this.live()){e.stopPropagation();this.getGame().load()}
    },{capture:true})
    // The "Use · …" caption looks tappable, so it works like the Use button.
    area.addEventListener('pointerdown',e=>{
      const prompt=(e.target as Element).closest?.('#prompt') as HTMLElement|null
      if(!prompt||!this.live())return
      e.stopPropagation();prompt.setPointerCapture(e.pointerId)
      prompt.onpointerup=prompt.onpointercancel=()=>this.action('interact','end')
      this.action('interact','start')
    },{capture:true})
    window.addEventListener('keydown',e=>this.key(e,true))
    window.addEventListener('keyup',e=>this.key(e,false))
    window.addEventListener('gamepadconnected',()=>this.controller=true)
    window.addEventListener('gamepaddisconnected',()=>{this.buttons=[];this.reset()})
  }
  touch:HTMLElement
  private useTarget(){
    const g=this.getGame();
    // Campaign devices and story interactions retain priority. A nearby
    // resident is the online fallback for the same physical Use control.
    if(g.nearby){g.use();return;}
    const resident=citizenWorld.nearestCitizen(g.s.x,g.s.z,2.8);
    if(resident){
      if(!citizenWorld.requestResidentInteraction(resident.citizenId,'greet')){
        g.note('Halo','The citizen network is reconnecting. Try again shortly.',2);
      }
      return;
    }
    g.use();
  }
  getGame:()=>Game
  live:()=>boolean
  select:(name:string)=>void
  refresh(resize=false){
    queueMicrotask(()=>this.adapt())
    this.pad.prefs={...this.pad.prefs,...prefs(this.getGame().opts)}
    if(resize)this.pad.refit()
    else this.pad.render()
    // Captions and prompts share the safe corridor between the two thumbs.
    const look=this.touch.querySelector<HTMLElement>('.touch-look')
    if(look){
      const center=look.offsetLeft+look.offsetWidth/2
      const hud=this.touch.parentElement!
      const area=zone(this.touch)
      this.lane={left:look.offsetLeft,right:look.offsetLeft+look.offsetWidth,
        top:look.offsetTop,bottom:area.top+area.height,safeLeft:area.left,safeRight:area.left+area.width}
      hud.classList.toggle('narrow-lane',look.offsetWidth<265)
      hud.style.setProperty('--look-center',center+'px')
      hud.style.setProperty('--look-width',look.offsetWidth+'px')
    }
  }
  reset(){
    if(this.pad.deck==='scan'){
      const g=this.getGame()
      g.scan=0;g.zoomed=g.thermal=false
    }
    this.pad.reset()
    this.radial?.close();this.holdCancel();this.stickSprint=false;this.suppressTap=false;this.stickUpAt=0
    this.pressed.clear();this.input=emptyInput();this.hold=0;this.holding=false;this.skip=false
  }
  key(e:KeyboardEvent,start:boolean){
    if(e.metaKey||e.ctrlKey||e.altKey||!this.live())return
    const bound=Object.entries({...bindings,...this.getGame().opts.keys}).find(([,code])=>code===e.code)?.[0]??e.code
    if(!(bound in bindings)&&!bound.startsWith('Arrow'))return
    e.preventDefault()
    if(e.repeat)return
    if(start)this.pressed.add(bound)
    else this.pressed.delete(bound)
    this.action(bound,start?'start':'end')
  }
  action(key:string,phase='tap',x=0,y=0){
    if(!this.live())return
    const g=this.getGame(),i=this.input,on=phase!=='end'
    switch(key){
      case 'move':{
        i.side=x;i.forward=y
        const up=y>=.96&&Math.abs(x)<.35
        if(up&&!this.stickUpAt)this.stickUpAt=performance.now()
        if(!up&&this.stickUpAt)this.stickUpEnd()
        if(!x&&!y)this.stickSprint=false
        return
      }
      case 'look':g.setLook(x*2.42,y*2.05);return
      case 'sprint':i.run=on;return
      case 'crouch':i.quiet=on;return
      case 'fire':i.shooting=on;if(on)g.fire();return
      case 'aim':i.aim=on;return
      case 'interact':
        if(g.opts.holdUse){
          this.holding=on;this.hold=0
        }else if(on)this.useTarget()
        return
      case 'halo_scan':
        if(on){
          if(this.pad.deck==='scan'&&g.scan)g.scan=10
          else g.pulse()
        }else if(!this.skip&&this.pad.deck==='scan'&&g.scan)g.pulse()
        this.skip=false;return
    }
    if((key==='weapons'||key==='scan')&&phase==='release'){this.suppressTap=false;return}
    if(!on)return
    switch(key){
      case 'gear_tap':this.quickSwap();break
      case 'reload_shortcut':g.load();break
      case 'heal_shortcut':g.heal();break
      case 'jump':g.jump();break
      case 'pause':this.select('pause');break
      case 'map':case 'journal':this.select(key);break
      case 'face':g.face();g.murmur=Math.max(g.murmur,8);break
      case 'heal':g.heal();break
      case 'reload':g.load();break
      case 'sparrow':case 'rattle':case 'bellows':case 'arc_blade':g.switchWeapon(key);break
      case 'swap':g.switchWeapon(gear[(gear.indexOf(g.s.weapon)+1)%gear.length]);break
      case 'standard':case 'shock':case 'piercing':g.setAmmo(key);break
      case 'ammo':g.setAmmo(ammoTypes[(ammoTypes.indexOf(g.s.round)+1)%3]);break
      case 'overload':case 'blind':case 'echo_ping':
        if(this.pad.deck==='scan')this.skip=true
        if(!g.scan)g.pulse()
        g.hack(key)
        if(g.uploading)g.scan=1.6
        break
      case 'zoom':case 'thermal':g.optics(key);break
      case 'murmur':case 'lullaby':case 'wake':g.ability(key);break
      case 'layer_lull':
        g.note('Lull',g.canLull?g.s.charges+' charges · Route, calm guards or wake drones.':'The case is still sealed.',2.7);break
      case 'layer_weapons':g.note('Gear','Sparrow · Pistol     Rattle · SMG     Bellows · Shotgun',2.4);break
      case 'layer_ammo':g.note('Gear','Shock hits machines. AP cuts through armor.',2.4);break
    }
  }
  gamepad(){
    if(!this.controller||!navigator.getGamepads)return null
    const pad=Array.from(navigator.getGamepads()).find(p=>p?.connected&&p.mapping==='standard')
    if(!pad)return null
    const down=pad.buttons.map(b=>b.pressed)
    const was=this.buttons;this.buttons=down
    const edge=(n:number)=>down[n]&&!was[n]
    if(this.live()){
      const keys=['jump','crouch','interact','swap','halo_scan','reload','aim','fire','map','pause','sprint','face']
      for(const [i,k] of keys.entries())if(!!was[i]!==down[i])this.action(k,down[i]?'start':'end')
      if(edge(13))this.action('heal')
      const powers=this.getGame().scan?['echo_ping','blind','overload']:['lullaby','murmur','wake']
      for(const [i,n] of [12,14,15].entries())if(edge(n))this.action(powers[i])
    }else{
      if(edge(9)||edge(1))this.select('back')
      else if(edge(0)||edge(12)||edge(13)||edge(14)||edge(15)){
        const choices=Array.from(document.querySelectorAll<HTMLElement>('#menu button:not(:disabled), #menu select, #menu input, #gate button'))
          .filter(el=>el.offsetWidth&&el.offsetHeight)
        const idx=choices.indexOf(document.activeElement as HTMLElement)
        if(edge(0))choices[Math.max(idx,0)]?.click()
        else if(choices.length)choices[idx<0?0:(idx+choices.length+(edge(12)||edge(14)?-1:1))%choices.length].focus()
      }
    }
    return pad
  }
  radial!:Radial
  stickSprint=false
  stickUpAt=0
  suppressTap=false
  radialHold:{id:number;key:string;x:number;y:number;timer:number;opened:boolean}|null=null
  stickUpEnd(){
    // Held fully forward for at least 350 ms: latch sprint until the stick returns to centre.
    if(this.stickUpAt&&performance.now()-this.stickUpAt>=350)this.stickSprint=true
    this.stickUpAt=0
  }
  holdStart(e:PointerEvent){
    const el=(e.target as Element).closest?.('[data-action]') as HTMLElement|null
    const key=el?.dataset.action
    if(!el||!key||!['weapons','scan'].includes(key)||!this.live()||this.radial.open)return
    this.holdCancel()
    const h={id:e.pointerId,key,x:e.clientX,y:e.clientY,timer:0,opened:false}
    h.timer=window.setTimeout(()=>{
      if(this.radialHold!==h||!this.live())return
      h.opened=true
      const box=this.touch.parentElement!.getBoundingClientRect()
      const r=el.getBoundingClientRect()
      const cx=r.left+r.width/2-box.left,cy=r.top+r.height/2-box.top
      this.radial.show(key==='weapons'?'gear':'halo',{x:cx+(cx>box.width/2?-150:150),y:cy-30},h.id)
      this.suppressTap=true
    },380)
    this.radialHold=h
  }
  holdMove(e:PointerEvent){
    const h=this.radialHold
    if(!h||h.id!==e.pointerId)return
    if(!h.opened&&Math.hypot(e.clientX-h.x,e.clientY-h.y)>14){this.holdCancel();return}
    if(h.opened)this.radial.drag(e.clientX,e.clientY)
  }
  holdEnd(e:PointerEvent){
    const h=this.radialHold
    if(!h||h.id!==e.pointerId)return
    window.clearTimeout(h.timer)
    if(h.opened)this.radial.release(e.type==='pointerup')
    this.radialHold=null
  }
  holdCancel(){
    if(this.radialHold)window.clearTimeout(this.radialHold.timer)
    this.radialHold=null
  }
  quickSwap(){
    const g=this.getGame()
    if(this.radial.open||this.suppressTap)return
    g.switchWeapon(gear[(gear.indexOf(g.s.weapon)+1)%gear.length])
  }
  radialChoice(kind:RadialKind,key:string){
    const g=this.getGame()
    if(kind==='gear'){
      if(key.startsWith('round:')){g.setAmmo(key.slice(6) as typeof ammoTypes[number]);this.radial.refresh();return}
      g.switchWeapon(key as typeof gear[number])
      this.radial.close()
      return
    }
    if(key==='halo_scan')g.pulse()
    else if(key==='zoom'||key==='thermal')g.optics(key)
    else if(key==='overload'||key==='blind'||key==='echo_ping'){
      if(!g.scan)g.pulse()
      g.hack(key)
      if(g.uploading)g.scan=1.6
    }else if(key==='murmur'||key==='lullaby'||key==='wake')g.ability(key)
    this.radial.close()
  }
  shortcuts:Record<string,string>={reload:'Reload',blade:'Blade',lull:'Lull',heal:'Gel'}
  layoutPreview:Record<string,{dx:number;dy:number;scale:number}>|null=null
  editing=false
  onLayoutSettled:((rejected:string[])=>void)|null=null
  /** Apply saved layout offsets, keeping every control inside the safe area and clear of other controls. */
  applyLayout(){
    const layout=this.layoutPreview??this.getGame().opts.hudLayout??{}
    const root=this.touch
    const area=zone(root)
    const nodes=Array.from(root.querySelectorAll<HTMLElement>('.touch'))
      .filter(el=>el.dataset.action&&el.dataset.action!=='look'&&!el.hidden&&(this.editing||getComputedStyle(el).visibility!=='hidden'))
    // Remember each control's default box once per render, so repeated passes
    // (adapt runs periodically) never accumulate offsets.
    const boxOf=(el:HTMLElement)=>{
      if(!el.dataset.base)el.dataset.base=[el.offsetLeft,el.offsetTop,el.offsetWidth,el.offsetHeight].join(',')
      const [x,y,w,h]=el.dataset.base.split(',').map(Number)
      return {x,y,w,h}
    }
    const base=new Map<HTMLElement,{x:number;y:number;w:number;h:number}>()
    for(const el of nodes){
      const key=el.dataset.shortcut??el.dataset.action!
      const d=boxOf(el)
      if(layout[key])base.set(el,d)
      else if(el.dataset.base&&el.classList.contains('custom-layout')){
        el.style.left=d.x+'px';el.style.top=d.y+'px';el.style.width=d.w+'px';el.style.height=d.h+'px'
        el.classList.remove('custom-layout')
      }
    }
    const placed:Map<HTMLElement,{x:number;y:number;w:number;h:number}>=new Map()
    for(const el of nodes)placed.set(el,boxOf(el))
    const overlaps=(a:{x:number;y:number;w:number;h:number},b:{x:number;y:number;w:number;h:number})=>
      a.x<b.x+b.w+2&&a.x+a.w+2>b.x&&a.y<b.y+b.h+2&&a.y+a.h+2>b.y
    const rejected:string[]=[]
    for(const [el,b] of base){
      const key=el.dataset.shortcut??el.dataset.action!
      const o=layout[key]
      const scale=Math.min(1.5,Math.max(.75,o.scale||1))
      const w=Math.max(48,b.w*scale),h=Math.max(48,b.h*scale)
      let x=b.x+(b.w-w)/2+o.dx,y=b.y+(b.h-h)/2+o.dy
      x=Math.max(area.left,Math.min(area.left+area.width-w,x))
      y=Math.max(area.top,Math.min(area.top+area.height-h,y))
      const candidate={x,y,w,h}
      const hit=nodes.some(other=>other!==el&&overlaps(candidate,placed.get(other)!))
      // Reject a custom spot that would cover another control; keep the default.
      if(hit)rejected.push(key)
      const rect=hit?{x:b.x,y:b.y,w:b.w,h:b.h}:candidate
      placed.set(el,rect)
      el.style.left=rect.x+'px';el.style.top=rect.y+'px';el.style.width=rect.w+'px';el.style.height=rect.h+'px'
      el.classList.toggle('custom-layout',!hit)
    }
    this.onLayoutSettled?.(rejected)
  }
  adaptClock=0
  /** Show or hide optional shortcuts and contextual Interact without moving other controls. */
  adapt(){
    const g=this.getGame(),o=g.opts,root=this.touch
    const sprint=root.querySelector<HTMLElement>('[data-action="sprint"]')
    if(sprint)sprint.hidden=!o.shortcutSprint
    const interact=root.querySelector<HTMLElement>('[data-action="interact"]')
    if(interact){
      const on=!!(g.nearby||g.takedown())
      interact.classList.toggle('unavailable',!on)
      interact.setAttribute('aria-hidden',String(!on))
    }
    const want:Record<string,boolean>={reload:o.shortcutReload,blade:o.shortcutBlade,lull:o.shortcutLull&&g.canLull,heal:o.shortcutHeal}
    for(const [key,on] of Object.entries(want)){
      const el=root.querySelector<HTMLElement>('[data-shortcut="'+key+'"]')
      if(!on){el?.remove();continue}
      if(!el){
        const b=document.createElement('button')
        b.className='touch touch-'+key+' shortcut'
        b.dataset.shortcut=key
        b.dataset.action=key==='heal'?'heal_shortcut':key==='reload'?'reload_shortcut':key
        b.setAttribute('aria-label',this.shortcuts[key])
        b.innerHTML='<span>'+this.shortcuts[key]+'</span>'
        root.append(b)
      }
    }
    this.placeShortcuts()
    this.applyLayout()
  }
  placeShortcuts(){
    const root=this.touch
    const sprint=root.querySelector<HTMLElement>('[data-action="sprint"]')
    const crouch=root.querySelector<HTMLElement>('[data-action="crouch"]')
    const list=Array.from(root.querySelectorAll<HTMLElement>('[data-shortcut]'))
    if(!sprint||!crouch||!list.length)return
    const top=Math.min(sprint.offsetTop,crouch.offsetTop)
    const size=crouch.offsetWidth,step=size+8
    const left=Math.min(sprint.offsetLeft,crouch.offsetLeft)
    list.forEach((el,i)=>{
      const col=i%2,row=Math.floor(i/2)
      const x=left+col*step,y=top-step*(row+1)
      el.style.cssText='left:'+x+'px;top:'+y+'px;width:'+size+'px;height:'+size+'px'
      el.hidden=y<4
    })
  }
  poll(dt:number,pad:Gamepad|null){
    if((this.adaptClock+=dt)>.15){this.adaptClock=0;this.adapt()}
    const g=this.getGame(),keys=this.pressed
    const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b))
    const analog=(k:number)=>{
      const v=pad?.axes[k]??0,d=Math.max(.1,g.opts.deadZone)
      return Math.abs(v)<d?0:Math.sign(v)*(Math.abs(v)-d)/(1-d)
    }
    if(this.holding&&(this.hold+=dt)>=.38){this.holding=false;this.hold=0;this.useTarget()}
    if(this.pad.deck==='scan'&&!g.scan)this.pad.tap('close')
    g.setLook((axis('ArrowRight','ArrowLeft')+analog(2))*dt*2.25,(axis('ArrowUp','ArrowDown')-analog(3))*dt*1.65)
    const out={...this.input,side:this.input.side+axis('right','left')+analog(0),forward:this.input.forward+axis('forward','backward')-analog(1)}
    if(g.opts.autoSprint&&!out.quiet&&Math.hypot(out.side,out.forward)>=g.opts.sprintAt)out.run=true
    if(this.stickSprint)out.run=true
    return out
  }
}
