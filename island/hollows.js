import * as T from 'three'
import {randomStream} from './traces.js'
const {sin,cos,PI}=Math
const V=(...p)=>new T.Vector3(...p),tau=PI*2
export const caveAngle=4.64
export function recess(a,l){
  const u=(a-caveAngle)*5.3,v=(l-2.24)*.76
  return 1-T.MathUtils.smoothstep(Math.hypot(u,v)+.045*sin(13*u+v)+.04*cos(11*v),.55,1)
}
export function hideaways({Surface,island,wall,at,branch,blade}){
  const rand=randomStream(9052),garden=new Surface(),moss=new Surface(),crystal=new Surface()
  const radial=(a,r,h)=>V(cos(a)*r,h,sin(a)*r)
  function oval(batch,p,w,h,d,c){
    batch.grid(6,10,(t,s)=>{
      const r=sin(PI*t),a=tau*s
      return [p.clone().add(V(r*w*cos(a),h*cos(t*PI),r*d*sin(a))),new T.Color(c).multiplyScalar(1.2-t*.78)]
    })
  }
  // Fallen limb, split endgrain and a low carpet in the crown's rain shadow.
  const log=at(-184,-225,7),tip=at(-114,-236,7)
  branch(garden,[log,at(-149,-228,8),tip],[10,9,7],0x62432c,16,14)
  branch(garden,[at(-151,-227,6),at(-155,-238,22),at(-160,-239,27)],[5,3,2],0x805335,8,6)
  for(let i=0;i<6;i++)oval(garden,tip.clone().add(V(.7+i*.36,0,0)),1,7-i,7-i,i%2?0xc68a53:0xe5b778)
  for(let j=0;j<38;j++){
    const x=-185+rand()*66,z=-233+rand()*10
    oval(garden,at(x,z,14),3+rand()*4,2+rand()*3,4,0x628038)
  }
  garden.add(island,'Fallen log')
  const understory=new Surface()
  for(let j=0;j<66;j++){
    const a=j*2.4,r=rand()*17
    const p=at((j%2?-112:-173)+cos(a)*r,-249+sin(a)*r)
    const h=10+rand()*17
    const q=p.clone().add(V(2*cos(a),h,2*sin(a)))
    branch(understory,[p,q],[.62,.3],0x467331,3,2)
    for(let k=0;k<4;k++)blade(understory,p,radial(a+k*1.9,9,12),2.5,0x608533)
    for(let k=0;k<5;k++)blade(understory,q,radial(a+k*tau/5,5,1.6),2.2,j%3?0x9fbafa:0xffede3,true)
    oval(understory,q,1.3,1.2,1.3,0xffc541)
  }
  for(let j=0;j<14;j++){
    const p=at(-154+rand()*26,-252+rand()*11)
    const h=8+rand()*13,w=.4*h
    oval(understory,p.clone().add(V(0,h*.49,0)),1.8,h*.6,1.8,0xffdfb6)
    understory.grid(6,16,(t,u)=>{
      const a=u*tau
      return [p.clone().add(radial(a,w*t,h+w*(1-t*t)*.78)),new T.Color(t>.96?0xffcf95:j%2?0xb84820:0xe78534)]
    })
  }
  const flowers=understory.add(island,'Woodland glade')
  flowers.userData.deciduous=true
  // Anchor a small damp shelf in the recessed wall, out of front view.
  const base=at(-153,-238,17)
  const fork=base.clone().add(V(0,12,0))
  const sticks=new Surface()
  for(const side of [-1,1]){
    const top=fork.clone().add(V(side*18,31,0))
    branch(sticks,[base,fork,top],[2.4,1.6,.6],0x765636,7,8)
    for(let i=0;i<4;i++)blade(sticks,top,radial(1.9*i,9,5*cos(i)),2,0x708c32)
  }
  sticks.add(island,'Hazel fork')
  Object.defineProperty(island,'silk',{value:fork.clone().add(V(0,21,0))})
  const mouth=wall(caveAngle,2.24,0)
  const shelf=mouth.clone().add(V(-4,-25,-49))
  // Taper the ledge into the limestone beneath the mouth.
  moss.grid(19,60,(t,u)=>{
    const a=tau*u
    const r=(1+.09*cos(a*5)+.04*cos(a*13+t*4)+.06*sin(t*15+a*3))
    const p=shelf.clone().add(V(61*r*cos(a)*(1-.14*t),9-54*t+3*sin(a*7+t*4),46*r*sin(a)+93*t*t))
    return [p,new T.Color(t<.13?0x5f7732:0x95826c).multiplyScalar(.88+.13*sin(t*19)+.11*cos(8*a))]
  })
  for(let i=0;i<34;i++){
    const a=tau*i/34,r=47+rand()*13
    const p=shelf.clone().add(V(r*cos(a),4+rand()*5,r*.7*sin(a)))
    oval(moss,p,6+rand()*8,4+rand()*7,8+rand()*7,i%4?0x85806e:0x61662e)
  }
  oval(moss,shelf.clone().add(V(0,4,0)),61,8,43,0x426435)
  for(let i=0;i<36;i++){
    const a=i*2.4,r=32+rand()*16
    const p=shelf.clone().add(V(cos(a)*r,7,sin(a)*r*.72))
    for(let j=0;j<7;j++)blade(moss,p,radial(j*2.4,5+rand()*9,rand()*(sin(a)<-.6?6:17)),2.1,0x679337)
  }
  for(const [x,z,size] of [[-24,9,1],[22,13,.68],[33,-12,.48]]){
    const base=shelf.clone().add(V(x,8,z))
    for(let i=0;i<7;i++){
      const a=i*2.4,h=(11+rand()*23)*size
      const axis=radial(a,i===0?1:12,h)
      crystal.grid(2,6,(t,s)=>{
        const q=base.clone().addScaledVector(axis,[0,.79,1][t*2])
        q.add(radial(tau*s,t===1?0:3.8*size,0))
        return [q,new T.Color(i%3?0x62cbd5:0x999ff7).multiplyScalar(.37+t*.94+.18*cos(tau*s))]
      })
    }
  }
  moss.add(island,'Fern shelf')
  crystal.add(island,'Cave quartz',{emissive:0x287585,flatShading:true,roughness:.19})
  Object.defineProperty(island,'grotto',{value:shelf.clone().add(V(0,23,0))})
}
export function seepage(scene,model){
  const center=model.grotto
  const drop=new T.Mesh(new T.SphereGeometry(1,9,8),new T.MeshPhongMaterial({color:0x92ebf2,emissive:0x2d6283,shininess:85}))
  const pool=new T.Mesh(new T.CircleGeometry(1,40),new T.MeshPhongMaterial({color:0x164351,emissive:0x0e3845}))
  const ring=new T.Mesh(new T.RingGeometry(.9,1,40),new T.MeshBasicMaterial({color:0xadf6ff,transparent:true,depthWrite:false}))
  pool.position.copy(center).add(V(0,-10.8,0))
  pool.scale.set(16,10,1)
  pool.rotation.x=ring.rotation.x=-PI/2
  ring.position.copy(pool.position)
  ring.position.y+=.18
  scene.add(drop,pool,ring)
  let last=-1
  return (t,runoff)=>{
    const cycle=t/2.8,age=(cycle%1)*2.8
    const f=Math.max(0,(age-1.63)/.46)
    drop.position.copy(pool.position)
    drop.position.y+=49*(1-f*f)
    drop.visible=f<1
    const r=Math.min(1,age*1.3)*(.94+.55*runoff)
    drop.scale.set(r,r*(1.5+f),r)
    ring.visible=f>=1
    ring.scale.setScalar(.2+13*Math.max(0,age-2.09))
    ring.material.opacity=.8*(2.8-age)
    if(f>=1&&last!==Math.floor(cycle)){last=Math.floor(cycle);return true}
    return false
  }
}

// A suspended orb web. Allocate its thread geometry only for a close view.
export function web(scene,model){
  let silk,dew
  function spin(){
    const rng=randomStream(84),threads=[],beads=[]
    const point=(i,r)=>{
      const a=i*tau/15
      return V(10*cos(a)*r,9*sin(a)*r-.52*r*r,.44*cos(a*4)*r)
    }
    for(let i=0;i<15;i++){
      const p=point(i,1)
      const top=p.y>0
      const edge=V(Math.sign(p.x)*(top?17:6),top?8:-11,0)
      threads.push(V(),p,p,edge)
      for(let j=1;j<=10;j++){
        const a=point(i,j*.098),b=point(i+1,j*.098)
        const mid=a.clone().lerp(b,.5)
        mid.y-=.21
        threads.push(a,mid,mid,b)
        if(rng()<.37)beads.push(mid)
      }
    }
    silk=new T.LineSegments(new T.BufferGeometry().setFromPoints(threads),
      new T.LineBasicMaterial({color:0xe3faff,transparent:true,opacity:.3,depthWrite:false}))
    dew=new T.InstancedMesh(new T.SphereGeometry(.25,7,5),
      new T.MeshPhongMaterial({color:0xc6f5ff,emissive:0x587185,transparent:true}),beads.length)
    beads.forEach((p,i)=>dew.setMatrixAt(i,new T.Matrix4().makeScale(1,1.25,1).setPosition(p)))
    silk.position.copy(model.silk)
    silk.add(dew)
    scene.add(silk)
  }
  return (t,macro,moisture,wind)=>{
    if(!silk&&macro>.01)spin()
    if(!silk)return
    silk.visible=macro>.01
    silk.material.opacity=(.24+.32*moisture)*macro
    silk.scale.z=1+wind*.32*sin(t*2.8)
    dew.visible=moisture>.02
    dew.material.opacity=macro*Math.min(1,moisture*2)
  }
}
