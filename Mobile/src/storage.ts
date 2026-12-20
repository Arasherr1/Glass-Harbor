import {SaveBank,requestPersistence} from '../../Web/Phone/saves.mjs'
import {SLOT,parseSlot,write} from './sim/save.ts'
import type {Slot} from './sim/save.ts'

const names=['auto','manual-1','manual-2','manual-3','quick','last-choice']
const key=(n:number)=>n?SLOT+'.'+n:SLOT
const encoder=new TextEncoder(),decoder=new TextDecoder()
type RecordData={savedAt:number;value:Slot}
function decode(text:string):RecordData|null{
  try{
    const obj=JSON.parse(text)
    const value=parseSlot(obj)
    if(!value)return null
    return {value,savedAt:Number.isSafeInteger(obj.savedAt)?obj.savedAt:0}
  }catch{return null}
}
// A small synchronous copy survives immediate tab kills. IndexedDB stores the
// primary slot and the previous revision together in an atomic transaction.
export class Saves{
  slots:(Slot|null)[]=names.map(()=>null)
  private stamps=names.map(()=>-1)
  private blocked=new Set<number>()
  private pending=false
  private broken=false
  private db=new SaveBank(bytes=>!!decode(decoder.decode(bytes)),'glass-harbor-mobile-v1')
  message:(text:string)=>void
  constructor(message:(text:string)=>void){
    this.message=message
    for(let i=0;i<names.length;i++){
      try{
        const raw=localStorage.getItem(key(i))
        if(!raw)continue
        const item=decode(raw)
        if(item){this.slots[i]=item.value;this.stamps[i]=item.savedAt}
        else{
          // Preserve the unreadable file before accepting another save.
          localStorage.setItem(key(i)+'.unreadable.'+Date.now(),raw)
          this.broken=true
        }
      }catch{this.blocked.add(i)}
    }
  }
  async recover(){
    let recovered=false
    await Promise.all(names.map(async(name,i)=>{
      try{
        let bytes:Uint8Array|null
        try{bytes=await this.db.read(name)}
        catch{bytes=await this.db.read(name,true);this.broken=true}
        if(!bytes)return
        const item=decode(decoder.decode(bytes))
        if(!item||this.stamps[i]>=item.savedAt)return
        this.slots[i]=item.value;this.stamps[i]=item.savedAt;recovered=true
        if(!this.blocked.has(i))write(key(i),{...item.value,savedAt:item.savedAt})
      }catch{this.warn()}
    }))
    if(this.broken)this.message('A damaged save was detected. Check your save files and export a backup.')
    return recovered
  }
  private warn(){
    if(this.pending)return
    this.pending=true
    this.message('Storage is limited. Export a save before leaving.')
  }
  save(value:Slot,i=0){
    const parsed=parseSlot(value)
    if(!parsed||value.state.time!==parsed.state.time){
      this.message('Save incomplete. Your previous save is safe.')
      return false
    }
    const savedAt=Math.max(Date.now(),this.stamps[i]+1)
    const item={...parsed,savedAt}
    this.stamps[i]=savedAt;this.slots[i]=parsed
    if(this.blocked.has(i)||!write(key(i),item))this.warn()
    void this.db.write(names[i],encoder.encode(JSON.stringify(item)),true).catch(()=>this.warn())
    return true
  }
  async protect(){
    const ok=await requestPersistence()
    this.message(ok?'Browser storage protected.':'The browser may clear data. Keep an exported backup.')
  }
}
