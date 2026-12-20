import {SaveBank,requestPersistence} from '../../Web/Phone/saves.mjs'
import {SLOT,inspectSlot,write} from './sim/save.ts'
import type {Slot} from './sim/save.ts'

const names=['auto','manual-1','manual-2','manual-3','quick','last-choice']
const key=(n:number)=>n?SLOT+'.'+n:SLOT
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true})
function decode(text:string|Uint8Array){
  try{
    const obj=JSON.parse(typeof text==='string'?text:decoder.decode(text))
    const parsed=inspectSlot(obj)
    if(!parsed)return null
    return {...parsed,savedAt:Number.isSafeInteger(obj.savedAt)&&obj.savedAt>=0?obj.savedAt:0}
  }catch{return null}
}
const intact=(bytes:Uint8Array)=>decode(bytes)?.repair===null
type Revision=NonNullable<ReturnType<typeof decode>>
type Status=''|'Saving…'|'On device'|'In memory only'|'Recovered'|'Recovered checkpoint'|'Damaged'
function newer(a:Revision,b:Revision){
  // A fresh timestamp on a damaged state must never trump a playable run.
  const rank=(r:Revision)=>r.repair==='checkpoint only'?0:r.repair?1:2
  return rank(b)-rank(a)||b.savedAt-a.savedAt
}

// localStorage is the synchronous last chance on app switch. IndexedDB keeps
// two revisions. Both use the original v1 shape, including the pre-radio slot.
export class Saves{
  slots:(Slot|null)[]=names.map(()=>null)
  status:Status[]=names.map(()=>'')
  private stamps=names.map(()=>-1)
  private blocked=new Set<number>()
  private warned=false
  private db=new SaveBank(intact,'glass-harbor-mobile-v1')
  private message:(text:string)=>void
  private lastAuto=''
  constructor(message:(text:string)=>void){
    this.message=message
  }
  private warn(){
    if(this.warned)return
    this.warned=true
    this.message('Storage is limited. Export a save before leaving.')
  }
  async recover(){
    let changed=false,broken=false
    await Promise.all(names.map(async(name,i)=>{
      const records:Revision[]=[]
      let damaged=false
      try{
        const raw=localStorage.getItem(key(i))
        if(raw!==null){
          const item=decode(raw)
          if(item)records.push(item)
          if(!item||item.repair){
            damaged=true
            // If preservation fails the slot remains read-only in this store.
            const archive=key(i)+'.unreadable'
            const prior=localStorage.getItem(archive)
            if(prior!==raw)localStorage.setItem(prior===null?archive:archive+'.'+Date.now(),raw)
          }
        }
      }catch{this.blocked.add(i)}
      for(const prior of [false,true]){
        try{
          const bytes=await this.db.readRaw(name,prior)
          if(!bytes)continue
          const item=decode(bytes)
          if(!item||item.repair)damaged=true
          if(item)records.push(item)
        }catch{this.warn()}
      }
      if(this.stamps[i]>=0)return // A player write already won the startup race.
      changed ||= damaged||records.length>0
      broken ||= damaged
      const best=records.sort(newer)[0]
      if(!best){
        if(damaged)this.status[i]='Damaged'
        return
      }
      this.stamps[i]=Math.max(...records.map(r=>r.savedAt))
      this.slots[i]=best.value
      this.status[i]=best.repair==='checkpoint only'?'Recovered checkpoint':damaged?'Recovered':'On device'
      if(!best.repair&&!this.blocked.has(i)&&!write(key(i),{...best.value,savedAt:best.savedAt}))this.warn()
    }))
    if(broken)this.message('Damaged save found. Check recovered slots in Save files and export a backup.')
    return changed
  }
  async save(value:Slot,i=0):Promise<boolean>{
    const result=inspectSlot(value)
    if(!result||result.repair||!names[i]){
      this.message('Save incomplete. Your previous save is safe.')
      return false
    }
    const parsed=result.value
    const json=JSON.stringify(parsed)
    if(!i&&json===this.lastAuto&&this.status[i]==='On device')return true
    const savedAt=Math.max(Date.now(),this.stamps[i]+1)
    const text=json.slice(0,-1)+',"savedAt":'+savedAt+'}'
    if(!i)this.lastAuto=json
    this.stamps[i]=savedAt
    this.slots[i]=parsed
    let sync=false
    try{
      if(!this.blocked.has(i)){localStorage.setItem(key(i),text);sync=true}
    }catch{/* IndexedDB can still accept the write. */}
    this.status[i]=sync?'On device':'Saving…'
    let committed=false
    try{
      await this.db.write(names[i],encoder.encode(text),true,intact)
      committed=true
    }catch{/* Do not claim persistence if the transaction was aborted. */}
    if(this.stamps[i]!==savedAt)return false
    const stored=committed||sync
    this.status[i]=stored?'On device':'In memory only'
    if(!stored)this.message('Only in memory. Export this save before leaving.')
    else if(!committed||!sync)this.warn()
    return stored
  }
  async protect(){
    const ok=await requestPersistence()
    this.message(ok?'Browser storage protected.':'The browser may clear data. Keep an exported backup.')
  }
}
