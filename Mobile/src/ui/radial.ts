import type {Game} from '../sim/game.ts'
import {gear,weapons,ammoTypes,hackCost} from '../sim/data.ts'
import {sync,tier} from '../sim/state.ts'

// GH-UI-002 radial interfaces: the Weapon Wheel (Gear) and the unified Halo menu.
// Data-driven entries so later equipment and abilities can be added without layout changes.

export type RadialKind='gear'|'halo'
type Entry={key:string;label:string;detail:string;icon:string;disabled?:boolean;active?:boolean}

const svg=(body:string)=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>'
const icons:Record<string,string>={
  sparrow:svg('<path d="M3 8h13l3 3h2v2h-5l-2 6H9l1.5-6H3z"/>'),
  hush:svg('<path d="M3 8h11l3 3h4v2h-5l-2 6H9l1.5-6H3z"/><path d="M18 4v3"/>'),
  rattle:svg('<path d="M2 8h17v4h-4l-1 3h-3l-1-3H6l-1 6H2l1-6H2z"/><path d="M19 9h3"/>'),
  bellows:svg('<path d="M2 9h15l5-2v6l-5-2H9l-2 7H3l2-7H2z"/>'),
  arc_blade:svg('<path d="M3 21l5-5m-3-3 6 6m-1-3 10-10 1-4-5 1L7 14"/>'),
  halo_scan:svg('<path d="M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5"/><circle cx="12" cy="12" r="4"/><path d="M2 12h20"/>'),
  zoom:svg('<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6 10h8m-4-4v8"/>'),
  thermal:svg('<path d="M12 2c1 5-6 8-6 13a6 6 0 0 0 12 0c0-3-1-4-2-6l-2 3z"/>'),
  overload:svg('<path d="M13 2 4 14h7l-1 8 10-13h-8z"/>'),
  blind:svg('<path d="M3 3l18 18M3 12l4-4m5-2c7 0 10 6 10 6l-3 4M3 12s3 6 9 6h2"/>'),
  echo_ping:svg('<path d="M2 11a10 10 0 0 1 20 0M6 11a6 6 0 0 1 12 0"/><circle cx="12" cy="11" r="2"/><path d="M12 11v9"/>'),
  murmur:svg('<path d="M3 18l9-7 9 7M3 10l9-7 9 7"/>'),
  lullaby:svg('<path d="M17 17A9 9 0 0 1 7 3a9 9 0 1 0 14 13z"/>'),
  wake:svg('<path d="M2 12S6 5 12 5s10 7 10 7-4 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>'),
  standard:svg('<path d="M9 3h6v4l1 2v12H8V9l1-2z"/>'),
  shock:svg('<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>'),
  piercing:svg('<path d="M12 2l3 6v13H9V8z"/>'),
  close:svg('<path d="m6 6 12 12M18 6 6 18"/>')
}

const roundNames:Record<string,string>={standard:'Standard',shock:'Shock',piercing:'AP'}

export function gearEntries(g:Game):Entry[]{
  const s=g.s
  return gear.map((w,i)=>{
    const current=s.weapon===w
    const mag=current?s.ammo:s.magazines[i],reserve=current?s.reserve:s.reserves[i]
    const hush=s.gigs.ward&&w==='sparrow'
    const ammo=w==='arc_blade'?'Melee':mag+' / '+reserve
    return {key:w,label:hush?'Hush':weapons[w].name,detail:ammo+(current?' · Equipped':''),icon:hush?'hush':w,active:current}
  })
}

export function haloEntries(g:Game):Entry[]{
  const s=g.s
  const cost=(k:keyof typeof hackCost)=>Math.ceil(hackCost[k]*(s.path===2?.8:1))
  const list:Entry[]=[
    {key:'halo_scan',label:g.scan>0?'End scan':'Scan',detail:g.scan>0?Math.ceil(g.scan)+'s':'Halo',icon:'halo_scan',active:g.scan>0},
    {key:'echo_ping',label:'Ping',detail:cost('echo_ping')+' BW',icon:'echo_ping'},
    {key:'blind',label:'Blind',detail:cost('blind')+' BW',icon:'blind'},
    {key:'overload',label:'Surge',detail:cost('overload')+' BW',icon:'overload'},
  ]
  if(tier(s)>=1)list.push({key:'zoom',label:'Zoom',detail:g.zoomed?'On':'Optics',icon:'zoom',active:g.zoomed})
  if(tier(s)>=2)list.push({key:'thermal',label:'Heat',detail:g.thermal?'On':'Optics',icon:'thermal',active:g.thermal})
  if(g.canLull){
    const locked=(need:number)=>sync(s)<need&&!s.complete
    list.push({key:'murmur',label:'Route',detail:'Lull',icon:'murmur'})
    list.push({key:'lullaby',label:'Calm',detail:locked(2)?'2 Sync':'Lull',icon:'lullaby',disabled:locked(2)})
    list.push({key:'wake',label:'Wake',detail:locked(3)?'3 Sync':'Lull',icon:'wake',disabled:locked(3)})
  }
  return list
}

export class Radial{
  root:HTMLElement
  kind:RadialKind|null=null
  hover:string|null=null
  pointer:number|null=null
  anchor:{x:number;y:number}={x:0,y:0}
  radius=112
  constructor(parent:HTMLElement,private game:()=>Game,private choose:(kind:RadialKind,key:string)=>void){
    this.root=document.createElement('div')
    this.root.className='radial'
    this.root.hidden=true
    this.root.setAttribute('role','dialog')
    parent.append(this.root)
    this.root.addEventListener('pointerdown',e=>this.down(e))
    this.root.addEventListener('pointermove',e=>this.move(e))
    this.root.addEventListener('pointerup',e=>this.up(e))
    this.root.addEventListener('pointercancel',()=>{this.hover=null;this.paint()})
    this.root.addEventListener('click',e=>{
      // Accessible activation (keyboard / assistive tech) selects directly.
      const b=(e.target as Element).closest<HTMLElement>('[data-radial]')
      if(!b||e.detail!==0||!this.kind)return
      this.pick(b.dataset.radial!)
    })
  }
  get open(){return this.kind!==null}
  entries():Entry[]{return this.kind==='gear'?gearEntries(this.game()):this.kind==='halo'?haloEntries(this.game()):[]}
  show(kind:RadialKind,anchor?:{x:number;y:number},pointer:number|null=null){
    this.kind=kind;this.hover=null;this.pointer=pointer
    const box=this.root.parentElement!.getBoundingClientRect()
    this.radius=Math.max(92,Math.min(124,box.height*.3))
    const margin=this.radius+44
    const a=anchor??{x:box.width*.72,y:box.height*.55}
    this.anchor={x:Math.max(margin,Math.min(box.width-margin,a.x)),y:Math.max(margin-10,Math.min(box.height-margin+10,a.y))}
    this.root.hidden=false
    this.root.dataset.kind=kind
    this.root.setAttribute('aria-label',kind==='gear'?'Weapon Wheel':'Halo menu')
    this.build()
  }
  close(){
    this.kind=null;this.hover=null;this.pointer=null
    this.root.hidden=true
    this.root.replaceChildren()
  }
  build(){
    const list=this.entries(),g=this.game(),s=g.s
    const n=list.length
    const parts:string[]=[]
    parts.push('<div class="radial-shade"></div>')
    parts.push('<div class="radial-ring" style="left:'+this.anchor.x+'px;top:'+this.anchor.y+'px;width:'+(this.radius*2)+'px;height:'+(this.radius*2)+'px"></div>')
    list.forEach((e,i)=>{
      const angle=-Math.PI/2+i*2*Math.PI/n
      const x=this.anchor.x+Math.cos(angle)*this.radius,y=this.anchor.y+Math.sin(angle)*this.radius
      parts.push('<button class="radial-item'+(e.active?' active':'')+(e.disabled?' unavailable':'')+'" data-radial="'+e.key+'"'+
        ' style="left:'+x+'px;top:'+y+'px" aria-label="'+e.label+' · '+e.detail+'"'+(e.disabled?' aria-disabled="true"':'')+'>'+
        icons[e.icon]+'<span>'+e.label+'</span><small>'+e.detail+'</small></button>')
    })
    let center=''
    if(this.kind==='gear'){
      const name=s.gigs.ward&&s.weapon==='sparrow'?'Hush':weapons[s.weapon].name
      center='<strong>'+name+'</strong>'+(g.ready?'<b>'+s.ammo+' <i>/ '+s.reserve+'</i></b><em>'+roundNames[s.round]+'</em>':'<em>Melee</em>')
    }else{
      center='<strong>Halo</strong><b>'+Math.floor(s.bw)+' <i>BW</i></b>'+(g.canLull?'<em>Lull '+s.charges+'</em>':'')
    }
    parts.push('<div class="radial-center" style="left:'+this.anchor.x+'px;top:'+this.anchor.y+'px">'+center+'</div>')
    if(this.kind==='gear'&&g.ready)parts.push('<div class="radial-ammo" role="group" aria-label="Ammunition type">'+ammoTypes.map(r=>'<button data-radial="round:'+r+'" class="'+(s.round===r?'active':'')+'" aria-label="'+roundNames[r]+' rounds">'+icons[r]+'<span>'+roundNames[r]+'</span></button>').join('')+'</div>')
    parts.push('<button class="radial-close" data-radial="close" aria-label="Close without changing">'+icons.close+'</button>')
    this.root.innerHTML=parts.join('')
  }
  refresh(){if(this.kind)this.build()}
  private hit(e:PointerEvent){
    // Pointer capture retargets pointerup to the radial root, so use the finger position.
    const under=document.elementFromPoint(e.clientX,e.clientY)
    const t=(under??(e.target as Element)).closest<HTMLElement>('[data-radial]')
    if(t)return t.dataset.radial!
    const box=this.root.getBoundingClientRect()
    const dx=e.clientX-box.left-this.anchor.x,dy=e.clientY-box.top-this.anchor.y
    const d=Math.hypot(dx,dy)
    if(d<this.radius*.42)return null
    const list=this.entries(),n=list.length
    let a=Math.atan2(dy,dx)+Math.PI/2
    a=(a+2*Math.PI)%(2*Math.PI)
    const i=Math.round(a/(2*Math.PI/n))%n
    return list[i]?.key??null
  }
  private down(e:PointerEvent){
    e.preventDefault()
    this.pointer=e.pointerId
    try{this.root.setPointerCapture(e.pointerId)}catch{}
    this.hover=this.hit(e);this.paint()
  }
  // Drag selection from the opening long press is forwarded here by the input deck.
  drag(x:number,y:number){
    if(!this.kind)return
    const box=this.root.getBoundingClientRect()
    const dx=x-box.left-this.anchor.x,dy=y-box.top-this.anchor.y
    if(Math.hypot(dx,dy)<this.radius*.42){this.hover=null;this.paint();return}
    const list=this.entries(),n=list.length
    let a=Math.atan2(dy,dx)+Math.PI/2
    a=(a+2*Math.PI)%(2*Math.PI)
    this.hover=list[Math.round(a/(2*Math.PI/n))%n]?.key??null
    this.paint()
  }
  release(select:boolean){
    const key=this.hover
    if(select&&key)this.pick(key)
    this.hover=null
    if(this.kind)this.paint()
  }
  private move(e:PointerEvent){
    if(this.pointer!==e.pointerId)return
    this.hover=this.hit(e);this.paint()
  }
  private up(e:PointerEvent){
    if(this.pointer!==e.pointerId)return
    this.pointer=null
    const key=this.hit(e)
    if(key)this.pick(key)
    else if(!document.elementFromPoint(e.clientX,e.clientY)?.closest('.radial-center,.radial-ammo'))this.close()
    this.hover=null
  }
  private pick(key:string){
    if(key==='close'){this.close();return}
    if(!this.kind)return
    const entry=this.entries().find(e=>e.key===key)
    if(entry?.disabled)return
    this.choose(this.kind,key)
  }
  private paint(){
    for(const b of this.root.querySelectorAll<HTMLElement>('[data-radial]'))
      b.classList.toggle('hover',b.dataset.radial===this.hover)
  }
}
