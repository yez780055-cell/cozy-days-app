import {windGLSL,grassGLSL} from './wind.js'
import {waterShaders} from './water.js'
import * as T from 'three'

// Wind travels west to east, with a second, oblique band of turbulence.
const common = `
uniform float clockTime, windPower, rain, snow, overcast, runoff;
uniform vec4 seasons;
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
  float drift=.54+.23*sin(position.x*.052+sin(position.z*.045))+.22*cos(position.z*.085);
  float frost=smoothstep(.18,.95,seasons.w*.38+snow*.97+drift*.36);
  vColor=mix(field,vec3(.74,.85,1.)*(.52+.58*tone),frost)*(1.-.29*rain);
`
const bark={
  header:'attribute vec3 barkCoords; varying vec3 barkUV;',
  fragmentHeader:'varying vec3 barkUV;',
  vertex:'barkUV=barkCoords;',
  fragment:`
    float u=barkUV.x*6.2831853;
    float v=barkUV.y;
    float whorl=u+.052*sin(5.*u+v*.08)+.024*sin(v*.27+u*3.);
    float grain=.5+.5*sin(whorl*29.+.15*v+2.*sin(9.*u-v*.041));
    float groove=pow(grain,5.)*(.45+.55*sin(11.*u+.11*v));
    float fibre=sin(whorl*86.+sin(.16*v+4.*u));
    diffuseColor.rgb*=1.+smoothstep(1.,10.,barkUV.z)*(.11*fibre-.52*groove+.12*cos(16.*whorl));
    float moss=smoothstep(6.,9.,barkUV.z)*(1.-smoothstep(0.,28.,v))*(.5+.38*sin(3.*u+v*.16));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.088,.144,.027),moss);
  `
}
const leaf={
  header:'varying float throughLight;',
  fragmentHeader:'varying float throughLight;',
  vertex:'throughLight=smoothstep(160.,340.,position.y)*(.69+.19*flutter*windPower*wind.z);',
  fragment:`
    float back=gl_FrontFacing?.42:1.;
    diffuseColor.rgb*=1.+.27*back;
    totalEmissiveRadiance+=diffuseColor.rgb*(1.-overcast)*(.04+.28*throughLight*back);
  `
}
const flowers = `
  float h=max(0.,position.y-rootPoint.y);
  transformed.xz+=wind.xy*breeze(rootPoint)*h*.146;
  transformed.y-=h*.04*pow(abs(breeze(rootPoint)),2.);
  transformed=mix(transformed,rootPoint,.34*seasons.z+seasons.w+.25*snow*(1.-seasons.w));
`
const motion={
  Grass:grassGLSL,
  Tree:'transformed+=branchOffset(position);',
  Crown:`
    float id=float(gl_VertexID/5);
    float flutter=sin(clockTime*(5.+hash1(id)*4.)+id);
    vec3 v=position-rootPoint;
    float angle=windPower*wind.z*(.28*flutter+.12*breeze(rootPoint));
    v.yz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*v.yz;
    transformed=rootPoint+branchOffset(rootPoint)+v;
    if(hash1(id+.37)<seasons.w*.99+seasons.z*.12)transformed=vec3(0.,-40.,0.);
  `,
  Herbs:flowers,
  'Daisies and lupines':flowers,
  'Trailing ivy':`transformed.x+=smoothstep(5.,105.,-position.y)*breeze(position)*9.;`,
}
const colors={
  Meadow:grassColor,
  Grass:grassColor+`vColor*=1.+.14*breeze(position);`,
  Herbs:grassColor,
  'Trailing ivy':grassColor,
  Tree:`vColor=mix(vColor,vec3(.62,.7,.85),snow*smoothstep(.4,.9,normal.y));`,
  Crown:`
    float hue=hash1(id+4.)*.45+.28*sin(position.x*.043)+.18*sin(position.z*.042);
    vec3 autumn=mix(vec3(.76,.065,.008),vec3(1.,.54,.023),smoothstep(-.32,.81,hue));
    vColor=(vColor*(seasons.x*vec3(1.02,1.04,1.)+seasons.y*vec3(.49,.81,1.6))
      +autumn*(.22+vColor.g*1.2)*(seasons.z+seasons.w))*(1.+.12*flutter*windPower*wind.z);
    vColor=mix(vColor,vec3(.85,.93,1.),snow*.65);
  `,
  'Pebbles and stepping stones':`vColor=mix(vColor*(1.-.32*rain),vec3(.83,.91,1.),snow);`,
}
export function climate(model){
  const uniforms={wind:{value:new T.Vector3(1,0,1)},reflected:{value:null},mirrorVP:{value:new T.Matrix4()},runoff:{value:0},seasons:{value:new T.Vector4(1,0,0,0)}}
  for(const name of ['clockTime','windPower','rain','snow','overcast'])uniforms[name]={value:0}
  for(const mesh of model.children){
    const name=mesh.name
    const effect=waterShaders[name]||({Tree:bark,Crown:leaf})[name]
    const header=common+(mesh.geometry.attributes.rootPoint?'attribute vec3 rootPoint;':'')+(name==='Grass'?'attribute vec4 bladeData;attribute vec3 bladeOffset;':'')
    function install(material,depth){
      material.customProgramCacheKey=()=>name+depth
      material.onBeforeCompile=program=>{
        Object.assign(program.uniforms,uniforms)
        program.vertexShader=header+(depth?'':effect?.header||'')+'\n'+program.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n'+(motion[name]||'')+(depth?'':colors[name]||'')+(depth?'':effect?.vertex||''))
        if(effect&&!depth)program.fragmentShader=common+effect.fragmentHeader+'\n'+program.fragmentShader
          .replace('#include <color_fragment>','#include <color_fragment>\n'+effect.fragment)
      }
    }
    install(mesh.material,false)
    if(mesh.castShadow&&motion[name]){
      mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
      install(mesh.customDepthMaterial,true)
    }
  }
  return uniforms
}
