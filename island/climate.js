import * as T from 'three'

// Wind travels west to east, with a second, oblique band of turbulence.
const common = `
uniform float clockTime, windPower, rain, snow, overcast;
uniform vec4 seasons;
float breeze(vec3 p){
  return windPower*(.58+.54*sin(clockTime*1.84-p.x*.025-p.z*.013)
    +.28*sin(clockTime*3.08-p.x*.047+p.z*.031));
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
const treeMotion = `
  float flex=smoothstep(100.,355.,position.y)+.6*smoothstep(65.,265.,length(position.xz-vec2(-194.,-143.)));
  transformed.xz+=vec2(5.4,1.9)*flex*breeze(position*.48);
  transformed.y+=flex*1.7*sin(clockTime*1.75+position.x*.023)*windPower;
`
const flowers = `
  float h=max(0.,position.y-rootPoint.y);
  transformed.x+=breeze(rootPoint)*h*.146;
  transformed.y-=h*.04*pow(abs(breeze(rootPoint)),2.);
  transformed=mix(transformed,rootPoint,.34*seasons.z+seasons.w+.25*snow*(1.-seasons.w));
`
const motion={
  Grass:`
    if(gl_VertexID%3==2){
      float gust=breeze(position)+windPower*.25*sin(clockTime*6.1-position.x*.12+position.z*.08);
      transformed.xz+=vec2(3.5,1.2)*gust;
      transformed.y-=min(3.,1.4*gust*gust)+snow*2.;
    }`,
  Tree:treeMotion,
  Crown:treeMotion+`
    float id=float(gl_VertexID/5);
    float flutter=sin(clockTime*(5.+hash1(id)*4.)+id);
    float tip=float(gl_VertexID%5)/4.;
    transformed.y+=windPower*tip*2.8*flutter;
    transformed.x+=windPower*tip*1.9*cos(clockTime*7.+id);
    if(hash1(id+.37)<seasons.w*.99+seasons.z*.12)transformed=vec3(0.,-40.,0.);
  `,
  Herbs:flowers,
  'Daisies and lupines':flowers,
  'Trailing ivy':`transformed.x+=smoothstep(5.,105.,-position.y)*breeze(position)*9.;`,
  Spring:`transformed.y+=.29*sin(position.x*.12+position.z*.24-clockTime*2.6)*windPower;`,
  Cascade:`transformed.x+=smoothstep(0.,105.,-position.y)*breeze(position)*4.;`,
  Spray:`
    float age=fract(clockTime*1.6+hash1(float(gl_VertexID/5)));
    transformed.y+=16.-age*age*38.;
    transformed.x+=age*(9.*breeze(position)+5.);
  `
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
    vColor=(vColor*(seasons.x*vec3(1.12,1.12,1.)+seasons.y*vec3(.49,.81,1.6))
      +autumn*(.22+vColor.g*1.2)*(seasons.z+seasons.w))*(1.+.12*flutter);
    vColor=mix(vColor,vec3(.85,.93,1.),snow*.65);
  `,
  'Pebbles and stepping stones':`vColor=mix(vColor*(1.-.32*rain),vec3(.83,.91,1.),snow);`,
  Cascade:`
    float flux=sin(position.y*.24+clockTime*19.+position.x*.16);
    vColor*=1.+.27*flux;`
}

// Two travelling wave trains and expanding rings from asynchronous impacts.
const water = `
  vec2 p=waterXZ;
  float t=clockTime;
  float a=sin(p.y*.35+p.x*.079-t*2.3+sin(p.x*.12+t));
  float b=cos(p.y*.65-p.x*.18+t*3.7+sin(p.y*.1));
  float c=sin(p.x*.21+p.y*.25-t*1.8);
  float ripple=0.;
  for(int i=0;i<2;i++){
    vec2 cell=p/38.+float(i)*.5;
    float seed=hash1(dot(floor(cell),vec2(21.5,75.)));
    float age=fract(t*(.98+seed*.45)+seed*12.);
    float r=length(fract(cell)-.5);
    float d=r-age*.46;
    ripple+=sin(109.*d)*exp(-270.*d*d)*(1.-age)*smoothstep(.0,.1,age);
  }
  float slope=(a*.47+b*.26+c*.25)*(.45+.6*windPower)+rain*ripple;
  float sunGlint=smoothstep(.68,1.,slope)*(1.-overcast);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.58,.68),.19+.36*overcast)
      +vec3(.11,.19,.19)*slope+vec3(.94,.93,.7)*sunGlint;
  diffuseColor.rgb+=rain*.5*abs(ripple);
`
export function climate(model){
  const uniforms={seasons:{value:new T.Vector4(1,0,0,0)}}
  for(const name of ['clockTime','windPower','rain','snow','overcast'])uniforms[name]={value:0}
  for(const mesh of model.children){
    const name=mesh.name, pond=name==='Spring'
    const header=common+(mesh.geometry.attributes.rootPoint?'attribute vec3 rootPoint;':'')+(pond?'varying vec2 waterXZ;':'')
    function install(material,depth){
      material.customProgramCacheKey=()=>name+depth
      material.onBeforeCompile=program=>{
        Object.assign(program.uniforms,uniforms)
        program.vertexShader=header+'\n'+program.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n'+(motion[name]||'')+(depth?'':colors[name]||'')+(pond?'waterXZ=position.xz;':''))
        if(pond)program.fragmentShader=common+'varying vec2 waterXZ;\n'+program.fragmentShader
          .replace('#include <color_fragment>','#include <color_fragment>\n'+water)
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
