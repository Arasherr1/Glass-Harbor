// Metres, +z north. The renderer negates z once. Collision, the chart and the
// breadcrumb planner all use the same decks, ramps and cover footprints.
export type Point = { x:number; z:number }
export type BlockKind = 'crate'|'stall'|'wall'|'counter'|'column'|'planter'|'bay'|'sign'
export type Block = Point & { w:number; d:number; h:number; kind:BlockKind }
export type Site = Point & { name:string; color:string; lift:number }
const cyan='#6deffe',orange='#ffbb72',violet='#c9a7ff',mint='#7bfadd',pink='#ff82b6'
const point=(x:number,z:number,name:string,color=cyan,lift=1.65)=>({x,z,name,color,lift})
export const sites = {
  bar:point(3.95,10.5,'Kettle & Static',pink,1.95),
  lease:point(4.62,16.8,'Halo lease terminal'),
  board:point(-4.3,17.6,'Quay job board',mint),
  lift:point(2.45,27.25,'Cargo lift',orange),
  lock:point(-2.48,33,'Sluice console'),
  brine:point(4.45,39.8,'Brine',pink,1.95),
  tap:point(.88,36.9,'Market network'),
  card:point(4.49,53.45,'Saints keycard',orange,1.33),
  pylon:point(-3.9,66,'Pylon’s relay'),
  med:point(5.4,71.1,'Chem clinic',mint),
  warden:point(-4.84,79.1,'Warden override'),
  case:point(2.4,87,'Sealed case',orange,1.75),
  call:point(-2.85,124.15,'Dock radio',mint),
  dock:point(0,134,'Meridian uplink',orange),
  exit:point(0,153,'Exit lift',mint,2.1),
  // Three side districts. Outside the main quay the lift is measured from the local floor.
  manifest:point(-36,28.7,'Dry dock ledger',mint),
  breaker:point(-20.3,10.55,'Winch power',mint),
  notice:point(-32.45,12.4,'Eviction notice',orange),
  isolation:point(-24.8,79.5,'Ward Nine breaker',orange),
  antenna:point(28.4,102.8,'Garden repeater',cyan),
  archive:point(-35.2,55,'Ward Nine recorder',violet),
  choir1:point(16,103.2,'Choir aerial I',mint),
  choir2:point(31.3,120.25,'Choir aerial II',mint),
  choir3:point(32,99.9,'Choir aerial III',mint),
  rest:point(18.7,117.5,'Garden safehouse',pink),
  cache1:point(-36,17,'Trench cache',orange,1.1),
  cache2:point(-18.8,57.9,'Ward cache',orange,1.1),
  cache3:point(26.7,102,'Roof cache',orange,1.1),
  cache4:point(-5.3,128.6,'Port cache',orange,1.1),
  echo1:point(-4.1,22.95,'01 · The first song',violet,1.15),
  echo2:point(-5.1,53,'02 · Blackout',violet,1.15),
  echo3:point(4.75,93.2,'03 · The order',violet,1.15),
  echo4:point(-26.3,30.25,'04 · The blue boat',violet,1.15),
  echo5:point(-16.2,12.15,'05 · It was raining',violet,1.15),
  echo6:point(-17.4,80.1,'06 · The attendant',violet,1.15),
  echo7:point(-35,76.8,'07 · Morning shift',violet,1.15),
  echo8:point(-27,61.4,'08 · The night watch',violet,1.15),
  echo9:point(22,121.5,'09 · Other voices',violet,1.15),
  echo10:point(-4.97,135.4,'10 · A new key',violet,1.15)
} satisfies Record<string,Site>
export type SiteKey=keyof typeof sites
export const siteKeys=Object.keys(sites) as SiteKey[]
export const echoes=siteKeys.filter(k=>k.startsWith('echo'))
export const caches=siteKeys.filter(k=>k.startsWith('cache'))
export const panels=siteKeys.filter(k=>!echoes.includes(k)&&!caches.includes(k)&&
  !['bar','brine','case','card','exit','lock','pylon','dock'].includes(k))
export type Ending='deliver'|'destroy'|'free'
export const clamp=(a:number,min:number,max:number)=>Math.min(max,Math.max(min,a))
export const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
export const angle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
export const bearing=(a:Point,b:Point)=>Math.atan2(b.x-a.x,b.z-a.z)
export const base=(z:number)=>clamp((z-96)/10,0,1)*3.2
export function width(z:number){
  return 6.7-3.3*clamp(Math.min(z-96,126-z)/4,0,1)
}
export const annexes=[
  {id:'yard',name:'Dry Dock',side:-1,entry:20.5,inner:13,outer:40,min:6,max:35,y:0,roof:0},
  {id:'ward',name:'Ward Nine',side:-1,entry:67.5,inner:13,outer:40,min:49,max:86,y:0,roof:5.6},
  {id:'roof',name:'Rooftop Garden',side:1,entry:111.5,inner:13,outer:36,min:96,max:126,y:6.4,roof:0}
] as const
export const aisle=2.15
export type Annex=typeof annexes[number]
export function annex(x:number,z:number){
  return annexes.find(a=>a.side*x>width(z)-.001 && z>=a.min && z<=a.max)
}
export function floor(x:number,z:number) {
  if(x>3.4&&z>=96&&z<=126&&x>width(z)) return 3.2+3.2*clamp((x-3.4)/9.6,0,1)
  if(x< -3.25&&x> -6.71&&z>36&&z<61) return -.58*clamp(Math.min(z-36,61-z)/3,0,1)
  return base(z)
}
export function district(z:number,x=0){
  const area=annex(x,z)
  if(area)return area.name
  if(z<30) return 'Lantern Row'
  if(z<64) return 'Stilt Market'
  if(z<96) return 'Salt Saints Clinic'
  if(z<124) return 'Garden Span'
  return 'Meridian Dock'
}
export const blocks:Block[]=[]
function add(kind:BlockKind,x:number,z:number,w:number,d:number,h:number){
  blocks.push({kind,x,z,w,d,h})
}
add('counter',5.35,10,2.5,10,1.06)
add('stall',-4.93,13.8,2.52,5.8,2.9)
add('crate',-3.4,8,1.05,1.3,.93)
add('crate',-4.6,8,1.3,1.3,1.55)

add('crate',3.9,21.6,1.5,2,1.12)
add('planter',-3.7,26.5,3,1.35,1.18)
add('sign',-2.48,33.2,.88,.52,1.5)
add('wall',-1.47,48.5,3.5,21,3.9)
for (const z of [40,46.5,53,59.5]) add('stall',5.62,z,2.05,4.2,3.1)
add('crate',1.12,42,1.56,1.35,1.64)
add('crate',3.55,51,1.84,1.24,1.5)
add('crate',.97,56.5,1.2,1,1)
add('sign',-3.9,66.28,1.15,.6,1.55)
add('crate',4.75,67.3,2.1,1.5,1.14)
add('bay',-4.75,74.7,3.9,1,4.3)
add('bay',4.75,74.7,3.9,1,4.3)
add('bay',-1.85,82.6,.45,7.9,2.8)
add('crate',1.3,80.7,2.1,1,1.28)
add('bay',4.96,83,2.6,.6,2.8)
add('counter',2.4,87.27,2.6,1.38,.92)
add('column',-5.72,83.3,1.52,1.52,6)
add('crate',-1,91,2.6,1,1.55)
add('crate',-2.4,107.6,1.62,1.4,1.18)
add('crate',2.22,115,1.96,1.5,1.65)
for(const side of [-1,1]) {
  add('planter',side*4.82,126.2,2.9,1.4,1.2)
  add('crate',side*3.98,132.5,1.9,1.6,1.5)
  add('planter',side*4.82,140,2.9,1.7,1.2)
  add('bay',side*5.6,148,2.05,4.4,4.5)
}
add('sign',0,134.35,1.16,.56,1.48)
add('crate',-2,144.5,2.26,1.37,1.85)
add('crate',2.6,150,1.6,2.2,1.53)


// Cargo stacks, wards and rooftop beds leave two approaches around the central cover.
for(const [x,z,w,d,h] of [
  [-18,16,3,2,1.8],[-18,26,2,4,1.3],[-24,15,1.8,6,2.2],[-26,22.8,5.7,2,1.6],
  [-35,24.3,4.5,2.2,2.6],[-30,28.7,2.4,4,1.05],[-35,9.8,5,1.8,1.05],
  [-18,63,2,3.2,1.5],[-20.2,72,2.5,1.4,.95],[-30.8,63.7,2.1,1.5,1.25],[-35.8,58.8,4,1.9,1.65],
  [21,109.6,4.2,1.6,1.15],[29.6,115,1.65,5,1.1],[26,119.8,1.9,3,1.2],
  [18.9,99.7,6.1,2,1.2],[31.4,106,5.2,1.32,1.25]
])add(x>0?'planter':'crate',x,z,w,d,h)
for(const [x,z,w,d] of [[-21.8,58,.42,8],[-21.8,77,.42,9],[-27.8,72.45,5,.39],
  [-26,65.15,6,.37],[-32.7,71,.4,8],[-30.5,54.45,.4,6],[-35.7,81.8,5,.4]]){
  add('bay',x,z,w,d,2.85)
}
for(const k of panels) add('sign',sites[k].x,sites[k].z,.97,.56,1.4)

// Scenery drawn outside the decks (clock tower, towers, clinic side walls)
// is never walked into, but it must still stop sight and gunfire.
const screen=(x:number,z:number,w:number,d:number,h:number):Block=>({kind:'wall',x,z,w,d,h})
const opaque=blocks.concat(screen(-9.61,32.87,4.9,4.6,9),screen(12.5,89,10.2,13.82,11),
  screen(12.5,137,10.2,13.82,11),screen(-6.98,85,.44,22,6.9),screen(6.98,85,.44,22,6.9),
  // Clinic cabinets along the west wall.
  ...[78.4,88.91,92.04].map(z=>screen(-6.1,z,.7,1.53,2.17)))

// Index static scenery once. Pad both sides for bodies crossing row edges.
const rows=Array.from({length:41},(_,i)=>blocks.filter(b=>Math.abs(b.z-(i*4-2))<=b.d/2+2.5))
const nearbyBlocks=(z:number,r:number)=>r>.5?blocks:rows[Math.floor(z/4)+1]??blocks
const floodable=(x:number,z:number)=>x< -3.22&&x> -7&&z>37.4&&z<59.8

export type Barrier={job:boolean;cargo:boolean;high:boolean;ending:Ending|null;lifted?:boolean;intel?:string;contact?:string;complete?:boolean}
export function lastZ(s:Barrier){
  return !s.job||s.lifted===false ? 28.7 : !s.intel && !s.cargo ? 73.45 : !s.cargo?95.6 :
    !s.contact&&!s.ending?126.6:!s.ending?137.8:154.1
}
export function aboard(x:number,z:number,r=.32){
  if(z< -3.4||z>154.1)return false
  if(Math.abs(x)<=width(z)-r)return true
  for(const a of annexes){
    const u=a.side*x
    if(u<=0||u>a.outer-r||z<a.min+r||z>a.max-r)continue
    if(u>=a.inner+r || Math.abs(z-a.entry)<=aisle-r)return true
  }
  return false
}
export function blocked(x:number,z:number,s:Barrier,r=.32,above=0){
  if(z>lastZ(s)||!aboard(x,z,r))return true
  if(s.high&&floodable(x,z))return true
  for(const o of nearbyBlocks(z,r)){
    if(above<o.h&&Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r)return true
  }
  return false
}
export function coverHeight(x:number,z:number,r=.32){
  let h=0
  for(const o of nearbyBlocks(z,r))if(Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r)h=Math.max(h,o.h)
  return h
}
// Unannotated v1 positions are measured from the deck. Jumping from one
// crate onto a higher surface can beat the height of a jump from the deck.
export const deckReach=(spring:boolean)=>spring?2.6:1.65
export function canResume(x:number,z:number,s:Barrier,spring:boolean,supportY?:number){
  const support=coverHeight(x,z)
  if(supportY!==undefined&&supportY!==support)return false
  if(support>deckReach(spring)&&supportY!==support)return false
  return !blocked(x,z,s,.28,support)
}
export function clearLine(a:Point,b:Point,eye=1.56,target=1.9){
  const dx=b.x-a.x,dz=b.z-a.z
  const y0=floor(a.x,a.z)+eye,y1=floor(b.x,b.z)+target
  // A ray with both ends above ground can still intersect a convex
  // deck crest. Test the same breakpoints used by the rendered ramps.
  if((a.z-106)*(b.z-106)<0){
    const t=(106-a.z)/dz
    if(Math.abs(a.x+t*dx)<=width(106)&&y0+(y1-y0)*t<base(106))return false
  }
  const roof=annexes[2]
  if((a.x-roof.inner)*(b.x-roof.inner)<0){
    const t=(roof.inner-a.x)/dx,z=a.z+t*dz
    if(z>=roof.min&&z<=roof.max&&y0+(y1-y0)*t<roof.y)return false
  }
  // Ward Nine is a walled hospital. Its only open wall segment is the
  // entrance on the footbridge. Other decks have open railings.
  const ward=annexes[1]
  if(Math.min(a.x,b.x)<-ward.inner&&Math.max(a.z,b.z)>=ward.min&&Math.min(a.z,b.z)<=ward.max){
    const u=(-ward.inner-a.x)/dx
    if(u>0&&u<1){
      const z=a.z+dz*u
      if(z>ward.min&&z<ward.max&&Math.abs(z-ward.entry)>aisle)return false
    }
    for(const z of [ward.min,ward.max]){
      const v=(z-a.z)/dz
      if(v>0&&v<1&&a.x+dx*v < -ward.inner)return false
    }
  }
  for(const o of opaque){
    // Tall walls get a little padding so shots cannot graze through a corner.
    const pad=o.h>=2.4?.1:0,w=o.w/2+pad,d=o.d/2+pad
    if(Math.max(a.z,b.z)<o.z-d||Math.min(a.z,b.z)>o.z+d||
      Math.max(a.x,b.x)<o.x-w||Math.min(a.x,b.x)>o.x+w)continue
    const x0=(o.x-w-a.x)/(dx||1e-8),x1=(o.x+w-a.x)/(dx||1e-8)
    const z0=(o.z-d-a.z)/(dz||1e-8),z1=(o.z+d-a.z)/(dz||1e-8)
    const lo=Math.max(0,Math.min(x0,x1),Math.min(z0,z1))
    const hi=Math.min(1,Math.max(x0,x1),Math.max(z0,z1))
    if(lo<=hi && floor(o.x,o.z)+o.h>y0+(y1-y0)*(y1<y0?hi:lo))return false
  }
  return true
}

// Steer a standing courier rather than a sight ray. A corner can be low
// enough to see across while still blocking a run. Leave a little room for
// the lateral drift of a thumb. Ignore the final reach to an interactive prop.
export function nextTurn(from:Point,to:Point,route:Point[],s:Barrier){
  function canWalk(p:Point,reach=0){
    const length=dist(from,p)
    const steps=Math.ceil((length-reach)*10)
    if(steps<1)return true
    const dx=(p.x-from.x)/length,dz=(p.z-from.z)/length
    for(let i=1;i<=steps;i++){
      const r=Math.min(length-reach,i*.1)
      if(blocked(from.x+dx*r,from.z+dz*r,s,.32+Math.min(.037,r*.08)))return false
    }
    return true
  }
  if(dist(from,to)<14&&canWalk(to,1.18)&&clearLine(from,to,1.58,1.85))return null
  for(let i=Math.min(route.length-1,15);i>0;i--){
    if(canWalk(route[i]))return route[i]
  }
  return route[0]??null
}

// Navigation runs on changes of target, deck access or position. Sampling on a
// half-metre grid lets Halo route around the same cover as the character.
const stride=164
const code=(x:number,z:number)=>Math.round(z*2+10)*stride+Math.round(x*2+82)
const pointOf=(id:number)=>({x:(id%stride-82)*.5,z:(Math.floor(id/stride)-10)*.5})
const grid=new Int8Array(stride*325)
const reach=new Int32Array(grid.length)
const queue=new Int32Array(grid.length)
const steps=[1,-1,stride,-stride,stride+1,stride-1,1-stride,-1-stride]
let mapped=false
export function path(from:Point,to:Point,s:Barrier,budget=grid.length){
  // Ordinary and floodable cells share one immutable grid. A gate change
  // or tide transition only changes the allowed range and cell mask.
  if(!mapped){
    const all={job:true,cargo:true,ending:'deliver' as const,high:false}
    for(let i=0;i<grid.length;i++){
      const {x,z}=pointOf(i)
      if(!blocked(x,z,all,.37))grid[i]=floodable(x,z)?2:1
    }
    mapped=true
  }
  const limit=(Math.floor(lastZ(s)*2+10)+1)*stride
  const allowed=s.high?1:3
  reach.fill(-1)
  const start=code(from.x,from.z)
  let head=0,tail=0,closest=start,best=Infinity
  queue[tail++]=start
  reach[start]=start
  while(head<tail&&head<budget){
    const id=queue[head++]
    const d=((id%stride-82)*.5-to.x)**2+((Math.floor(id/stride)-10)*.5-to.z)**2
    if(d<best){best=d;closest=id}
    if(d<1.05)break
    for(const step of steps){
      const n=id+step
      if(n>=limit||reach[n]!==-1||!(grid[n]&allowed))continue
      if(Math.abs(step)>1&&Math.abs(step)!==stride&&id!==start){
        const row=step>0?stride:-stride
        if(!(grid[id+row]&allowed)||!(grid[n-row]&allowed))continue
      }
      reach[n]=id
      queue[tail++]=n
    }
  }
  const route:Point[]=[]
  while(closest!==start&&closest>=0){route.push(pointOf(closest));closest=reach[closest]}
  return route.reverse()
}
