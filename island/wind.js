// One gust envelope drives the GPU and the CPU flower landing targets.
export function windState(t){
  const heading=.48*Math.sin(.38*t)+.31*Math.sin(.83*t+.5)
  const envelope=.09+.91*(.5+.5*Math.sin(t*1.09+.84*Math.sin(t*.49)+.8))
  return [Math.cos(heading),Math.sin(heading),envelope]
}
export function gust(x,z,time,power){
  const env=windState(time)[2]
  return power*env*(.71+.4*Math.sin(time*2.06-x*.026-z*.011)
    +.22*Math.sin(time*3.31-x*.054+z*.03)+.12*Math.sin(time*5.7-x*.097-z*.082))
}
export const windGLSL=`
uniform vec3 wind;
float breeze(vec3 p){
  return windPower*wind.z*(.71+.4*sin(clockTime*2.06-p.x*.026-p.z*.011)
    +.22*sin(clockTime*3.31-p.x*.054+p.z*.03)+.12*sin(clockTime*5.7-p.x*.097-p.z*.082));
}
`
// Each blade has three inextensible segments. Project its natural lean plus
// wind onto the upper hemisphere. Cross sections translate as a pair.
export const grassGLSL=`
  float force=breeze(rootPoint)*bladeData.w;
  vec2 centre=bladeData.yz;
  transformed=rootPoint;
  float stage=bladeOffset.z;
  for(int i=0;i<3;i++){
    if(float(i)>=stage)break;
    float s=(float(i)+.5)/3.;
    vec2 lean=centre*(.33+s)+wind.xy*(force*2.3*s*s+pack*.58*s);
    transformed+=normalize(vec3(lean.x,1.,lean.y))*(bladeData.x/3.);
  }
  transformed.xz+=bladeOffset.xy;
`
export function centreline(x,z,length,lx,lz,shelter,t,power){
  const [dx,dz]=windState(t), force=gust(x,z,t,power)*shelter
  let X=0,Y=0,Z=0,arc=0
  for(let i=0;i<3;i++){
    const s=(i+.5)/3
    const a=lx*(.33+s)+dx*force*2.3*s*s,b=lz*(.33+s)+dz*force*2.3*s*s
    const k=length/(3*Math.hypot(a,1,b))
    X+=a*k;Y+=k;Z+=b*k
    arc+=Math.hypot(k*a,k,k*b)
  }
  return {X,Y,Z,arc}
}
