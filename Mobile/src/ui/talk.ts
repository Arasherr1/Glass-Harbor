import {personas} from '../sim/talk.ts'
import type {Persona,Talk} from '../sim/talk.ts'

const escape=(v:string)=>v.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
// Newest first, so the latest answer stays above a phone keyboard.
export function chatLog(who:Persona,t:Talk){
  const lines=t.lines.slice().reverse().map(l=>'<p class="chat-'+l.role+'">'+
    (l.role==='system'?'':'<strong>'+(l.role==='user'?'Rook':personas[who])+'</strong> ')+escape(l.content)+'</p>').join('')
  return (t.busy?'<p class="chat-system">'+personas[who]+' is answering…</p>':'')+lines+
    '<p class="chat-note">AI replies can be wrong and do not change the story. Your messages are sent to Cloudflare, so leave out private details.</p>'
}
export const chatBody=(who:Persona,t:Talk)=>
  '<div class="chat-row"><input id="chat-input" maxlength="200" autocomplete="off" enterkeyhint="send" aria-label="Your message" placeholder="Say something…">'+
  '<button class="second" data-act="chat-send">Send</button></div><div id="chat-log" aria-live="polite">'+chatLog(who,t)+'</div>'
