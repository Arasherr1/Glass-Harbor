import type {Game,Options,Sound} from './sim/game.ts'
import {annex} from './sim/layout.ts'

// Short procedural voices, rain and a tempo-locked score. Scheduling is tied
// to the foreground game loop so that hidden tabs never accumulate notes.
type Bus='effects'|'ambience'|'music'|'voice'
function shelter(g:Game){
  const {x,z}=g.s
  return Math.abs(x)<7&&z>74&&z<96||annex(x,z)?.id==='ward'&&x<=-13
}
export class HarborAudio{
  ctx:AudioContext|null=null
  master!:GainNode
  bus!:Record<Bus,GainNode>
  noise!:AudioBuffer
  low!:BiquadFilterNode
  next=0;beat=0
  private enabled=false
  private lastWarn=-1
  private cutoff=950
  private voices=new Set<AudioScheduledSourceNode>()
  start(o:Options){
    if(!o.sound||document.hidden)return
    try{
      if(!this.ctx||this.ctx.state==='closed'){
        this.voices.clear()
        this.next=0;this.beat=0;this.lastWarn=-1;this.cutoff=950
        const ctx=this.ctx=new AudioContext({latencyHint:'interactive'})
        ctx.onstatechange=()=>{
          if(ctx!==this.ctx)return
          if(ctx.state!=='running')this.silence()
          // A delayed resume can resolve after the app already lost focus.
          else if(!this.enabled||document.hidden)this.stop()
        }
        const out=this.master=ctx.createGain()
        const limit=ctx.createDynamicsCompressor()
        limit.threshold.value=-14;limit.knee.value=10;limit.ratio.value=6
        out.connect(limit).connect(ctx.destination)
        this.bus={music:ctx.createGain(),effects:ctx.createGain(),voice:ctx.createGain(),ambience:ctx.createGain()}
        for(const b of Object.values(this.bus))b.connect(out)
        const noise=this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
        const channel=noise.getChannelData(0)
        for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1
        const rain=ctx.createBufferSource(),low=this.low=ctx.createBiquadFilter(),volume=ctx.createGain()
        rain.buffer=noise;rain.loop=true;low.frequency.value=950;volume.gain.value=.079
        rain.connect(low).connect(volume).connect(this.bus.ambience);rain.start()
      }
      this.enabled=true
      this.settings(o)
      if(this.ctx.state!=='running')void this.ctx.resume().catch(()=>{})
    }catch{
      const old=this.ctx;this.ctx=null;this.enabled=false
      if(old&&old.state!=='closed')void old.close().catch(()=>{})
    }
  }
  private silence(){
    for(const src of this.voices){
      src.disconnect()
      if(this.ctx?.state!=='closed')src.stop()
    }
    this.voices.clear()
    this.next=0;this.lastWarn=-1
  }
  stop(){
    this.enabled=false
    const ctx=this.ctx
    if(!ctx||ctx.state==='closed')return
    this.silence()
    this.master.gain.cancelScheduledValues(ctx.currentTime)
    this.master.gain.setValueAtTime(0,ctx.currentTime)
    if(ctx.state!=='suspended')void ctx.suspend().catch(()=>{})
  }
  settings(o:Options){
    const ctx=this.ctx
    if(!ctx||ctx.state==='closed')return
    this.master.channelCountMode='explicit'
    this.master.channelCount=o.mono?1:2
    this.master.gain.setTargetAtTime(this.enabled&&o.sound?o.volume:0,ctx.currentTime,.025)
    for(const k of ['music','voice','ambience','effects'] as const)
      this.bus[k].gain.setTargetAtTime(o[k],ctx.currentTime,.035)
  }
  private output(src:AudioScheduledSourceNode,amp:GainNode,bus:Bus,pan:number,filter?:AudioNode){
    const ctx=this.ctx!
    const stereo=pan&&ctx.createStereoPanner?ctx.createStereoPanner():null
    if(stereo){
      stereo.pan.value=pan
      amp.connect(stereo).connect(this.bus[bus])
    }else amp.connect(this.bus[bus])
    this.voices.add(src)
    src.onended=()=>{
      src.disconnect();filter?.disconnect();amp.disconnect();stereo?.disconnect()
      this.voices.delete(src);src.onended=null
    }
  }
  private tone(f:number,to:number,length:number,amount:number,wave:OscillatorType='sine',delay=0,bus:Bus='effects',attack=.006,pan=0){
    const ctx=this.ctx!
    const t=ctx.currentTime+delay
    const osc=ctx.createOscillator(),amp=ctx.createGain()
    osc.type=wave;osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(to,t+length*.83)
    amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(amount,t+attack)
    amp.gain.exponentialRampToValueAtTime(.0001,t+length)
    osc.connect(amp);this.output(osc,amp,bus,pan)
    osc.start(t);osc.stop(t+length+.01)
  }
  private rush(freq:number,length:number,amount:number,delay=0,pan=0){
    const ctx=this.ctx!
    const t=ctx.currentTime+delay,src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),a=ctx.createGain()
    src.buffer=this.noise
    filter.type='lowpass';filter.frequency.setValueAtTime(freq,t);filter.frequency.exponentialRampToValueAtTime(180,t+length)
    a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(amount,t+.004);a.gain.exponentialRampToValueAtTime(.0001,t+length)
    src.connect(filter).connect(a)
    this.output(src,a,'effects',pan,filter)
    src.start(t,Math.random()*.32);src.stop(t+length)
  }
  play(key:Sound,g?:Game,pan=0){
    if(!this.enabled||!this.ctx||document.hidden||this.ctx.state!=='running')return
    const t=this.tone.bind(this),n=this.rush.bind(this)
    switch(key){
      case 'fire':case 'burst':case 'shotgun':{
        const heavy=key==='shotgun',short=key==='burst',d=heavy?.52:short?.142:.24
        n(heavy?5500:short?8100:6800,d,heavy?1.22:.86)
        t(heavy?114:174,38,d*1.3,.72,'triangle')
        n(1450,d*1.65,.35,.024);n(1040,d*1.36,.13,.109,.5)
        t(2100,1150,.045,.06,'sine',.08);break
      }
      case 'hurt':n(540,.58,.94,0,Math.sin(g?.damageAngle||0));t(138,39,.34,.39);break
      case 'blade':n(4800,.28,.43);t(930,330,.24,.1,'triangle');break
      case 'hit':t(1122,723,.105,.24);n(3050,.12,.51);break
      case 'fall':n(1800,.7,.76);t(345,47,.46,.38,'triangle');t(810,640,.3,.14,'sine',.08);break
      case 'link':t(542,748,.09,.15);t(1212,1190,.13,.1,'sine',.056);break
      case 'reload':n(3300,.17,.5);n(2100,.17,.47,.23);t(540,260,.076,.12,'square',.28);break
      case 'pulse':t(170,1590,.6,.19);t(975,965,.74,.18,'sine',.27);t(975,990,.61,.09,'sine',.48);break
      case 'jump':n(1600,.25,.23);break
      case 'step':{
        const side=g&&Math.floor(g.walk/1.69)%2?1:-1,level=g?.crouch ? .42 : 1
        const steel=g&&g.s.z>=96&&g.s.z<124&&g.s.x<13
        n(steel?1120:680,.18,.23*level,0,side*.27)
        if(steel)t(267+side*9,208,.21,.052*level,'triangle',.011)
        else if(!g||!shelter(g))n(3700,.097,.062*level,.015,side*.22)
        break
      }
      case 'loot':t(534,534,.3,.18);t(802,802,.33,.14,'sine',.08);break
      case 'open':t(210,400,.16,.19);t(648,650,.21,.08,'sine',.072);break
      case 'hostile':case 'warn':{
        // Several patrols can start charging on the same simulation tick.
        if(this.ctx.currentTime-this.lastWarn<.15)break
        this.lastWarn=this.ctx.currentTime
        t(598,426,.18,.143,'triangle',0,'effects',.009,pan)
        t(812,733,.14,.084,'sine',.122,'effects',.009,pan)
        break
      }
      case 'wash':n(3100,1.43,.45);t(92,40,1.52,.26);break
      case 'end':case 'echo':{
        const chord=key==='end'?[1,1.5,2.25,2.4,3,4]:[2.4,2.25,1.5]
        chord.forEach((x,i)=>t(220*x,221*x,1.3,.23,'sine',i*.21,'voice',.045))
        break
      }
    }
  }
  step(g:Game,live:boolean){
    const ctx=this.ctx
    if(!this.enabled||!ctx||ctx.state!=='running'||!g.opts.sound||document.hidden)return
    if(ctx.currentTime+.08<this.next)return
    const cutoff=live?(shelter(g)?760:3200):950
    if(cutoff!==this.cutoff){
      this.low.frequency.setTargetAtTime(cutoff,ctx.currentTime,.18)
      this.cutoff=cutoff
    }
    const danger=live&&g.danger>.51
    const ending=g.s.complete?g.s.ending:null
    const c=ending==='deliver'?[55,55,51.913,41.203]:ending==='destroy'?[41.203,43.654,41.203,38.891]:ending==='free'?[55,69.296,82.407,73.416]:g.s.cargo?[55,48.999,43.654,41.203]:[55,65.406,43.654,48.999]
    const beat=this.beat++%64,root=c[Math.floor(beat/16)]
    const speed=danger?.162:.218
    const when=Math.max(0,this.next-ctx.currentTime)
    this.next=ctx.currentTime+when+speed
    // The old ferry answers at high tide. At low tide the exposed pumps
    // turn over on the half bar. Use the ambience mix independently.
    if(live&&g.s.high&&beat===48&&g.s.x>-8&&g.s.z<72){
      this.tone(108,109,2.83,.091,'triangle',when,'ambience',.19)
      this.tone(136.5,137,2.3,.055,'sine',when+.18,'ambience',.24)
    }
    if(live&&!g.s.high&&beat%8===4){
      this.tone(87,44,.66,.087,'triangle',when,'ambience',.064)
      this.tone(232,161,.28,.034,'sine',when+.21,'ambience')
    }
    if(live&&g.canLull&&!danger&&beat%32===0){
      const high=ending==='free'?2:1
      for(const [i,f] of [528,495,330].entries())this.tone(f*high,f*high*.998,.76,.041,'sine',when+i*.33,'voice',.084)
    }
    if(beat%16===0){
      for(const ratio of [1,1.503,3,4.004])this.tone(root*ratio,root*ratio*1.007,speed*23,.16/Math.sqrt(ratio),'triangle',when,'music',.31)
    }
    const motif=beat%16
    if([0,6,10,13].includes(motif)||danger&&beat%2===0){
      const f=root*[4,6,8,9,12,8,6,4][Math.floor(motif/2)]
      this.tone(f,f,.76,.068,'sine',when,'music',.014)
      this.tone(f*2,f*2.01,.42,.027,'sine',when+.23,'music')
    }
    if(live&&beat%(danger?2:4)===0){
      this.tone(125,37,.28,danger?.29:.14,'sine',when,'music')
      this.tone(root,root,.32,.14,'triangle',when+.08,'music')
    }
  }
}
