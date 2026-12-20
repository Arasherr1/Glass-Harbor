import * as T from 'three'
import {Batch,canvas,texture,random,TAU} from './kit.ts'
import {drawLabels,atlasSize,plateRect} from './labels.ts'

const plates=[
 ['KETTLE & STATIC','#ff2376'],['LANTERN ROW','#ffb34e'],['STILT MARKET','#fe587e'],['SALT SAINTS','#41ffc0'],
 ['TIDEWATCH','#2de7ff'],['GARDEN SPAN','#ffce73'],['MERIDIAN','#ff794b'],['WARD 09','#60ffcc'],
 ['SLUICE  01','#23f2ff'],['NIGHT FERRY','#50c8ff'],['REPAIR','#ff7429'],['ROOFTOPS    ›','#ff5784'],
 ['NOODLES','#ff497d'],['LOW TIDE   ↓','#6be9ff'],['DOCK   07','#ff8143'],['FREIGHT  LIFT','#ffe79d'],
 ['DRY DOCK','#ffac4c'],['NIGHT SHIFT','#e95e79'],['WARD NINE','#79fadf'],['RECORDS','#81ecff'],
 ['STATIC CHOIR','#e0a0ff'],['SAFEHOUSE','#80ffb1'],['LEASE','#9af8ff'],['CHEM','#8bffc1'],
] as const
export function neonAtlas(){
  const ctx=canvas(atlasSize,atlasSize)
  for(const [i,[title,color]] of plates.entries()){
    const [x,y,w,h]=plateRect(i)
    ctx.save()
    ctx.translate(x,y);ctx.scale(w/1024,h/256)
    ctx.beginPath();ctx.rect(0,0,1024,256);ctx.clip()
    ctx.fillStyle='#0c1822';ctx.fillRect(0,0,1024,256)
    ctx.fillStyle=color+'16';ctx.fillRect(10,10,1004,236)
    const scale=w/1024
    ctx.strokeStyle=color;ctx.shadowColor=color;ctx.shadowBlur=15*scale
    ctx.lineWidth=5
    ctx.strokeRect(23,22,978,212)
    ctx.beginPath();ctx.moveTo(50,197);ctx.lineTo(150,197);ctx.moveTo(873,57);ctx.lineTo(973,57);ctx.stroke()
    ctx.font='700 161px "Barlow Condensed", sans-serif'
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillStyle=color
    for(let j=0;j<3;j++){ctx.shadowBlur=(14+j*13)*scale;ctx.fillText(title,512,119,889)}
    ctx.fillStyle='#fff8f0';ctx.shadowBlur=6*scale
    ctx.fillText(title,512,119,889)
    ctx.fillStyle=color
    for(let j=0;j<4;j++){
      ctx.fillRect(48+j*12,60,6,20)
      ctx.fillRect(928+j*12,176,6,20)
    }
    ctx.restore()
  }
  drawLabels(ctx)
  return texture(ctx)
}
export function sign(batch:Batch,id:number,x:number,y:number,z:number,w:number,h:number,yaw=0){
  const [left,top,width,height]=plateRect(id)
  const pad=width/128
  batch.lettering(x,y,z,w,h,yaw,(left+pad)/atlasSize,1-(top+height-pad)/atlasSize,
    (left+width-pad)/atlasSize,1-(top+pad)/atlasSize)
}
export function emblemAtlas(){
  const c=canvas(1024,1024)
  c.lineCap='round';c.lineJoin='round'
  const disc=(x:number,y:number,r:number,color:string)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()
  }
  c.save()
  c.translate(256,256)
  disc(0,0,252,'#07121d')
  disc(0,0,236,'#9c5832')
  disc(0,0,228,'#281e22')
  const dial=c.createRadialGradient(0,0,20,0,0,205)
  dial.addColorStop(0,'#fff2be');dial.addColorStop(.8,'#ffb960');dial.addColorStop(1,'#f58132')
  c.fillStyle=dial;c.beginPath();c.arc(0,0,211,0,TAU);c.fill()
  c.fillStyle='#51291d';c.strokeStyle='#6e361d'
  for(let i=0;i<60;i++){
    c.fillRect(i%5?-2:-6,-207,i%5?4:12,i%5?13:38)
    if(!(i%5))c.fillRect(-2,-169,4,147)
    c.rotate(TAU/60)
  }
  c.lineWidth=4;c.beginPath();c.arc(0,0,163,0,TAU);c.stroke()
  c.beginPath();c.arc(0,0,68,0,TAU);c.stroke()
  c.fillStyle='#1c1a22';c.rotate(-.93);c.fillRect(-10,-126,20,156)
  c.rotate(1.97);c.fillRect(-6,-185,12,219)
  disc(0,0,22,'#201a1d');disc(0,0,11,'#fff59e')
  c.restore()
  const neon=(x:number,y:number,col:string,lines:()=>void)=>{
    c.save();c.translate(x,y)
    disc(0,0,243,'#101521')
    c.shadowColor=col;c.strokeStyle=col;c.lineWidth=15;c.shadowBlur=24
    for(let i=0;i<3;i++){
      c.beginPath();c.arc(0,0,211,0,TAU);c.stroke()
      lines()
    }
    c.strokeStyle='white';c.lineWidth=6;c.shadowBlur=6;lines()
    c.restore()
  }
  neon(768,256,'#ff146d',()=>{
    c.beginPath();c.arc(0,6,128,0,Math.PI);c.lineTo(128,6);c.moveTo(-58,148);c.lineTo(58,148)
    for(let i=-1;i<2;i++){const x=i*56;c.moveTo(x,-31);c.bezierCurveTo(x+40,-70,x-37,-98,x,-134)}
    c.stroke()
  })
  neon(256,768,'#04ffa8',()=>{
    c.beginPath();c.moveTo(-50,-50)
    for(const [x,y] of [[-50,-147],[50,-147],[50,-50],[147,-50],[147,50],[50,50],[50,147],[-50,147],[-50,50],[-147,50],[-147,-50],[-50,-50]])c.lineTo(x,y)
    c.stroke()
  })
  neon(768,768,'#02e4ff',()=>{
    for(let j=-1;j<=1;j++){
      c.beginPath();c.moveTo(-147,j*62)
      for(let i=0;i<=60;i++)c.lineTo(i*4.9-147,j*62+Math.sin(i*Math.PI/15)*20)
      c.stroke()
    }
  })
  return texture(c)
}
export function emblem(batch:Batch,id:number,x:number,y:number,z:number,w:number,yaw=0){
  const u=(id%2)/2,v=id<2?1:.5
  batch.panel(x,y,z,w,w,yaw,u+.002,v-.498,u+.498,v-.002)
}
export function highRise(){
  const c=canvas(768,1536),rnd=random(251)
  c.fillStyle='#10212e';c.fillRect(0,0,768,1536)
  for(let i=0;i<24;i++){
    for(let j=0;j<52;j++){
      const x=i*32,y=j*30
      c.fillStyle=rnd()>.5?'#172834':'#223242'
      c.fillRect(x,y,29,26)
      const p=rnd()
      if(p>.52){
        const on=p>.94?'#ffd19d':p>.89?'#92edfa':p>.82?'#c59568':p>.74?'#4f859c':'#375164'
        c.fillStyle=on
        c.fillRect(x+3,y+4,22,14)
        if(rnd()<.6){
          c.fillStyle='#1d3849';c.fillRect(x+9,y+4,3,16)
        }
        c.fillStyle='#0f252e99';c.fillRect(x+3,y+9,22,9)
      }
      if(i%6===0){c.fillStyle='#07131c';c.fillRect(x,y,6,30)}
      if(j%8===0){c.fillStyle='#071822';c.fillRect(x,y,32,8)}
    }
  }
  const t=texture(c);t.wrapS=t.wrapT=T.RepeatWrapping
  return t
}
export function grain(){
  const c=canvas(512,512),rnd=random(10)
  const image=c.createImageData(512,512)
  for(let i=0;i<image.data.length;i+=4){
    image.data[i]=rnd()*255;image.data[i+1]=rnd()*255;image.data[i+2]=rnd()*255;image.data[i+3]=255
  }
  c.putImageData(image,0,0)
  const t=texture(c);t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping
  return t
}
