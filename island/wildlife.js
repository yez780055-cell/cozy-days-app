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
  const list=[0xffae36,0x59c5fa,0xfff7c4,0,0,0].map((color,i)=>{
    const obj=insect(color,!color)
    const route=model.blooms.filter(({head,perennial})=>perennial&&head.z>30&&head.y>21)
      .sort((a,b)=>a.head.x-b.head.x)
    const flowers=Array.from({length:6},(_,k)=>route[Math.floor(route.length*((i*.31+k*.227)%1))])
    scene.add(obj.bug)
    return {...obj,flowers,bee:!color}
  })
  return (t,wind,amount)=>{
    list.forEach(({bug,wings,flowers,bee},i)=>{
      const size=T.MathUtils.smoothstep(amount,.02+i*.035,.59+i*.04)
      bug.visible=size>0
      if(!bug.visible)return
      const phase=t/(bee?4.7:7.6)+i*1.337
      const step=Math.floor(phase), u=Math.min(1,(phase-step)/.74)
      const s=u*u*(3-2*u), arc=sin(PI*u)
      const from=flowerTip(flowers[step%6],t,wind),to=flowerTip(flowers[(step+1)%6],t,wind)
      const dx=to.x-from.x,dz=to.z-from.z
      bug.position.lerpVectors(from,to,s).add(V(arc*(14*cos(t*2+i)+9*wind),
        arc*((bee?44:96)+sin(t*3.5+i)*11+sin(t*6.3)*3),arc*(24*sin(t*1.9+i)-42)))
      bug.rotation.set(.12*arc*cos(t*3),Math.atan2(dx,dz)+.37*sin(t*2)*arc,.27*arc*sin(t*3.3))
      bug.scale.setScalar(size*(bee?1:1.04))
      const flap=sin(t*(bee?73:30)+2*sin(t*3)+i)
      const opening=(.83+.22*sin(t*2.3))*(1-arc)+(.38+.74*flap)*arc
      wings[0].rotation.z=-opening
      wings[1].rotation.z=opening
    })
  }
}

// Particles are in scene space so the island occludes distant precipitation.
export function precipitation(scene){
  const systems=[]
  for(const kind of ['rain','snow','leaves']){
    const isRain=kind==='rain',leaf=kind==='leaves'
    const count=leaf?36:isRain?1550:2150
    const verts=new Float32Array(count*(isRain?6:3))
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(verts,3).setUsage(T.DynamicDrawUsage))
    const settings={vertexColors:true,transparent:true,depthWrite:false,color:isRain?0xd8edff:leaf?0xed8525:0xffffff}
    const obj=isRain?new T.LineSegments(geo,new T.LineBasicMaterial(settings)):
      new T.Points(geo,new T.PointsMaterial({...settings,size:leaf?5:3,map:flake(leaf)}))
    const particles=Array.from({length:count},()=>[Math.random(),Math.random(),Math.random()])
    // Distant drops lose contrast. Vary flake size with depth and spin.
    const brightness=new Float32Array(count*(isRain?6:3))
    particles.forEach(([a,b,c],i)=>{
      const value=leaf?1:.46+c*.54
      brightness.fill(value,i*(isRain?6:3),(i+1)*(isRain?6:3))
    })
    geo.setAttribute('color',new T.BufferAttribute(brightness,3))
    if(!isRain)obj.material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * (.5 + color.r * color.r);')
    }
    obj.frustumCulled=false
    scene.add(obj)
    systems.push((t,wind,amount)=>{
      obj.visible=amount>.005
      if(!obj.visible)return
      geo.setDrawRange(0,Math.ceil(count*Math.sqrt(amount))*(isRain?2:1))
      obj.material.opacity=Math.sqrt(amount)*(isRain?.37:.94)
      particles.forEach(([a,b,c],i)=>{
        const age=(a+t*(.75+c*.28)*(leaf?.16:isRain?.89:.072))%1
        const swing=sin(t*2.2+a*123)
        const x=leaf?-302+b*288+age*146*wind+22*swing:
          ((b*1120+age*wind*(isRain?196:316)+(isRain?0:swing*12)+50)%1120)-560
        const y=leaf?273+67*c-400*age:963-1680*age
        const z=leaf?-174+90*c+age*188+18*cos(t*2+a):c*1020-510
        const k=i*(isRain?6:3)
        verts[k]=x;verts[k+1]=y;verts[k+2]=z
        if(isRain){
          const length=7+13*c+5*b
          verts[k+3]=x+wind*length*.117;verts[k+4]=y-length;verts[k+5]=z
        }
      })
      geo.attributes.position.needsUpdate=true
    })
  }
  return (t,w,...amounts)=>systems.forEach((run,i)=>run(t,w,amounts[i]))
}
function flake(leaf){
  const c=document.createElement('canvas')
  c.width=c.height=32
  const g=c.getContext('2d')
  g.fillStyle='white'
  g.beginPath()
  g.ellipse(16,16,leaf?7:13,14,.68,0,2*PI)
  g.fill()
  return new T.CanvasTexture(c)
}
