import * as T from 'three'
import {base,floor,width,annexes,aisle} from '../sim/layout.ts'
import {grain} from './graphics.ts'
import {random} from './kit.ts'

const vertex = `
  uniform mat4 reflection;
  uniform float waterLevel;
  attribute vec2 road;
  varying vec3 spot;
  varying vec4 ref;
  varying vec2 edge;
  varying float depth;
  void main() {
    edge=road;
    spot=position;
    if(edge.y>.5)spot.y=waterLevel;
    ref=reflection*vec4(spot,1.);
    vec4 view=modelViewMatrix*vec4(spot,1.);
    depth=-view.z;
    gl_Position=projectionMatrix*view;
  }
`
const fragment = `
  uniform sampler2D grain, reflectionMap;
  uniform vec3 haze;
  uniform float clock, density;
  varying vec3 spot;
  varying vec4 ref;
  varying vec2 edge;
  varying float depth;
  float line(float dist, float w) {
    float aa=max(.001, fwidth(dist)*.55);
    return 1.-smoothstep(w-aa,w+aa,abs(dist));
  }
  void main(){
    vec2 p=vec2(spot.x,-spot.z);
    vec2 uv=ref.xy/max(.01,ref.w)*.5+.5;
    float n=texture2D(grain,p*.081).r;
    vec3 flecks=texture2D(grain,p*.47).rgb;
    vec3 puddle=texture2D(grain,p*.0029).rgb;
    vec2 scratch=texture2D(grain,p*vec2(.043,.19)).xy;
    float sea=step(.5,edge.y);
    float shore=abs(p.x)-edge.x;
    float fr=pow(1.-clamp((cameraPosition.y-spot.y)/max(.2,distance(spot,cameraPosition)),0.,1.),2.);
    vec2 delta=(vec2(flecks.r,n)*.52+.48*scratch-.5);
    vec2 wave=texture2D(grain,p*vec2(.006,.022)+vec2(clock*.0015,clock*-.0044)).rg;
    // Keep reflected light in broken vertical streaks on the water. Break
    // the pavement reflection into sharper pools and dry aggregate using
    // the noise samples already fetched for the material.
    float pool=smoothstep(.36,.64,puddle.g+puddle.b*.14-.07);
    vec2 disturb=mix(delta*vec2(.014,.16)*(1.-.62*pool), (wave+delta*.76-.5)*vec2(.052,.234),sea);
    vec3 refl=texture2D(reflectionMap,clamp(uv+disturb,vec2(.002),vec2(.998))).rgb;
    vec3 albedo;
    if(sea>.5) {
      float crest=wave.y*wave.y*wave.y;
      albedo=mix(vec3(.003,.018,.036),vec3(.008,.072,.087),wave.r)+refl*(.31+fr*.34);
      albedo+=vec3(.07,.28,.29)*crest*crest*(.45+.68*scratch.r);
    } else {
      vec2 st=fract((p+vec2(.76,0.))/vec2(1.52,1.19));
      st=min(st,1.-st);
      float trench=max(line(st.x,.008),line(st.y,.008));
      float studs=line(length((st-vec2(.043,.041))*vec2(1.52,1.19)),.014);
      float race=line(abs(p.x)-2.22,.135);
      float grate=max(line(fract(p.y*9.)-.5,.105),line(abs(abs(p.x)-2.22)-.11,.013));
      float border=max(line(shore+.39,.036),line(shore+.22,.084)*step(.43,fract(p.y*1.43+abs(p.x))));
      float dash=line(abs(p.x)-1.95,.019)*step(.26,fract(p.y*.43));
      float lane=line(abs(p.x)-2.66,.047)*step(.12,fract(p.y*.38));
      float tile=.62+.26*puddle.r+.38*n;
      float lum=pow(max(0.,cos(p.y*1.05)),8.)*exp(-.72*abs(4.-abs(p.x)));
      vec3 wash=vec3(.016,.034,.052)+lum*vec3(.21,.058,.008);
      if(p.y>74.&&p.y<96.){
        // Cool pools under the overhead strip lights in the ambulance hall.
        float lamp=1.-smoothstep(.12,1.,abs(abs(p.x)*.27-.52)+abs(fract((p.y-2.)*.25)-.5));
        wash+=vec3(.001,.016,.022)+vec3(.012,.073,.054)*lamp;
      }
      if(p.y>2.&&p.y<17.&&p.x>1.){
        float canopy=smoothstep(1.,4.1,p.x)*(1.-smoothstep(3.,7.,abs(p.y-10.)));
        wash+=vec3(.22,.026,.012)*canopy;
      }
      vec3 metal=wash*tile*(.72+.62*flecks.g);
      metal=mix(metal,vec3(.005,.013,.02),trench*.96);
      metal=mix(metal,vec3(.106,.155,.186),studs*.82);
      metal=mix(metal,vec3(.004,.01,.018)+grate*.074,race);
      float paint=clamp(max(border,max(dash,lane*.72))*(n+puddle.b*.46+.2),0.,1.);
      metal=mix(metal,vec3(.52,.23,.046),paint*.78);
      float wet=.31+pool*.67;
      float gloss=(.14+.7*fr)*wet*(.6+.76*flecks.g);
      albedo=metal*(1.-.20*wet)+refl*gloss*(1.-.82*race)*(1.-.8*trench);
    }
    float mist=1.-exp(-density*density*depth*depth);
    gl_FragColor=vec4(mix(albedo,haze,mist),1.);
    #include <colorspace_fragment>
  }
`
function surfaceGeometry(){
  const pos:number[]=[],road:number[]=[],index:number[]=[]
  // Low-tide service walk occupies one section on the port side.
  function strip(z:number,z1:number,low:boolean){
    const start=pos.length/3
    for(const p of [z,z1]){
      const w=width(p)
      const h=low?floor(-5,p):base(p)
      pos.push(low?-w:-3.25,h,-p,low?-3.25:w,h,-p)
      road.push(w,0,w,0)
    }
    index.push(start,start+1,start+2,start+2,start+1,start+3)
  }
  for(let z=-4;z<156;z++){
    strip(z,z+1,true)
    strip(z,z+1,false)
  }
  function deck(l:number,r:number,start:number,end:number,yL:number,yR:number){
    const i=pos.length/3
    pos.push(l,yL,-start,r,yR,-start,l,yL,-end,r,yR,-end)
    road.push(60,0,60,0,60,0,60,0)
    index.push(i,i+1,i+2,i+2,i+1,i+3)
  }
  for(const a of annexes){
    const inner=a.side*a.inner,outer=a.side*a.outer,join=a.side*width(a.entry)
    deck(Math.min(inner,outer),Math.max(inner,outer),a.min,a.max,a.y,a.y)
    deck(Math.min(inner,join),Math.max(inner,join),a.entry-aisle,a.entry+aisle,base(a.entry),a.y)
  }
  const n=pos.length/3
  pos.push(-110,0,100,110,0,100,-110,0,-260,110,0,-260)
  road.push(0,1,0,1,0,1,0,1)
  index.push(n,n+1,n+2,n+2,n+1,n+3)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('road',new T.Float32BufferAttribute(road,2))
  g.setIndex(index)
  return g
}

// Reproject the most recent mirror texture between updates. Wave and
// puddle shading still runs every frame. A fast turn or ADS needs a fresh
// projection sooner, before the previous view runs out at the edges.
export class ReflectionCadence{
  private last=new T.Vector3()
  private facing=new T.Quaternion()
  private fov=0
  private age=0
  due(camera:T.PerspectiveCamera,low:boolean,force:boolean){
    this.age++
    if(!force&&this.age<(low?3:2)&&Math.abs(camera.fov-this.fov)<1.25&&
       this.last.distanceToSquared(camera.position)<.25*.25&&
       Math.abs(this.facing.dot(camera.quaternion))>.99965)return false
    this.last.copy(camera.position);this.facing.copy(camera.quaternion)
    this.fov=camera.fov;this.age=0
    return true
  }
}
// A restore can switch tides without resizing the canvas. Snap to the
// restored level, but keep the gradual rise on an ordinary tide change.
export function tideLevel(level:number,high:boolean,dt:number,restore:boolean){
  const target=high?-.15:-1.58
  return restore?target:level+(target-level)*(1-Math.pow(.94,Math.max(0,dt)*30))
}
export class Surface{
  target=new T.WebGLRenderTarget(512,256)
  reflection=new T.PerspectiveCamera()
  uniforms={
    reflectionMap:{value:this.target.texture},reflection:{value:new T.Matrix4()},
    grain:{value:grain()},waterLevel:{value:-.28},clock:{value:0},
    haze:{value:new T.Color('#315f74')},density:{value:.021}
  }
  mesh=new T.Mesh(surfaceGeometry(),new T.ShaderMaterial({uniforms:this.uniforms,vertexShader:vertex,fragmentShader:fragment}))
  resized=true
  cadence=new ReflectionCadence()
  private reflected:T.BufferGeometry[]=[]
  collect(scene:T.Scene){
    const unique=new Set<T.BufferGeometry>()
    scene.traverse(obj=>{
      if(obj instanceof T.Mesh&&obj.geometry.userData.mirrorCount!==undefined)unique.add(obj.geometry)
    })
    this.reflected=[...unique]
  }
  size(w:number,h:number,fast:boolean){
    const scale=fast?.28:.45
    this.target.setSize(Math.ceil(w*scale),Math.ceil(h*scale))
    this.resized=true
  }
  update(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,halos:T.ShaderMaterial,
    fast:boolean,t:number,ground:number,high:boolean,restore:boolean,turning:boolean){
    const u=this.uniforms
    u.waterLevel.value=tideLevel(u.waterLevel.value,high,t-u.clock.value,restore||t===0)
    u.clock.value=t
    if(!this.cadence.due(camera,fast,restore||turning||this.resized))return
    this.resized=false
    const mirror=this.reflection
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    mirror.position.copy(camera.position)
    mirror.position.y=2*ground-camera.position.y
    mirror.rotation.set(-camera.rotation.x,camera.rotation.y,-camera.rotation.z,'YXZ')
    mirror.updateMatrixWorld()
    u.reflection.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
    this.mesh.visible=false
    halos.uniforms.screenH.value=this.target.height
    const previous=renderer.getRenderTarget()
    try{
      for(const g of this.reflected)g.setDrawRange(0,g.userData.mirrorCount)
      renderer.setRenderTarget(this.target)
      renderer.clear()
      renderer.render(scene,mirror)
    }finally{
      for(const g of this.reflected)g.setDrawRange(0,Infinity)
      renderer.setRenderTarget(previous)
      this.mesh.visible=true
    }
  }
}

export function sky(color:T.Color){
  return new T.Mesh(new T.SphereGeometry(122,16,10),new T.ShaderMaterial({
    uniforms:{haze:{value:color}},side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;void main(){dir=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`uniform vec3 haze;varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        vec3 col=mix(haze,vec3(.003,.007,.035),smoothstep(.01,.66,d.y));
        col+=vec3(.062,.012,.059)*max(0.,d.x)*(1.-smoothstep(0.,.54,d.y));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }))
}

export function rain(){
  const rng=random(1093)
  const positions:number[]=[],ends:number[]=[]
  for(let i=0;i<2100;i++){
    const x=rng()*28,y=rng()*14,z=rng()*28,f=rng()
    positions.push(x,y,z,x,y,z)
    ends.push(0,.081+f*.17)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('tip',new T.Float32BufferAttribute(ends,1))
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{clock:{value:0}},
    vertexShader:`
      uniform float clock;
      attribute float tip;
      varying float intensity;
      void main(){
        vec3 p=position+vec3(.74,-12.4,0.)*clock-cameraPosition;
        p=mod(p+vec3(14.,5.,14.),vec3(28.,14.,28.))-vec3(14.,5.,14.);
        float d=length(p);
        p+=vec3(.071,-1.,0.)*tip;
        p+=cameraPosition;
        intensity=(1.-smoothstep(4.,14.,d))*smoothstep(.5,2.,d)*(.03+tip*.41);
        if(p.y<6.6&&p.z< -74.8&&p.z> -96.)intensity=0.;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying float intensity;
      void main(){gl_FragColor=vec4(.63,.87,1.,intensity);}`
  })
  const result=new T.LineSegments(g,m)
  result.frustumCulled=false
  return result
}
