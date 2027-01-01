import * as T from 'three'
import {randomStream} from './traces.js'
const {sin,cos,PI}=Math
const V=(...p)=>new T.Vector3(...p)

// Each distant outcrop, including its pines and fall, is one mesh.
// Separate azimuths let the silhouettes pass behind each other on orbit.
function outcrop(seed,peak,falls){
  const rand=randomStream(seed),pos=[],colors=[],indices=[]
  function strip(count,sides,sample){
    for(let i=0;i<=count;i++)for(let j=0;j<=sides;j++){
      const [x,y,z,color]=sample(i/count,j/sides*2*PI)
      const k=pos.length/3
      pos.push(x,y,z)
      colors.push(...color.toArray())
      if(i&&j)indices.push(k-sides-2,k-1,k,k-sides-2,k,k-sides-1)
    }
  }
  const tint=(color,light)=>new T.Color(color).multiplyScalar(light)
  strip(13,46,(t,a)=>{
    const f=1-t
    const r=f**.57*(1+.09*sin(a*3+seed)+.045*cos(a*9)+.043*sin(t*19+a*2)+.03*sin(a*17))
    return [r*cos(a)-t*.18,-.97*t+.065*cos(a*5)*t*f,r*sin(a),tint(0x8393ab,.7+.22*sin(a*8)+.18*cos(a*17)+.12*sin(t*23))]
  })
  strip(7,46,(t,a)=>{
    const r=t*(1+.09*sin(a*3+seed)+.045*cos(a*9)+.043*sin(a*2)+.03*sin(a*17))
    return [r*cos(a),.24*(1-t)+.045*sin(5*a)*t*(1-t),r*sin(a),tint(0x80aa82,.86+.14*sin(7*a))]
  })
  if(peak)for(let i=0;i<3;i++){
    const h=i===1?1.23:.72
    strip(8,17,(t,a)=>{
      const r=(1-t)*(.46+.09*sin(a*5+i))
      return [(i-1)*.4+r*cos(a)-t*.12,t*h,r*sin(a)-.1,tint(t>.59+.11*cos(a*4)?0xf5f5ff:0x7890ab,.86+.21*sin(9*a))]
    })
  }
  for(let j=0;j<22;j++){
    const a=rand()*PI*2,r=.2+rand()*.61,x=r*cos(a),z=r*sin(a),y=.24*(1-r)-.032
    const h=.14+rand()*.36
    strip(5,7,(t,b)=>{
      const w=h*(1-t)*(.25+.07*cos(t*15))
      return [x+w*cos(b),y+t*h,z+w*sin(b),tint(j%4?0x356c68:0x9db870,.9+.24*t)]
    })
  }
  if(falls)for(const x of [.19,.26])strip(9,4,(t,a)=>{
    const w=.025*(1-.74*t)
    return [x+w*cos(a),.025-t*1.26,.83+.27*Math.sqrt(t)+w*sin(a),tint(0xd4f6ff,1-.24*t)]
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  return new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}))
}

function vapor(){
  const c=document.createElement('canvas')
  c.width=512;c.height=128
  const ctx=c.getContext('2d'),rand=randomStream(837)
  for(let i=0;i<220;i++){
    const u=rand(),x=55+u*402,y=73+(rand()-.5)*41*sin(u*PI)
    const r=6+rand()*(18+25*sin(u*PI))
    const grad=ctx.createRadialGradient(x,y,0,x,y,r)
    grad.addColorStop(0,'rgba(255,255,255,.33)')
    grad.addColorStop(1,'rgba(255,255,255,0)')
    ctx.fillStyle=grad
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  return new T.CanvasTexture(c)
}

export function horizon(scene,camera,controls,u){
  const rig=new T.Group()
  scene.add(rig)
  const islands=[[282,98,58,false,true],[-318,-174,38,false,false],[147,145,32,true,false],[-204,87,71,true,false],[306,-113,21,false,false]]
    .map(([x,y,r,peak,falls],i)=>{
      const m=outcrop(801+i,peak,falls)
      rig.add(m)
      m.scale.setScalar(r)
      return {m,x,y}
    })
  const map=vapor()
  const veils=[[270,69,340,-685],[-302,-195,315,-610],[-157,65,360,-580],[70,-351,630,550]].map(([x,y,w,z])=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,fog:false}))
    sprite.scale.set(w,w*.225,1)
    sprite.renderOrder=z>0?6:-3
    rig.add(sprite)
    return {sprite,x,y,z}
  })
  const mist=new T.Color()
  return (t,haze,level,vista)=>{
    rig.visible=camera.zoom<1.85||vista
    if(!rig.visible)return
    const az=controls.getAzimuthalAngle(),tilt=controls.getPolarAngle()-1.24
    rig.position.copy(controls.target)
    rig.quaternion.copy(camera.quaternion)
    const day=u.daylight.value
    mist.copy(u.skyTint.value).lerp(new T.Color(0xffffff),.26*day)
    islands.forEach(({m,x,y},i)=>{
      const near=i<2
      m.visible=near||level!=='eco'
      m.position.set(x+sin(az)*(near?185:91)+42*(cos(az)-1),
        y+sin(t*.23+i*1.85)*3+tilt*(near?95:55),-800-i*80)
      m.rotation.set(.21+tilt*.3,-az*.5+i*.43,0)
      // Fade the distant rock pigments into the actual sky light.
      const strength=(near?.51:.28)*(1-haze*.87)*(.38+.62*day)
      m.material.transparent=true
      m.material.opacity=strength
      m.material.color.setScalar(.18+.82*day)
      m.material.forceSinglePass=true
      m.renderOrder=-9+i
    })
    veils.forEach(({sprite,x,y,z},i)=>{
      sprite.visible=i!==3||level!=='eco'
      sprite.material.color.copy(mist)
      sprite.material.opacity=i===3?.29+.4*haze:.66
      sprite.position.set(x+sin(az)*(i===3?240:157)+sin(t*.051+i)*65,y+sin(t*.107+i)*7+tilt*43,z)
    })
  }
}
