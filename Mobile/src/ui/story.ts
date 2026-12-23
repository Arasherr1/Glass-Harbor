import {exchange} from '../sim/contacts.ts'
import {talker,personas} from '../sim/talk.ts'
import {icon} from './icons.ts'
import {choices,price} from '../sim/campaign.ts'
import {gigs,eachGig,origins,lifeBonuses,resultLines,leaseNames,augments,jackets,jacketEffects,mods,weapons,gear} from '../sim/data.ts'
import {sync,finishedGig,specialist,tier} from '../sim/state.ts'
import type {Game} from '../sim/game.ts'

export function choice(act:string,label:string,detail='',locked=false){
  return `<button class="choice" data-act="${act}" ${locked?'disabled':''}><span>${label}${detail?' <small>'+detail+'</small>':''}</span>${icon(locked?'lock':'skip')}</button>`
}
const names=['Madam Oyelaran','Pylon','Captain Varga','Brine','Doc Teo','Lull']
export function story(g:Game){
  const s=g.s,ending=s.ending
  let portrait=0,sub='',name='',line='',actions='',dismiss=true,wide=false
  const opt=(act:string,title:string,detail='',locked=false)=>{actions+=choice(act,title,detail,locked)}
  const speaker=(index:number,bio:string,text:string)=>{
    portrait=index;name=names[index];sub=bio;line='“'+text+'”'
  }
  switch(g.scene){
    case 'path':
      speaker(0,'Kettle & Static   /   01','Sit down, Rook. You keep covering that eye like it hurts. What did you do before the lease?')
      for(const [i,id] of ['runner','union','cadet'].entries())opt(id,origins[i],lifeBonuses[i])
      break
    case 'bar':
      speaker(0,origins[s.path]+'   /   The offer',[
        'I still have your old tunnel map. One sealed case from the clinic to Meridian Dock. It clears the lease. How deep are you in?',
        'I remember the strike. You fed six families. Run one case from the clinic to Meridian Dock. They’ll clear the lease. How much is left?',
        'You know how Meridian writes a contract. A sealed case, from the clinic to their dock. They’ll waive the debt. What do you owe?'
      ][s.path])
      opt('truth','“All twelve hundred.”','Tell the truth. Gain a contact and a discount.')
      opt('lie','“They stopped counting.”','Bluff. Take a spare armored vest instead.')
      break
    case 'lift':
      speaker(2,'Meridian   /   Lease services','Good evening, Rook. I was two tables away. Tell your broker the clinic is under quarantine. And tell me, can that eye of yours still see in the dark?')
      opt('ride','Take the lift to Stilt Market',s.path===0?'Tide-runner · Look for the sluice on the left.':'Find a way into the Salt Saints clinic.')
      break
    case 'brine':
      speaker(3,'Stilt Market   /   Salt Saints','A courier. Of course. The port is drowning and the brass wants a parcel. Help Teo keep his lights on and I’ll get my crew out of your way.')
      opt('talk',s.path===1?'“Same crew, same tide.”':'“Teo gets the power cell.”',s.path===1?'Union favor · Gain Sync and safe passage.':'Win Saints favor. Patrols stand down.')
      break
    case 'tap':
      speaker(1,'Tidewatch   /   Intercept','I can put your eye on the clinic whitelist. But the scanner takes a little piece of you with it. No refunds.')
      opt('hack',s.path===2?'“I remember the back door.”':'“Put me on the list.”','20 BW · Pylon’s trust, traced signal and cheaper override.')
      break
    case 'card':
      speaker(3,'Market scanner   /   Open channel','Someone’s rummaging through the workers’ lockers. Shut it down. If you see a badge without a face, fire.')
      opt('steal','Pocket the pass','Get through the clinic gate with 30 armor. The Saints turn hostile.')
      break
    case 'pylon':
      speaker(1,'Tidewatch   /   Private line','I found a deletion order for your package. A machine doesn’t sing to itself, Rook. If you can get three Sync, I can hide her in the tide network.')
      opt('trust','Link Halo to Tidewatch','Pylon will help you at the dock.')
      break
    case 'guarded':
      speaker(4,'Clinic   /   Case sealed',s.intel==='steal'?
        'Get low so Prime can see your badge. Crouch and try again. If you start shooting, aim for the core.':
        'That lens is on the lock. Blind it with Halo, slip up quietly while it’s looking away, or kill the drone. You can also turn it against Meridian.')
      opt('warden','Show me the drone override','In the clinic. Recruit Prime for your escape.')
      opt('isolation','Find the Ward Nine breaker','Go around the patrol and cut power remotely.')
      opt('fight','Stay here',s.intel==='steal'?'Tap Crouch, then Use.':'Crouch undetected, blind Prime or break its shield.')
      break
    case 'intercept':
      speaker(5,'Garden Span   /   Open frequency','I hear them breathing on the line. If I call now they’ll know who picked up. Can you make it quiet?')
      opt('antenna','Find the garden repeater','Bounce the call off the roof. The patrol can’t follow.')
      opt('fight','Deal with the two pursuers','Lose their attention and crouch, take them out or use Lull → Calm at Sync 2.')
      break
    case 'isolation':
      speaker(4,'Ward Nine   /   Isolation','The top rail feeds the ventilators. The yellow one goes to the drone. Please, Rook. Just the yellow one.')
      opt('cut','Trip the yellow breaker','Shut down Warden Prime. Leave the ward online.')
      break
    case 'antenna':
      speaker(5,'Rooftop garden   /   Relay','This dish used to carry weather reports. We could hide a whole conversation between the thunder and the rain.')
      opt('relay','Patch into the weather band','Conceal the call, blind the two pursuers for 20s and lose one Heat.')
      break
    case 'warden':{
      speaker(1,'Salt Saints   /   Override','Cut the red lead. The drone will think you’re the most important person in this building. Given what you’re carrying, it might even be right.')
      const cost=s.intel==='hack'||specialist(s,2)?15:35
      opt('turn','Rewrite the Warden’s orders',cost+' BW · It will protect you on the bridge.',!g.opts.unlimited&&s.bw<cost)
      break
    }
    case 'case':
      speaker(4,'Clinic   /   Emergency power','The case is keeping three beds alive. The girl inside it used to sing them to sleep. Lull. They’re going to erase her, aren’t they?')
      opt('spare','Leave my power cell','Keep Teo and the clinic alive.')
      opt('hire','Pay Teo to join the run','100 scrip · Extra Sync, supplies and lower prices.',s.money<100)
      opt('kill','Shoot Teo and take his cell','Close the clinic. Gain armor and Heat.')
      break
    case 'lull':
      dismiss=false
      speaker(5,'Ward Nine   /   First contact',s.saints?
        'You plugged in the spare battery. I felt their hearts come back. Please don’t let them put me back to sleep.':
        'I can’t hear their hearts anymore. Please hold the case level. The little paper boat is still inside.')
      opt('open','Connect the case to Halo','Cross Garden Span. Lull can guide you now.')
      break
    case 'call':
      speaker(5,'Garden Span   /   Private channel','Four voices on the line. One of them says I’m cargo. Who should I let in?')
      opt('oyelaran','Oyelaran',s.truth?'She owes you a favor. Gain 50 armor.':'She remembers your lie. Expect a trace.')
      opt('pylon','Pylon',s.trust?'Gain one Sync and refill Bandwidth.':'Link the market relay first.',!s.trust)
      opt('varga','Varga','Get a 25-point Meridian shield.')
      opt('solo','“Just us, Lull.”','Keep the line closed.')
      break
    case 'dock':{
      const gate=choices(s)
      speaker(5,'Meridian Dock   /   Sync '+sync(s)+' of 5','When I was small I thought the sea stopped where the lights went out. Rook, will you stay until the song ends?')
      opt('deliver','Give Lull to Varga','Clear your lease and get past the patrol.')
      opt('destroy','Destroy the case',gate.destroy?'Survive a Tidewatch counterattack.':'Requires Salt Saints reputation +1.',!gate.destroy)
      opt('free','Free Lull',gate.free?'Defend the uplink for two minutes.':'Requires Pylon’s trust and three Sync.',!gate.free)
      break
    }
    case 'notice':
      speaker(3,'Dry Dock   /   Lost Lease','Diver’s off sick and Meridian wants his lungs back. There’s a crew outside with a cooler. You got any bright ideas?')
      opt('pay','Pay off the debt','70 scrip · Saints favor and Sync.',s.money<70)
      opt('forge','Forge the receipt','Gain 100 scrip. A trace leads back to you.')
      opt('fight','Scuttle the repossession','Clear the yard patrol first. Earn 100 scrip and Saints favor.',s.drones.some(d=>(d.id===10||d.id===11)&&d.hp))
      break
    case 'archive':
      speaker(5,'Ward Nine   /   Original tape','That’s the nurse. Her name was Ana. She left a pistol in the cabinet to protect us. I’d rather you took the song, too.')
      opt('take','Take Hush and the tape','A suppressed Sparrow and a final verse. Gain one Sync.')
      break
    case 'lease':
      speaker(2,'Account   /   '+s.money+' scrip',s.paid===4?'Your eye is yours now. Use it well.':'Your balance is '+(1200-300*s.paid)+' scrip. Each installment unlocks a feature. Don’t let anyone tell you they’re free.')
      if(s.paid<4)opt('pay','Pay 300 scrip',s.paid===3?'Clear your lease.':tier(s)<3?'Unlock '+leaseNames[tier(s)]+'.':'Reduce your outstanding debt.',s.money<300)
      if(g.canLull&&s.bypasses<2&&tier(s)<3)opt('bypass','Let Lull bypass the lock','Lose one Sync and gain one Heat. The debt remains.')
      break
    case 'lock':case 'rest':{
      const atLock=g.scene==='lock'
      speaker(1,s.high?'High tide':'Low tide',atLock?'The water turns every six minutes. If you’re in a hurry, I can fast-forward the shift.':'I come here to remember what dry shoes felt like.')
      opt('wait','Wait until '+(s.high?'low':'high')+' tide','Rest through the turn. Recover health and lose Heat.')
      if(atLock)opt('force','Switch the sluice',!finishedGig(s,'dry')?'Finish Dry Dock Debt.':s.sluice>0?'Ready again in '+Math.ceil(s.sluice)+'s.':'Instant switch. Two-minute cooldown.',!finishedGig(s,'dry')||s.sluice>0)
      else{opt('rest','Rest by the garden','Restore health and gain plating.');opt('travel','Call the lift')}
      break
    }
    case 'travel':
      name='Freight line';sub='Cargo lifts';portrait=2
      for(const [id,title,ok] of [['row','Kettle & Static',true],['market','Stilt Market',s.lifted],['garden','Garden Span',s.cargo],['dock','Meridian Dock',!!s.contact]] as const)opt(id,title,ok?'':'Visit this stop first.',!ok)
      break
    case 'board':
      portrait=0;name='Local work';sub='Kettle & Static'
      for(const k of eachGig)if(k!=='ward'||s.echoes.length>=5)opt(k,gigs[k].name,finishedGig(s,k)?'Complete':gigs[k].brief+'  '+gigs[k].reward,finishedGig(s,k))
      opt('main','Follow the main job')
      break
    case 'med':{
      portrait=4;name='Chem clinic';sub=s.money+' scrip  /  '+weapons[s.weapon].name
      line='Implants stay with you. Mods fit the gun in your hands.'
      wide=true
      const item=(id:string,title:string,cost:number,hint:string)=>opt(id,title+'   ·   '+price(s,cost),hint,s.money<price(s,cost))
      item('gel','Trauma gel',35,'Carry up to nine. Each restores 55 HP.')
      item('ammo','Reserve ammo',20,'Two magazines for your current gun.')
      for(const [i,a] of augments.entries())if(s.aug[i]<2)item('aug-'+i,a[0]+' '+(s.aug[i]+1),s.aug[i]?800:350,a[1+s.aug[i]])
      for(const [i,j] of jackets.entries())if(i!==s.jacket)item('coat-'+i,j,[250,200,300][i],jacketEffects[i])
      for(const [i,m] of mods.entries()){
        if(i===0&&s.weapon==='sparrow'&&finishedGig(s,'ward'))continue
        if(s.weaponMods[gear.indexOf(s.weapon)].includes(i))opt('mod-'+i,'Sell '+m[0],'Recover half the purchase price.')
        else item('mod-'+i,m[0],m[1],m[2])
      }
      break
    }
    case 'down':
      sub='Halo   /   Signal lost';name='Flatline';line='Break their sightline behind cover. A crouch quiets your steps. Halo can blind a guard before it fires.'
      dismiss=false;portrait=-1
      opt('retry','Return to checkpoint','Restore health with a fresh magazine.')
      if(!g.opts.story)opt('easier','Retry in Story mode','Reduce damage and slow detection.')
      opt('home','Main menu');break
    case 'aftermath':{
      if(!ending)return ''
      const last=s.doc==='kill'?'They took Teo’s name off the door this morning.':
        s.doc==='hire'?'Teo left a bag of medicine under your stool.':'Teo sent a picture of the ward. All three beds are lit.'
      speaker(0,resultLines[ending][2]+'   /   Kettle & Static',({
        deliver:'You got your eye back. Every time you blink, the new patrol outside turns this way. ',
        destroy:'For a whole minute after the lights went out nobody here moved. Then someone started singing. ',
        free:'I asked the kettle for two bowls. It asked me who should get the extra egg. '
      })[ending]+last)
      opt('stay','Sit down for a bowl',g.canLull?'Recover health, Bandwidth and Lull charges.':'Recover health and Bandwidth.')
      opt('depart','Head back out','Finish local work and hunt for Echoes.')
      break
    }
    case 'end':
      if(!ending)return ''
      dismiss=false;portrait=ending==='deliver'?2:ending==='free'?5:3
      sub='Epilogue   /   '+resultLines[ending][2];name=resultLines[ending][0]
      line=resultLines[ending][1]
      opt('roam','Return to Lantern Row',resultLines[ending][3])
      if(g.dockSave)opt('rewind','Replay the dock choice','Restore your save from before the handoff.')
      opt('home','Main menu')
      break
  }
  const ask=exchange(g.scene,s.path)
  if(ask&&g.interviewing){
    sub=origins[s.path]+'   /   Saved in journal'
    line='“'+ask[1]+'”'
    dismiss=false
    actions=choice('return','Back to the conversation')
  }else if(ask){
    actions+=choice('ask','“'+ask[0]+'”',origins[s.path])
  }
  const free=!g.interviewing&&s.job?talker(g.scene):null
  if(free)actions+=choice('chat','Talk freely with '+personas[free],'Online · AI conversation, no effect on the story.')
  const image=portrait<0?'rook':'contact'
  const pos=portrait<0?'70% 50%':(portrait%3)*50+'% '+(portrait>=3?100:0)+'%'
  return `<div class="narrative ${wide?'vendor':''}"><div class="art-hole ${image}" style="background-position:${pos}"></div>
    <div class="conversation"><div class="heading"><div><strong class="small">${sub}</strong><h2>${name}</h2></div>
    ${dismiss?'<button class="round" data-act="back" aria-label="Leave">'+icon('close')+'</button>':''}</div>
    <div class="scroll">${line?'<p class="quote">'+line+'</p>':''}<div class="answers">${actions}</div></div>
    ${g.feedback?'<p class="feedback" role="status">'+g.feedback+'</p>':''}</div></div>`
}
