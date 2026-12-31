import {randomStream} from './traces.js'
import {windState,gust} from './wind.js'
import * as T from 'three'

const {sin,cos,PI}=Math
const V=(...xyz)=>new T.Vector3(...xyz)
function body(parent,color,x,y,z,rx,ry,rz){
  const part=new T.Mesh(new T.SphereGeometry(1,10,7),new T.MeshStandardMaterial({color}))
  part.scale.set(rx,ry,rz)
  part.position.set(x,y,z)
  parent.add(part)
  return part
}
// Wings rotate at the thorax. The outer edge, vein and spots share its hinge.
function insect(color,bee){
  const bug=new T.Group(), wings=[]
  body(bug,0x352422,0,0,0,bee?2.3:.83,bee?2:.8,5)
  body(bug,0x241817,0,0,4,1.25,1.25,1.25)
  if(bee)for(const z of [-2.5,.6])body(bug,0xe5a522,0,0,z,2.33,2.06,1.14)
  for(const side of [-1,1]){
    const hinge=new T.Group()
    bug.add(hinge)
    wings.push(hinge)
    if(bee){
      const wing=body(hinge,0xfaffff,side*3.3,0,-1.8,3.7,.2,1.55)
      wing.rotation.y=side*.55
      Object.assign(wing.material,{transparent:true,opacity:.61})
    }else{
      const shape=new T.Shape()
      shape.moveTo(0,0)
      shape.bezierCurveTo(5,6,16,11,12,2)
      shape.quadraticCurveTo(11,-1,8,-1)
      shape.bezierCurveTo(12,-9,3,-10,0,0)
      const geo=new T.ShapeGeometry(shape,9)
      geo.rotateX(PI/2)
      const border=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x35262c,side:T.DoubleSide}))
      border.scale.x=side
      hinge.add(border)
      const wing=new T.Mesh(geo,new T.MeshBasicMaterial({color,side:T.DoubleSide}))
      wing.scale.set(.86*side,1,.81)
      wing.position.y=.1
      hinge.add(wing)
      for(let j=0;j<3;j++)body(hinge,0xffffdc,side*(10.1+j*.55),.17,5.8-j*1.48,.45,.13,.45)
    }
  }
  return {bug,wings}
}

function flowerTip(f,t,w){
  const {root,head}=f
  const force=gust(root.x,root.z,t,w)
  const [dx,dz]=windState(t)
  const h=head.y-root.y
  return head.clone().add(V(.146*h*force*dx,3-.04*h*force*force,.146*h*force*dz))
}

export function wildlife(scene,model){
  const rand=randomStream(1979)
  const blooms=model.blooms.filter(f=>f.head.y>20&&f.head.z>25)
  const list=[0xffae36,0x59c5fa,0xfff7c4,0,0,0].map((color,i)=>{
    const obj=insect(color,!color)
    scene.add(obj.bug)
    obj.bug.visible=false
    return {...obj,bee:!color,state:'away',until:i===0?0:4+rand()*42,recent:[]}
  })
  function flight(b,t,target,leaving=false){
    b.start=t
    b.from=b.bug.position.clone()
    b.target=target
    b.to=target?.head||b.from.clone().add(V(b.from.x>0?230:-230,153,-270))
    b.state=leaving?'leave':'fly'
    b.until=t+(leaving?1.12:1.18+rand()*1.2+b.to.distanceTo(b.from)/(b.bee?118:87))
    b.curve=(rand()-.5)*87
  }
  // Let a wave of visitors finish naturally before the next arrivals.
  const visits=randomStream(911)
  let closeAt=34,reopenAt=null
  return (t,wind,season,day,unsafe,instant=false)=>{
    if(t>=closeAt&&list.every(b=>b.state==='away')){
      if(reopenAt===null)reopenAt=t+7+visits()*11
      if(t>=reopenAt){
        closeAt=t+29+visits()*19
        reopenAt=null
      }
    }
    const active=!unsafe&&day>.55&&wind<1.56&&season.x+season.y>.91
    // Only visit fully grown flower heads, including spring-only daisies.
    const available=f=>f.perennial?season.x+season.y>.91:season.x>.91
    list.forEach((b,i)=>{
      const {bug,wings,bee}=b
      if(b.state==='away'){
        if(!active||t<b.until||t>=closeAt||list.filter(o=>o.state!=='away').length>=3)return
        const side=rand()<.5?-1:1
        bug.position.set(side*344,116+rand()*65,90+rand()*175)
        b.remaining=2+Math.floor(rand()*4)
        b.state='rest'
        b.until=t
      }
      if(b.state!=='leave'&&(!active||(b.target&&!available(b.target))))flight(b,t,null,true)
      if(t>=b.until||(instant&&b.state==='leave')){
        if(b.state==='leave'){
          bug.visible=false
          b.state='away'
          b.until=t+27+rand()*72
          return
        }
        if(b.state==='fly'){
          b.state='rest'
          b.until=t+(bee?.85:2.1)+rand()*3.7
        }else{
          const candidates=blooms.filter(f=>available(f)&&!b.recent.includes(f)&&!list.some(o=>o.target===f))
          const near=candidates.filter(f=>f.head.distanceTo(bug.position)<178)
          const pool=near.length&&rand()<.82?near:candidates
          if(!pool.length||b.remaining===0)flight(b,t,null,true)
          else{
            b.remaining--
            // Approach a patch, then prefer its exposed upper flowers.
            // A low head underneath neighbouring petals is hard to reach.
            const patch=pool[Math.floor(rand()*pool.length)].head
            const target=pool.reduce((best,f)=>{
              if(Math.hypot(f.head.x-patch.x,f.head.z-patch.z)>14)return best
              return !best||f.head.y>best.head.y?f:best
            },null)
            b.recent=[target,...b.recent.slice(0,9)]
            flight(b,t,target)
          }
        }
      }
      const rest=b.state==='rest',leaving=b.state==='leave'
      const u=rest?1:T.MathUtils.clamp((t-b.start)/(b.until-b.start),0,1)
      const arc=sin(PI*u),s=u*u*(3-2*u)
      const to=b.target?flowerTip(b.target,t,wind):b.to
      bug.visible=true
      bug.position.lerpVectors(b.from,to,s).add(V(arc*(b.curve+12*sin(t*2+i)+8*wind),
        arc*((bee?42:81)+sin(t*3.5+i)*9+sin(t*6.3)*3),arc*(18*sin(t*1.9+i)-23)))
      bug.rotation.set(.12*arc*cos(t*3),Math.atan2(to.x-b.from.x,to.z-b.from.z)+.37*sin(t*2)*arc,.27*arc*sin(t*3.3))
      const scale=leaving?1-s:b.from.y>=116?T.MathUtils.smoothstep(u,0,.35):1
      bug.scale.setScalar(scale*(bee?1:1.04))
      const flap=sin(t*(bee?73:30)+2*sin(t*3)+i)
      const opening=rest?(bee?.16:1.12+.19*sin(t*1.8)):.38+.74*flap
      wings[0].rotation.z=-opening
      wings[1].rotation.z=opening
    })
    return list
  }
}

// The leading end of a rain streak crosses y=0 at age 963/1680.
// Interpolate the exact time and x instead of snapping to a later frame.
export function rainHit(a,b,c,t,dt,wind,pool,impacts,power){
  const rate=(.75+c*.28)*.89
  const since=((a+t*rate-963/1680+1)%1)/rate
  if(since>=dt)return
  const x=((b*1120+963/1680*wind*196+50)%1120)-560,z=c*1020-510
  if(pool(x,z)<0)impacts.add(x,z,t-since,power)
}
export function precipitation(scene,model,impacts){
  const rand=randomStream(46360)
  const {pool,rim,height}=model.terrain
  const systems=[]
  for(const isRain of [true,false]){
    const count=isRain?1550:2150,stride=isRain?6:3
    const verts=new Float32Array(count*stride)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(verts,3).setUsage(T.DynamicDrawUsage))
    const settings={vertexColors:true,transparent:true,depthWrite:false,color:isRain?0xd8edff:0xffffff}
    const obj=isRain?new T.LineSegments(geo,new T.LineBasicMaterial(settings)):
      new T.Points(geo,new T.PointsMaterial({...settings,size:3,map:flake()}))
    const particles=Array.from({length:count},()=>[rand(),rand(),rand()])
    const brightness=new Float32Array(count*stride)
    particles.forEach((p,i)=>brightness.fill(.46+p[2]*.54,i*stride,(i+1)*stride))
    geo.setAttribute('color',new T.BufferAttribute(brightness,3))
    if(!isRain)obj.material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * (.5 + color.r * color.r);')
    }
    obj.frustumCulled=false
    scene.add(obj)
    systems.push((t,dt,wind,amount)=>{
      obj.visible=amount>.005
      if(!obj.visible)return
      const n=Math.ceil(count*Math.sqrt(amount))
      obj.material.opacity=Math.sqrt(amount)*(isRain?.37:.94)
      let k=0
      for(let i=0;i<n;i++){
        const [a,b,c]=particles[i]
        const age=(a+t*(.75+c*.28)*(isRain?.89:.072))%1
        const swing=sin(t*2.2+a*123)
        const x=((b*1120+age*wind*(isRain?196:316)+(isRain?0:swing*12)+50)%1120)-560
        const y=963-1680*age,z=c*1020-510
        if(isRain)rainHit(a,b,c,t,dt,wind,pool,impacts,.36+.64*amount)
        if(y<102&&Math.hypot(x,z)<rim(Math.atan2(z,x))&&y<Math.max(0,height(x,z)))continue
        verts[k++]=x;verts[k++]=y;verts[k++]=z
        if(isRain){
          const length=7+13*c+5*b
          verts[k++]=x-wind*length*196/1680;verts[k++]=y+length;verts[k++]=z
        }
      }
      geo.setDrawRange(0,k/3)
      geo.attributes.position.needsUpdate=true
    })
  }
  return (t,dt,w,...amounts)=>systems.forEach((run,i)=>run(t,dt,w,amounts[i]))
}
function flake(){
  const c=document.createElement('canvas')
  c.width=c.height=32
  const g=c.getContext('2d')
  g.fillStyle='white'
  g.beginPath()
  g.ellipse(16,16,13,14,.68,0,2*PI)
  g.fill()
  return new T.CanvasTexture(c)
}
