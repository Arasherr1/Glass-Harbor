// Original set dressing for existing footprints. All of these fittings are
// baked into the solids and lettering already drawn by their neighbourhood.
import {Batch,black,metal,iron,brass,mint,ice,white,random} from './kit.ts'
import {label} from './labels.ts'

export function triage(b:Batch,ink:Batch){
  // A vacant cradle remains when the case leaves. Keep Teo visible between
  // the ECG at the left edge and the capped collection tubes on the right.
  const x=2.4,z=87
  b.box(x,.934,z,1.38,.024,.78,'#1b303a')
  for(const dir of [-1,1]){
    b.box(x+dir*.649,.959,z,.045,.033,.78,metal)
    for(const j of [-1,1])b.box(x+dir*.61,.958,z+j*.36,.119,.026,.03,mint)
  }
  b.box(1.448,.969,87.41,.54,.08,.38,iron)
  b.box(1.448,1.118,87.48,.079,.27,.084,metal)
  b.box(1.448,1.31,87.42,.65,.39,.107,black)
  label(ink,'vitals',1.448,1.31,87.36,.592,.312)
  b.glow(1.448,1.24,87.31,.96,'#08fece',.38)
  b.box(1.46,.953,86.92,.39,.054,.28,metal)
  for(let i=0;i<3;i++)b.box(1.46,.985,86.82+i*.069,.31,.012,.025,i===0?ice:black)
  b.box(3.35,1.012,87.29,.47,.18,.37,iron)
  b.box(3.35,1.083,87.29,.49,.033,.39,'#79a9ac')
  for(let i=0;i<4;i++){
    const u=3.19+i*.107
    b.post(u,1.17,87.29,.033,.19,'#85cece')
    b.post(u,1.265,87.29,.036,.047,i%2?brass:mint)
  }
  b.box(3.35,.968,86.86,.401,.081,.256,'#cf4826')
  b.box(3.35,1.011,86.86,.156,.008,.052,white)
  b.box(3.35,1.012,86.86,.052,.008,.156,white)
  for(const j of [-1,1]){
    const xx=x+.85*j
    b.box(xx,.465,86.553,.68,.39,.076,iron)
    b.box(xx,.654,86.51,.29,.044,.045,'#9db8bb')
    for(let i=0;i<4;i++)b.box(xx,.37+i*.046,86.51,.46,.017,.022,black)
  }
  label(ink,'bay',x,.47,86.554,.83,.4)
}

export function wardWindows(b:Batch,ink:Batch,j:number,bay:number){
  const side=-j*Math.PI/2,z=bay+1.93
  // Backlit glazing, privacy slats and different emergency station functions.
  b.box(j*6.414,3.015,z,.08,.05,2.52,mint)
  b.box(j*6.409,1.816,z,.085,.078,2.59,metal)
  if(bay===84||bay===92||bay===76){
    label(ink,bay===84?'vitals':'bay',j*6.411,2.429,z,2.18,1.04,side)
    b.glow(j*6.29,2.5,z,2.74,'#44eed9',.18)
  }else{
    for(let i=0;i<6;i++)b.box(j*6.41,1.98+i*.16,z,.03,.066,2.39,'#377b83')
    b.box(j*6.352,2.41,z,.07,1.26,.093,iron)
  }
  b.box(j*6.58,1.17,z,.17,.24,3.92,'#d5caa6')
  b.box(j*6.57,1.035,z,.19,.071,3.88,'#ea522d')
}

export function brothStand(b:Batch,ink:Batch){
  // A lit menu hangs between shelf brackets, clear of the broker's face.
  b.box(6.31,2.22,11.57, .082,1.18,2.27,black)
  label(ink,'broth',6.262,2.22,11.57,2.17,1.091,-Math.PI/2)
  b.box(6.272,2.834,11.57,.156,.068,2.31,brass)
  b.box(6.23,2.796,11.57,.04,.023,2.12,white)
  for(const z of [8.64,11.52,14.41]){
    b.post(4.47,1.093,z,.236,.032,black)
    b.post(4.47,1.159,z,.195,.127,'#9b3730')
    b.post(4.47,1.218,z,.203,.029,'#fcd6a4')
    b.post(4.47,1.235,z,.177,.014,'#bc6e1d')
    b.ball(4.39,1.243,z+.043,.104,.049,.092,'#ffedce')
    for(let i=0;i<2;i++){
      b.span([4.5,1.238,z+.045-i*.03],[4.638,1.503,z+.203-i*.07],.009,brass,true)
    }
  }
  for(const z of [6.74,12.72]){
    b.post(4.58,1.195,z,.065,.253,'#e34c24')
    b.post(4.58,1.327,z,.069,.071,black,true)
    b.post(4.58,1.19,z,.066,.073,'#fff1b7')
  }
  // Two ribbed paper lanterns just outside the fabric valance.
  for(const z of [5.28,14.63]){
    b.post(3.61,2.568,z,.019,.36,black)
    b.round(3.61,2.304,z,.368,.536,.368,'!#ff6542')
    for(let i=-2;i<=2;i++)b.post(3.61,2.304+i*.1,z,.185-.016*i*i,.022,i%2?brass:iron)
    b.post(3.61,2.024,z,.082,.067,black)
    b.post(3.61,1.932,z,.024,.149,'#f73937')
    b.glow(3.58,2.28,z,1.42,'#ff5832',.46)
  }
}

// Separate random sequence keeps city sequencing independent of the canopy.
export function* canopySteps(b:Batch,x:number,y:number,z:number,h:number,blossom:boolean):Generator<void,void,void>{
  const rnd=random(Math.round(z*1000+x*143))
  const wood='#583637',lean=.14*Math.sign(x)
  const trunk=x+lean
  b.span([x,y,z],[trunk,y+h*.71,z+.1],.086,wood)
  yield
  for(let arm=0;arm<3;arm++){
    const angle=arm*2.09+z,dx=Math.cos(angle),dz=Math.sin(angle)
    const xx=trunk+dx*.54,zz=z+dz*.68,yy=y+h*(.84+rnd()*.24)
    b.span([trunk,y+h*.57,z+.07],[xx,yy,zz],.049,wood,true)
    yield
    for(let i=0;i<4;i++){
      const ball=blossom?['#642448','#ad305d','#cc4573','#ed828a']:['#164453','#117568','#228955','#7baa49']
      b.ball(xx+(rnd()-.5)*1.23,yy+i*.136,zz+(rnd()-.5)*.92,1.15+rnd()*.53,.58+rnd()*.53,1.21+rnd()*.55,ball[i])
      if(i%2===1)yield
    }
  }
}
export function canopy(b:Batch,x:number,y:number,z:number,h:number,blossom:boolean){
  const steps=canopySteps(b,x,y,z,h,blossom)
  while(!steps.next().done){}
}
