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

const lanternBudget=(npcs:number,geometryBytes:number):ChunkBudget=>({
  geometryBytes,
  textureBytes:4*1024*1024,
  npcs,
  enemies:4,
  audio:8
})

// The side annexes reach past the main quay; take their extents from the layout.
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

export function chunkDistance(position:Point,chunk:WorldChunk){
  const x=position.x
  const z=position.z
  const dx=x<chunk.bounds.west?chunk.bounds.west-x:x>chunk.bounds.east?x-chunk.bounds.east:0
  const dz=z<chunk.bounds.south?chunk.bounds.south-z:z>chunk.bounds.north?z-chunk.bounds.north:0
  return Math.hypot(dx,dz)
}

export function validateChunk(chunk:WorldChunk){
  if(!chunk.id||!chunk.navGrid||!chunk.collisionSet)return false
  if(chunk.bounds.west>=chunk.bounds.east||chunk.bounds.south>=chunk.bounds.north)return false
  if(chunk.streamingRadius<=0||chunk.priority<0)return false
  if(chunk.memory.geometryBytes<0||chunk.memory.textureBytes<0||chunk.memory.npcs<0||
    chunk.memory.enemies<0||chunk.memory.audio<0)return false
  return true
}

export class WorldManager{
  readonly chunks:WorldChunk[]
  private evicted:string[]=[]

  constructor(chunks:WorldChunk[]=lanternRowChunks){
    this.chunks=chunks.map(chunk=>({...chunk,bounds:{...chunk.bounds},memory:{...chunk.memory},
      persistent:[...chunk.persistent],state:'dormant'}))
  }

  update(position:Point,maxActive=3):WorldSnapshot{
    this.evicted=[]
    const candidates=this.chunks.map(chunk=>({chunk,distance:chunkDistance(position,chunk)}))
      .filter(({chunk,distance})=>distance<=chunk.streamingRadius)
      .sort((a,b)=>a.distance-b.distance||b.chunk.priority-a.chunk.priority)
    const active=new Set(candidates.slice(0,maxActive).map(({chunk})=>chunk.id))
    for(const chunk of this.chunks){
      if(active.has(chunk.id)){
        chunk.state='active'
      }else if(chunk.state!== 'dormant'){
        this.evicted.push(chunk.id)
        chunk.state='dormant'
      }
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
    if(!chunk||chunk.state==='dormant')return false
    chunk.state='active'
    return true
  }

  at(position:Point){
    return this.chunks.filter(chunk=>position.x>=chunk.bounds.west&&position.x<=chunk.bounds.east&&
      position.z>=chunk.bounds.south&&position.z<=chunk.bounds.north)
  }
}
