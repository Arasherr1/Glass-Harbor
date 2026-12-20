import * as T from 'three'

// Primitive-local coordinates keep the enamel and worn edges fixed to moving parts.
export function enamel(noise:T.Texture,haze:T.Color,scale=1){
  return new T.ShaderMaterial({
    uniforms:{noiseMap:{value:noise},haze:{value:haze},scale:{value:scale}},
    vertexShader:`
      attribute vec3 color;
      attribute vec4 detail;
      varying vec3 shade;
      varying vec4 edge;
      varying vec2 surface;
      varying float depth;
      varying float foot;
      uniform float scale;
      void main() {
        edge=detail;
        surface=uv*scale;
        vec4 local=vec4(position,1.);
        #ifdef USE_INSTANCING
          local=instanceMatrix*local;
        #endif
        vec4 world=modelMatrix*local;
        vec4 view=viewMatrix*world;
        depth=-view.z;
        float level=3.2*clamp((-world.z-96.)*.1,0.,1.);
        foot=scale>1.?1.:smoothstep(.0,1.7,world.y-level);
        shade=color;
        if(edge.w>=0. && scale<1.5){
          float q=clamp(1.-abs(world.x-4.)*.33,0.,1.)*clamp(1.-abs(world.z+10.)*.16,0.,1.);
          float warm=dot(world.xy-vec2(4.7,2.18),world.xy-vec2(4.7,2.18));
          shade+=vec3(.51,.018,.079)*q/(.65+warm);
          if(world.z < -73. && world.z > -96.)shade*=vec3(.68,1.08,.98);
        }
        gl_Position=projectionMatrix*view;
      }
    `,
    fragmentShader:`
      varying vec3 shade;
      varying vec4 edge;
      varying vec2 surface;
      varying float depth;
      varying float foot;
      uniform float scale;
      uniform sampler2D noiseMap;
      uniform vec3 haze;
      void main(){
        vec3 c=shade;
        if(edge.w>=0.){
          float rim=min(min(edge.x,edge.y),min(edge.z,edge.w))*scale;
          float box=step(.001,edge.x+edge.y+edge.z+edge.w);
          vec3 fleck=texture2D(noiseMap,surface*.41).rgb;
          vec3 pits=texture2D(noiseMap,surface*.029).rgb;
          float streak=texture2D(noiseMap,surface*vec2(.054,.004)).r;
          float stain=.45+.46*fleck.b+.28*pits.g+.26*streak;
          float bevel=(1.-smoothstep(.003,.02,rim))*box;
          float scratch=pow(fleck.r,6.)*smoothstep(.34,.78,pits.r);
          float contact=.55+.45*foot;
          c*=stain*contact;
          c*=1.-.36*(1.-smoothstep(.01,.11,rim))*box;
          c+=vec3(.073,.105,.13)*(.75*scratch+bevel*(.23+pits.g));
        }
        gl_FragColor=vec4(mix(c,haze,1.-exp(-.000441*depth*depth)),1.);
        #include <colorspace_fragment>
      }
    `
  })
}
