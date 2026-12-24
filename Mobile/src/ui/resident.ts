import type {ResidentTopic} from '../net/citizen-world.ts';

export type ResidentPanelState = {
  citizenId:string;
  name:string;
  reply:string;
  trust:number;
  rapport:number;
  pending:boolean;
  known:boolean;
  error?:string;
};

const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c]!);

const choices:{topic:ResidentTopic;title:string;hint:string}[]=[
  {topic:'greet',title:'Say hello',hint:'Start a friendly conversation.'},
  {topic:'ask_local',title:'Ask about the harbor',hint:'Markets, places and local news.'},
  {topic:'ask_work',title:'Ask about work',hint:'Find out where crews need help.'},
  {topic:'thanks',title:'Thank them',hint:'Acknowledge a kindness.'},
  {topic:'challenge',title:'Challenge their view',hint:'Disagree, respectfully or otherwise.'}
];

export function residentPanel(state:ResidentPanelState){
  const name=escape(state.name||'Resident');
  const line=state.reply?escape(state.reply):'They are here. Choose a way to start the conversation.';
  const trust=Math.round(Math.max(-1,Math.min(1,state.trust))*100);
  const rapport=Math.round(Math.max(0,Math.min(1,state.rapport))*100);
  const actions=choices.map(choice=>
    '<button class="option" data-act="resident-topic-'+choice.topic+'"'+
    (state.pending?' disabled':'')+'>'+
    '<span>'+choice.title+'</span><strong>'+choice.hint+'</strong></button>'
  ).join('');
  return '<div class="settings resident-conversation">'+
    '<div class="resident-reply" role="status" aria-live="polite">'+
      '<strong>'+name+'</strong><p>'+line+'</p></div>'+
    (state.known
      ?'<div class="resident-metrics"><span>Trust '+(trust>0?'+':'')+trust+'</span>'+
        '<span>Rapport '+rapport+'%</span></div>'
      :'<div class="resident-metrics"><span>Trust &amp; rapport update after your first conversation.</span></div>')+
    (state.error?'<p class="chat-note">'+escape(state.error)+'</p>':'')+
    '<h3>What do you say?</h3>'+actions+
    '<p class="chat-note">Your relationship with this resident is private to this browser profile. Conversations do not change your campaign progress.</p>'+
    (state.pending?'<p class="chat-note" role="status">Waiting for the resident…</p>':'')+
    '</div>';
}
