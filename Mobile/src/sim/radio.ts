import {district,dist,sites} from './layout.ts'
import {sync} from './state.ts'
import type {Game} from './game.ts'

export const ambient:Record<string,string[][]>={
  'Lantern Row':[
    ['Cook','Two bowls and a candle for the night crew!'],
    ['Dockhand','The clock still runs on ferry tickets. One a day.'],
    ['Fishmonger','Same price up on the bridge. Half the fish.'],
    ['Bar regular','Oyelaran remembers every face. Every debt, too.'],
    ['Porter','West off the clock bridge. You can still reach Dry Dock.'],
    ['Stevedore','The job board hasn’t been that busy in a year.'],
    ['Cook','If the bowl’s still warm when you get home, bring it back.'],
    ['Lamp lighter','That magenta tube is older than I am.'],
    ['Market radio','The ferry office has moved upstairs. So has the ferry.'],
    ['Waiter','Three coffees. One with salt. Don’t ask.'],
    ['Night runner','Bar to lift, thirty seconds. How bad can it be?'],
    ['Dockhand','My watch gains a minute every time I pass that tower.']
  ],
  'Dry Dock':[
    ['Union radio','Ten shifts on the books. Twelve shifts in the rain.'],
    ['Salvager','The winch in the south powers the lock on the ledger.'],
    ['Union radio','Leave the diving suits. The people inside owe money.'],
    ['Rigger','Nobody tell the boss about the blue boat.'],
    ['Rigger','Look up before you walk under a load.'],
    ['Fitter','All that brass on the lockers is worth more than my boat.'],
    ['Salvager','When the water falls, watch the wall for numbers.'],
    ['Tug captain','One short blast. The winch is running hot again.'],
    ['Rigger','I’ve been saving every wage slip since March.'],
    ['Union radio','Please return the bolt cutters. Nobody’s in trouble yet.'],
    ['Fitter','Two lamps on the crane. One’s for the pilot.'],
    ['Salvager','That locker with the wet boots belongs to a diver.']
  ],
  'Stilt Market':[
    ['Fishmonger','Get your last hot meal before the Saints shut the gate.'],
    ['Brine','If that radio starts singing again, pull the plug.'],
    ['Porter','The relay at the far end can put you through to Tidewatch.'],
    ['Market guard','Nothing gets past this gate without a pass.'],
    ['Market radio','Trade ends when the clock turns. Please mind the current.'],
    ['Trader','Hot tea, dry socks, waterproof receipts.'],
    ['Fishmonger','I know what a fish with two eyes is worth. Keep moving.'],
    ['Mechanic','Blue spark on the boards means jump.'],
    ['Cook','If the lights go, mind the hot oil.'],
    ['Trader','Check your pockets. Especially the inside one.'],
    ['Brine','My people get the first boat. I’ll swim.'],
    ['Market radio','The first stall on the left is now a departure gate.']
  ],
  'Ward Nine':[
    ['Recording','You are listening to the night service. Breathe in.'],
    ['Recording','Sixteen breaths per minute. I wish you good dreams.'],
    ['Recording','Visitors may leave paper boats with the nurse on duty.'],
    ['Recording','Wake me when the tide turns. I want to see the lights.'],
    ['Recording','You may borrow two books from the cart.'],
    ['Recording','Good morning, bed seven. You slept for six hours.'],
    ['Ward radio','We have a visitor for the little girl by the window.'],
    ['Recording','A wet coat is waiting at reception. It has a silver pin.'],
    ['Night nurse','I put the last blanket over the monitor.'],
    ['Recording','Please save one biscuit for the morning round.'],
    ['Recording','If you hear water under the floor, ring twice.'],
    ['Ward radio','The ferryman has offered to bring fresh milk tomorrow.']
  ],
  'Salt Saints Clinic':[
    ['Intercom','Ambulance entrance closed. Send the next boat around.'],
    ['Saints radio','Save the last cell for the north ward.'],
    ['Intercom','Your family can hear you. Leave a message after the bell.'],
    ['Saints radio','Tidewatch are using our roof for a transmitter again.'],
    ['Intercom','An orange wristband means the bed can be moved.'],
    ['Orderly','All the wheels on this cart turn left.'],
    ['Saints radio','Keep the landing clear for a hospital boat.'],
    ['Orderly','Third bed down. Check the line before you move it.'],
    ['Intercom','One person at a time in the lift.'],
    ['Nurse','The little lights count breaths. We used to do that by hand.'],
    ['Orderly','Anyone seen my blue pencil?'],
    ['Intercom','Laundry closes at high water. Thank you for your patience.']
  ],
  'Garden Span':[
    ['Dispatcher','Keep left. Drone traffic has priority.'],
    ['Lull','I thought there would be more birds up here.'],
    ['Tidewatch','West channel silent. Repeating on the garden aerial.'],
    ['Meridian','A case without a courier will be treated as abandoned.'],
    ['Dispatcher','A lifting chain is loose on the east side.'],
    ['Lull','I can feel the wind on your eyelashes.'],
    ['Meridian','Show your papers to the next available officer.'],
    ['Tidewatch','If the dock frequency goes red, use the garden repeater.'],
    ['Dispatcher','Garden access is on the right as you face the dock.'],
    ['Lull','Why do people put locks on a bridge?'],
    ['Mover','Keep an eye on the yellow ring under that crate.'],
    ['Tidewatch','The whole bridge rings in B flat when the wind changes.']
  ],
  'Rooftop Garden':[
    ['Gardener','Three aerials. Each knows a different part of the song.'],
    ['Tidewatch','If the vines start humming, you’re on the right channel.'],
    ['Lull','Someone painted their name on every one of these leaves.'],
    ['Gardener','Fire escape’s welded shut. Use the garden lift.'],
    ['Gardener','Those beans belong to the night shift.'],
    ['Lull','Which way do roots grow on a boat?'],
    ['Tidewatch','The third aerial likes to drift a little sharp.'],
    ['Gardener','Rain tank’s full. Anyone need a bucket?'],
    ['Gardener','You could feed a whole street with this bed of rice.'],
    ['Tidewatch','The repeater is on the south side, beside the aerial.'],
    ['Lull','I can hear every drop on the roof of the lift.'],
    ['Gardener','Don’t step on the onions. They’re having a rough year.']
  ],
  'Meridian Dock':[
    ['Varga','There’s a warm seat on the next ferry. Think about it.'],
    ['Meridian','Please present your lease to the attendant.'],
    ['Dockmaster','Last call for the freight lift.'],
    ['Lull','I can hear the cables ticking like hospital clocks.'],
    ['Dockmaster','Keep clear of the freight shutters.'],
    ['Meridian','The nearest lease office is three decks above you.'],
    ['Tidewatch','We’re holding this frequency until the ferry leaves.'],
    ['Porter','There’s a crack in the glass you can see the tide through.'],
    ['Dockmaster','Pier seven. The mail boat has right of way.'],
    ['Meridian','The company accepts no liability for misplaced luggage.'],
    ['Porter','I’ve seen a piano come through here wrapped in paper.'],
    ['Tidewatch','If the line drops, get back to the uplink.']
  ]
}
export const after={
  deliver:[
    ['Varga','Thank you for the business, Rook. Keep your eye online.'],
    ['Meridian','Blue badges receive a preferred rate on clinic services.'],
    ['Dockhand','Third patrol in ten minutes. Something must’ve got out.'],
    ['Halo','Periodic image sent. Thank you for your cooperation.'],
    ['Tidewatch','They put a camera in the clock.'],
    ['Varga','Your account is settled. You may keep the receipts.'],
    ['Bar regular','Since when do they check a lease for a bowl of noodles?'],
    ['Meridian','Returning customers can collect their voucher at the clinic.']
  ],
  destroy:[
    ['Saints radio','Implants at cost until the next turn. That’s for Teo.'],
    ['Halo','Lost connection. Attempting to restore the missing voice.'],
    ['Brine','Keep the last seat open for a friend.'],
    ['Cook','I can still hear the tune when the rice boils.'],
    ['Pylon','Every copy’s gone. I checked twice.'],
    ['Halo','Memory read failed. Returning to local time.'],
    ['Saints radio','The clinic has spare parts if you can find a mechanic.'],
    ['Bar regular','For the first time in a year, the tide came in quietly.']
  ],
  free:[
    ['Lull','One of the cranes asked me where birds go at night.'],
    ['Tidewatch','The old song is coming out of every speaker in the city.'],
    ['Pylon','I gave her a key. She gave one to everyone.'],
    ['Lull','The lift says good morning. It knows which floor you want.'],
    ['Meridian','Officers are searching for a courier. Stand by.'],
    ['Cook','Every kettle in the harbor went off at once.'],
    ['Lull','I left you ammunition. It’s in the last place you’d look.'],
    ['Tidewatch','The tide gauge has learned to whistle.']
  ]
}
export function radio(g:Game){
  const s=g.s
  if(g.notice||g.scene||g.danger>.16||g.hacking||g.scan||s.ending&&!s.complete)return
  const elapsed=s.time-g.lastBark
  if(!s.job){
    if(s.time>7&&elapsed>13&&dist(s,sites.bar)>3.5){
      g.note('Halo','Tap the gold job at the top to turn toward the bar.',4)
      g.lastBark=s.time
    }
    return
  }
  if(elapsed<22)return
  g.lastBark=s.time
  const zone=district(s.z,s.x)
  const n=Math.floor(s.time/22)
  const lines=s.complete&&s.ending&&n%2===0?after[s.ending]:ambient[zone]
  if(!lines)return
  // Advance independently in each district. A line cannot speak for
  // someone absent from the epilogue or for Lull before she joins.
  const id=lines===ambient[zone]?zone:s.ending!
  let cursor=g.voices[id]??0
  for(let i=0;i<lines.length;i++){
    const [speaker,line]=lines[cursor++%lines.length]
    if(speaker==='Lull'&&!g.canLull||speaker==='Varga'&&s.complete&&s.ending!=='deliver'||
      speaker==='Brine'&&s.rep[1]<0||s.doc==='kill'&&speaker==='Saints radio'&&line.includes('clinic'))continue
    g.voices[id]=cursor
    g.note(speaker,line,3.5)
    break
  }
}

export function echoReply(g:Game){
  if(g.canLull)return sync(g.s)>=3?'That was me. I wrote the last three notes myself.':'Please put that memory back when you’re done.'
  return ['That whistle. The old passage under the ferry steps.','I welded those beds. We never charged them a thing.','There’s an unsigned process under the melody.'][g.s.path]||'Who was that singing?'
}
