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
    this.times=new Float64Array(36000)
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
