import * as T from 'three'
const tau=Math.PI*2
export function lunarPhase(time){
  const months=(time-Date.UTC(2000,0,6,18,14))/(29.530588853*86400000)
  return months-Math.floor(months)
}
export function illumination(phase){return .5-.5*Math.cos(tau*phase)}
// The light points below the horizon, to the right on waxing nights.
export function phaseLight(phase,tilt=.54,out=new T.Vector3()){
  const s=Math.sin(tau*phase)
  return out.set(s*Math.cos(tilt),-Math.abs(s)*Math.sin(tilt),-Math.cos(tau*phase))
}
export function terminator(x,y,phase){
  const sun=phaseLight(phase)
  return x*sun.x+y*sun.y+Math.sqrt(Math.max(0,1-x*x-y*y))*sun.z
}

// Relief and reflectance are fixed to the lunar surface, independent of phase.
function terrain(){
  const g=new T.SphereGeometry(1,128,80)
  const p=g.attributes.position,v=new T.Vector3(),albedo=[]
  const craters=[[-.43,.39,.27],[-.28,-.17,.15],[.31,.23,.21],[.55,.06,.14],
    [.12,.51,.17],[-.55,.03,.13],[.23,-.39,.094],[-.06,-.62,.12],[.56,.53,.073]]
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    const {x,y,z}=v
    const dust=Math.sin(46*x+Math.sin(17*y)*4)*Math.sin(39*y+z*33)
    const rock=Math.sin(10*x+Math.cos(y*9)+dust*.28)+Math.cos(11*y+x*4)+dust*.34
    let h=.0015*dust+.002*rock,shade=.94+.035*rock+.03*dust
    for(const [cx,cy,r] of craters){
      const d=Math.hypot(x-cx,y-cy)/r+.064*rock
      const basin=1-T.MathUtils.smoothstep(d,.6,1.13)
      const rim=Math.exp(-64*(d-1)**2)
      h+=r*(.021*rim-.03*basin)
      shade+=.09*rim-(r>.13?.19:.07)*basin
    }
    p.setXYZ(i,x*(1+h),y*(1+h),z*(1+h))
    albedo.push(shade)
  }
  g.setAttribute('reflectance',new T.Float32BufferAttribute(albedo,1))
  g.computeVertexNormals()
  return g
}
export function moonBody(scene,camera,light){
  const opacity={value:0},haze={value:0}
  const body=new T.Mesh(terrain(),new T.ShaderMaterial({
    uniforms:{sunward:light,opacity},
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float reflectance;
      varying vec3 n;
      varying float rock;
      void main(){
        n=normalMatrix*normal;
        rock=reflectance;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n;
      varying float rock;
      uniform vec3 sunward;
      uniform float opacity;
      void main(){
        vec3 normalV=normalize(n);
        float incidence=dot(normalV,sunward);
        float sun=max(0.,incidence);
        float scatter=2.*sun/max(.05,sun+max(normalV.z,0.));
        float brightness=rock*(.64*min(scatter,1.18)+.36*sqrt(sun));
        float light=smoothstep(-.045,.19,incidence);
        vec3 color=mix(vec3(.39,.51,.68),vec3(1.,.967,.84),light);
        gl_FragColor=vec4(color*(.14+.94*brightness),opacity*(.055+.945*light));
      }`
  }))
  const glow=new T.Mesh(new T.PlaneGeometry(7,7),new T.ShaderMaterial({
    uniforms:{haze},transparent:true,depthWrite:false,
    vertexShader:`varying vec2 q;
      void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 q;uniform float haze;
      void main(){gl_FragColor=vec4(.72,.83,1.,haze*exp(-.49*dot(q,q)));}`
  }))
  glow.renderOrder=-31
  body.renderOrder=-30
  scene.add(body,glow)
  return (x,y,phase,visibility,tilt)=>{
    const lit=illumination(phase)
    const dir=phaseLight(phase,tilt,light.value)
    body.visible=glow.visible=lit>.001&&visibility>.001
    if(!body.visible)return
    opacity.value=visibility*Math.min(1,lit*16)
    haze.value=.24*visibility*Math.sqrt(lit)
    const size=34/camera.zoom
    body.scale.setScalar(size)
    glow.scale.setScalar(size)
    body.quaternion.copy(camera.quaternion)
    glow.quaternion.copy(camera.quaternion)
    body.position.set(x*camera.right/camera.zoom,y*camera.top/camera.zoom,-3400).applyMatrix4(camera.matrixWorld)
    glow.position.set(dir.x*.53*size,dir.y*.53*size,-size).applyQuaternion(camera.quaternion).add(body.position)
  }
}
