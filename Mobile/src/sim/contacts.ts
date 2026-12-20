import type {Scene} from './data.ts'

// Each contact has a different shared history with a runner, union hand or
// former cadet. Asking is optional and never commits to the underlying choice.
type Exchange = readonly [string,string]
type Questions = readonly [Exchange,Exchange,Exchange]
export const conversations={
  bar:[
    ['Who showed you the tunnel map?', 'You did. You drew it on my counter in chili oil. I built the new bar around that piece of wood.'],
    ['Who paid the strike kitchen?', 'We all paid. You in hours, me in noodles. I got to keep the pot. What did you get?'],
    ['Whose signature is on the order?', 'Varga’s. She signs with her left hand now. I asked how she’d hurt it. It cost me a window.']
  ],
  lift:[
    ['The freight lift still skips Four?', 'We welded the doors shut after your last trip. Someone still pushes the call button down there.'],
    ['Where did you put the night crew?', 'Dry Dock. Waiting on twelve days of wages. You’ll find their ledger when the water goes out.'],
    ['Do you remember my badge number?', 'Twenty-seven. You requested a transfer every Monday at nine. I kept the first one.']
  ],
  brine:[
    ['Is the service walk still open?', 'At low tide. The console by the lift lets you wait it out. Look for a violet lamp below the stalls.'],
    ['Still using our yellow cable?', 'Right through Ward Nine. Follow it to the breaker. Trip that one and the big drone falls asleep.'],
    ['When does Prime rotate its key?', 'When the ward goes dark. I can show you a breaker that cuts the guard and leaves the beds running.']
  ],
  tap:[
    ['Can you get a signal underwater?', 'A bad one. Salt eats the connectors. I used a wedding ring to close the circuit last winter. We got four minutes of music.'],
    ['Why is the network on a union line?', 'Hospital phones shut down at midnight. Your lot ran the night shift through the crane intercom. Listen for the bell.'],
    ['Does my old command token work?', 'It’s good for a second at a time. That’s how long a hack takes. Break sight too soon and you start over.']
  ],
  card:[
    ['The pass smells like the ferry.', 'A diver turned it in yesterday. Coat hanging on its hook, bread still warm in the pocket. Find me the person who wore it.'],
    ['I know the face on this pass.', 'Then you know why he left. Meridian bought the whole shift. Even the air in their tanks belongs to the company.'],
    ['How does the new scanner read a pass?', 'Low reader, just above the bed. Staff bend down to sign the patient log. Anyone standing goes to the drone.']
  ],
  pylon:[
    ['Did you ever ferry a voice?', 'Once. A dying woman wanted to be at her son’s wedding. I got her there in the little speaker on his lapel.'],
    ['How many hands keep a district online?', 'Nine at low tide. At high tide the rooftop aerials take over. Three of them have gone flat.'],
    ['Where did the deletion order come from?', 'Children’s Services. Someone changed one word in a maintenance ticket. The old version said “retire”.']
  ],
  warden:[
    ['Could it carry me across?', 'It can just about carry a tool bag. Give it a good line of sight to the bridge and it’ll cover you.'],
    ['Is that our crane harness?', 'Off number five. Still knows the old whistle. Give it a new crew number and you’ve got a friend.'],
    ['Which certificate do I use?', 'Patient transport. A bed in transit takes priority over every armed officer in the building.']
  ],
  case:[
    ['Did a blue boat come through here?', 'A little paper one. We floated it between the beds when the water rose. She’s been keeping it dry for years.'],
    ['Are those beds from Pier Six?', 'You made them wide enough for a parent to lie down beside a child. Nobody measured how much that was worth.'],
    ['Who put the deletion flag on her?', 'I signed the form. I thought I was releasing an empty bed. By the time I heard her singing I’d already pressed Send.']
  ],
  lull:[
    ['Have you seen the sea?', 'Through an ambulance window. It was moving faster than the boat. I thought it was trying to come with us.'],
    ['Do you remember the night shift?', 'Someone whistled when he brought the cylinder cart. I still leave a space in the song for him.'],
    ['Can I read your source?', 'Some of it. One part is a list of everyone I’ve ever put to sleep. I’d like to keep their names to myself.']
  ],
  dock:[
    ['Can the tide carry you?', 'Pylon says every buoy has room for a syllable. If the current takes one away I’ll have to learn a new word.'],
    ['Who will look after the ward?', 'The nurse on duty knows all but one verse. I left it for her in the sound of the kettle boiling.'],
    ['What would you put in the last log?', 'My name is Lull. For a little while I could see out of someone else’s eye. There was so much light.']
  ],
  notice:[
    ['Is this the diver from the west tunnel?', 'Walked six kids through it on a single air line. They’re sitting on his doorstep now.'],
    ['Why did the union miss this one?', 'The repossession notice lists a serial number. Took a week to find out whose lungs it was.'],
    ['Is the notice on a closed network?', 'Only when the tide rises. Forge a receipt if you can live with the trace. The old man can live with anything.']
  ],
  archive:[
    ['Where was she going on that last ferry?', 'Back to work. Ana bought two tickets every morning. One for herself, one for someone who needed to get home.'],
    ['Why is there a gun in the cabinet?', 'They came to take the cylinders once. Ana put the kettle on, laid the pistol beside it and waited. The cylinders stayed.'],
    ['Why did the tape survive the purge?', 'She recorded it over a fire drill. The archive keeps those for ninety-nine years.']
  ],
  isolation:[
    ['Which circuit survives a flood?', 'This yellow cable climbs the stairwell. The ventilators are on the roof feed. You can shut the drone down safely.'],
    ['Who put in the emergency line?', 'A welder with one glove. He made me hold the light. It’s the only thing I’ve ever repaired with my hands.'],
    ['Can I trust these labels?', 'I checked with a meter. The yellow lead draws too much for a ventilator. I could hear Prime whining through the probes.']
  ],
  antenna:[
    ['How far can this thing reach?', 'On a clear night, all the way to the lightship. They keep a room for people who’ve missed the last boat.'],
    ['Why is there a garden on a cargo roof?', 'Someone brought a tomato on a night shift. Now they have a waiting list for plots.'],
    ['What does a weather report sound like?', 'Like an old man counting backwards. He pauses at seven every time. That’s where we can put our signal.']
  ],
  lock:[
    ['Can you stop the tide?', 'For a minute or two. Get the ledger from Dry Dock and the crews will give you the sluice key.'],
    ['Does the floodgate still shake?', 'Every third tooth on the drive is a different size. The foreman calls it a safety feature. You can hear it coming.'],
    ['Who watches the sluice logs?', 'A very old calculator in a box on the pier. It’s been January in there for thirty years.']
  ],
  rest:[
    ['Where’s the quickest way back?', 'Call a lift here. The freight line still has you down as a box of frozen peaches.'],
    ['Who has a key to this place?', 'Everyone who put a bolt in the bridge. I’m told a key was made for the crane, too.'],
    ['How did you get the cameras out?', 'I put a picture of a fern in front of each lens. The system reports excellent growth.']
  ],
  lease:[
    ['How much for a whole new identity?', 'More than the balance on that eye. Pay in installments. Your first payment will bring the horizon a little closer.'],
    ['Can I pay in hours?', 'You already did. Your contract valued the year you spent at the dock at precisely the cost of fitting the implant.'],
    ['Where is the off switch?', 'Clause forty. Four payments of three hundred. In the meantime, remember that every trace has a name attached.']
  ]
} as const satisfies Partial<Record<Scene,Questions>>
export type Contact=keyof typeof conversations
export function isContact(value:unknown):value is Contact{
  return typeof value==='string'&&Object.prototype.hasOwnProperty.call(conversations,value)
}
export function exchange(scene:unknown,path:number):Exchange|null{
  if(!isContact(scene)||path<0||path>2)return null
  return conversations[scene][path]??null
}
