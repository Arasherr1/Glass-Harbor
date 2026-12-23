import {defaults,validState,copy,fresh,Game} from './game.ts'
import type {Options,State} from './game.ts'
import {migrateState} from './migrate.ts'

export const SLOT='gh.mobile.run.v1', PREFS='gh.mobile.controls.v1'
export type Slot={state:State;checkpoint:State;dock:State|null;finished:boolean}
export function parseOptions(data:unknown,lessMotion=false):Options{
  const o:Options={...defaults,keys:{},still:lessMotion}
  if(!data||typeof data!=='object'||Array.isArray(data))return o
  for(const k of Object.keys(o) as (keyof Options)[]){
    const v=(data as Record<string,unknown>)[k]
    if(typeof o[k]==='boolean'&&typeof v==='boolean')Object.assign(o,{[k]:v})
    if(k==='graphics'&&(v==='low'||v==='auto'||v==='high'))o.graphics=v
    if(k==='size'&&(v==='compact'||v==='regular'||v==='large'))o.size=v
    if(k==='vision'&&(v==='standard'||v==='tritanopia'||v==='deuteranopia'||v==='protanopia'))o.vision=v
    if(k==='keys'&&v&&typeof v==='object'){
      for(const [action,key] of Object.entries(v))if(/^[a-z_]{1,16}$/.test(action)&&typeof key==='string'&&/^[A-Za-z0-9]{1,24}$/.test(key))o.keys[action]=key
    }
    if(typeof o[k]==='number'&&typeof v==='number'&&Number.isFinite(v)){
      const bounds:Record<string,number[]>={sensitivity:[.4,2],fov:[70,110],deadZone:[0,.45],opacity:[.5,1],subs:[0,3],detection:[.25,1.6],uiScale:[.8,1.5],sprintAt:[.6,1]}
      const [min,max]=bounds[k]??[0,1]
      if(v>=min&&v<=max)Object.assign(o,{[k]:k==='subs'?Math.round(v):v})
    }
  }
  o.gyro=false
  // Profiles saved before the adaptive HUD never stored hudVersion. They keep
  // the automatic reload they were played with. Damaged records fall back to defaults.
  const stored=data as Record<string,unknown>
  if(stored.hudVersion!==2&&typeof stored.autoReload!=='boolean')o.autoReload=true
  if(stored.hudVersion!==2){
    // Existing profiles keep the classic appearance unless they chose otherwise.
    if(stored.opacity===undefined)o.opacity=.82
    if(stored.size===undefined)o.size='regular'
    if(stored.labels===undefined)o.labels=true
  }
  o.hudLayout={}
  const layout=stored.hudLayout
  if(layout&&typeof layout==='object'&&!Array.isArray(layout)){
    for(const [key,v] of Object.entries(layout as Record<string,unknown>)){
      if(!/^[a-z_]{1,16}$/.test(key)||!v||typeof v!=='object')continue
      const {dx,dy,scale}=v as Record<string,unknown>
      if(typeof dx!=='number'||typeof dy!=='number'||!Number.isFinite(dx)||!Number.isFinite(dy))continue
      const k=typeof scale==='number'&&Number.isFinite(scale)?Math.min(1.5,Math.max(.75,scale)):1
      o.hudLayout[key]={dx:Math.max(-2000,Math.min(2000,dx)),dy:Math.max(-2000,Math.min(2000,dy)),scale:k}
    }
  }
  o.hudVersion=2
  return o
}
export function inspectSlot(raw:unknown){
  if(!raw||typeof raw!=='object')return null
  const save=raw as Slot
  const current=validState(save.state),backup=validState(save.checkpoint)
  if(!current&&!backup)return null
  const state=current?save.state:copy(save.checkpoint)
  const checkpoint=backup?save.checkpoint:copy(state)
  const dock=validState(save.dock)&&save.dock.cargo&&!save.dock.ending?save.dock:null
  const repair=!current?'checkpoint only':!backup?'rebuilt checkpoint':!dock&&save.dock!=null?'missing dock replay':null
  const value={state,checkpoint,dock,finished:Boolean(state.ending&&save.finished===true)}
  return {value,repair}
}
export function parseSlot(raw:unknown):Slot|null{
  return inspectSlot(raw)?.value??null
}
export function snapshot(g:Game):Slot{
  // Every saved State carries its versioned world block (see migrate.ts).
  // The block is derived from the live state at snapshot time, so a legacy
  // run gains one without its v1 fields changing.
  const withWorld=(s:State):State=>{const out=copy(s);out.world=migrateState(out);return out}
  return {state:withWorld(g.s.hp>0?g.s:g.checkpoint),checkpoint:withWorld(g.checkpoint),dock:g.dockSave&&withWorld(g.dockSave),finished:g.scene==='end'}
}
export function restore(save:Slot|null,options:Options){
  const migrated=save?{...save,state:withWorldBlock(save.state),checkpoint:withWorldBlock(save.checkpoint),dock:save.dock&&withWorldBlock(save.dock)}:null
  const g=new Game(migrated?migrated.state:fresh(),options)
  if(save){
    g.checkpoint=copy(migrated!.checkpoint)
    g.dockSave=migrated!.dock&&copy(migrated!.dock)
    g.immunity=2
    if(save.finished)g.scene='end'
  }
  return g
}
function withWorldBlock(s:State):State{
  // The block rides along on the live state too, so a restored run and its
  // next snapshot agree field for field. Movement never reads it yet.
  const out=copy(s);out.world=migrateState(out);return out
}
export function read(key:string){
  try{return JSON.parse(localStorage.getItem(key)??'null')}catch{return null}
}
export function write(key:string,value:unknown){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}
