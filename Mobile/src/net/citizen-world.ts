export type CitizenConnectionState = 'idle'|'connecting'|'connected'|'reconnecting'|'unavailable';

export type CitizenSnapshot = {
  citizenId: string;
  agentId: string;
  id: number;
  name: string;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  walk: number;
  speed: number;
  scale: number;
  cower: number;
  activity: string;
  goal: string;
  doing: boolean;
  vendor: boolean;
  job: number;
  home: number;
  place: number;
  traits: Record<string, number>;
  needs: Record<string, number>;
  trust: number;
  wary: number;
  friends: number[];
  alarm: {x:number;z:number}|null;
  afraidUntil: number;
  appearanceSeed: number;
  revision: number;
};

export type ResidentTopic = 'greet'|'ask_local'|'ask_work'|'thanks'|'challenge';
export type ResidentInteractionResult = {
  ok:boolean;
  interactionId?:string;
  citizenId?:string;
  name?:string;
  line?:string;
  trust?:number;
  rapport?:number;
  replayed?:boolean;
  code?:string;
};
type Presence = {x:number;z:number;high:boolean};
type Envelope = {
  type?: string;
  protocolVersion?: number;
  worldRevision?: number;
  baseRevision?: number|null;
  serverTime?: number;
  simulationTime?: number;
  npcSimulation?: string;
  authorityReady?: boolean;
  citizens?: unknown;
  ok?: boolean;
  interactionId?: string;
  citizenId?: string;
  name?: string;
  line?: string;
  trust?: number;
  rapport?: number;
  replayed?: boolean;
  code?: string;
};

const PROTOCOL_VERSION = 1;
const WEBSOCKET_PROTOCOL = 'glass-harbor.world.v1';
const DISTRICT_ID = 'lantern-row';
const HEARTBEAT_MS = 1000;
const INTERPOLATION_MS = 1000;
const MAX_RECONNECT_MS = 15_000;
const clamp = (n:number,min=0,max=1) => Math.min(max,Math.max(min,n));
const finite = (n:unknown):n is number => typeof n === 'number' && Number.isFinite(n);
const integer = (n:unknown):n is number => typeof n === 'number' && Number.isInteger(n);
const safeInteger = (n:unknown):n is number => typeof n === 'number' && Number.isSafeInteger(n);

function cleanCitizen(value: unknown): CitizenSnapshot|null {
  if (!value || typeof value !== 'object') return null;
  const c = value as Record<string, unknown>;
  if (typeof c.citizenId !== 'string' || !/^citizen_\d{3}$/.test(c.citizenId) ||
      typeof c.agentId !== 'string' || !/^agent_\d{3}$/.test(c.agentId) ||
      !integer(c.id) || c.id<0 || c.id>=40 ||
      typeof c.name !== 'string' || c.name.length>32 ||
      !finite(c.x) || !finite(c.z) || c.x< -45 || c.x>45 || c.z< -6 || c.z>160 ||
      !finite(c.yaw) || !finite(c.phase) || !finite(c.walk) || !finite(c.speed) ||
      !finite(c.scale) || !finite(c.cower) ||
      typeof c.activity!=='string' || typeof c.goal!=='string' ||
      typeof c.doing!=='boolean' || typeof c.vendor!=='boolean' ||
      !integer(c.job) || !integer(c.home) || !integer(c.place) ||
      !c.traits || typeof c.traits!=='object' || !c.needs || typeof c.needs!=='object' ||
      !finite(c.trust) || !finite(c.wary) || !Array.isArray(c.friends) ||
      !finite(c.afraidUntil) || !safeInteger(c.appearanceSeed) || c.appearanceSeed<0 ||
      !safeInteger(c.revision) || c.revision<0) return null;
  const alarm = c.alarm===null ? null :
    c.alarm && typeof c.alarm==='object' &&
    finite((c.alarm as Record<string,unknown>).x) &&
    finite((c.alarm as Record<string,unknown>).z)
      ? {x:(c.alarm as Record<string,number>).x,z:(c.alarm as Record<string,number>).z} : null;
  if (c.alarm!==null && alarm===null) return null;
  const traits:Record<string,number> = {};
  const needs:Record<string,number> = {};
  for (const [key,value] of Object.entries(c.traits as Record<string,unknown>)) {
    if (!/^[a-zA-Z]{1,24}$/.test(key) || !finite(value) || value<0 || value>1) return null;
    traits[key]=value;
  }
  for (const [key,value] of Object.entries(c.needs as Record<string,unknown>)) {
    if (!/^[a-zA-Z]{1,24}$/.test(key) || !finite(value) || value<0 || value>1) return null;
    needs[key]=value;
  }
  const friends=(c.friends as unknown[]).filter(
    (id):id is number=>integer(id)&&id>=0&&id<40
  );
  return {
    citizenId:c.citizenId,agentId:c.agentId,id:c.id as number,name:c.name,
    x:c.x,z:c.z,yaw:c.yaw,phase:c.phase,walk:clamp(c.walk as number),
    speed:clamp(c.speed as number,0,3),scale:clamp(c.scale as number,.6,1.5),
    cower:clamp(c.cower as number),activity:c.activity,goal:c.goal,doing:c.doing,
    vendor:c.vendor,job:c.job as number,home:c.home as number,place:c.place as number,
    traits,needs,trust:clamp(c.trust as number,-1,1),wary:clamp(c.wary as number,0,1),
    friends,alarm,afraidUntil:c.afraidUntil,appearanceSeed:c.appearanceSeed as number,
    revision:c.revision as number
  };
}
function cleanPopulation(value:unknown):CitizenSnapshot[]|null{
  if(!Array.isArray(value)||value.length!==40)return null;
  const out=value.map(cleanCitizen);
  if(out.some(c=>c===null))return null;
  const citizens=out as CitizenSnapshot[];
  const ids=new Set(citizens.map(c=>c.id));
  const names=new Set(citizens.map(c=>c.citizenId));
  const agents=new Set(citizens.map(c=>c.agentId));
  const identityMatches=citizens.every(c=>
    c.citizenId==='citizen_'+String(c.id+1).padStart(3,'0') &&
    c.agentId==='agent_'+String(c.id+1).padStart(3,'0'));
  return ids.size===40&&names.size===40&&agents.size===40&&identityMatches
    ?citizens.sort((a,b)=>a.id-b.id):null;
}
const angleLerp=(a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

export class CitizenWorldClient {
  state:CitizenConnectionState='idle';
  authorityReady=false;
  simulationTime=0;
  worldRevision=0;
  private active=false;
  private socket:WebSocket|null=null;
  private sessionId:string|null=null;
  private seq=0;
  private heartbeatTimer=0;
  private reconnectTimer=0;
  private reconnectAttempt=0;
  private generation=0;
  private stateListener:(state:CitizenConnectionState)=>void=()=>{};
  private interactionListener:(result:ResidentInteractionResult)=>void=()=>{};
  private presenceProvider:(()=>Presence)|null=null;
  private from:CitizenSnapshot[]=[];
  private to:CitizenSnapshot[]=[];
  private sampled:CitizenSnapshot[]=[];
  private receivedAt=0;
  private lastHeartbeatAckAt=0;
  private readonly onOnline=()=>{if(this.active&&!this.socket)this.scheduleReconnect(this.generation)};
  private readonly onOffline=()=>{if(this.active)this.setState('reconnecting')};

  onState(listener:(state:CitizenConnectionState)=>void){
    this.stateListener=listener;
    listener(this.state);
  }

  onInteraction(listener:(result:ResidentInteractionResult)=>void){
    this.interactionListener=listener;
  }

  nearestCitizen(x:number,z:number,radius=2.8):CitizenSnapshot|null{
    if(!this.authorityReady||!finite(x)||!finite(z))return null;
    let nearest:CitizenSnapshot|null=null,best=radius;
    for(const citizen of this.sample()){
      const distance=Math.hypot(citizen.x-x,citizen.z-z);
      if(distance<best){best=distance;nearest=citizen;}
    }
    return nearest;
  }

  requestResidentInteraction(citizenId:string,topic:ResidentTopic='greet'):string|null{
    const socket=this.socket;
    if(!this.authorityReady||!socket||socket.readyState!==WebSocket.OPEN||
       !/^citizen_(?:00[1-9]|0[1-3][0-9]|040)$/.test(citizenId)||
       !['greet','ask_local','ask_work','thanks','challenge'].includes(topic))return null;
    const interactionId=crypto.randomUUID();
    const message={
      type:'RESIDENT_INTERACTION',protocolVersion:PROTOCOL_VERSION,seq:++this.seq,
      interactionId,citizenId,topic
    };
    try{socket.send(JSON.stringify(message));return interactionId}
    catch{try{socket.close()}catch{};return null}
  }

  connect(presenceProvider:()=>Presence){
    this.presenceProvider=presenceProvider;
    if(this.active)return;
    this.active=true;
    this.generation++;
    window.addEventListener('online',this.onOnline);
    window.addEventListener('offline',this.onOffline);
    document.addEventListener('visibilitychange',this.onVisibility);
    this.setState('connecting');
    void this.openSession(this.generation);
  }

  disconnect(){
    this.active=false;
    this.generation++;
    window.removeEventListener('online',this.onOnline);
    window.removeEventListener('offline',this.onOffline);
    document.removeEventListener('visibilitychange',this.onVisibility);
    this.clearTimers();
    const socket=this.socket;
    this.socket=null;
    if(socket&&socket.readyState<2){
      try{socket.close(1000,'Game closed')}catch{}
    }
    this.authorityReady=false;
    this.setState('idle');
    const sessionId=this.sessionId;
    this.sessionId=null;
    if(sessionId)void fetch('/api/world/logout?districtId='+DISTRICT_ID,{
      method:'POST',credentials:'same-origin',keepalive:true
    }).catch(()=>{});
  }

  private onVisibility=()=>{
    if(!this.active||document.hidden)return;
    if(this.socket?.readyState===WebSocket.OPEN)this.sendHeartbeat();
    else this.scheduleReconnect(this.generation);
  };

  private clearTimers(){
    if(this.heartbeatTimer)window.clearInterval(this.heartbeatTimer);
    if(this.reconnectTimer)window.clearTimeout(this.reconnectTimer);
    this.heartbeatTimer=0;this.reconnectTimer=0;
  }

  private setState(state:CitizenConnectionState){
    if(this.state===state)return;
    this.state=state;
    this.stateListener(state);
  }

  private async openSession(generation:number){
    if(!this.active||generation!==this.generation)return;
    try{
      const response=await fetch('/api/world/session',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({districtId:DISTRICT_ID})
      });
      if(!response.ok)throw new Error('session_'+response.status);
      const data=await response.json() as {sessionId?:unknown;authorityReady?:unknown};
      if(generation!==this.generation||!this.active)return;
      if(typeof data.sessionId!=='string'||!/^[-0-9a-f]{36}$/i.test(data.sessionId)){
        throw new Error('invalid_session');
      }
      this.sessionId=data.sessionId;
      this.openSocket(generation);
    }catch{
      this.authorityReady=false;
      this.setState('unavailable');
      this.scheduleReconnect(generation);
    }
  }

  private openSocket(generation:number){
    if(!this.active||generation!==this.generation||!this.sessionId)return;
    this.setState(this.reconnectAttempt?'reconnecting':'connecting');
    const url=new URL('/api/world/connect',location.href);
    url.protocol=url.protocol==='https:'?'wss:':'ws:';
    url.searchParams.set('districtId',DISTRICT_ID);
    url.searchParams.set('sessionId',this.sessionId);
    let socket:WebSocket;
    try{socket=new WebSocket(url,WEBSOCKET_PROTOCOL)}catch{
      this.scheduleReconnect(generation);return;
    }
    this.socket=socket;
    socket.onopen=()=>{
      if(generation!==this.generation||!this.active){socket.close(1000,'Stale connection');return;}
      this.reconnectAttempt=0;
      this.lastHeartbeatAckAt=performance.now();
      this.setState('connected');
      this.sendHeartbeat();
      if(this.heartbeatTimer)window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer=window.setInterval(()=>{
        if(performance.now()-this.lastHeartbeatAckAt>5_000){
          try{socket.close(4009,'Heartbeat timeout')}catch{}
          return;
        }
        this.sendHeartbeat();
      },HEARTBEAT_MS);
    };
    socket.onmessage=event=>{
      if(generation!==this.generation||typeof event.data!=='string')return;
      this.consume(event.data);
    };
    socket.onerror=()=>{try{socket.close()}catch{}};
    socket.onclose=event=>{
      if(this.socket===socket)this.socket=null;
      if(this.heartbeatTimer)window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer=0;
      if(!this.active||generation!==this.generation)return;
      this.authorityReady=false;
      this.setState('reconnecting');
      if(event.code===4000||event.code===4002||event.code===4003){
        this.sessionId=null;
        this.scheduleReconnect(generation,true);
      }else{
        this.scheduleReconnect(generation);
      }
    };
  }

  private scheduleReconnect(generation=this.generation,newSession=false){
    if(!this.active||generation!==this.generation||this.reconnectTimer)return;
    if(newSession)this.sessionId=null;
    const attempt=this.reconnectAttempt++;
    if(attempt>=4)this.sessionId=null;
    const base=Math.min(MAX_RECONNECT_MS,500*Math.pow(2,Math.min(attempt,5)));
    const delay=Math.round(base*(.75+Math.random()*.5));
    this.reconnectTimer=window.setTimeout(()=>{
      this.reconnectTimer=0;
      if(!this.active||generation!==this.generation)return;
      if(this.sessionId)this.openSocket(generation);
      else void this.openSession(generation);
    },delay);
  }

  private sendHeartbeat(){
    const socket=this.socket;
    if(!socket||socket.readyState!==WebSocket.OPEN)return;
    const presence=this.presenceProvider?.();
    if(!presence||!finite(presence.x)||!finite(presence.z))return;
    const message={
      type:'HEARTBEAT',protocolVersion:PROTOCOL_VERSION,seq:++this.seq,
      x:presence.x,z:presence.z,high:presence.high===true
    };
    try{socket.send(JSON.stringify(message))}catch{try{socket.close()}catch{}}
  }

  private consume(raw:string){
    if(raw.length>128_000)return;
    let message:Envelope;
    try{message=JSON.parse(raw) as Envelope}catch{return;}
    if(message.protocolVersion!==PROTOCOL_VERSION)return;
    if(message.type==='WORLD_STATUS'){
      this.authorityReady=message.authorityReady===true;
      if(this.authorityReady)this.setState('connected');
      return;
    }
    if(message.type==='HEARTBEAT_ACK'){
      this.lastHeartbeatAckAt=performance.now();
      return;
    }
    if(message.type==='RESIDENT_INTERACTION_RESULT'){
      const valid=typeof message.ok==='boolean'&&
        typeof message.interactionId==='string'&&/^[0-9a-f-]{36}$/i.test(message.interactionId)&&
        typeof message.citizenId==='string'&&/^citizen_(?:00[1-9]|0[1-3][0-9]|040)$/.test(message.citizenId);
      if(!valid)return;
      const result:ResidentInteractionResult={
        ok:message.ok===true,interactionId:message.interactionId,citizenId:message.citizenId,
        ...(typeof message.name==='string'&&message.name.length<=32?{name:message.name}:{}),
        ...(typeof message.line==='string'&&message.line.length<=180?{line:message.line}:{}),
        ...(finite(message.trust)?{trust:clamp(message.trust,-1,1)}:{}),
        ...(finite(message.rapport)?{rapport:clamp(message.rapport)}:{}),
        ...(message.replayed===true?{replayed:true}:{}),
        ...(typeof message.code==='string'?{code:message.code.slice(0,32)}:{})
      };
      this.interactionListener(result);
      return;
    }
    if(message.type==='ERROR'){
      if(message.code==='session'){this.sessionId=null;this.socket?.close(4000,'Session expired')}
      return;
    }
    if(message.type!=='WORLD_SNAPSHOT'&&message.type!=='WORLD_DELTA')return;
    if(!Number.isSafeInteger(message.worldRevision)||!Array.isArray(message.citizens))return;
    const population=cleanPopulation(message.citizens);
    if(!population)return;
    const nextRevision=message.worldRevision as number;
    if(message.type==='WORLD_DELTA'&&nextRevision<=this.worldRevision)return;
    this.from=this.to.length?this.to:population;
    this.to=population;
    this.worldRevision=nextRevision;
    this.simulationTime=finite(message.simulationTime)?message.simulationTime:this.simulationTime;
    this.receivedAt=performance.now();
    this.authorityReady=message.authorityReady===true;
    if(message.type==='WORLD_SNAPSHOT')this.from=population;
    this.sampled=population.map(c=>({...c}));
    if(this.authorityReady)this.setState('connected');
  }

  sample(now=performance.now()):readonly CitizenSnapshot[]{
    if(!this.to.length)return this.sampled;
    const alpha=clamp((now-this.receivedAt)/INTERPOLATION_MS);
    const previous=new Map(this.from.map(c=>[c.id,c]));
    for(let i=0;i<this.to.length;i++){
      const target=this.to[i];
      const source=previous.get(target.id)??target;
      const out=this.sampled[i]??({...target});
      Object.assign(out,target,{
        x:source.x+(target.x-source.x)*alpha,
        z:source.z+(target.z-source.z)*alpha,
        yaw:angleLerp(source.yaw,target.yaw,alpha),
        phase:source.phase+(target.phase-source.phase)*alpha,
        walk:source.walk+(target.walk-source.walk)*alpha,
        cower:source.cower+(target.cower-source.cower)*alpha
      });
      this.sampled[i]=out;
    }
    return this.sampled;
  }
}

export const citizenWorld=new CitizenWorldClient();
