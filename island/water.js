import {brook} from './landscape.js'
import {ringCount} from './traces.js'
import * as T from 'three'

const {sin,cos,abs,min,max,hypot}=Math
const V=(...a)=>new T.Vector3(...a)
const C=x=>new T.Color(x)
export const lipAngle=.66
export const channel=(x,z)=>Math.atan2(z,x)-lipAngle
export function basin(x,z,edge){
  const bowl=max(hypot((x-229-33*sin(z*.015))*1.05,(z-16)*.54)-91,16-edge)
  const throat=max(abs(channel(x,z))*338-19-.22*max(0,edge),edge-61)
  return min(bowl,throat)
}

// Distance along the outlet is parametrized by flight time. Both faces share
// the same curved rim. Initial thickness decreases as vertical speed increases.
export function sheetPoint(u,t,rim,back=0){
  const a=lipAngle+u*.053
  const f=max(0,t), x=cos(a), z=sin(a)
  const radial=rim(a)+t*(t<0?74:35)+6*sin(2*f)
  const y=.18-147*f*f
  const d=back*4/(1+9*f)
  return V(x*(radial-d*min(1,f*6)),y-d*max(0,1-f*6),z*(radial-d*min(1,f*6)))
}
function attribute(mesh,name,values,n){
  mesh.geometry.setAttribute(name,new T.Float32BufferAttribute(values,n))
}
export function waterGeometry({island,Surface,pond,rim,edge,pool,height,stone,rand,vary}){
  // Source and two half-submerged boulders interrupt the surface.
  for(const [x,z,r] of [[202,-146,13],[184,-139,10],[162,-49,10],[302,26,8],[263,90,8]]){
    stone(x,z,r,r*.86,r*.85,-height(x,z)-r*.32)
  }
  for(let i=0;i<280;i++){
    const x=131+rand(182),z=vary(160),d=pool(x,z)
    if(d<0&&d>-27)stone(x,z,1+rand(4),1+rand(2),1+rand(4))
  }
  const source=new Surface()
  // Travel down two shallow rock steps and fade into the pool at the mouth.
  source.grid(90,10,(t,u)=>{
    const x=54+140*t,p=brook(x)
    return [V(x,p.y,p.z+(2*u-1)*(p.w+2)),C(0x74d4d5)]
  })
  liquid(source,'Seep',.84)
  const weed=new Surface(),duckweed=new Surface()
  for(let j=0;j<47;j++){
    const x=153+vary(14),z=-7+vary(38)
    if(pool(x,z)>-8)continue
    const y=height(x,z),length=min(-y-2,5+rand(13))
    for(let k=0;k<4;k++){
      const a=k*2.4+j
      weed.grid(5,1,(t,u)=>{
        const width=(u-.5)*2.6*(1-t*t)
        return [V(x+cos(a)*5*t-sin(a)*width,y+t*length,z+sin(a)*5*t+cos(a)*width),C(0x4d9145).multiplyScalar(.48+t)]
      })
    }
  }
  for(let j=0;j<70;j++){
    const x=282+vary(17),z=-24+vary(20)
    if(pool(x,z)>-7)continue
    const r=.7+rand(1.7)
    duckweed.grid(1,7,(t,u)=>[V(x+cos(u*6.283)*t*r,.63,z+sin(u*6.283)*t*r*.81),C(j%3?0x87a842:0x62893a)])
  }
  weed.add(island,'Eelgrass').castShadow=false
  duckweed.add(island,'Duckweed').castShadow=false
  const grid=new Map(), depth=[]
  function point(x,z){
    const id=x*1000+z
    if(!grid.has(id)){
      grid.set(id,pond.point(V(x,0,z),C(0x4fc9ce)))
      depth.push(max(0,-height(x,z)),edge(x,z))
    }
    return grid.get(id)
  }
  for(let x=114;x<350;x+=2)for(let z=-168;z<238;z+=2){
    if(pool(x,z)>3||edge(x,z)<1)continue
    pond.quad(point(x,z),point(x,z+2),point(x+2,z+2),point(x+2,z))
  }
  function liquid(part,name,opacity){
    const mesh=part.add(island,name,{transparent:true,opacity,depthWrite:false,roughness:.24})
    mesh.castShadow=false
    mesh.material.forceSinglePass=true
    mesh.renderOrder=2
    return mesh
  }
  attribute(liquid(pond,'Spring',.75),'basinDepth',depth,2)
  const curtain=new Surface(),flow=[]
  // Closed cross-section, including narrow rolled edges on either side.
  const cols=48
  curtain.grid(68,2*cols+2,(s,_,i,j)=>{
    const back=j>cols?1:0
    const u=(back?2*cols+1-j:j)*2/cols-1
    const t=s*1.27-.24
    flow.push(u,t,back)
    return [sheetPoint(u,t,rim,back),C(0x94e4ee)]
  })
  const curtainMesh=liquid(curtain,'Cascade',.68)
  attribute(curtainMesh,'stream',flow,3)
  curtainMesh.renderOrder=3

  // Droplets carry their release coordinates and normalized flight phase.
  const spray=new Surface(), drops=[]
  for(let i=0;i<980;i++){
    const u=vary(1),phase=rand(),seed=rand(),r=.25+rand(.69)
    const p=sheetPoint(u,.45+.6*phase,rim)
    for(const [a,b] of [[-1,0],[1,0],[0,-3]]){
      const k=spray.point(p.clone().add(V(r*a,b*r,0)),C(0xedffff))
      drops.push(u,phase,seed,a*r,b*r)
      if(b)spray.indices.push(k-2,k-1,k)
    }
  }
  const mesh=liquid(spray,'Spray',.7)
  const offset=[], release=[]
  for(let i=0;i<drops.length;i+=5){
    release.push(...drops.slice(i,i+3))
    offset.push(...drops.slice(i+3,i+5))
  }
  attribute(mesh,'stream',release,3)
  attribute(mesh,'dropOffset',offset,2)
  mesh.renderOrder=4
  const mist=new Surface(),billboards=[]
  for(let i=0;i<62;i++){
    const u=vary(1),phase=rand(),seed=rand()
    const p=sheetPoint(u,.8+.21*phase,rim)
    mist.grid(1,1,(s,v)=>{
      billboards.push(phase,seed,s*2-1,v*2-1)
      return [p.clone().add(V(15*s-7,15*v-7,0)),C(0xf7ffff)]
    })
  }
  const haze=liquid(mist,'Mist',.03)
  attribute(haze,'sprite',billboards,4)
  haze.renderOrder=5
}

// Camera-dependent planar reflection. Cache while the viewpoint and weather
// stay fixed. Only objects above the waterline contribute to the reflection.
export function reflections(renderer,scene,camera,model,u){
  const target=new T.WebGLRenderTarget(320,512)
  const mirror=camera.clone()
  const reflect=p=>{p.y=-p.y;return p}
  const clip=new T.Plane(V(0,1,0),-.5)
  const meshes=model.children.filter(m=>m.userData.mode||['Meadow','Tree','Crown','Pebbles and stepping stones','Herbs','Daisies and lupines'].includes(m.name))
  u.reflected.value=target.texture
  let last=''
  return (width=320)=>{
    if(target.width!==width){
      target.setSize(width,Math.round(width*1.6))
      last=''
    }
    const id=[...camera.position.toArray(),camera.zoom,Math.round(u.pack.value*6),Math.round(u.wet.value*4),Math.round(u.daylight.value*5),Math.round(u.sunDir.value.x*5),Math.round(u.overcast.value*3),...u.seasons.value.toArray().map(x=>Math.round(x*3))].join(',')
    if(last===id)return
    last=id
    mirror.copy(camera)
    mirror.position.y*=-1
    mirror.up.copy(reflect(V(0,1,0).applyQuaternion(camera.quaternion)))
    mirror.lookAt(mirror.position.clone().add(reflect(camera.getWorldDirection(V()))))
    mirror.updateMatrixWorld()
    u.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
    const hidden=[]
    for(const m of [...scene.children,...model.children]){
      if(m.visible&&!m.isLight&&m!==model&&!meshes.includes(m)){hidden.push(m);m.visible=false}
    }
    const planes=renderer.clippingPlanes
    renderer.clippingPlanes=[clip]
    renderer.setRenderTarget(target)
    renderer.render(scene,mirror)
    renderer.setRenderTarget(null)
    renderer.clippingPlanes=planes
    for(const m of hidden)m.visible=true
  }
}

const flowHeader='attribute vec3 stream; varying vec3 flow;'
const poolHeader='varying vec2 waterXZ,depthEdge;'
const poolFragment=`
  vec2 p=waterXZ;
  float t=clockTime;
  vec2 outlet=vec2(267.,208.);
  float dist=distance(outlet,p);
  float drawIn=1.-smoothstep(0.,117.,dist);
  float chop=.45+.42*abs(breeze(vec3(p.x,0.,p.y)))+.22*rain;
  float spring=distance(p,vec2(194.,-133.));
  float wave=sin(spring*.56-t*4.4)*exp(-spring*.031);
  float wake=0.;
  for(int i=0;i<3;i++){
    vec2 centre=i==0?vec2(162.,-49.):i==1?vec2(302.,26.):vec2(263.,90.);
    vec2 q=p-centre;
    float lee=smoothstep(0.,16.,q.y)*exp(-abs(q.x)*.08);
    chop*=1.-.56*lee;
    wake+=sin(length(q)*.63-t*3.8)*exp(-length(q)*.064);
  }
  float a=sin(p.y*.31+p.x*.079-t*2.3+sin(p.x*.12+t)+2.*wake);
  float b=cos(p.y*.65-p.x*.18+t*3.7+sin(p.y*.1));
  float c=sin(p.x*.21+p.y*.25-t*1.8);
  float ripple=0.;
  if(hasHits)for(int i=0;i<${ringCount};i++){
    vec4 hit=hits[i];
    float age=t-hit.z;
    if(age<0.||age>.74)continue;
    vec2 delta=p-hit.xy;
    if(dot(delta,delta)>625.)continue;
    float r=length(delta);
    float d=r-1.-age*28.+age*(.53*a+.34*b);
    ripple+=hit.w*(cos(d*1.67)*exp(-.24*d*d)*(1.-age/.74)+exp(-.36*r*r-19.*age));
  }
  float current=sin(dist*.32+t*6.+runoff+c)*drawIn;
  float slope=(a*.47+b*.26+c*.25)*chop+ripple+wave*.48+wake*.37+.31*current;
  vec3 eye=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
  vec4 proj=mirrorVP*vec4(p.x,0.,p.y,1.);
  vec2 uv=proj.xy*.5+.5+vec2(c*.006,slope*.024);
  vec4 reflection=texture2D(reflected,uv);
  vec3 sky=mix(skyTint,vec3(.47,.54,.62),overcast*.68);
  float fresnel=.09+.54*pow(1.-abs(eye.y),2.);
  float deep=1.-exp(-depthEdge.x*.052);
  vec3 base=mix(vec3(.16,.72,.64),vec3(.012,.32,.4),deep);
  vec3 sheen=mix(sky,reflection.rgb,reflection.a);
  float stripe=exp(-pow(abs((p.x-232.)*.031-sunDir.x*1.63+eye.x*1.2),2.));
  float sunGlint=smoothstep(.52,1.03,slope+.15*eye.x)*(1.-overcast)*(.26+1.35*stripe);
  totalEmissiveRadiance+=skyTint*stripe*max(0.,slope)*.43*(1.-overcast);
  diffuseColor.rgb=mix(base,sheen,fresnel)+vec3(.1,.16,.17)*slope+vec3(.92,.92,.72)*sunGlint;
  diffuseColor.rgb+=.24*max(0.,ripple)+.34*max(0.,wave);
  float fuzz=smoothstep(.46,1.,current)*smoothstep(0.,.7,drawIn);
  diffuseColor.rgb+=.31*fuzz;
  diffuseColor.a=.23+.61*deep+.10*abs(slope)+.1*fuzz;
  // Ice starts along shallow banks, leaving the moving outlet open.
  float ice=iceCover*(1.-smoothstep(1.,21.+5.*sin(p.y*.2),depthEdge.x))*smoothstep(16.,50.,dist);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.79,.91),ice);
  diffuseColor.a=mix(diffuseColor.a,.96,ice);
  totalEmissiveRadiance+=pearl*vec3(.094,.044,.117)*(.76+.2*sin(t*.86+slope))*(1.-.7*ice);
  if(moonlight>.001){
    vec2 disc=(p-vec2(226.+27.*sunDir.x-29.*eye.x,4.-29.*eye.z))/vec2(20.,29.);
    disc+=vec2(c*.04,slope*.21);
    float edgeMoon=1.-smoothstep(.88,1.05,length(disc));
    float lit=dot(lunarDirection,vec3(disc,sqrt(max(0.,1.-dot(disc,disc)))));
    float shine=edgeMoon*smoothstep(-.07,.27,lit)*(.5+.5*max(0.,lit));
    vec2 halo=disc-lunarDirection.xy*.48;
    shine+=.19*exp(-dot(halo,halo)*.65);
    totalEmissiveRadiance+=vec3(.88,.95,1.)*sqrt(moonlight)*shine*(1.-ice);
  }
  if(macro>0.){
    vec2 dust=p*.13+vec2(.09*sin(t*.5),-.061*t);
    float pollen=(1.-smoothstep(.01,.085,length(fract(dust)-.5)))*step(.86,fract(sin(dot(floor(dust),vec2(13.,78.)))*7123.));
    diffuseColor.rgb+=macro*seasons.x*(1.-ice)*pollen*vec3(.8,.61,.16);
    diffuseColor.rgb*=1.-macro*.18*exp(-depthEdge.x*.53);
  }
`

// Inject after Three's vertex-color stage so lights and fog remain shared.
export const waterShaders={
  Eelgrass:{
    header:'',fragmentHeader:'',fragment:'',
    vertex:'float tip=float((gl_VertexID/2)%6)/5.;transformed.xz+=vec2(1.5*sin(clockTime*1.8+position.z*.15),2.+runoff*2.)*tip*tip;'
  },
  Duckweed:{
    header:'',fragmentHeader:'',fragment:'',
    vertex:'transformed.xz+=vec2(sin(clockTime*.63+position.z*.08),cos(clockTime*.48+position.x*.04))*(1.-iceCover)*2.; transformed.y+=.17*sin(clockTime*2.+position.x*.28)-iceCover*2.;'
  },
  Seep:{
    header:'varying vec3 springPos;',fragmentHeader:'varying vec3 springPos;',
    vertex:'springPos=position;transformed.y+=(.19*sin(position.z*.42-clockTime*4.+position.x)+.53*runoff)*(1.-smoothstep(178.,194.,position.x));',
    fragment:`
      float travel=springPos.x*.57-clockTime*4.8;
      float foam=sin(travel+1.3*sin(.74*springPos.z+travel*.33));
      float rapids=exp(-.021*pow(abs(springPos.x-108.),2.))+exp(-.028*pow(abs(springPos.x-155.),2.));
      diffuseColor.rgb+=.12*foam+.37*rapids*smoothstep(-.4,.8,foam);
      diffuseColor.a=(.69+.13*foam+.14*rapids)*(1.-smoothstep(184.,194.,springPos.x));
    `
  },
  Mist:{
    header:'attribute vec4 sprite;varying vec3 mistUV;',fragmentHeader:'varying vec3 mistUV;',
    vertex:`
      float age=fract(sprite.x+clockTime*(.39+.21*sprite.y));
      float radius=6.+age*16.;
      transformed.xz+=vec2(7.+windPower*17.,8.)*age;
      transformed.y+=22.-age*49.;
      transformed+=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*sprite.z*radius;
      transformed+=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*sprite.w*radius;
      mistUV=vec3(sprite.zw,age);
    `,
    fragment:`
      diffuseColor.a=(.067+.042*runoff)*exp(-3.7*dot(mistUV.xy,mistUV.xy))*sin(3.14159*mistUV.z);
      totalEmissiveRadiance+=vec3(.24);
    `
  },
  Spring:{
    header:poolHeader+'attribute vec2 basinDepth;',
    fragmentHeader:poolHeader+`uniform sampler2D reflected; uniform mat4 mirrorVP; uniform bool hasHits; uniform vec4 hits[${ringCount}];`,
    vertex:`
      waterXZ=position.xz;depthEdge=basinDepth;
      transformed.y+=.24*sin(position.x*.12+position.z*.24-clockTime*2.6)*windPower*smoothstep(2.,25.,basinDepth.y);
    `,fragment:poolFragment
  },
  Meadow:{
    header:'varying vec3 bed;',fragmentHeader:'varying vec3 bed;',
    vertex:'bed=position;',
    fragment:`
      if(bed.y<0.&&bed.x>100.){
        vec2 q=bed.xz*.39;
        float nets=sin(q.x+sin(q.y+clockTime))+cos(q.y+sin(q.x*.8+clockTime*.78));
        float light=exp(-17.*nets*nets)*exp(bed.y*.047);
        diffuseColor.rgb+=vec3(.32,.43,.35)*light*(1.-overcast);
      }
    `
  },
  Cascade:{
    header:flowHeader,fragmentHeader:'varying vec3 flow;',
    vertex:`
      flow=stream;
      float f=max(stream.y,0.);
      float axis=stream.x;
      float slip=clockTime*.95-stream.y;
      float fold=sin(axis*14.+slip*5.)+sin(axis*25.-slip*7.);
      transformed.xz+=vec2(-.613,.79)*(axis*runoff*3.+fold*(.38+f*1.26));
      transformed.xz+=vec2(.79,.613)*(fold*.68+runoff*6.)*f;
      transformed.x+=f*f*breeze(position)*3.8;
    `,
    fragment:`
      float f=flow.y;
      float time=clockTime*.95-f;
      float x=flow.x+.023*sin(14.*time+flow.x*9.);
      float strands=.5+.23*sin(21.*x+time*4.)+.17*sin(56.*x+time*8.)+.1*cos(88.*x-21.*time);
      float glint=.5+.5*sin(47.*time+sin(x*18.)*3.+cos(9.*time-31.*x));
      float broken=smoothstep(.24,1.,f);
      float foam=smoothstep(.48,.96,strands*.58+glint*.44+abs(x)*.12);
      float edge=smoothstep(.87,1.,abs(x));
      diffuseColor.rgb=mix(vec3(.055,.45,.57),vec3(.87,.98,1.),.21+.64*foam+.14*edge+.15*broken);
      totalEmissiveRadiance+=vec3(.04,.10,.13)+.19*foam;
      diffuseColor.a=(.43+.4*foam+.2*edge+.09*runoff)*(1.-.48*flow.z)
        *smoothstep(-.24,-.03,f)*(1.-smoothstep(.64,1.02,f))
        *smoothstep(.0,.18,strands+.23-.84*broken);
    `
  },
  Spray:{
    header:flowHeader+'attribute vec2 dropOffset;',fragmentHeader:'varying vec3 flow;',
    vertex:`
      float age=fract(stream.y+clockTime*(1.2+stream.z*.26));
      float f=.33+age*.83;
      float a=.66+stream.x*.053;
      float r=338.+4.*sin(3.*a)+3.*sin(7.*a+.6)+2.*cos(12.*a);
      float split=age*age*(stream.z-.5)*46.;
      vec2 radial=vec2(cos(a),sin(a));
      transformed.xz=radial*(r+35.*f+6.*sin(2.*f)+split+runoff*f*6.);
      transformed.xz+=vec2(-radial.y,radial.x)*(split+stream.x*runoff*3.);
      transformed.x+=windPower*age*age*15.;
      transformed.y=-147.*f*f;
      transformed+=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*dropOffset.x;
      transformed.y+=dropOffset.y;
      flow=vec3(age,stream.z,0.);
    `,
    fragment:`
      diffuseColor.a=(.62+runoff*.17)*smoothstep(.0,.26,flow.x)*(1.-smoothstep(.54,1.,flow.x));
    `
  }
}
