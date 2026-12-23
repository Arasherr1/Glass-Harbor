import {annexes,type Point} from './layout.ts'

export type DistrictId='lantern-row'|'meridian-quarter'|'drowned-tier'|'ashen-docks'|'glass-heights'|'ward-nine'|'undercurrent'
export type WorldLayer='ground'|'elevated'|'underground'
export type ChunkState='dormant'|'queued'|'active'

export type WorldBounds={
  west:number
  east:number
  south:number
  north:number
}

export type ChunkBudget={
  geometryBytes:number
  textureBytes:number
  npcs:number
  enemies:number
  audio:number
}

export type WorldChunk={
  id:string
  district:DistrictId
  layer:WorldLayer
  bounds:WorldBounds
  priority:number
  streamingRadius:number
  memory:ChunkBudget
  navGrid:string
  collisionSet:string
  persistent:string[]
  state:ChunkState
}

export type WorldSnapshot={
  active:string[]
  queued:string[]
  dormant:string[]
  evicted:string[]
}

export const MAX_ACTIVE_CHUNKS=3
export const MAX_QUEUED_CHUNKS=2

const lanternBudget=(npcs:number,geometryBytes:number):ChunkBudget=>({
  geometryBytes,
  textureBytes:4*1024*1024,
  npcs,
  enemies:4,
  audio:8
})

const annexChunk=(id:string,index:0|1,priority:number):WorldChunk=>{
  const area=annexes[index]
  return {
    id,district:'lantern-row',layer:'ground',
    bounds:{west:-area.outer,east:-7,south:area.min,north:area.max},
    priority,streamingRadius:24,
    memory:lanternBudget(8,2*1024*1024),
    navGrid:id,collisionSet:id,
    persistent:[],state:'dormant'
  }
}

export const lanternRowChunks:WorldChunk[]=[
  {
    id:'lantern-core',district:'lantern-row',layer:'ground',
    bounds:{west:-7,east:7,south:-6,north:30},
    priority:100,streamingRadius:24,
    memory:lanternBudget(12,2*1024*1024),
    navGrid:'lantern-grid-a',collisionSet:'lantern-main',
    persistent:['oyelaran','varga'],state:'dormant'
  },
  {
    id:'lantern-market',district:'lantern-row',layer:'ground',
    bounds:{west:-7,east:7,south:30,north:64},
    priority:95,streamingRadius:24,
    memory:lanternBudget(10,2*1024*1024),
    navGrid:'lantern-grid-b',collisionSet:'lantern-market',
    persistent:['brine','pylon'],state:'dormant'
  },
  {
    id:'lantern-clinic',district:'lantern-row',layer:'ground',
    bounds:{west:-7,east:7,south:64,north:96},
    priority:90,streamingRadius:24,
    memory:lanternBudget(8,2*1024*1024),
    navGrid:'lantern-grid-c',collisionSet:'lantern-clinic',
    persistent:['teo','lull'],state:'dormant'
  },
  {
    id:'lantern-garden',district:'lantern-row',layer:'elevated',
    bounds:{west:-7,east:40,south:96,north:126},
    priority:85,streamingRadius:24,
    memory:lanternBudget(8,3*1024*1024),
    navGrid:'lantern-grid-d',collisionSet:'lantern-garden',
    persistent:['pylon'],state:'dormant'
  },
  {
    id:'lantern-dock',district:'lantern-row',layer:'ground',
    bounds:{west:-7,east:7,south:126,north:160},
    priority:80,streamingRadius:24,
    memory:lanternBudget(12,3*1024*1024),
    navGrid:'lantern-grid-e',collisionSet:'lantern-dock',
    persistent:['varga','lull'],state:'dormant'
  },
  annexChunk('lantern-drydock',0,75),
  annexChunk('lantern-ward',1,70)
]

const knownDistricts:DistrictId[]=[
  'lantern-row','meridian-quarter','drowned-tier','ashen-docks','glass-heights','ward-nine','undercurrent'
]
const knownLayers:WorldLayer[]=['ground','elevated','underground']
const knownStates:ChunkState[]=['dormant','queued','active']
const nonNegativeInteger=(value:unknown):value is number=>
  typeof value==='number'&&Number.isSafeInteger(value)&&value>=0
const validBounds=(bounds:unknown):bounds is WorldBounds=>{
  if(!bounds||typeof bounds!=='object')return false
  const b=bounds as WorldBounds
  return [b.west,b.east,b.south,b.north].every(Number.isFinite)&&
    b.west<b.east&&b.south<b.north
}

export function chunkDistance(position:Point,chunk:WorldChunk){
  const dx=position.x<chunk.bounds.west?chunk.bounds.west-position.x:
    position.x>chunk.bounds.east?position.x-chunk.bounds.east:0
  const dz=position.z<chunk.bounds.south?chunk.bounds.south-position.z:
    position.z>chunk.bounds.north?position.z-chunk.bounds.north:0
  return Math.hypot(dx,dz)
}

/** Validate external or authored chunk metadata before it enters the registry. */
export function validateChunk(value:unknown):value is WorldChunk{
  if(!value||typeof value!=='object')return false
  const chunk=value as WorldChunk
  if(typeof chunk.id!=='string'||!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(chunk.id))return false
  if(!knownDistricts.includes(chunk.district)||!knownLayers.includes(chunk.layer)||
    !knownStates.includes(chunk.state))return false
  if(!validBounds(chunk.bounds)||!Number.isFinite(chunk.priority)||chunk.priority<0)return false
  if(!Number.isFinite(chunk.streamingRadius)||chunk.streamingRadius<=0)return false
  if(!chunk.navGrid||typeof chunk.navGrid!=='string'||!chunk.collisionSet||typeof chunk.collisionSet!=='string')return false
  if(!Array.isArray(chunk.persistent)||chunk.persistent.length>128||
    !chunk.persistent.every(id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id))||
    new Set(chunk.persistent).size!==chunk.persistent.length)return false
  const memory=chunk.memory
  if(!memory||typeof memory!=='object')return false
  return nonNegativeInteger(memory.geometryBytes)&&nonNegativeInteger(memory.textureBytes)&&
    nonNegativeInteger(memory.npcs)&&nonNegativeInteger(memory.enemies)&&nonNegativeInteger(memory.audio)
}

export class WorldManager{
  readonly chunks:WorldChunk[]
  private evicted:string[]=[]

  constructor(chunks:WorldChunk[]=lanternRowChunks){
    const ids=new Set<string>()
    for(const chunk of chunks){
      if(!validateChunk(chunk))throw new TypeError('Invalid world chunk metadata')
      if(ids.has(chunk.id))throw new TypeError('Duplicate world chunk id: '+chunk.id)
      ids.add(chunk.id)
    }
    this.chunks=chunks.map(chunk=>({...chunk,bounds:{...chunk.bounds},memory:{...chunk.memory},
      persistent:[...chunk.persistent],state:'dormant'}))
  }

  update(position:Point,maxActive=MAX_ACTIVE_CHUNKS,maxQueued=MAX_QUEUED_CHUNKS):WorldSnapshot{
    maxActive=Math.max(0,Math.floor(maxActive))
    maxQueued=Math.max(0,Math.floor(maxQueued))
    this.evicted=[]
    const candidates=this.chunks.map(chunk=>({chunk,distance:chunkDistance(position,chunk)}))
      .filter(({chunk,distance})=>distance<=chunk.streamingRadius)
      .sort((a,b)=>a.distance-b.distance||b.chunk.priority-a.chunk.priority)
    const active=new Set(candidates.slice(0,maxActive).map(({chunk})=>chunk.id))
    const queued=new Set(candidates.slice(maxActive,maxActive+maxQueued).map(({chunk})=>chunk.id))
    for(const chunk of this.chunks){
      const retained=chunk.persistent.length>0&&chunk.state!=='dormant'
      const next=active.has(chunk.id)?'active':queued.has(chunk.id)||retained?'queued':'dormant'
      if(next==='dormant'&&chunk.state!=='dormant')this.evicted.push(chunk.id)
      chunk.state=next
    }
    return {
      active:this.chunks.filter(chunk=>chunk.state==='active').map(chunk=>chunk.id),
      queued:this.chunks.filter(chunk=>chunk.state==='queued').map(chunk=>chunk.id),
      dormant:this.chunks.filter(chunk=>chunk.state==='dormant').map(chunk=>chunk.id),
      evicted:this.evicted
    }
  }

  activate(id:string){
    const chunk=this.chunks.find(item=>item.id===id)
    if(!chunk||chunk.state!=='queued')return false
    chunk.state='active'
    return true
  }

  promote(position:Point,maxActive=MAX_ACTIVE_CHUNKS){
    maxActive=Math.max(0,Math.floor(maxActive))
    let activeCount=0
    for(const chunk of this.chunks)if(chunk.state==='active')activeCount++
    if(activeCount>=maxActive)return
    const pending=this.chunks
      .filter(chunk=>chunk.state==='queued')
      .map(chunk=>({chunk,distance:chunkDistance(position,chunk)}))
      .filter(({chunk,distance})=>distance<=chunk.streamingRadius)
      .sort((a,b)=>a.distance-b.distance||b.chunk.priority-a.chunk.priority)
    for(const {chunk} of pending){
      if(activeCount>=maxActive)break
      if(this.activate(chunk.id))activeCount++
    }
  }

  at(position:Point){
    return this.chunks.filter(chunk=>position.x>=chunk.bounds.west&&position.x<=chunk.bounds.east&&
      position.z>=chunk.bounds.south&&position.z<=chunk.bounds.north)
  }
}
