import {impactBuffer} from './traces.js'
import {seasonalMotion} from './seasons.js'
import {windGLSL,grassGLSL} from './wind.js'
import {waterShaders} from './water.js'
import * as T from 'three'

// Wind travels west to east, with a second, oblique band of turbulence.
const common = `
uniform float clockTime, windPower, rain, snow, overcast, runoff;
uniform vec4 seasons;
uniform vec3 lunarDirection;
uniform float moonlight,macro,pearl;
uniform vec3 growthScale;
uniform float cold,daylight,wet,dew,pack,iceCover;
uniform vec3 sunDir,skyTint;
${windGLSL}
vec3 branchOffset(vec3 p){
  vec3 rel=p-vec3(-194.,90.,-143.);
  float flex=smoothstep(20.,260.,length(rel));
  float lag=sin(clockTime*1.65-.008*rel.y-.01*rel.x);
  vec2 sway=wind.xy*flex*(4.1*breeze(p*.62)+1.08*lag*windPower*wind.z);
  float shoot=smoothstep(106.,242.,length(rel));
  sway.y+=shoot*windPower*wind.z*1.5*sin(clockTime*3.47-rel.z*.058);
  return vec3(sway.x,shoot*breeze(p)*1.7,sway.y);
}
float hash1(float v){return fract(sin(v*.9147)*4375.22);}
`
const grassColor = `
  float tone=dot(vColor,vec3(.34,.53,.13));
  vec3 field=vColor*(seasons.x*vec3(1.08,1.1,1.25)+seasons.y*vec3(.62,.86,1.4));
  field+=tone*(seasons.z*vec3(1.61,.89,.28)+seasons.w*vec3(.99,.76,.46));
  vec2 underCrown=position.xz+sunDir.xz*max(0.,223.-position.y)/max(.19,sunDir.y);
  float shade=1.-smoothstep(.35,1.05,length((underCrown-vec2(-157.,-144.))/vec2(178.,108.)));
  field*=1.-shade*(.31+.13*sin(position.x*.16+position.z*.08+clockTime*.91))*daylight*(1.-overcast)*(1.-seasons.w);
  float drift=.54+.23*sin(position.x*.052+sin(position.z*.045))+.22*cos(position.z*.085);
  float frost=smoothstep(.18,.95,pack*(.67+.25*drift+.13*cold)+drift*.14);
  vColor=mix(field,vec3(.74,.85,1.)*(.52+.58*tone),frost)*(1.-.36*wet);
`
const bark={
  header:'attribute vec3 barkCoords; varying vec3 barkUV;',
  fragmentHeader:'varying vec3 barkUV;',
  vertex:'barkUV=barkCoords;',
  fragment:`
    float u=barkUV.x*6.2831853;
    float v=barkUV.y;
    vec2 knot=vec2(atan(sin(u-1.8),cos(u-1.8))*barkUV.z,v-43.);
    float ring=length(knot*vec2(1.,.64));
    float callus=exp(-.015*ring*ring)*smoothstep(8.,15.,barkUV.z);
    float whorl=u+callus*.27*sin(atan(knot.y,knot.x))+.052*sin(5.*u+v*.08)+.024*sin(v*.27+u*3.);
    float grain=.5+.5*sin(whorl*29.+.15*v+2.*sin(9.*u-v*.041));
    float groove=pow(grain,5.)*(.45+.55*sin(11.*u+.11*v));
    float fibre=sin(whorl*86.+sin(.16*v+4.*u));
    diffuseColor.rgb*=1.+smoothstep(1.,10.,barkUV.z)*(.11*fibre-.52*groove+.12*cos(16.*whorl));
    diffuseColor.rgb*=1.+callus*(.43*cos(ring*2.3)-.27);
    float moss=smoothstep(6.,9.,barkUV.z)*(1.-smoothstep(0.,46.+11.*sin(u*4.),v))*(.5+.38*sin(3.*u+v*.16));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.088,.144,.027),moss);
  `
}
const mineral={
  header:'varying vec3 grainPos;',fragmentHeader:'varying vec3 grainPos;',
  vertex:'grainPos=position;',
  fragment:`
    if(macro>0.){
      vec3 q=grainPos*1.14;
      q+=.54*sin(q.zxy*.47)+.38*cos(q.yzx*.86);
      float speck=sin(q.x+sin(q.z*3.))*cos(q.y+q.z)+.54*sin(dot(q,vec3(4.,2.7,3.)));
      float colony=smoothstep(.85,1.74,.37*speck+sin(q.x*.17+q.y*.16)+cos(q.z*.19));
      diffuseColor.rgb*=1.+.13*speck*macro;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.34,.13),colony*.32*macro);
    }
  `
}
const leaf={
  header:'varying float throughLight; varying vec2 leafUV;',
  fragmentHeader:'varying float throughLight; varying vec2 leafUV;',
  vertex:'int k=gl_VertexID%5;leafUV=vec2(k==1?-1.:k==3?1.:0.,k==0?0.:k==4?1.:.48);throughLight=smoothstep(160.,340.,position.y)*(.69+.19*flutter*windPower*wind.z);',
  fragment:`
    if(macro>0.){
      float x=abs(leafUV.x),y=leafUV.y;
      float rib=1.-smoothstep(.01,.06,x);
      float veins=1.-smoothstep(.01,.1,abs(fract(7.*y-1.9*x)-.5));
      diffuseColor.rgb*=1.+macro*(.33*rib+.18*veins-.13*x);
      vec2 d=(leafUV-vec2(.27,.52))*vec2(1.,3.);
      float bead=1.-smoothstep(.07,.17,length(d));
      diffuseColor.rgb+=vec3(.67,.85,1.)*bead*dew*macro;
    }
    float back=gl_FrontFacing?.42:1.;
    diffuseColor.rgb*= (1.+.27*back)*(1.-.21*dew);
    float transmission=max(0.,-dot(sunDir,vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])));
    totalEmissiveRadiance+=diffuseColor.rgb*daylight*(1.-overcast)*(.04+.49*throughLight*back*transmission);
  `
}
const flowers = `
  float h=max(0.,position.y-rootPoint.y);
  transformed.xz+=wind.xy*breeze(rootPoint)*h*.146;
  transformed.y-=h*.04*pow(abs(breeze(rootPoint)),2.);
  float phase=hash1(dot(rootPoint.xz,vec2(.13,.04)));
  float vitality=flowerKind<.5?seasons.x+seasons.y:flowerKind<1.5?seasons.x:seasons.y;
  transformed=mix(rootPoint,transformed,smoothstep(.42*phase,.42*phase+.47,vitality*growthScale.z));
`
const motion={
  Grass:grassGLSL+`
    float seasonHeight=dot(seasons,vec4(.83,1.25,.88,.16));
    transformed=rootPoint+(transformed-rootPoint)*seasonHeight*growthScale.y*(1.-.54*pack);
  `,
  Tree:'transformed+=branchOffset(position);',
  Crown:`
    float id=float(gl_VertexID/5);
    bool tracked=mod(id,17.)<.5;
    float flutter=sin(clockTime*(tracked?6.:5.+hash1(id)*4.)+id);
    vec3 v=position-rootPoint;
    float angle=windPower*wind.z*(.28*flutter+.12*breeze(rootPoint));
    v.yz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*v.yz;
    float bud=tracked?.08/.74:hash1(id+.37);
    float growth=growthScale.x*dot(seasons,vec4(.65,1.,.54,0.));
    float size=smoothstep(bud*.74,bud*.74+.25,growth);
    transformed=rootPoint+branchOffset(rootPoint)+v*size*(1.+.24*seasons.y);
  `,
  Herbs:flowers,
  'Daisies and lupines':flowers,
  'Trailing ivy':`transformed.x+=smoothstep(5.,105.,-position.y)*breeze(position)*9.;`,
}
const colors={
  Meadow:grassColor+'if(position.y<-.5&&position.x>100.)vColor=color;',
  Grass:grassColor+`vColor*=1.+.14*breeze(position);`,
  Herbs:grassColor,
  'Trailing ivy':grassColor,
  Tree:`vColor=mix(vColor,vec3(.62,.7,.85),pack*smoothstep(.16,.86,normal.y));`,
  Crown:`
    float hue=hash1(id+4.)*.45+.28*sin(position.x*.043)+.18*sin(position.z*.042);
    vec3 autumn=mix(vec3(.76,.065,.008),vec3(1.,.54,.023),smoothstep(-.32,.81,hue));
    vColor=(vColor*(seasons.x*vec3(1.02,1.04,1.)+seasons.y*vec3(.49,.81,1.6))
      +autumn*(.22+vColor.g*1.2)*(seasons.z+seasons.w))*(1.+.12*flutter*windPower*wind.z);
    vColor=mix(vColor,vec3(.85,.93,1.),pack*.65);
  `,
  Limestone:`
    float spray=exp(-.00049*dot(position.xz-vec2(255.,198.),position.xz-vec2(255.,198.)));
    float streak=.5+.5*sin(position.x*.46+position.y*.048+sin(position.z*.19));
    vColor*=1.-.22*wet-spray*(.23+.15*streak+.13*runoff);
  `,
  'Pebbles and stepping stones':`
    float cap=pack*smoothstep(.03,.7,normal.y)*smoothstep(-4.,1.,position.y);
    vColor=mix(vColor*(1.-.44*wet),vec3(.83,.91,1.),cap);
  `,
}
export function climate(model){
  const uniforms={pearl:{value:0},lunarDirection:{value:new T.Vector3()},phaseAngle:{value:0},moonlight:{value:0},macro:{value:0},growthScale:{value:new T.Vector3(1,1,1)},daylight:{value:1},cold:{value:0},sunDir:{value:new T.Vector3(-.5,.7,-.5)},skyTint:{value:new T.Color(0xaaddff)},wind:{value:new T.Vector3(1,0,1)},reflected:{value:null},mirrorVP:{value:new T.Matrix4()},runoff:{value:0},seasons:{value:new T.Vector4(1,0,0,0)}}
  const impacts=impactBuffer()
  uniforms.hasHits={value:false}
  uniforms.hits={value:impacts.hits}
  Object.defineProperty(uniforms,'impacts',{value:impacts})
  for(const name of ['wet','dew','pack','iceCover','clockTime','windPower','rain','snow','overcast'])uniforms[name]={value:0}
  for(const mesh of model.children){
    const name=mesh.name
    const effect=waterShaders[name]||({Tree:bark,Crown:leaf,Limestone:mineral,'Pebbles and stepping stones':mineral})[name]
    const moving=mesh.userData.mode?seasonalMotion(mesh.userData):motion[name]
    const header=common+(mesh.userData.mode?'attribute float startAt;':'')+(mesh.geometry.attributes.flowerKind?'attribute float flowerKind;':'')+(mesh.geometry.attributes.rootPoint?'attribute vec3 rootPoint;':'')+(name==='Grass'?'attribute vec4 bladeData;attribute vec3 bladeOffset;':'')
    function install(material,depth){
      material.customProgramCacheKey=()=>name+depth
      material.onBeforeCompile=program=>{
        Object.assign(program.uniforms,uniforms)
        program.vertexShader=header+(depth?'':effect?.header||'')+'\n'+program.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n'+(moving||'')+(depth?'':colors[name]||'')+(depth?'':effect?.vertex||''))
        if(!depth)program.vertexShader=program.vertexShader.replace('#include <project_vertex>',`
          float cloudBand=sin(transformed.x*.013+transformed.z*.017-clockTime*.38)
              +.48*cos(transformed.z*.03-clockTime*.27);
          vColor*=1.-.35*smoothstep(-.4,.72,cloudBand)*sin(overcast*3.14159)*daylight;
          #include <project_vertex>
        `)
        if(!depth&&['Pebbles and stepping stones','Limestone','Crown'].includes(name)){
          const moisture=name==='Crown'?'dew':'wet'
          program.fragmentShader='uniform float surfaceMoisture;\n'+program.fragmentShader.replace('#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.24,surfaceMoisture);')
          program.uniforms.surfaceMoisture=uniforms[moisture]
        }
        if(effect&&!depth)program.fragmentShader=common+effect.fragmentHeader+'\n'+program.fragmentShader
          .replace('#include <color_fragment>','#include <color_fragment>\n'+effect.fragment)
      }
    }
    install(mesh.material,false)
    if(mesh.castShadow&&moving){
      mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
      install(mesh.customDepthMaterial,true)
    }
  }
  return uniforms
}
