import * as T from 'three'
import {randomStream} from './traces.js'
const V=(...p)=>new T.Vector3(...p)
const {sin,cos,PI}=Math
const tau=2*PI

export function refuges({island,Surface,branch,fork}){
  const rng=randomStream(731)
  const nest=new Surface()
  const bowl=fork.clone().add(V(-6,9,32))
  for(const side of [-1,1]){
    branch(nest,[fork,bowl.clone().add(V(side*6,-4,-4)),bowl.clone().add(V(side*11,1,12))],[5,3.4,.9],0x745338,8,8)
  }
  nest.grid(12,40,(t,s)=>{
    const a=s*tau,r=15*sin(PI*t*.65)
    return [bowl.clone().add(V(r*cos(a),11*t-2,r*sin(a))),new T.Color(0x744228).multiplyScalar(.5+t)]
  })
  for(let i=0;i<62;i++){
    const f=rng(),start=rng()*tau
    const path=Array.from({length:7},(_,k)=>{
      const a=start+k*.31,r=9+6*f+sin(a*4+i)
      return bowl.clone().add(V(r*cos(a),f*9+1.2*sin(3*a+i),r*sin(a)))
    })
    branch(nest,path,[.17,.75,.54,.1],i%3?0x9c622d:0xe0b371,4,7)
  }
  nest.add(island,'Woven nest')
  Object.defineProperty(island,'perch',{value:bowl.clone().add(V(9,9,10))})
}

// The body faces +Z. Fold each wing along the tail between short excursions.
function robin(){
  const body=new T.Group(),head=new T.Group(),wings=[]
  const sphere=new T.SphereGeometry(1,14,10)
  const palette=new Map()
  function shape(parent,color,position,size,angle=0){
    if(!palette.has(color))palette.set(color,new T.MeshStandardMaterial({color,roughness:.82}))
    const part=new T.Mesh(sphere,palette.get(color))
    part.scale.set(...size)
    part.position.set(...position)
    part.rotation.x=angle
    part.castShadow=true
    parent.add(part)
    return part
  }
  shape(body,0x765039,[0,7,0],[5,5.2,8],-.29)
  shape(body,0xffebc1,[0,5.7,1],[4.8,4,6.6],-.22)
  shape(body,0xc75a20,[0,7.3,4.4],[4.4,4.2,4.1])
  shape(body,0x52392b,[0,6,-10],[2.8,.85,7],.15)
  head.position.set(0,12,4)
  body.add(head)
  shape(head,0x895636,[0,0,0],[4.45,4.4,4.4])
  shape(head,0xe97423,[0,-.6,1.64],[4.13,3.72,3.84])
  const bill=new T.Mesh(new T.ConeGeometry(1.14,4.3,10),new T.MeshStandardMaterial({color:0x342925}))
  bill.rotation.x=PI/2
  bill.position.set(0,-.4,7)
  head.add(bill)
  for(const side of [-1,1]){
    shape(head,0x191814,[side*3.64,.66,2.45],[.9,.98,.94])
    shape(head,0xffffff,[side*4.18,1.06,2.94],[.24,.24,.24])
    shape(body,0x62402d,[side*2.1,1.8,1],[.32,2.3,.3],.4)
    shape(body,0x62402d,[side*2.1,.12,1.3],[.56,.35,2])
    const wing=new T.Group()
    wing.position.set(side*4,8,2)
    body.add(wing)
    shape(wing,0x694732,[side*4,0,-1],[5,1.6,3.7])
    for(let k=0;k<5;k++){
      const feather=shape(wing,k%2?0x604631:0x48362b,[side*(8-k*.71),0,-k*1.37],[7-k*.65,.56,1.04])
      feather.rotation.y=side*(.13+k*.083)
    }
    wings.push(wing)
  }
  return {body,head,wings}
}

function lanterns(){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(28*3),3))
  geometry.setAttribute('pulse',new T.BufferAttribute(new Float32Array(28),1))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute float pulse;
      varying float light;
      void main(){
        light=pulse;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp(7200.*projectionMatrix[0][0],12.,58.);
      }`,
    fragmentShader:`
      varying float light;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float glow=exp(-d*d*8.)*.39+1.4*exp(-d*d*215.);
        gl_FragColor=vec4(1.,.98,.39,light*glow);
      }`
  })
  const swarm=new T.Points(geometry,material)
  swarm.frustumCulled=false
  return swarm
}

export function visitors(scene,model){
  const {body,head,wings}=robin(),swarm=lanterns()
  scene.add(body,swarm)
  const nest=model.perch
  const path=new T.CatmullRomCurve3([[0,0,0],[30,-12,55],[120,-36,182],[274,-74,233],
    [415,-55,125],[486,16,13],[645,75,-82]].map(p=>nest.clone().add(V(...p))))
  const {position,pulse}=swarm.geometry.attributes
  const rng=randomStream(329)
  const spots=Array.from({length:position.count},(_,i)=>{
    const x=i%4===0?-170+110*rng():80+126*rng(),z=35+147*rng()
    return V(x,Math.max(0,model.terrain.height(x,z))+23+rng()*41,z)
  })
  let landing=-1
  return (t,seasons,day,wind,precip,temp,eco)=>{
    const phase=t%33
    const outbound=phase<16
    const u=T.MathUtils.clamp((outbound?phase-7:27-phase)/5,0,1)
    const flight=T.MathUtils.smoothstep(u,0,.07)
    body.visible=day>.17&&precip<.24&&wind<1.48&&u<1
    if(body.visible){
      path.getPointAt(u,body.position)
      const tangent=path.getTangentAt(u)
      body.rotation.y=T.MathUtils.lerp(.91,Math.atan2(tangent.x,tangent.z)+(outbound?0:PI),flight)
      body.rotation.x=-.04*sin(t*2.7)*(1-flight)-tangent.y*flight*(outbound?1:-1)
      head.rotation.y=.57*sin(t*2.3)*cos(t*.78)*(1-flight)
      head.rotation.x=.16*sin(t*3.2)*(1-flight)
      wings.forEach((wing,i)=>{
        const sign=i?1:-1
        wing.rotation.y=sign*(1-flight)*1.32
        wing.rotation.z=sign*flight*sin(t*32)*(.64+.32*cos(t*4))
      })
    }
    const lap=Math.floor(t/33)
    const landed=body.visible&&phase>=27&&phase<27.2&&landing!==lap
    if(landed)landing=lap
    const strength=seasons.y*(1-T.MathUtils.smoothstep(day,.03,.36))*
      (1-T.MathUtils.smoothstep(wind,1.02,1.47))*(1-T.MathUtils.smoothstep(precip,0,.23))*T.MathUtils.smoothstep(temp,10,17)
    swarm.visible=strength>.001
    if(swarm.visible){
      const count=eco?12:spots.length
      swarm.geometry.setDrawRange(0,count)
      for(let i=0;i<count;i++){
        const p=spots[i],s=i*2.4+t*(.49+.21*sin(i))
        position.setXYZ(i,p.x+13*cos(s)+wind*4*sin(t*.65),p.y+6*sin(s*1.8),p.z+11*sin(s))
        pulse.setX(i,strength*(.06+.94*(.5+.5*sin(i*13.3+t*(1.8+.55*cos(i))))**3))
      }
      position.needsUpdate=pulse.needsUpdate=true
    }
    return landed
  }
}

// A low patrol over open water, followed by a dip and a longer hover.
export function skimmer(scene,impacts){
  const insect=new T.Group()
  scene.add(insect)
  const shell=new T.SphereGeometry(1,10,7)
  function oval(x,y,z,w,h,d,color,alpha=1){
    const m=new T.Mesh(shell,new T.MeshStandardMaterial({color,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1}))
    m.position.set(x,y,z)
    m.scale.set(w,h,d)
    insect.add(m)
    return m
  }
  oval(0,0,-5,.75,.75,7,0x1595af)
  oval(0,0,1,1.6,1.4,3,0x10546a)
  const wings=[]
  for(const side of [-1,1]){
    oval(side*.98,.3,3.6,1,1,1,0x43c6a3)
    for(const z of [-1.6,1.9])wings.push(oval(side*6,0,z,6, .18,1.4,0xc4fcff,.62))
  }
  let last=-1
  return (t,summer,day,wind,rain,temp,ice)=>{
    const lap=Math.floor(t/17),p=t%17
    insect.visible=summer>.52&&day>.65&&wind<1.29&&rain<.04&&temp>15&&ice<.12
    if(!insect.visible)return false
    const dip=Math.exp(-((p-6)**2)*3.8)
    const a=p*tau/17+.45*sin(p*tau/17*2)
    const z=12+43*sin(a)
    const x=226+20*cos(a)+14*sin(z*.015)
    insect.position.set(x,1+(1-dip)*(21+7*cos(a*3)),z)
    insect.rotation.y=Math.atan2(-20*sin(a)+9*cos(a),43*cos(a))
    wings.forEach((m,i)=>{
      const angle=.58*sin(t*52+i%2*.78)
      m.rotation.z=i<2?-angle:angle
      m.position.y=6*sin(angle)
    })
    if(p>=6&&p<6.18&&last!==lap){
      impacts.add(x,z,t,.96)
      last=lap
      return true
    }
    return false
  }
}
