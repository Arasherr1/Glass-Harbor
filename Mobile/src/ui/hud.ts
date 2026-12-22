import {caseReady,signalClear} from '../sim/campaign.ts'
import {devices} from '../sim/devices.ts'
import {ACTIONS,weapons} from '../sim/data.ts'
import {angle,bearing,clamp,dist,siteKeys,sites,clearLine} from '../sim/layout.ts'
import type {Point} from '../sim/layout.ts'
import {maxCharges} from '../sim/state.ts'
import type {Game} from '../sim/game.ts'
import type {View} from '../render/view.ts'
import type {InputDeck} from './input.ts'
import {icon} from './icons.ts'

const html=`<div id="edge"></div><div id="flash"></div><div id="signal"></div>
<div id="markers" aria-hidden="true"></div>
<div class="crosshair" id="reticle"><i></i></div><div id="direction"></div>
<div id="status">
  <div class="vitals" role="group" aria-label="Health and Bandwidth">
    <div>${icon('life')}<strong id="hp"></strong><span id="plate"></span>${icon('sync')}<b id="bw"></b></div>
    <div class="meter"><i id="redbar"></i></div><div class="meter"><i id="bluebar"></i></div>
  </div>
  <button class="gun" data-act="reload" aria-label="Reload"><div><span id="gunName"></span><b id="clip"></b><span id="reserve"></span></div><div class="ammo-type"><b id="round"></b><b id="charges"></b></div><i class="reload-progress" id="reloadBar"></i></button>
  <div id="focus" role="group" aria-label="Objective">
    <span>${icon('diamond')}<strong id="objective"></strong></span>
    <small id="remaining"></small>
  </div>
  <div id="tide"></div>
</div>
<div class="feedback"><div id="task"></div><div id="cost"></div></div><div id="prompt"></div>
<div id="caption"><span><strong></strong> <span id="words"></span></span></div>
<div class="gh-touch"></div>`

function label(node:HTMLElement,text:string){
  if(node.textContent!==text)node.textContent=text
}
function ratio(node:HTMLElement,n:number){
  const transform='scaleX('+n.toFixed(2)+')'
  if(node.style.transform!==transform)node.style.transform=transform
}
function place(node:HTMLElement,x:number,y:number){
  if(node.hidden)node.hidden=false
  const key=Math.round(x)+','+Math.round(y)
  if(node.dataset.place===key)return
  node.dataset.place=key
  node.style.transform=`translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translate(-50%,-50%)`
}
export class Hud{
  root:HTMLElement
  touch:HTMLElement
  ui:Record<string,HTMLElement>={}
  marks:HTMLElement[]=[]
  index=0
  radar:CanvasRenderingContext2D
  prev=0
  reading:Game['notice']=null
  pages:string[]=[]
  pageTime=0
  reader=document.createElement('canvas').getContext('2d')!
  constructor(root:HTMLElement){
    this.root=root
    root.innerHTML=html
    for(const n of root.querySelectorAll<HTMLElement>('[id]'))this.ui[n.id]=n
    this.ui.speaker=root.querySelector('#caption strong')!
    this.touch=root.querySelector('.gh-touch')!
    const radar=document.createElement('canvas')
    radar.id='radar';radar.width=radar.height=170
    this.radar=radar.getContext('2d')!
    this.ui.status.appendChild(radar)
  }
  mark(x:number,y:number,cls:string,text='',style=''){
    let el=this.marks[this.index]
    if(!el){
      el=document.createElement('div');el.append(document.createElement('i'),document.createElement('span'))
      this.marks.push(el);this.ui.markers.appendChild(el)
    }
    if(el.className!==cls)el.className=cls
    label(el.lastChild as HTMLElement,text)
    const bar=el.firstElementChild!
    if((bar.getAttribute('style')??'')!==style){
      if(style)bar.setAttribute('style',style)
      else bar.removeAttribute('style')
    }
    place(el,x,y);this.index++
  }
  chart(g:Game){
    const c=this.radar,s=g.s,goal=g.objective()
    c.clearRect(0,0,170,170)
    c.save()
    c.translate(85,85);c.rotate(-s.yaw)
    c.fillStyle='#b9fff31f';c.fillRect((-6-s.x)*3,-(154-s.z)*3,36,470)
    c.strokeStyle='#ffc57e';c.lineWidth=2;c.beginPath();c.moveTo(0,0)
    for(const p of g.route)c.lineTo((p.x-s.x)*3,(s.z-p.z)*3)
    c.stroke()
    const dot=(p:Point,color:string,r:number)=>{
      c.fillStyle=color;c.beginPath();c.arc((p.x-s.x)*3,(s.z-p.z)*3,r,0,7);c.fill()
    }
    dot(goal,'#ffc47e',7)
    for(const d of g.awake)if(d.tag||d.alert||g.scan||d.ally)dot(d,d.ally?'#60f6c7':'#ff7056',4)
    c.restore()
    c.fillStyle='#98ffea';c.beginPath();c.moveTo(85,73);c.lineTo(94,93);c.lineTo(85,89);c.lineTo(76,93);c.fill()
  }
  captions(g:Game){
    const u=this.ui,notice=g.notice
    u.caption.hidden=!notice
    if(!notice){this.reading=null;return}
    if(this.reading!==notice){
      this.reading=notice
      const font=parseFloat(getComputedStyle(u.caption).fontSize)
      const width=u.caption.clientWidth-22
      const measure=this.reader
      measure.font='700 '+font+'px Barlow'
      const remaining=Math.max(0,width-measure.measureText(notice.who+' ').width-6)
      measure.font='500 '+font+'px Barlow'
      const words=notice.line.split(' ')
      this.pages=[]
      // Repeat the speaker and page long lines around the thumb controls.
      const lines=Math.max(2,Math.min(3,Math.floor(this.root.clientHeight*.28/(font*1.22))))
      let cursor=0
      while(cursor<words.length){
        const start=cursor
        for(let i=0;i<lines&&cursor<words.length;i++){
          let row=''
          while(cursor<words.length){
            const next=row+' '+words[cursor]
            if(measure.measureText(next).width>(i?width:remaining))break
            cursor++;row=next
          }
        }
        if(start===cursor)cursor++
        this.pages.push(words.slice(start,cursor).join(' '))
      }
      notice.time=Math.max(notice.time,this.pages.length*2.6)
      this.pageTime=notice.time/this.pages.length
    }
    label(u.speaker,notice.who)
    label(u.words,this.pages[clamp(this.pages.length-Math.ceil(notice.time/this.pageTime),0,this.pages.length-1)]??'')
  }
  render(g:Game,view:View,deck:InputDeck){
    const {s}=g,{w,h}=view,u=this.ui,goal=g.objective()
    const near=g.nearby,takedown=g.takedown()
    const isScan=g.scan>0,showPath=g.murmur>0||isScan||!s.job
    this.root.classList.toggle('handed',g.opts.leftHand)
    this.root.classList.toggle('scanning',isScan)
    this.root.classList.toggle('thermal',g.thermal)
    this.root.classList.toggle('lost-signal',s.complete&&s.ending==='destroy'&&!g.opts.still&&s.time%17.5<.56)
    this.root.classList.toggle('wounded',s.hp<26)
    this.root.classList.toggle('fight',g.danger>.81)
    this.root.classList.toggle('can-use',!!(takedown||near))
    const enemy=g.aim(isScan)
    const node=isScan?g.signal(enemy):null
    const aim=node?null:enemy
    u.reticle.className='crosshair'+(aim?' locked':'')+(g.hit?' hit':'')+(g.aiming?' aimed':'')
    u.edge.style.opacity=g.hurt>0?String(.25+g.hurt):s.hp<26?'.26':'0'
    u.flash.style.opacity=String(clamp(g.travelTime,0,1))
    u.direction.hidden=!g.hurt
    if(g.hurt)u.direction.style.transform=`rotate(${g.damageAngle}rad)`
    this.index=0
    if(showPath&&!near&&!(s.ending&&!s.complete&&s.ending!=='deliver')){
      for(let i=2;i<Math.min(26,g.route.length);i+=3){
        const p=g.route[i]
        const proj=view.project(p,.1)
        if(proj.front&&proj.y<h*.87&&proj.x>5&&proj.x<w-5&&clearLine(s,p,g.eye,.12))
          this.mark(proj.x,proj.y,'step')
      }
    }
    const routeTo=g.turnPoint??goal
    const target=view.project(routeTo,routeTo===goal?goal.lift+.23:1.24)
    const turn=angle(bearing(s,routeTo)-s.yaw)
    const lane=deck.lane
    const edge=!target.front||target.x<lane.safeLeft+19||target.x>lane.safeRight-19||
      target.y>h*.55&&(target.x<lane.left||target.x>lane.right)
    if(near!==goal.key&&!takedown&&!(s.ending==='free'&&!s.complete&&dist(s,goal)<8)){
      const px=edge?(turn>0?lane.right-16:lane.left+16):target.x
      const py=edge?Math.max(lane.top+46,h*.4):clamp(target.y-24,Math.max(lane.top+30,h*.245),h*.68)
      this.mark(px,py,edge?'way edge':routeTo!==goal?'way turn':'way',edge?(turn>0?'›':'‹'):'')
    }
    for(const k of siteKeys){
      const p=sites[k],d=dist(s,p)
      if(k===near||k===goal.key||!g.active(k)||d>(isScan?26:7.85)||d<.8)continue
      const t=view.project(p,p.lift+.32)
      if(!t.front||t.x<50||t.x>w-50||t.y<68||t.y>h-75||(!isScan&&!clearLine(s,p)))continue
      const name=(isScan||d<4)&&t.x>lane.safeLeft+60&&t.x<lane.safeRight-60&&
        (t.y<h*.46||t.x>lane.left+55&&t.x<lane.right-55)?p.name:''
      this.mark(t.x,t.y,'site',name,'background:'+p.color)
    }
    if(isScan||g.murmur>0){
      for(let i=0;i<devices.length;i++){
        const dev=devices[i],r=dist(s,dev)
        if(s.deviceTimes[i]||r>25+4*s.aug[0]||!clearLine(s,dev,g.eye,dev.height))continue
        const p=view.project(dev,dev.height)
        if(p.front&&p.x>24&&p.x<w-24&&p.y>81&&p.y<h-48){
          this.mark(p.x,p.y-19,'device'+(node?.id===i?' active':''),node?.id===i?dev.name+' · '+Math.round(r)+' m':'')
        }
      }
    }
    for(const d of g.awake){
      if(dist(d,s)>32)continue
      const see=g.visible(d)
      if(!see&&!d.tag&&!g.thermal)continue
      const p=view.project(d,d.height+.56)
      if(!p.front||p.x<lane.safeLeft||p.x>lane.safeRight||p.y>lane.bottom-27)continue
      const tagged=isScan||d.tag||d===aim||d.alert>.5
      if(!tagged&&!d.ally&&!d.stun&&!d.blind&&see&&dist(d,s)>12)continue
      const word=!see?'◇':d.ally?'ALLY':d.stun?'STUN':d.blind?'BLIND':(d===aim||isScan||d.kind==='Prime'?d.kind+(isScan?' · '+Math.round(dist(s,d))+' m':''):'')
      const pad=word?Math.min(w*.125,Math.max(35,word.length*6+8)):21
      this.mark(clamp(p.x,lane.safeLeft+pad,lane.safeRight-pad),
        clamp(d===aim?Math.min(p.y-10,h/2-28):p.y-9,lane.top+31,lane.bottom-35),
        'foe'+(d.ally?' allied':'')+(d===aim?' acquired':''),word,
        `--health:${clamp(d.hp*100/d.max,0,100)}%;--armor:${d.shield>0?'#65d6ff':'#ff6950'}`)
    }
    for(let i=this.index;i<this.marks.length;i++)this.marks[i].hidden=true
    const action=near==='case'&&!caseReady(g)?'Guarded':near==='call'&&!signalClear(g)?'Intercepted':near?ACTIONS[near]:''
    // Say why a place will refuse, before the player presses Use.
    const locked=near==='manifest'&&s.high?'Wait for low tide':
      near==='archive'&&(s.high||s.echoes.length<5)?'Locked: low tide + 5 Echoes':
      near?.startsWith('choir')&&!s.high?'Wait for high tide':''
    const prompt=takedown?'Takedown':near?(locked||action)+' · '+sites[near].name:''
    label(u.prompt,prompt&&deck.pad.deck==='play'?(g.opts.holdUse?'Hold ':'')+'Use · '+prompt:'')
    u.prompt.classList.toggle('holding',deck.holding)
    if(deck.holding)u.prompt.style.setProperty('--progress',deck.hold/.38*100+'%')
    label(u.task,g.uploading?'Uploading  '+Math.ceil(g.upload*100)+'%':node?'Surge · '+node.node.hint:g.reload?'Reloading':deck.pad.deck==='scan'?'HALO   '+Math.ceil(g.scan)+'s':g.danger>.81?'Detected':g.danger>.12?'Suspicious':s.ending==='free'&&!s.complete?'Wave '+s.wave+' / 7':'')
    label(u.hp,''+Math.ceil(s.hp))
    label(u.bw,''+Math.floor(s.bw))
    label(u.plate,s.shield>0?'+'+s.shield:'')
    ratio(u.redbar,s.hp/100);ratio(u.bluebar,s.bw/100)
    label(u.tide,(s.high?'↑ High tide':'↓ Low tide')+(s.heat?'   ·   '+s.heat+' heat':''))
    label(u.charges,g.canLull?'Lull  '+s.charges+'/'+maxCharges(s):'')
    label(u.clip,g.ready?''+s.ammo:'')
    label(u.reserve,g.ready?'/ '+s.reserve:'')
    label(u.round,g.ready&&s.round!=='standard'?s.round==='piercing'?'AP':'Shock':'')
    label(u.gunName,s.gigs.ward&&s.weapon==='sparrow'?'Hush':weapons[s.weapon].name)
    // Ammo counter doubles as the manual reload control.
    const gun=u.gunName.closest<HTMLElement>('.gun')!
    gun.classList.toggle('reloading',g.reload>0)
    gun.classList.toggle('empty',g.ready&&s.ammo===0)
    gun.classList.toggle('melee',!g.ready)
    const total=weapons[s.weapon].load||1
    u.reloadBar.style.transform='scaleX('+(g.reload>0?Math.max(0,1-g.reload/total):0).toFixed(3)+')'
    gun.setAttribute('aria-label',g.reload>0?'Reloading':g.ready?'Reload '+weapons[s.weapon].name+', '+s.ammo+' of '+s.reserve:'Arc blade')
    label(u.objective,goal.title)
    const direction=['N','NE','E','SE','S','SW','W','NW'][(Math.round(s.yaw*4/Math.PI)+8)%8]
    label(u.remaining,direction+'  ·  '+goal.text+'  ·  '+Math.ceil(dist(s,goal))+' m')
    label(u.cost,g.rewardTime?g.recents:'')
    this.captions(g)
    this.radar.canvas.hidden=!g.opts.mini
    if(g.opts.mini&&Math.abs(s.time-this.prev)>.12){this.prev=s.time;this.chart(g)}
  }
}
