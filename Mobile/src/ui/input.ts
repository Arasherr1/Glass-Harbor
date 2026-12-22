import {TouchDeck,appearance,boundsFor} from '../../../Web/Phone/controls.mjs'
import {MotionLook} from '../../../Web/Phone/motion.mjs'
import spec from '../../.generated/touch.json'
import {Game,emptyInput} from '../sim/game.ts'
import {ammoTypes,gear} from '../sim/data.ts'
import type {Options} from '../sim/data.ts'
import {bindings} from './guide.ts'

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
    Object.assign(this.pad,{freeLook:true})
    this.motion=new MotionLook((x,y)=>getGame().setLook(x,y),live)
    this.refresh()
    const area=publicRoot.parentElement!
    area.addEventListener('contextmenu',e=>e.preventDefault())
    window.addEventListener('keydown',e=>this.key(e,true))
    window.addEventListener('keyup',e=>this.key(e,false))
    window.addEventListener('gamepadconnected',()=>this.controller=true)
    window.addEventListener('gamepaddisconnected',()=>{this.buttons=[];this.reset()})
  }
  touch:HTMLElement
  getGame:()=>Game
  live:()=>boolean
  select:(name:string)=>void
  refresh(resize=false){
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
      case 'move':i.side=x;i.forward=y;return
      case 'look':g.setLook(x*2.42,y*2.05);return
      case 'sprint':i.run=on;return
      case 'crouch':i.quiet=on;return
      case 'fire':i.shooting=on;if(on)g.fire();return
      case 'aim':i.aim=on;return
      case 'interact':
        if(g.opts.holdUse){
          this.holding=on;this.hold=0
        }else if(on)g.use()
        return
      case 'halo_scan':
        if(on){
          if(this.pad.deck==='scan'&&g.scan)g.scan=10
          else g.pulse()
        }else if(!this.skip&&this.pad.deck==='scan'&&g.scan)g.pulse()
        this.skip=false;return
    }
    if(!on)return
    switch(key){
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
  poll(dt:number,pad:Gamepad|null){
    const g=this.getGame(),keys=this.pressed
    const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b))
    const analog=(k:number)=>{
      const v=pad?.axes[k]??0,d=Math.max(.1,g.opts.deadZone)
      return Math.abs(v)<d?0:Math.sign(v)*(Math.abs(v)-d)/(1-d)
    }
    if(this.holding&&(this.hold+=dt)>=.38){this.holding=false;this.hold=0;g.use()}
    if(this.pad.deck==='scan'&&!g.scan)this.pad.tap('close')
    g.setLook((axis('ArrowRight','ArrowLeft')+analog(2))*dt*2.25,(axis('ArrowUp','ArrowDown')-analog(3))*dt*1.65)
    return {...this.input,side:this.input.side+axis('right','left')+analog(0),forward:this.input.forward+axis('forward','backward')-analog(1)}
  }
}
