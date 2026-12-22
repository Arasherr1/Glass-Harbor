import type {Scene} from './data.ts'
import type {State} from './state.ts'

// Optional free conversation. It never changes the run and is never saved.
export const personas={
  oyelaran:'Madam Oyelaran',pylon:'Pylon',varga:'Captain Varga',brine:'Brine',teo:'Doc Teo',lull:'Lull'
}
export type Persona=keyof typeof personas
const scenes:Partial<Record<Scene,Persona>>={
  bar:'oyelaran',aftermath:'oyelaran',lift:'varga',lease:'varga',brine:'brine',notice:'brine',
  tap:'pylon',pylon:'pylon',lock:'pylon',rest:'pylon',case:'teo',guarded:'teo',isolation:'teo',
  lull:'lull',intercept:'lull',antenna:'lull',call:'lull',dock:'lull',archive:'lull'
}
export const talker=(scene:Scene|null):Persona|null=>(scene&&scenes[scene])||null

export type Line={role:'user'|'assistant'|'system';content:string}
export type Talk={lines:Line[];busy:boolean}
const runs=new WeakMap<State,Map<Persona,Talk>>()
export function talk(s:State,who:Persona):Talk{
  let run=runs.get(s)
  if(!run)runs.set(s,run=new Map())
  let t=run.get(who)
  if(!t)run.set(who,t={lines:[],busy:false})
  return t
}
const trouble:Record<number,string>={
  429:'Too many calls at once. Wait a minute and try again.'
}
const noSignal='No signal. Free talk needs an internet connection. The story choices still work offline.'

export async function say(s:State,who:Persona,text:string,changed:()=>void=()=>{},send:typeof fetch=fetch){
  const t=talk(s,who),content=text.trim().slice(0,200)
  if(!content||t.busy)return false
  const line:Line={role:'user',content}
  // Only answered pairs go back to the server, newest last.
  const history=t.lines.filter((l,i)=>l.role==='assistant'||l.role==='user'&&t.lines[i+1]?.role==='assistant').slice(-6)
  t.lines.push(line);t.busy=true;changed()
  const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),20000)
  try{
    const {path,high,cargo,complete,ending,doc}=s
    const res=await send('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:stop.signal,
      body:JSON.stringify({who,facts:{path,high,cargo,complete,ending,doc},messages:[...history,line]})})
    const data=res.ok?await res.json():null
    t.lines.push(typeof data?.reply==='string'&&data.reply?
      {role:'assistant',content:data.reply}:{role:'system',content:trouble[res.status]??noSignal})
  }catch{
    t.lines.push({role:'system',content:noSignal})
  }finally{
    clearTimeout(timer);t.busy=false
    if(t.lines.length>40)t.lines.splice(0,t.lines.length-40)
    changed()
  }
  return true
}
