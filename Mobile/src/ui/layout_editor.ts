// GH-UI-002 HUD layout editor: drag controls, scale them, snap to a grid,
// and keep them inside the safe area without overlapping other controls.
export type Spot={dx:number;dy:number;scale:number}
export type Layout=Record<string,Spot>

export class LayoutEditor{
  root:HTMLElement
  draft:Layout={}
  selected:HTMLElement|null=null
  snap=false
  valid:Layout={}
  drag:{id:number;el:HTMLElement;sx:number;sy:number;ox:number;oy:number}|null=null
  constructor(parent:HTMLElement,private touch:HTMLElement,private preview:(layout:Layout|null)=>void,
    private done:(save:boolean,layout:Layout)=>void){
    this.root=document.createElement('div')
    this.root.className='layout-editor'
    this.root.hidden=true
    this.root.setAttribute('role','dialog')
    this.root.setAttribute('aria-label','HUD layout editor')
    this.root.innerHTML='<div class="layout-bar"><strong>HUD layout</strong>'+
      '<button data-edit="smaller" aria-label="Smaller control">−</button><button data-edit="bigger" aria-label="Larger control">+</button>'+
      '<button data-edit="snap" aria-pressed="false">Grid snap</button><button data-edit="reset">Reset</button>'+
      '<button data-edit="cancel">Cancel</button><button data-edit="save" class="primary">Save</button></div>'+
      '<p class="layout-hint">Drag a control. Select it, then use − and + to resize.</p>'
    parent.append(this.root)
    this.root.addEventListener('click',e=>{
      const b=(e.target as Element).closest<HTMLElement>('[data-edit]')
      if(b)this.command(b.dataset.edit!)
    })
    parent.addEventListener("pointerdown",e=>this.down(e),{capture:true})
    parent.addEventListener("pointermove",e=>this.move(e),{capture:true})
    for(const t of ['pointerup','pointercancel'])parent.addEventListener(t,e=>this.up(e as PointerEvent),{capture:true})
  }
  get open(){return !this.root.hidden}
  show(layout:Layout){
    this.draft=structuredClone(layout)
    this.valid=structuredClone(layout)
    this.root.hidden=false
    this.touch.classList.add('editing')
    this.preview(this.draft)
  }
  hide(){
    this.root.hidden=true
    this.touch.classList.remove('editing')
    this.selected?.classList.remove('selected')
    this.selected=null
    this.drag=null
  }
  key(el:HTMLElement){return el.dataset.shortcut??el.dataset.action??''}
  spot(key:string){return this.draft[key]??={dx:0,dy:0,scale:1}}
  /** Called by the input deck with the controls whose custom spot was rejected. */
  settle(rejected:string[]){
    if(!this.open)return
    if(!rejected.length){this.valid=structuredClone(this.draft);return}
    // Keep the last valid placement instead of letting a control jump back to default.
    {
      for(const key of rejected)if(this.valid[key])this.draft[key]={...this.valid[key]};else delete this.draft[key]
      this.preview(this.draft)
    }
  }
  command(cmd:string){
    if(cmd==='save'||cmd==='cancel'){const save=cmd==='save';const layout=structuredClone(this.draft);this.hide();this.done(save,layout);return}
    if(cmd==='reset'){this.draft={};this.valid={};this.preview(this.draft);return}
    if(cmd==='snap'){
      this.snap=!this.snap
      this.root.querySelector('[data-edit=snap]')!.setAttribute('aria-pressed',String(this.snap))
      this.touch.classList.toggle('snap',this.snap)
      return
    }
    if((cmd==='smaller'||cmd==='bigger')&&this.selected){
      const s=this.spot(this.key(this.selected))
      s.scale=Math.min(1.5,Math.max(.75,+(s.scale+(cmd==='bigger'?.1:-.1)).toFixed(2)))
      this.preview(this.draft)
    }
  }
  control(e:PointerEvent){
    const el=(e.target as Element).closest?.('.touch') as HTMLElement|null
    if(!el||!this.touch.contains(el)||el.dataset.action==='look')return null
    return el
  }
  down(e:PointerEvent){
    if(!this.open)return
    if(this.root.contains(e.target as Node))return
    e.stopPropagation();e.preventDefault()
    const el=this.control(e)
    this.selected?.classList.remove('selected')
    this.selected=el
    el?.classList.add('selected')
    if(!el)return
    const s=this.spot(this.key(el))
    this.drag={id:e.pointerId,el,sx:e.clientX,sy:e.clientY,ox:s.dx,oy:s.dy}
    try{this.touch.setPointerCapture(e.pointerId)}catch{}
  }
  move(e:PointerEvent){
    if(!this.open||this.root.contains(e.target as Node))return
    e.stopPropagation()
    const d=this.drag
    if(!d||d.id!==e.pointerId)return
    const s=this.spot(this.key(d.el))
    let dx=d.ox+e.clientX-d.sx,dy=d.oy+e.clientY-d.sy
    if(this.snap){dx=Math.round(dx/8)*8;dy=Math.round(dy/8)*8}
    s.dx=dx;s.dy=dy
    this.preview(this.draft)
  }
  up(e:PointerEvent){
    if(!this.open||this.root.contains(e.target as Node))return
    e.stopPropagation()
    if(this.drag?.id===e.pointerId)this.drag=null
  }
}
