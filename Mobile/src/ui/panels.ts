import {frames} from '../performance.ts'
import licenses from '../../.generated/licenses.txt?raw'
import {district} from '../sim/layout.ts'
import {level,sync} from '../sim/state.ts'
import {gearEntries,haloEntries} from './radial.ts'
import type {Game, Options} from '../sim/game.ts'
import type {Slot} from '../sim/save.ts'
import {crest,icon} from './icons.ts'
import type {Icon} from './icons.ts'
import {journal,map} from './chart.ts'
import {guide,keyboard,settings} from './guide.ts'
import {story} from './story.ts'
import {chatBody} from './talk.ts'
import {personas,talk} from '../sim/talk.ts'
import type {Persona} from '../sim/talk.ts'
import {residentPanel} from './resident.ts'
import type {ResidentPanelState} from './resident.ts'

export type Panel='title'|'pause'|'equipment'|'guide'|'settings'|'keys'|'confirm'|'story'|'failed'|'loading'|'play'|'credits'|'journal'|'map'|'saves'|'performance'|'chat'|'resident'
export const round=(action:string,label:string,symbol:Icon)=>`<button class="round" data-act="${action}" aria-label="${label}" title="${label}">${icon(symbol)}</button>`
const primary=(key:string,label:string,symbol:Icon='play2')=>`<button class="primary" data-act="${key}">${label}${icon(symbol)}</button>`
const second=(key:string,label:string,symbol:Icon,disabled=false)=>`<button class="second" data-act="${key}" ${disabled?'disabled':''}>${icon(symbol)}${label}</button>`
const header=(title:string,sub:string)=>`<div class="heading"><div><strong class="small">${sub}</strong><h2>${title}</h2></div>${round('back','Go back','back')}</div>`
const sound=(o:Options)=>round('sound',o.sound?'Mute audio':'Enable audio',o.sound?'sound':'mute')
export const full=()=>document.fullscreenElement?round('full','Exit fullscreen','shrink'):document.fullscreenEnabled?round('full','Fullscreen','full'):''
const tools=(o:Options)=>`<div class="tools">${sound(o)}${full()}${round('settings','Settings','settings')}</div>`
export const logo=`<h1><span>Glass</span> <span>Harbor</span></h1>`
function home(o:Options,save:Slot|null,loading:boolean){
  const resume=save&&(save.finished?'Epilogue':'Continue')
  const buttons=loading?`<div class="starting" role="status"><i></i>Entering the harbor</div>`:
    `${primary('start',resume||'Start game')}<div class="home-extra">${second('guide','How to play','controls')}${save?second('new','New game','rewind'):''}${round('saves','Saves','logs')}</div>`
  return `<div class="cover"><div class="rain-veil"></div><div class="title-safe">
    <div class="tinytop"><div class="location">${crest}<div>Halcyon Reach <i></i> 2089</div></div>${loading?'':tools(o)}</div>
    <div class="brand">${logo}<div class="edition">Lullaby for a Dead Server</div></div>
    <div class="home-actions ${save?'with-save':''}">${buttons}</div>
  </div></div>`
}
// GH-UI-002: equipment and abilities stay reachable from the pause menu.
function equipment(g:Game){
  const s=g.s
  const guns=gearEntries(g).map(e=>'<button class="option" data-act="equip-'+e.key+'" aria-pressed="'+!!e.active+'"><span>'+e.label+(e.active?' · Equipped':'')+'</span><strong>'+e.detail.replace(' · Equipped','')+'</strong></button>').join('')
  const rounds=g.ready?'<h3>Ammunition</h3>'+[['standard','Standard'],['shock','Shock'],['piercing','AP']].map(([k,n])=>'<button class="option" data-act="round-'+k+'" aria-pressed="'+(s.round===k)+'"><span>'+n+'</span><strong>'+(s.round===k?'Loaded':'Select')+'</strong></button>').join(''):''
  const halo=haloEntries(g).map(e=>'<button class="option" data-act="power-'+e.key+'"'+(e.disabled?' disabled':'')+'><span>'+e.label+'</span><strong>'+e.detail+'</strong></button>').join('')
  return '<div class="settings"><h3>Weapons</h3>'+guns+rounds+'<h3>Halo'+(g.canLull?' &amp; Lull':'')+'</h3>'+halo+
    '<h3>Healing</h3><button class="option" data-act="heal"'+(s.hp>=100||!s.gels?' disabled':'')+'><span>Trauma gel</span><strong>× '+s.gels+'</strong></button></div>'
}
function pause(g:Game){
  const s=g.s,goal=g.objective()
  return `<div class="pause-page"><div class="tinytop">
    <div class="location">${crest}<div>${district(s.z,s.x)} <i></i> Paused</div></div>${tools(g.opts)}
    </div>
    <div class="pause-main">
      <div class="brief"><strong class="small">${s.pin?'Tracked':'Lullaby for a Dead Server'}</strong>
        <h2>${goal.title}</h2><p>${icon('diamond')} ${goal.text}</p>
        <div class="stats">LV ${level(s)} &nbsp; ${s.money} scrip &nbsp; ${sync(s)} Sync</div>
        ${primary('back','Resume','play')}</div>
      <div class="pause-grid">
        ${second('map','Map','turn')}${second('journal','Journal','logs')}
        ${second('saves','Save and Load','shield')}${second('guide','Help','controls')}
        ${second('heal','Gel × '+s.gels,'life',s.hp>=100||s.gels===0)}
        ${second('equipment','Equipment','controls')}
        ${second('home','Main menu','rewind')}
        ${g.canLull&&!g.scene?second('chat-lull','Talk to Lull','sound'):''}
      </div>
    </div></div>`
}
export const slotLabel=(slot:Slot|null)=>!slot?'Empty':district(slot.state.z,slot.state.x)+' · '+Math.floor(slot.state.time/60)+'m '+Math.floor(slot.state.time%60)+'s'
function saves(slots:(Slot|null)[],playing:boolean,status:string[]){
  return `<div class="saves">
    <div class="slot">${playing?second('quick','Quick save','shield'):''}${second('import','Import','logs')}${playing?second('checkpoint','Retry checkpoint','rewind'):''}</div>
    ${[0,4,5,1,2,3].map(i=>{const slot=slots[i];return `<div class="slot"><p>${i===5?'Before the radio call':i===4?'Quick save':i?'Manual save '+i:'Autosave'}<span>${slotLabel(slot)}${status[i]?' · '+status[i]:''}</span></p>
      ${i>0&&i<4&&playing?second('save-'+i,'Save','shield'):''}
      ${slot?second('load-'+i,'Load','play'):''}
      ${slot?second('export-'+i,'Export','logs'):''}
    </div>`}).join('')}
    <div class="slot">${second('protect','Protect browser storage','shield')}</div>
    <p>Progress is saved on this device in this browser. Export a file before clearing site data or changing devices.</p></div>`
}
export function gate(kind:'expand'|'rotate'){
  return `<div class="rotate"><div class="rotate-content">
   ${crest}<h2>${kind==='rotate'?'Turn your phone':'Make more room'}</h2>
   <p>${kind==='rotate'?'Play Glass Harbor in landscape. Turn off rotation lock, then hold your phone sideways.':'Hide the address bar or open the game from your home screen. The controls need a little more height.'}</p>
   ${document.fullscreenEnabled&&!document.fullscreenElement?primary('full','Fullscreen','full'):''}</div></div>`
}
export type Confirmation={title:string;body:string;confirm:string;label:string}
export function panel(name:Panel,g:Game,slots:(Slot|null)[],inGame:boolean,confirm:Confirmation,armed:string,reason:string,status:string[]=[],who:Persona='lull',resident:ResidentPanelState|null=null){
  const o=g.opts
  if(name==='play')return ''
  if(name==='story')return story(g)
  if(name==='title'||name==='loading')return home(o,slots[0],name==='loading')
  if(name==='pause')return pause(g)
  if(name==='failed')return `<div class="error-page"><div class="copy">${crest}<h2>Signal lost</h2>
    <p>${reason}</p><p>If this persists, close other tabs and reopen in current Chrome or Safari with WebGL 2 enabled.</p>
    ${primary('reopen','Reload on Low','reload')}${second('saves','Save files','logs')}</div></div>`
  const page=(title:string,subtitle:string,body:string,mode='')=>`<div class="page ${mode}">${header(title,subtitle)}<div class="scroll bodycopy">${body}</div></div>`
  switch(name){
    case 'chat':return page(personas[who],'Open line',chatBody(who,talk(g.s,who)))
    case 'resident':return page(resident?.name??'Resident','Lantern Row / Conversation',residentPanel(resident??{citizenId:'',name:'Resident',reply:'',trust:0,rapport:0,pending:false,known:false}))
    case 'equipment':return page('Equipment','Gear   /   Halo',equipment(g))
    case 'map':return page('District map','Halcyon Reach',map(g),'map-page')
    case 'journal':return page('Journal','Rook   /   Personal',journal(g))
    case 'guide':return page('How to play','Field guide',guide())
    case 'settings':return page('Settings','Halo   /   Personal',settings(o))
    case 'keys':return page('Keyboard',armed?'Press a key or Esc to cancel':'Select an action to rebind',keyboard(o,armed))
    case 'saves':return page('Save files','Local storage',saves(slots,inGame,status))
    case 'confirm':return page(confirm.title,'Glass Harbor',`<div class="copy"><p>${confirm.body}</p><div class="confirmation">${primary('confirm',confirm.label,'yes')}${second('back','Cancel','close')}</div></div>`,'dialog-page')
    case 'performance':return page('Frame report','Display',`<div class="copy">
      <p>Record the time between gameplay frames and the draw calls for each frame. Menus and pauses are excluded. Your recording stays in this tab until you reload or start a new one.</p>
      ${frames.samples?`<p id="frame-summary">${frames.summary()}</p>`:''}
      <div class="slot">${frames.running?second('stop-report','Stop recording','close'):second('start-report',frames.samples?'Record again':'Start recording','play')}
      ${frames.samples?second('download-report','Export CSV','logs'):''}</div>
      <p>${frames.running?'Recording when you play. Return here to save your results.':'Choose a graphics setting before recording.'} Up to 60,000 frames (about 33 minutes at 30 FPS). Memory and temperature require separate device tools.</p>
      </div>`)
    case 'credits':return page('Credits','Glass Harbor',`<div class="copy"><h3>Glass Harbor</h3><p>Halcyon Reach · Lullaby for a Dead Server</p><p>Based on the Glass Harbor design by Arash. Web edition developed with Codex. Original title and character paintings created with OpenAI image generation. Runtime landscapes, sound and music are generated locally.</p>
      <h3>Third-party licenses</h3><pre>${licenses.replaceAll('&','&amp;').replaceAll('<','&lt;')}</pre></div>`)
  }
}
