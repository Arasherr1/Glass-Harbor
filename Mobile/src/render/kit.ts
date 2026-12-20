import * as T from 'three'

export type V=[number,number,number]
export const v3=(x:number,y:number,z:number)=>new T.Vector3(x,y,-z)
export const TAU=Math.PI*2
export const metal='#394550', iron='#25323e', black='#121e2b', linen='#c7b790', brass='#e89a42'
export const gold='!#ffb452', ice='!#41edf6', pink='!#ff2779', white='!#fff3c8', red='!#ff4234',mint='!#39ffad'
export function random(seed:number){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}
// Batch computes its own UVs from positions and normals. Reuse exactly
// matching vertices at texture seams and cap centres once per template.
// Different face normals must stay separate for the baked lighting.
function indexed(source:T.BufferGeometry){
  const {position:p,normal:n}=source.attributes
  const points:number[]=[],normals:number[]=[],remap:number[]=[]
  const seen=new Map<string,number>()
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i)].join(',')
    let id=seen.get(key)
    if(id===undefined){
      id=seen.size;seen.set(key,id)
      points.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i))
    }
    remap.push(id)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.setIndex(source.index?Array.from(source.index.array,i=>remap[i]):remap)
  return geometry
}
const cube=new T.BoxGeometry(1,1,1),cyl=indexed(new T.CylinderGeometry(.5,.5,1,10)),
      orb=new T.IcosahedronGeometry(.5,0),taper=indexed(new T.CylinderGeometry(.3,.5,1,9))
const curved=indexed(new T.IcosahedronGeometry(.5,1))
const q=new T.Quaternion(),a=new T.Vector3(),b=new T.Vector3(),norm=new T.Vector3(),temp=new T.Vector3()
const yAxis=new T.Vector3(0,1,0)
const cache=new Map<string,T.Color>()
function rgb(c:string){
  if(!cache.has(c))cache.set(c,new T.Color(c.replace('!','')))
  return cache.get(c)!
}
// WebGL 2 reads half floats directly. Preserve the signed emissive flag
// and highlights above 1 without quantizing positions, UVs or transforms.
function compact(data:number[],size:number){
  const attr=new T.Float16BufferAttribute(data.length,size)
  for(let i=0;i<data.length;i++)attr.array[i]=T.DataUtils.toHalfFloat(data[i])
  return attr
}
export class Batch {
  detail:number[]=[]; p:number[]=[]; c:number[]=[]; ix:number[]=[]; uv:number[]=[]
  glows:number[]=[];glowColors:number[]=[];radius:number[]=[]
  private trim:number[]=[]
  dynamic:boolean
  trimThreshold=0
  constructor(dynamic=false){this.dynamic=dynamic}
  // All primitive geometry and lighting are baked into a single indexed mesh per section.
  solid(g:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,col:string,rot?:T.Quaternion){
    const ci=this.p.length/3
    const {position:pos,normal:ns}=g.attributes, idx=g.index
    const tint=rgb(col), lit=col[0]==='!'
    const warm=this.dynamic?.04:(.035+.19*Math.max(0,Math.cos(z*1.08))**4)*Math.max(.16,1-y/8)
    const r=this.dynamic?.8:x>0&&z<65?1.08:.7
    const f=this.dynamic?1:Math.min(1,.55+Math.max(y,0)*.55)
    for(let i=0;i<pos.count;i++){
      temp.set(pos.getX(i)*w,pos.getY(i)*h,pos.getZ(i)*d)
      norm.fromBufferAttribute(ns,i)
      const left=Math.abs(norm.x)>.6, top=Math.abs(norm.y)>.6
      const u=left?temp.z:temp.x,v=top?temp.z:temp.y
      const sx=left?d:w,sy=top?d:h
      const size=g===cube?1:0
      const rimX=sx*size*.5,rimY=sy*size*.5
      this.uv.push(u+x*.59+z*.77,v+y*.81+z*.48)
      this.detail.push(size*u+rimX,size*v+rimY,rimX-size*u,lit?-1:rimY-size*v)
      if(rot){temp.applyQuaternion(rot);norm.applyQuaternion(rot)}
      this.p.push(x+temp.x,y+temp.y,-z+temp.z)
      if(lit){this.c.push(tint.r,tint.g,tint.b);continue}
      const k=(.68+.42*norm.y+.24*norm.z-.18*norm.x)*f
      const rim=Math.max(0,-norm.x*Math.sign(x))*.045
      this.c.push(tint.r*(k*r+warm*3)+rim*warm,tint.g*(k*.98+warm)+rim*.19,
        tint.b*(k*1.22+warm*.45)+rim*.32)
    }
    // Pack small fittings at the end of the same index buffer. The
    // low-resolution mirror draws the prefix, the main view uses all of it.
    const area=Math.max(w*h,w*d,h*d)
    const indices=area<this.trimThreshold*(lit?.13:1)?this.trim:this.ix
    if(idx){for(let i=0;i<idx.count;i++)indices.push(ci+idx.getX(i))}
    else for(let i=0;i<pos.count;i++)indices.push(ci+i)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,col:string,yaw=0,roll=0,pitch=0){
    const rot=yaw||roll||pitch?q.setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ')):undefined
    this.solid(cube,x,y,z,w,h,d,col,rot)
  }
  post(x:number,y:number,z:number,r:number,h:number,col:string,conical=false){
    this.solid(conical?taper:cyl,x,y,z,2*r,h,2*r,col)
  }
  ball(x:number,y:number,z:number,w:number,h:number,d:number,col:string){
    this.solid(orb,x,y,z,w,h,d,col)
  }
  round(x:number,y:number,z:number,w:number,h:number,d:number,col:string){
    this.solid(curved,x,y,z,w,h,d,col)
  }
  span(from:V,to:V,r:number,col:string,square=false){
    a.set(from[0],from[1],-from[2])
    b.set(to[0],to[1],-to[2]).sub(a)
    const length=b.length()
    if(!length)return
    a.addScaledVector(b,.5)
    q.setFromUnitVectors(yAxis,b.normalize())
    this.solid(square?cube:cyl,a.x,a.y,-a.z,r*2,length,r*2,col,q)
  }
  wire(from:V,to:V,sag:number,r:number,col:string,lanterns=0){
    const count=lanterns||10
    let prev=from
    for(let i=1;i<=count;i++){
      const t=i/count
      const p:V=[from[0]*(1-t)+to[0]*t,from[1]*(1-t)+to[1]*t-4*sag*t*(1-t),from[2]*(1-t)+to[2]*t]
      this.span(prev,p,r,col,true)
      if(lanterns&&i<count){
        this.box(p[0],p[1]-.052,p[2],.055,.11,.055,black)
        this.ball(p[0],p[1]-.15,p[2],.107,.14,.107,white)
        this.glow(p[0],p[1]-.145,p[2],1.1,'#ff852e',.69)
      }
      prev=p
    }
  }
  glow(x:number,y:number,z:number,size:number,col:string,intensity=1){
    const color=rgb(col)
    this.glows.push(x,y,-z)
    this.glowColors.push(color.r*intensity,color.g*intensity,color.b*intensity)
    this.radius.push(size)
  }
  panel(x:number,y:number,z:number,w:number,h:number,yaw:number,u0=0,v0=0,u1=1,v1=1,tint='!#ffffff'){
    const i=this.p.length/3,dx=Math.cos(yaw)*w*.5,dz=Math.sin(yaw)*w*.5
    this.p.push(x-dx,y-h/2,-z+dz, x+dx,y-h/2,-z-dz, x+dx,y+h/2,-z-dz, x-dx,y+h/2,-z+dz)
    this.uv.push(u0,v0,u1,v0,u1,v1,u0,v1)
    const color=rgb(tint)
    for(let j=0;j<4;j++)this.c.push(color.r,color.g,color.b)
    this.ix.push(i,i+1,i+2,i,i+2,i+3)
  }
  // Lettering must read from left to right when approached from either
  // side. Both quads belong to one front-facing batch with identical UVs.
  lettering(x:number,y:number,z:number,w:number,h:number,yaw:number,u0=0,v0=0,u1=1,v1=1){
    this.panel(x,y,z,w,h,yaw,u0,v0,u1,v1)
    this.panel(x,y,z,w,h,yaw+Math.PI,u0,v0,u1,v1)
  }
  mesh<M extends T.Material>(mat:M){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',compact(this.c,3))
    if(this.detail.length&&mat instanceof T.ShaderMaterial)g.setAttribute('detail',compact(this.detail,4))
    if(this.uv.length&&(mat instanceof T.ShaderMaterial||'map' in mat&&mat.map))g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.trim.length?this.ix.concat(this.trim):this.ix)
    if(this.trim.length)g.userData.mirrorCount=this.ix.length
    g.computeBoundingSphere()
    return new T.Mesh(g,mat)
  }
  halos(mat:T.ShaderMaterial){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.glows,3))
    g.setAttribute('tint',new T.Float32BufferAttribute(this.glowColors,3))
    g.setAttribute('diameter',new T.Float32BufferAttribute(this.radius,1))
    return new T.Points(g,mat)
  }
}
export function haloMaterial(){
  return new T.ShaderMaterial({
    uniforms:{screenH:{value:600}},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`uniform float screenH;attribute vec3 tint;attribute float diameter;varying vec3 vC;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        float d=max(.3,-view.z);
        vC=tint*exp(-.00065*d*d)*smoothstep(.2,1.,d);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(diameter*screenH*.5*projectionMatrix[1][1]/d,2.,218.);
        gl_Position.z-=.025;
      }`,
    fragmentShader:`varying vec3 vC;void main(){
      vec2 uv=gl_PointCoord.xy*2.-1.;
      float r=length(uv);
      float b=pow(max(0.,1.-r),3.)*.68+.25*exp(-20.*r);
      gl_FragColor=vec4(vC*b,1.);
    }`
  })
}
export function canvas(w:number,h:number){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  return c.getContext('2d')!
}
export function texture(ctx:CanvasRenderingContext2D){
  const t=new T.CanvasTexture(ctx.canvas)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=4
  return t
}
