import {exchange} from '../sim/contacts.ts'
import {annexes,blocks,siteKeys,sites,district,echoes,dist,path,lastZ} from '../sim/layout.ts'
import type {SiteKey} from '../sim/layout.ts'
import {sync,level,finishedGig,tier} from '../sim/state.ts'
import {eachGig,echoNotes,origins,gigs,perks,jackets,mods,gear,weapons,resultLines,augments} from '../sim/data.ts'
import {choice} from './story.ts'
import {icon} from './icons.ts'
import type {Game} from '../sim/game.ts'
const grid=`<path fill="#184147" stroke="#357171" stroke-width=".3" d="M-3 -6.6H96L100 -3.4H122L126 -6.6H154V6.6H126L122 3.4H100L96 6.6H-3Z"/>
 ${annexes.map(a=>`<rect x="${a.min}" y="${a.side<0?-a.outer:a.inner}" width="${a.max-a.min}" height="${a.outer-a.inner}" fill="#1e454a" stroke="#397377" stroke-width=".3"/><path stroke="#1e454a" stroke-width="4" d="M${a.entry} 0v${a.side*15}"/>`).join('')}
 ${blocks.map(b=>`<rect x="${b.z-b.d/2}" y="${b.x-b.w/2}" width="${b.d}" height="${b.w}" fill="${b.h>2?'#06191e':'#37616b'}"/>`).join('')}`
export function map(g:Game){
  const s=g.s,goal=g.objective(),ep=lastZ(s)
  const marks=siteKeys.filter(k=>g.active(k)&&sites[k].z<=ep)
    .sort((a,b)=>dist(s,sites[a])-dist(s,sites[b]))
  const title=(k:SiteKey)=>sites[k].name
  const road=path(s,goal,s)
  return `<div class="map-layout"><div class="map-wrap">
    <svg class="chart" viewBox="-5 -48 166 92" aria-label="Map from Lantern Row on the left to Meridian Dock on the right">
      ${grid}
      ${s.high?'<rect x="37" y="-6.5" width="23" height="3.2" fill="#269fe0"/>':''}
      ${ep<154?`<rect x="${ep}" y="-41" width="${155-ep}" height="80" fill="#03161bd6"/><path d="M${ep} -7v14" stroke="#d75536" stroke-width="1"/>`:''}
      <g fill="#c9e9df" font-size="4.4" font-family="Barlow Condensed" font-weight="700" text-anchor="middle">
        <text x="20.5" y="-42">DRY DOCK</text><text x="67.5" y="-42">WARD NINE</text>
        <text x="111" y="41.5">GARDEN</text><text x="14" y="13">LANTERN ROW</text>
        <text x="49" y="13">MARKET</text><text x="83" y="13">CLINIC</text><text x="141" y="13">DOCK</text>
      </g>
      ${marks.map(k=>`<circle cx="${sites[k].z}" cy="${sites[k].x}" r="1.22" fill="${sites[k].color}"/>`).join('')}
      <polyline fill="none" stroke="#ffe09c" stroke-width=".6" stroke-dasharray="1 1" points="${road.map(p=>p.z+','+p.x).join(' ')}"/>
      <path fill="#fdb858" stroke="#ffe3a6" stroke-width=".55" d="M${goal.z} ${goal.x-2.3}l2.3 2.3-2.3 2.3-2.3-2.3Z"/>
      <path transform="translate(${s.z} ${s.x}) rotate(${s.yaw*180/Math.PI})" fill="#92ffe4" stroke="#031a1c" stroke-width=".5" d="M4 0L-2 -2.6-1 0-2 2.6Z"/>
    </svg>
    <p>${icon('turn')} Rook &nbsp; <b>◇</b> Job &nbsp; <i>●</i> Echoes</p>
    <p>${s.high?'High tide':'Low tide'} · ${Math.max(1,Math.ceil((360-s.tide)/60))} min to turn</p>
  </div><div class="scroll">
    ${choice('track-','Main job',s.complete?'Free roam':'Lullaby for a Dead Server')}
    ${marks.map(k=>choice('track-'+k,`<span style="color:${sites[k].color}">◆</span> ${title(k)}`,district(sites[k].z,sites[k].x)+' · '+Math.ceil(dist(s,sites[k]))+' m')).join('')}
  </div></div>`
}
export function journal(g:Game){
  const s=g.s
  const notes=[
    'The loan officer kept calling it a gift. Twelve hundred scrip, paid in four installments. I used to blink for free.',
    s.job&&(s.truth?'I told her the number. She topped up my bowl without a word.':'I lied about the lease. She took her time washing my bowl.'),
    s.lifted&&'Varga was right there in the bar. A cup of tea gone cold and the names of every courier in the city.',
    s.intel&&({hack:'Pylon calls it a handshake. Felt like a hook in the eye.',steal:'The man on my stolen pass is smiling. I hope the door doesn’t ask me to.',talk:'Brine called his crew off. I don’t think he ever wanted them to fight.'})[s.intel],
    s.cargo&&(s.saints?'Teo says the girl in the case could count a whole room’s heartbeats. I can barely hear my own.':'I shot a doctor for a battery. Lull hasn’t asked me why.'),
    s.contact&&'It was quiet on the line. I picked '+(s.contact==='solo'?'silence':s.contact[0].toUpperCase()+s.contact.slice(1))+'. She hummed while we waited.',
    s.debriefed&&(s.doc==='kill'?'The clinic sign came down. Oyelaran turned the stool around so I wouldn’t have to look at it.':'Oyelaran kept my seat. The kettle whistled the last note.'),
    s.ending&&s.complete&&resultLines[s.ending][1]
  ].filter(Boolean).reverse()
  const done=eachGig.filter(k=>finishedGig(s,k)).length
  return `<div class="copy"><h3>Rook &nbsp; / &nbsp; ${s.path<0?'Courier':origins[s.path]+' · '+perks[s.path]}</h3>
    <p>${level(s)} LV &nbsp; · &nbsp; ${s.xp} XP &nbsp; · &nbsp; ${s.money} scrip &nbsp; · &nbsp; ${sync(s)} Sync</p>
    <p>Meridian ${s.rep[0]} &nbsp; · &nbsp; Saints ${s.rep[1]} &nbsp; · &nbsp; Tidewatch ${s.rep[2]}</p>
    ${choice('track-','Lullaby for a Dead Server',s.complete?'Complete':s.pin?'Return to the main job':g.objective().title)}
    <h3>Local work &nbsp; / &nbsp; ${done} of 4</h3>
    ${s.job?eachGig.filter(k=>k!=='ward'||s.echoes.length>=5||finishedGig(s,k)).map(k=>choice('track-'+k,gigs[k].name,finishedGig(s,k)?'Complete':gigs[k].brief+' '+gigs[k].reward,finishedGig(s,k)||k==='choir'&&!s.cargo)).join(''):'<p>Ask Oyelaran about work on Lantern Row.</p>'}
    <h3>Field notes</h3>${notes.map(n=>`<p>${n}</p>`).join('')}
    ${s.heard.length?`<h3>Conversations</h3>${[...s.heard].reverse().map(k=>{
      const item=exchange(k,s.path)!
      return `<p><b>Rook &nbsp; / &nbsp; ${item[0]}</b><br>${item[1]}</p>`
    }).join('')}`:''}
    <h3>Gear</h3><p>Lease balance ${1200-s.paid*300} scrip · Halo tier ${tier(s)}<br>
    ${s.jacket===-1?'Courier jacket':jackets[s.jacket]} · ${augments.map((a,i)=>a[0]+' '+s.aug[i]).join(' / ')}</p>
    ${gear.slice(0,3).map((k,i)=>`<p><b>${i===0&&s.gigs.ward?'Hush':weapons[k].name}</b> &nbsp; ${s.weaponMods[i].map(id=>mods[id][0]).join(' · ')||'Stock'}</p>`).join('')}
    <h3>Ward Nine &nbsp; / &nbsp; ${s.echoes.length} of 10</h3>
    ${s.echoes.length?s.echoes.map(k=>`<p><b>${sites[k].name}</b><br>${echoNotes[echoes.indexOf(k)]}</p>`).join(''):'<p>Look for violet signals. Their stories appear here.</p>'}
  </div>`
}
