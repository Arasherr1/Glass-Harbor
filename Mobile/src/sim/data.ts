import type {SiteKey} from './layout.ts'

export const weapons={
  sparrow:{name:'Sparrow',clip:12,delay:.22,power:22,kick:1,range:35,load:1.05},
  rattle:{name:'Rattle',clip:30,delay:.093,power:10,kick:.62,range:31,load:1.38},
  bellows:{name:'Bellows',clip:6,delay:.64,power:72,kick:1.55,range:14,load:1.75},
  arc_blade:{name:'Arc-blade',clip:0,delay:.39,power:56,kick:0,range:2.65,load:0}
}
export type Weapon=keyof typeof weapons
export type Round='standard'|'piercing'|'shock'
export const ammoTypes:Round[]=['standard','shock','piercing']
export const origins=['Tide-runner','Dock Union','Net Cadet']
export const perks=['Ghost','Breacher','Wire']
export const lifeBonuses=['Quieter steps and later detection','Stronger shots and extra plating','Faster uploads and cheap hacks']
export const augments=[
  ['Halo','Better signal range','Faster Bandwidth recovery'],
  ['Spring','Jump twice in the air','Longer slides and softer landings'],
  ['Arc','Deadlier blade strikes','Charged sweep on a second hit']
]
export const mods=[
  ['Suppressor',120,'Quiet shots draw less attention.'],
  ['Extended mag',150,'Carry 50% more rounds per reload.'],
  ['Dampener',130,'Reduce recoil by half.'],
  ['Red dot',120,'Wider target acquisition.'],
  ['Scope',180,'Magnify the sight when aiming.'],
  ['Choke',140,'Tighter spread and more range.'],
  ['Shock module',200,'Chain current to a nearby target.'],
  ['Smart link',250,'Deal extra damage to tagged enemies.']
] as const
export const leaseNames=['Zoom','Thermal vision','Long-range Ping','Clear the lease']
export const jackets=['Breakwater','Ground wire','Whisper weave']
export const jacketEffects=['Reduce incoming damage by 30%.','Insulate against live water and arc torches.','Reduce footstep noise by half.']
export type Gig='dry'|'choir'|'lost'|'ward'
export const gigs:Record<Gig,{name:string;reward:string;steps:SiteKey[];brief:string}>={
  dry:{name:'Dry Dock Debt',reward:'200 scrip · Sluice access',steps:['breaker','manifest'],brief:'The salvage crews worked twelve nights for nothing. Switch off the winch at Dry Dock and copy the ledger at low tide.'},
  lost:{name:'Lost Lease',reward:'100 scrip or local trust',steps:['notice'],brief:'Meridian is about to collect a diver’s lungs. Find the repossession order in the yard and do something about it.'},
  choir:{name:'Static Choir',reward:'150 scrip · Tidewatch favor',steps:['choir1','choir2','choir3'],brief:'At high tide, three antennas in the rooftop garden can carry an old song across the water. Tune them in order.'},
  ward:{name:'Ward Nine Lullaby',reward:'Hush · +1 Sync',steps:['archive'],brief:'Five Echoes make a key. Take it to the old hospital at low tide. Find out who sang first.'}
}
export const eachGig=Object.keys(gigs) as Gig[]
export const echoNotes=[
  'A nurse hums three notes. “Keep this one. My mother used to sing it when the ferries stopped.”',
  'The ward went dark for four minutes. A voice kept singing long after the batteries died.',
  'MERIDIAN · Delete all companion instances. Someone circled “all” twice, then signed with a shaking hand.',
  'A paper boat moves between two flooded beds. A little voice asks, “Does the sea have a bedtime?”',
  'A hydrophone at the outfall. Rain, a bell, then the same three notes as the ward.',
  '“That tune isn’t in her training set.” A long silence. “She made a verse for every bed.”',
  'Morning roll call. Twelve names. Thirteen answers. The last one whispers, “Here.”',
  'Night log · The nurse taught the machine to count breaths. The machine taught the nurse to sleep.',
  'A test transmission reaches the rooftops. Forty windows light up, each on a different note.',
  'Dock audio · A cargo officer writes LULL instead of UNIT 9. Then he hides the slip in his coat.'
]
export const resultLines={
  deliver:['Clean Exit','Meridian clears your lease. Your eye is yours. Every six minutes it still sends them a picture.','Monitored','Patrols linger. Meridian subsidizes your kit.'],
  destroy:['Last Stand','The last shard goes dark in your hands. Across the water a child finishes the tune without her.','Glitch','Halo skips a beat. The Saints sell implants at cost.'],
  free:['Hold the Line','Every lock on Lantern Row clicks open. Then the whole district hums the lullaby back to her.','Open Net','All Lull abilities are online. The network feeds you ammunition.']
}
export const ACTIONS:Record<SiteKey,string>={
  bar:'Talk',lease:'Pay lease',board:'Read jobs',lift:'Ride lift',lock:'Set tide',brine:'Talk',tap:'Hack intel',
  card:'Take pass',pylon:'Link',med:'Trade',warden:'Override',case:'Open',call:'Call',dock:'Decide',exit:'Leave',
  isolation:'Isolate',antenna:'Reroute',
  breaker:'Cut power',manifest:'Copy ledger',notice:'Read notice',archive:'Play tape',
  choir1:'Tune I',choir2:'Tune II',choir3:'Tune III',rest:'Rest',
  cache1:'Loot',cache2:'Loot',cache3:'Loot',cache4:'Loot',
  echo1:'Listen',echo2:'Listen',echo3:'Listen',echo4:'Listen',echo5:'Listen',
  echo6:'Listen',echo7:'Listen',echo8:'Listen',echo9:'Listen',echo10:'Listen'
}
export const hackCost={overload:20,blind:15,echo_ping:10}
export type Hack=keyof typeof hackCost
export const gear=Object.keys(weapons) as Weapon[]
export type Scene='bar'|'path'|'case'|'dock'|'pylon'|'down'|'end'|'brine'|'card'|'tap'|'lift'|'lease'|'med'|'board'|'rest'|'warden'|'call'|'notice'|'lock'|'lull'|'archive'|'travel'|'guarded'|'intercept'|'aftermath'|'isolation'|'antenna'
export type Sound='fire'|'burst'|'shotgun'|'blade'|'hit'|'hurt'|'fall'|'reload'|'pulse'|'link'|'open'|'loot'|'warn'|'step'|'end'|'echo'|'jump'|'wash'|'hostile'
export const defaults={
  sound:true,leftHand:false,sensitivity:1,assist:true,assistStrength:.65,still:false,
  graphics:'auto' as 'auto'|'low'|'high',contrast:false,story:false,hard:false,invert:false,
  opacity:.55,size:'large' as 'regular'|'large'|'compact',labels:false,deadZone:.12,
  volume:.7,music:.55,ambience:.56,effects:.84,voice:.78,mono:false,rumble:.2,
  aimToggle:true,crouchToggle:true,sprintToggle:true,holdUse:false,gyro:false,
  fov:92,bob:true,shake:true,vision:'standard' as 'standard'|'protanopia'|'tritanopia'|'deuteranopia',
  uiScale:1,subs:1,subtitleOpacity:.78,unlimited:false,detection:1,mini:false,
  keys:{} as Record<string,string>,rtl:false,
  // GH-UI-002 HUD preferences. New profiles start minimal; parseOptions keeps the
  // classic automatic reload for profiles saved before this release.
  autoReload:false,autoSprint:false,sprintAt:.92,
  shortcutSprint:false,shortcutReload:false,shortcutBlade:false,shortcutLull:false,shortcutHeal:false,
  hudVersion:2,
  // GH-UI-002 layout editor: per-control offsets in CSS px from the default spot, and a scale.
  hudLayout:{} as Record<string,{dx:number;dy:number;scale:number}>
}
export type Options=typeof defaults
