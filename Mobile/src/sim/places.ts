// Foundation for a larger city: districts, named places and a spatial lookup.
// Coordinates stay in the layout's metres (+x east, +z north), so nothing in the
// compact campaign moves. Nothing in the running game reads this module yet.
import {sites,siteKeys,type Point,type SiteKey} from './layout.ts'
import {lanternRowChunks,type DistrictId,type WorldBounds} from './world.ts'

// Design contract for the first 1.5 x 1.5 km world.
export const worldBounds:WorldBounds={west:-750,east:750,south:-500,north:1000}

export const within=(p:Point,b:WorldBounds)=>p.x>=b.west&&p.x<=b.east&&p.z>=b.south&&p.z<=b.north

const span=(all:WorldBounds[]):WorldBounds=>({
  west:Math.min(...all.map(b=>b.west)),east:Math.max(...all.map(b=>b.east)),
  south:Math.min(...all.map(b=>b.south)),north:Math.max(...all.map(b=>b.north))
})

// A district with null bounds is planned: it has no map position or content yet.
export const districts:Record<DistrictId,{name:string,bounds:WorldBounds|null}>={
  'lantern-row':{name:'Lantern Row',bounds:span(lanternRowChunks.map(c=>c.bounds))},
  'meridian-quarter':{name:'Meridian Corporate Quarter',bounds:null},
  'drowned-tier':{name:'Drowned Tier',bounds:null},
  'ashen-docks':{name:'Ashen Docks',bounds:null},
  'glass-heights':{name:'Glass Heights',bounds:null},
  'ward-nine':{name:'Ward Nine',bounds:null},
  undercurrent:{name:'UnderCurrent',bounds:null}
}

export type Place=Point&{id:SiteKey,name:string,district:DistrictId,chunks:string[]}

export const places:readonly Place[]=siteKeys.map(id=>{
  const {x,z,name}=sites[id]
  return {id,x,z,name,district:'lantern-row',
    chunks:lanternRowChunks.filter(c=>within({x,z},c.bounds)).map(c=>c.id)}
})

// Uniform hash grid, so a lookup only visits the cells near the player.
export class SpatialIndex<T extends Point>{
  private cells=new Map<string,T[]>()
  readonly cell:number
  constructor(items:readonly T[]=[],cell=32){
    this.cell=cell
    for(const item of items)this.add(item)
  }
  add(item:T){
    const key=Math.floor(item.x/this.cell)+','+Math.floor(item.z/this.cell)
    const list=this.cells.get(key)
    if(list)list.push(item)
    else this.cells.set(key,[item])
  }
  near(at:Point,radius:number){
    const found:T[]=[],low=(v:number)=>Math.floor((v-radius)/this.cell),high=(v:number)=>Math.floor((v+radius)/this.cell)
    for(let i=low(at.x);i<=high(at.x);i++)for(let j=low(at.z);j<=high(at.z);j++)
      for(const item of this.cells.get(i+','+j)??[])
        if(Math.hypot(item.x-at.x,item.z-at.z)<=radius)found.push(item)
    return found
  }
}
