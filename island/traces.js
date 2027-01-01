import * as T from 'three'
import {gust,windState} from './wind.js'

const {sin,cos,exp,min,max}=Math
const V=(...p)=>new T.Vector3(...p)
const approach=(a,b,k,dt)=>b+(a-b)*exp(-dt*k)
export function randomStream(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

// Simulation seconds, independent of wall time. Keep the water stores separate
// so a passing shower can leave drops long after the sky has cleared.
export function surfaceState(){
  return {wet:0,dew:0,pack:0,iceCover:0,runoff:0}
}
export function advance(s,dt,{rain,snow,temperature,daylight,wind}){
  if(!dt)return
  const heat=max(0,temperature)*(.32+.68*daylight)
  const melt=min(s.pack,dt*heat*.0032)
  s.pack=min(1,s.pack-melt+dt*snow*.136)
  s.iceCover=approach(s.iceCover,temperature<0?1:0,temperature<0?min(.18,-temperature*.018):heat*.0027,dt)
  s.wet=min(1,approach(s.wet,0,.013+.003*heat+.008*wind,dt)+dt*rain*.48+melt*1.6)
  s.dew=min(1,approach(s.dew,0,.11+.004*heat,dt)+dt*rain*.86+melt*2)
  s.runoff=approach(s.runoff,min(1,rain*.75+s.wet*.25+melt*6/dt),rain>s.runoff?.41:.13,dt)
}

export const ringCount=40
export function impactBuffer(){
  const hits=Array.from({length:ringCount},()=>new T.Vector4(0,0,-10,0))
  let cursor=0
  return {hits,add(x,z,t,power){
    hits[cursor].set(x,z,t,power)
    cursor=(cursor+1)%hits.length
  }}
}

// Follow the branch animation at the petiole. Release under gravity, retaining
// horizontal velocity, then retire at the local ground or water height.
function anchor(p,t,w){
  const [dx,dz,env]=windState(t)
  const x=p.x+194,y=p.y-90,z=p.z+143
  const length=Math.hypot(x,y,z)
  const shoot=T.MathUtils.smoothstep(length,106,242)
  const sway=T.MathUtils.smoothstep(length,20,260)*(4.1*gust(p.x*.62,p.z*.62,t,w)+1.08*sin(t*1.65-.008*y-.01*x)*w*env)
  return V(p.x+dx*sway,p.y+shoot*gust(p.x,p.z,t,w)*1.7,p.z+dz*sway+shoot*w*env*1.5*sin(t*3.47-z*.058))
}
export function currentX(z,wave=0){
  return T.MathUtils.lerp(226+31*sin(z*.015)+wave,267,T.MathUtils.smoothstep(z,98,192))
}
export function canopy(scene,model,impacts){
  const rand=randomStream(826)
  const {height,pool,rim}=model.terrain
  const crown=model.getObjectByName('Crown').geometry.attributes.position
  const temp=new T.Object3D()
  function batch(geometry,material,count){
    const obj=new T.InstancedMesh(geometry,material,count)
    obj.frustumCulled=false
    obj.count=0
    scene.add(obj)
    return obj
  }
  const drops=batch(new T.SphereGeometry(1,7,5),new T.MeshPhongMaterial({
    color:0xb6eaff,specular:0xffffff,shininess:90,transparent:true,opacity:.78,depthWrite:false
  }),48)
  const leaves=batch(new T.SphereGeometry(1,7,4),new T.MeshStandardMaterial({color:0xe88125}),64)
  // Every 17th blade has the same bud threshold and flutter frequency on
  // the GPU. This keeps release points on living leaves during transitions.
  const source=()=>17*Math.floor(rand()*Math.floor(crown.count/85))
  function tip(id,t,w,season,scale){
    const root=V().fromBufferAttribute(crown,id*5)
    const dir=V().fromBufferAttribute(crown,id*5+4).sub(root)
    const growth=season.x*.65+season.y+season.z*.54
    const angle=w*windState(t)[2]*(.28*sin(6*t+id)+.12*gust(root.x,root.z,t,w))
    dir.applyAxisAngle(V(1,0,0),angle)
    return anchor(root,t,w).addScaledVector(dir,T.MathUtils.smoothstep(growth*scale,.08,.33)*(1+.24*season.y))
  }
  const water=[],litter=[]
  let drip=0,detach=0
  function put(obj,p,size,rx,ry,rz){
    temp.position.copy(p)
    temp.rotation.set(rx,ry,rz)
    temp.scale.copy(size)
    temp.updateMatrix()
    obj.setMatrixAt(obj.count++,temp.matrix)
  }
  return (t,dt,wind,dew,season,pack,landing=null,canopyScale=1)=>{
    if(landing&&dew>.16){
      for(let i=0;i<5&&water.length<48;i++){
        water.push({release:landing.clone().add(V(rand()*24-12,rand()*5,rand()*12-6)),start:t,hold:.05+i*.035})
      }
    }
    drops.count=leaves.count=0
    if((drip+=dt*dew*14)>=1&&water.length<48){
      drip--
      water.push({root:source(),start:t,hold:.42+rand()*.86})
    }
    for(let i=water.length-1;i>=0;i--){
      const d=water[i],age=t-d.start,f=max(0,age-d.hold)
      if(!d.release&&f>0)d.release=tip(d.root,t-f,wind,season,canopyScale)
      const p=d.release?d.release.clone():tip(d.root,t,wind,season,canopyScale)
      p.y-=2+386*f*f
      p.x+=wind*12*f*f
      if(p.y<=max(0,height(p.x,p.z))){
        if(pool(p.x,p.z)<0)impacts.add(p.x,p.z,t,.7)
        water.splice(i,1)
      }else{
        const r=min(1,age/d.hold)
        put(drops,p,V(1.24*r,(1.9+f*3)*r,1.24*r),0,0,0)
      }
    }
    if((detach+=dt*season.z*(.25+wind*1.8)*(.7+.6*sin(t*1.8)))>=1&&litter.length<64){
      detach--
      const p=tip(source(),t,wind,season,canopyScale)
      litter.push({p,start:t,seed:rand()*6.28,life:28+rand()*31})
    }
    for(let i=litter.length-1;i>=0;i--){
      const l=litter[i],{p,seed}=l,age=t-l.start
      let tilt=.07,roll=0
      if(!l.landed){
        const [dx,dz]=windState(t)
        const speed=wind*(39+seed*6)
        p.x+=dt*(dx*speed+41*cos(t*3+seed))
        p.z+=dt*(dz*speed+22*sin(t*2.4+seed))
        p.y-=dt*(47+seed*3+21*sin(t*4+seed))
        roll=sin(t*3+seed)
        tilt=.66*cos(t*4+seed)
        if(Math.hypot(p.x,p.z)<rim(Math.atan2(p.z,p.x))&&p.y<=max(0,height(p.x,p.z))+2){
          l.landed=t
          l.heading=seed+age*1.6
          l.floating=pool(p.x,p.z)<0
          p.y=l.floating?.8:height(p.x,p.z)+2
          if(l.floating)impacts.add(p.x,p.z,t,.58)
        }
      }else if(l.floating){
        const oldX=p.x,oldZ=p.z
        p.z+=dt*(11+3*sin(seed+t))
        p.x+=(currentX(p.z,6*sin(t*.8+seed))-p.x)*(1-exp(-dt*1.25))
        p.y=.84+.22*sin(t*3+seed)
        if(pool(p.x,p.z)>=0||p.z>206){
          p.x=oldX
          p.z=oldZ
          l.life=min(l.life,age+1)
        }
      }
      const scale=min(1,(l.life-age)*.5,age*3)*(1-pack*.95)
      if(age>=l.life||p.y< -255){litter.splice(i,1);continue}
      put(leaves,p,V(5.8,.56,2.54).multiplyScalar(scale),tilt,l.landed?l.heading+(l.floating?(t-l.landed)*.8:0):seed+age*1.6,roll)
    }
    for(const m of [drops,leaves])m.instanceMatrix.needsUpdate=true
    return {water,litter}
  }
}
