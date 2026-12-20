import type {Batch} from './kit.ts'

// One WebGL 2 minimum-size atlas. The eight gateway signs keep their
// original 1024 px art. Half-width side signs leave two rows for set dressing.
export const atlasSize=2048
export function plateRect(i:number){
  if(i<8)return [(i%2)*1024,Math.floor(i/2)*256,1024,256]
  if(i<24)return [(i%4)*512,1024+Math.floor((i-8)/4)*128,512,128]
  return [(i%4)*512,1536+Math.floor((i-24)/4)*256,512,256]
}

const labels=['vitals','bay','cold','freight','broth','ferry','tide','seed'] as const
type Label=typeof labels[number]

export function label(batch:Batch,id:Label,x:number,y:number,z:number,w:number,h:number,yaw=0){
  const [l,t]=plateRect(24+labels.indexOf(id))
  // Backed by an opaque prop, each decal only needs a single outward face.
  batch.panel(x,y,z,w,h,yaw,(l+5)/atlasSize,1-(t+251)/atlasSize,(l+507)/atlasSize,1-(t+5)/atlasSize)
}

export function drawLabels(c:CanvasRenderingContext2D){
  const warm='#ffe5b8',mint='#6affe1',peach='#ff9454',ink='#101e2d',white='#ecf7ed'
  const rect=(x:number,y:number,w:number,h:number,color:string)=>{
    c.fillStyle=color;c.fillRect(x,y,w,h)
  }
  const line=(pts:number[][],color:string,width:number)=>{
    c.strokeStyle=color;c.lineWidth=width;c.beginPath()
    for(const [x,y] of pts)c.lineTo(x,y)
    c.stroke()
  }
  const title=(text:string,x:number,y:number,size:number,color:string,width=464)=>{
    c.fillStyle=color;c.font='700 '+size+'px "Barlow Condensed",sans-serif'
    c.fillText(text,x,y,width)
  }
  function waves(x:number,y:number,color:string){
    for(let n=0;n<3;n++){
      const pts=[]
      for(let i=0;i<=40;i++)pts.push([x+4*i,y+n*22+Math.sin(i*.23)*10])
      line(pts,color,9)
    }
  }
  for(const [i,key] of labels.entries()){
    const [x,y,w,h]=plateRect(24+i)
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip()
    c.lineJoin='round';c.lineCap='round';c.textBaseline='middle'
    rect(0,0,w,h,ink)
    if(key==='vitals'){
      rect(0,0,w,h,'#02232b')
      for(let v=0;v<350;v+=20)rect(v,48,2,180,'#0f444a')
      for(let v=48;v<234;v+=20)rect(0,v,350,2,'#0f444a')
      rect(17,18,13,13,mint);title('SALT SAINTS    /    VITALS',47,26,26,white)
      for(const a of [8,174]){
        line([[a,119],[a+25,119],[a+40,105],[a+49,119],[a+61,119],[a+73,148],
          [a+91,55],[a+106,135],[a+121,119],[a+133,119],[a+145,111],[a+155,119],[a+166,119]],mint,5)
      }
      line(Array.from({length:130},(_,j)=>[j*2.7,208-30*Math.max(0,Math.sin(j*.18))**2]),'#5ecaff',4)
      title('72',380,90,95,mint)
      title('98',382,188,85,'#75ccff')
      rect(368,145,116,3,'#376071')
    }else if(key==='bay'||key==='cold'){
      const cold=key==='cold'
      rect(0,0,w,h,cold?'#b9cecd':'#174757')
      rect(0,0,153,h,cold?'#ac392f':'#167b75')
      rect(32,105,91,30,white);rect(62,74,31,92,white)
      title(cold?'COLD CHAIN':'TRIAGE',174,97,cold?74:90,cold?ink:white,316)
      rect(177,161,293,5,cold?ink:mint)
      title(cold?'02 – 08 °C    /    KEEP DRY':'AMBULANCE  •  03',177,202,36,cold?ink:mint,310)
    }else if(key==='freight'){
      rect(0,0,w,h,'#c1863d')
      rect(24,27,304,122,ink)
      title('M  /  07',42,87,113,warm)
      for(let i=0;i<4;i++)line([[350+i*35,138],[384+i*35,34]],ink,16)
      title('MERIDIAN   •   PORT AUTHORITY',26,196,40,ink)
    }else if(key==='broth'){
      rect(0,0,w,h,'#442030');rect(18,20,474,53,'#d0444f')
      title('KETTLE   /   NIGHT MENU',34,45,40,white)
      title('BRINE NOODLES',27,121,46,warm)
      title('GINGER BROTH',27,193,46,warm)
      rect(28,155,452,2,'#ae6450')
      title('08',417,121,49,peach)
      title('05',417,193,49,peach)
    }else if(key==='ferry'){
      rect(0,0,w,h,'#213948')
      waves(30,123,mint)
      rect(71,67,83,23,peach);line([[36,96],[68,111],[167,111],[189,96]],warm,11)
      title('NIGHT',222,72,81,white)
      title('FERRY',222,165,91,mint)
      rect(18,222,474,11,peach)
    }else if(key==='tide'){
      rect(0,0,w,h,'#042737');rect(10,12,490,30,'#dc8034')
      for(let k=0;k<13;k++)line([[30+k*37,11],[17+k*37,43]],ink,13)
      title('FLOOD',27,100,85,warm)
      title('ZONE',27,187,87,peach)
      waves(307,141,mint)
      line([[387,124],[387,69],[359,97],[387,69],[413,97]],mint,10)
    }else{
      rect(0,0,w,h,'#173e40')
      line([[95,206],[95,136],[48,91],[95,136],[153,74]],mint,9)
      c.fillStyle=mint
      c.beginPath();c.ellipse(134,84,56,26,-.75,0,Math.PI*2);c.fill()
      c.beginPath();c.ellipse(63,110,46,23,.72,0,Math.PI*2);c.fill()
      title('SEED',200,82,84,white)
      title('BANK',200,170,84,mint)
      rect(24,217,458,7,'#ea819a')
    }
    c.restore()
  }
}
