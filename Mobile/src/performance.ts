// Opt-in, local measurements of the gap between game frames. Each interval
// is paired with draw calls for the frame that started it (all render passes).
// No IDs, input, save contents, remote requests or guessed memory figures.
export class Frames{
  running=false
  tier=''
  samples=0
  total=0
  peak=0
  private previous=0
  private times=new Float64Array()
  private calls=new Uint32Array()
  start(low:boolean){
    this.times=new Float64Array(60000)
    this.calls=new Uint32Array(this.times.length)
    this.tier=low?'Low':'Medium'
    this.previous=this.total=this.peak=this.samples=0
    this.running=true
  }
  stop(){this.running=false;this.previous=0}
  sample(elapsed:number,draws:number){
    if(!this.running)return
    if(elapsed>0&&Number.isFinite(elapsed)&&this.previous>0){
      this.total+=elapsed
      this.times[this.samples]=elapsed
      this.calls[this.samples]=this.previous
      this.peak=Math.max(this.peak,this.previous)
      this.samples++
      if(this.samples===this.times.length){this.stop();return}
    }
    this.previous=Number.isSafeInteger(draws)&&draws>0?draws:0
  }
  summary(){
    if(!this.samples)return ''
    const data=this.times.slice(0,this.samples).sort()
    const n=Math.ceil(this.samples/100)
    const low=data.subarray(this.samples-n).reduce((a,b)=>a+b)/n
    const p99=data[Math.ceil(this.samples*.99)-1]
    const long=data.reduce((a,v)=>a+Number(v>50),0)
    return 'Phone '+this.tier+' · '+(this.total/1000).toFixed(1)+' s · '+this.samples+' frames · '+
      (1000*this.samples/this.total).toFixed(1)+' FPS · 1% low '+(1000/low).toFixed(1)+' FPS · '+
      'p99 '+p99.toFixed(1)+' ms · '+long+' over 50 ms · '+this.peak+' peak draw calls'
  }
  csv(){
    const rows=['frame_ms,draw_calls']
    for(let i=0;i<this.samples;i++)rows.push(this.times[i].toFixed(6)+','+this.calls[i])
    return rows.join('\n')+'\n'
  }
}
export const frames=new Frames()

const interval=1000/30
// Use the animation timestamp, including late frames. A missed presentation
// never creates a backlog after the OS stops sending animation callbacks.
export class Pacer{
  private next=0
  private last:number|null=null
  reset(){this.next=0;this.last=null}
  advance(now:number){
    if(now<this.next-.8)return null
    const elapsed=this.last===null?0:now-this.last
    this.last=now
    this.next=this.next&&now-this.next<interval?this.next+interval:now+interval
    return elapsed
  }
}

// Resolution is the only automatic change inside a preset. Reduce after a
// sustained run of missed 40 ms frames. Recover one step after 10 stable
// seconds. Small intermittent stalls should never churn framebuffers.
export class Resolution{
  ratio=1
  private slow=0
  private stable=0
  private warm=15
  reset(keepScale=false){
    if(!keepScale)this.ratio=1
    this.slow=this.stable=0;this.warm=15
  }
  adjust(elapsed:number,low:boolean){
    if(this.warm>0){this.warm--;return false}
    if(elapsed<=0||!Number.isFinite(elapsed))return false
    const floor=low?.70:.75
    this.slow=elapsed>40?Math.min(12,this.slow+1):Math.max(0,this.slow-.5)
    this.stable=elapsed<36?Math.min(300,this.stable+1):0
    const step=this.slow>=12&&this.ratio>floor?-.1:this.stable>=300&&this.ratio<1?.1:0
    if(!step)return false
    this.ratio=Math.max(floor,Math.min(1,Math.round((this.ratio+step)*100)/100))
    this.slow=this.stable=0
    this.warm=6
    return true
  }
}
