import * as T from 'three'
import {Batch,black,iron,brass,ice,gold,red,white,linen} from './kit.ts'
import {angle,bearing,clamp,dist} from '../sim/layout.ts'
import type {Game} from '../sim/game.ts'

const people=[
  {name:'Oyelaran',x:5.1,z:10.66,yaw:-1.74,skin:'#90533c',coat:'#703684',trim:'#e8b449',hair:'#28202e'},
  {name:'Varga',x:4.89,z:18.9,yaw:-1.85,skin:'#ba7453',coat:'#cbdce6',trim:'#ff6d40',hair:'#271b20'},
  {name:'Brine',x:5.26,z:39.85,yaw:-1.66,skin:'#994632',coat:'#ce492b',trim:'#eddca9',hair:'#201826'},
  {name:'Teo',x:2.48,z:88.29,yaw:Math.PI,skin:'#d09062',coat:'#90bec4',trim:'#297880',hair:'#251e22'}
]
const ink=new T.MeshBasicMaterial({vertexColors:true})
function build(c:typeof people[number]){
  const woman=c.name==='Oyelaran'||c.name==='Varga',broker=c.name==='Oyelaran',doctor=c.name==='Teo'
  const torso=new Batch(true),head=new Batch(true)
  const size=woman?1:doctor?1.02:1.11
  const hair=c.hair
  const strap=broker?'#dd9f3f':doctor?'#174b52':iron
  const fabric=broker?'#422248':doctor?'#2696ac':c.trim
  const skin=c.skin
  for (const side of [-1,1]){
    const dx=.125*side
    torso.span([dx,.91,0],[dx,.47,.07],.1,iron)
    torso.span([dx,.47,.07],[dx,.085,0],.079,black)
    torso.box(dx,.078,.06,.184,.154,.297,black)
    torso.span([dx,.22,.019],[dx,.258,.022],.095,strap)
    torso.span([dx*1.86,1.39,0],[dx*2.55,1.11,.125],.092,c.coat)
    torso.round(dx*1.81,1.371,0,.234,.255,.261,c.coat)
    torso.span([dx*2.56,1.116,.128],[dx*1.45,1.198,.353],.082,c.coat)
    torso.span([dx*1.46,1.194,.349],[dx*1.24,1.226,.393],.081,strap)
    torso.span([dx*1.43,1.195,.354],[dx*1.36,1.203,.373],.084,c.trim)
    torso.round(dx*1.1,1.222,.412,.133,.112,.132,skin)
    for(let j=0;j<4;j++)torso.span([dx*1.124,1.195+j*.017,.441],[dx*.759,1.186+j*.018,.483],.015,skin)
    torso.round(dx*1.16,1.265,.44,.045,.049,.083,skin)
  }
  torso.round(0,1.045,0,.468,.65,.352,c.coat)
  torso.round(0,1.281,0,.52,.48,.412,c.coat)
  torso.post(0,.897,0,.241,.112,strap)
  torso.box(0,.903,.233,.145,.065,.031,brass)
  torso.box(0,1.223,.203,.209,.549,.025,broker?'#441f34':doctor?'#0d415f':'#243244')
  torso.post(0,1.507,.017,.079,.216,skin)
  // The original poses closed on empty air. Use the same hand positions
  // for Teo's monitor, the broker's ledger and Brine's enamel cup.
  if(c.name==='Brine'){
    torso.post(0,1.214,.428,.124,.184,'#973927')
    torso.post(0,1.306,.428,.13,.017,linen)
    torso.post(0,1.318,.428,.114,.012,iron)
    torso.post(0,1.173,.428,.126,.016,gold)
  }else{
    torso.box(0,1.219,.428,.257,.168,.036,iron,0,0,.105)
    torso.box(0,1.22,.452,.221,.127,.018,doctor?'#073b40':'#301d33')
    for(let i=0;i<5;i++)torso.box(-.066+i*.033,1.217,.463,.021,.026+.054*(i%3===1?1:.18),.006,doctor?ice:gold)
    torso.box(0,1.164,.465,.207,.006,.006,c.trim)
  }
  for(const d of [-1,1]){
    torso.span([d*.149,1.485,.054],[d*.085,1.202,.211],.062,fabric,true)
    torso.span([d*.1,1.214,.211],[d*.156,.959,.164],.029,strap,true)
    torso.span([d*.163,1.48,.063],[d*.103,1.226,.23],.013,c.trim)
    torso.box(d*.181,1.323,.187,.063,.094,.024,brass)
    torso.box(d*.18,1.333,.206,.043,.022,.014,doctor?ice:gold)
  }
  if(broker){
    for(let j=0;j<14;j++){
      const t=j/13
      torso.ball((t-.5)*.332,1.443-Math.sin(t*Math.PI)*.22,.17+.095*Math.sin(t*Math.PI),.037,.05,.039,j%2?brass:gold)
    }
    torso.span([-.176,1.45,.122],[.145,.94,.24],.042,'#a84057',true)
  }else if(doctor){
    torso.box(.156,1.222,.231,.114,.096,.019,'#dcd4b2')
    torso.box(.154,1.222,.243,.079,.022,.009,red)
    torso.box(.154,1.222,.243,.021,.078,.01,red)
    torso.post(0,1.447,.014,.141,.108,'#0f474e')
    for(const d of [-1,1]){
      torso.span([d*.122,1.485,.087],[d*.129,1.371,.199],.014,black)
      torso.span([d*.129,1.371,.199],[0,1.288,.246],.012,iron)
    }
    torso.span([0,1.288,.246],[-.084,1.173,.249],.013,black)
    torso.round(-.084,1.151,.245,.071,.071,.031,'#bdded7')
    torso.round(-.084,1.151,.259,.055,.055,.016,iron)
    torso.box(-.224,1.011,-.087,.152,.224,.123,'#743934')
    torso.box(-.224,1.077,-.087,.162,.034,.13,brass)
  }else{
    for(const j of [-1,1])torso.box(.23*j,1.431,0,.139,.082,.31,strap)
  }
  head.round(0,.018,.012,.286,.35,.284,skin)
  head.round(0,-.049,.052,.246,.224,.226,skin)
  head.round(0,-.11,.082,.166,.119,.151,skin)
  head.round(0,.09,-.033,.319,.26,.303,hair)
  head.round(0,-.004,-.068,.302,.312,.20,hair)
  if(broker){
    head.round(0,.264,-.075,.286,.224,.267,'#b7a293')
    for(let i=0;i<15;i++){
      const t=i*.419,x=.129*Math.cos(t),z=.127*Math.sin(t)
      head.round(x,.186+.018*(i%3),z-.032,.119,.146,.103,i%3===1?'#a09085':hair)
      head.round(x*.84,.269,z*.83-.078,.128,.17,.122,i%2?'#e0cec3':'#b7a498')
      head.ball(x*1.27,.156,z*1.22-.024,.037,.043,.037,brass)
    }
    head.post(0,.15,-.034,.171,.039,'#9b3268')
  }else if(doctor){
    for(let i=0;i<9;i++)head.ball((i-4)*.032,.128+.019*(i%3),.073,.063,.116,.122,hair)
  }else if(woman){
    head.round(0,.134,-.16,.242,.242,.223,hair)
    head.round(0,.162,-.05,.257,.137,.304,hair)
    head.box(.135,.03,.048,.039,.086,.106,brass)
  }else{
    head.round(0,-.093,.018,.307,.239,.309,hair)
    head.round(0,-.041,.119,.211,.123,.1,skin)
    head.span([-.096,.112,.097],[.108,.132,.093],.023,hair)
  }
  for(const d of [-1,1]){
    head.round(d*.139,-.019,.005,.048,.092,.055,skin)
    head.round(d*.057,.001,.148,.063,.018,.022,'#eed9bc')
    head.ball(d*.057,.002,.157,.021,.021,.012,hair)
    head.span([d*.022,.033,.148],[d*.095,.041,.121],.011,hair)
    head.span([d*.094,.042,.12],[d*.108,.031,.107],.008,hair)
    if(broker){
      head.post(d*.145,-.091,.047,.019,.116,brass)
      head.ball(d*.145,-.143,.047,.049,.046,.044,gold)
    }
    if(doctor){
      head.span([d*.147,0,.02],[d*.112,.009,.172],.007,iron)
      const cx=d*.059
      for(let j=0;j<10;j++){
        const t=j*Math.PI*.2,a=t+.2*Math.PI
        head.span([cx+.051*Math.cos(t),.04*Math.sin(t),.175],[cx+.051*Math.cos(a),.04*Math.sin(a),.175],.006,iron)
      }
      head.span([-.015,.015,.176],[.015,.015,.176],.005,iron)
      head.box(d*.068,.022,.173,.025,.004,.004,white)
    }
  }
  head.span([0,.018,.136],[0,-.034,.168],.018,skin)
  head.round(0,-.039,.166,.048,.034,.037,skin)
  head.round(0,-.084,.152,.084,.016,.017,'#852f34')
  const group=new T.Group(),body=torso.mesh(ink),face=head.mesh(ink)
  group.position.set(c.x,.006,-c.z);group.scale.setScalar(size)
  group.rotation.y=-c.yaw
  face.position.set(0,1.641,-.016)
  group.add(body,face)
  return {group,face,body,actor:c}
}

export class Cast{
  cast=people.map(build)
  constructor(scene:T.Scene){
    for(const c of this.cast)scene.add(c.group)
  }
  place(g:Game){
    const s=g.s,t=g.opts.still?0:s.time
    for(const {group,face,body,actor} of this.cast){
      const r=dist(s,actor)
      group.visible=r<28&&!(actor.name==='Varga'&&s.lifted)&&!(actor.name==='Teo'&&s.doc==='kill')
      if(!group.visible)continue
      const turn=angle(bearing(actor,s)-actor.yaw)
      const attention=clamp((6.3-r)*.58,0,1)*clamp((2.45-Math.abs(turn))*1.4,0,1)
      const idle=g.opts.still?0:Math.sin(t*.67+actor.z)
      const look=idle*.27*(1-attention)+clamp(turn,-.69,.69)*attention
      face.rotation.y=-look
      face.rotation.x=-(1-attention)*.26+.036*idle-.066*attention
      face.rotation.z=.036*idle
      // Anchor the soles at the floor while the chest rises. Offset each
      // character's respiration so they don't all inhale in unison.
      body.scale.y=1+(g.opts.still?0:.005*Math.sin(t*2.14+actor.z))
      face.position.y=1.64*body.scale.y
    }
  }
}
