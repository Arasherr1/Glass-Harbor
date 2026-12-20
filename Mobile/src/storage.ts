import {SaveBank,requestPersistence} from '../../Web/Phone/saves.mjs'
import {SLOT,inspectSlot} from './sim/save.ts'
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
type Status=''|'Saving…'|'On device'|'In memory only'|'Recovered'|'Recovered checkpoint'|'Damaged'|'Other tab saved · In memory only'|'Storage busy · In memory only'
function sameBytes(old:Uint8Array|undefined,current:Uint8Array|undefined){
  if(!current||!old)return current===old
  if(current.length!==old.length)return false
  for(let i=0;i<old.length;i++)if(current[i]!==old[i])return false
  return true
}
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
  private local:(string|null)[]=names.map(()=>null)
  private heads:(Uint8Array|undefined)[]=names.map(()=>undefined)
  private conflict=new Set<number>()
  private stalled=new Set<number>()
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
  private keepInMemory(i:number){
    this.status[i]='Other tab saved · In memory only'
    if(!this.conflict.has(i))this.message('Another tab saved. Export this run from Save files before reloading.')
    this.conflict.add(i)
    return false
  }
  async recover(timeoutMs=8000){
    let changed=false,broken=false
    // Some browser storage failures never send a success or error event.
    // Bound all six reads together. A late reply must not change the run
    // being played, and a slot with unknown contents must stay read-only.
    let timer:number|undefined
    const deadline=new Promise<undefined>(resolve=>{
      timer=setTimeout(()=>resolve(undefined),timeoutMs)
    })
    await Promise.all(names.map(async(name,i)=>{
      const records:Revision[]=[]
      let damaged=false
      try{
        const raw=localStorage.getItem(key(i))
        this.local[i]=raw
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
          const bytes=await Promise.race([this.db.readRaw(name,prior),deadline])
          if(bytes===undefined){
            this.stalled.add(i)
            this.warn()
            break
          }
          if(!prior&&this.stamps[i]<0)this.heads[i]=bytes??undefined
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
      if(this.stalled.has(i)){
        this.slots[i]=best?.value??null
        this.status[i]='Storage busy · In memory only'
        return
      }
      if(!best){
        if(damaged)this.status[i]='Damaged'
        return
      }
      this.stamps[i]=Math.max(...records.map(r=>r.savedAt))
      this.slots[i]=best.value
      this.status[i]=best.repair==='checkpoint only'?'Recovered checkpoint':damaged?'Recovered':'On device'
      if(!best.repair&&!this.blocked.has(i)){
        try{
          // An earlier read must never replace a save made during startup.
          const raw=localStorage.getItem(key(i))
          if(raw!==this.local[i]){this.keepInMemory(i);return}
          const text=JSON.stringify({...best.value,savedAt:best.savedAt})
          if(text!==raw)localStorage.setItem(key(i),text)
          this.local[i]=text
        }catch{this.warn()}
      }
    })).finally(()=>clearTimeout(timer))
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
    if(this.stalled.has(i)){
      this.status[i]='Storage busy · In memory only'
      return false
    }
    if(this.conflict.has(i))return this.keepInMemory(i)
    let sync=false
    try{
      if(!this.blocked.has(i)){
        const raw=localStorage.getItem(key(i))
        if(raw!==null&&raw!==this.local[i])return this.keepInMemory(i)
        localStorage.setItem(key(i),text)
        this.local[i]=text;sync=true
      }
    }catch{/* IndexedDB can still accept the write. */}
    this.status[i]=sync?'On device':'Saving…'
    let committed=false
    try{
      const bytes=encoder.encode(text)
      await this.db.write(names[i],bytes,true,intact,old=>{
        if(!old||sameBytes(old,this.heads[i])||!intact(old))return !this.conflict.has(i)
        // More writes can be queued while waiting for the transaction. Only
        // restore over a value written by this tab, including its newest one.
        try{
          if(sync&&localStorage.getItem(key(i))===this.local[i])localStorage.setItem(key(i),decoder.decode(old))
        }catch{this.warn()}
        return this.keepInMemory(i)
      })
      this.heads[i]=bytes;committed=true
    }catch{/* Do not claim persistence if the transaction was aborted. */}
    if(this.conflict.has(i))return this.keepInMemory(i)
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
