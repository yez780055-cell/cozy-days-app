import * as T from 'three'

// Idempotent, bounded garden. Never retain a record ID, content or timestamp.
export function lifeGarden(scene,model){
  const pose=new T.Object3D(),tint=new T.Color(),shade=new T.Color()
  const parts=new T.InstancedMesh(new T.SphereGeometry(1,8,6),new T.MeshStandardMaterial({roughness:.8}),144)
  parts.frustumCulled=false
  parts.count=0
  scene.add(parts)
  const sites=[[-147,133],[-127,151],[-162,119],[-142,161],[-166,145],[-184,126],[-153,174],[-176,160],
    [-101,-65],[-81,-81],[-91,-54]]
    .map(([x,z])=>new T.Vector3(x,model.terrain.height(x,z),z))
  const opening=sites.map(()=>0)
  const colors=[0xffcf9c,0xc6c3ff,0xffa047,0xfff9e8].map(c=>new T.Color(c))
  function part(x,y,z,w,h,d,a,tilt,c){
    pose.position.set(x,y,z)
    pose.scale.set(w,h,d)
    pose.rotation.set(tilt,a,0,'YXZ')
    pose.updateMatrix()
    parts.setMatrixAt(parts.count,pose.matrix)
    parts.setColorAt(parts.count++,c)
  }
  const leaf=new T.Color(0x56803c),gold=new T.Color(0xe99d30),memory=new T.Color(0xff87a6)
  let initialized=false
  return (state,u,dt,instant)=>{
    parts.count=0
    const weights=u.seasons.value.toArray()
    tint.setScalar(0)
    colors.forEach((c,i)=>tint.add(shade.copy(c).multiplyScalar(weights[i])))
    const shelter=1-.31*Math.min(1,u.rain.value+u.snow.value)
    sites.forEach(({x,y,z},i)=>{
      const keepsake=i>=8
      if(keepsake?state.memory==='quiet':i>=state.shoots){opening[i]=0;return}
      const bloom=keepsake?state.memory==='bloom':i<state.flowers
      const goal=bloom?1:0
      opening[i]+= (goal-opening[i])*(instant||!initialized?1:1-Math.exp(-dt*3))
      const f=opening[i]*shelter
      const h=(keepsake?31:17)+3*Math.sin(i*7)+f*8
      const size=keepsake?1.32:1
      part(x,y+h*.48,z,.94,h*.57,.94,0,0,leaf)
      for(const a of [i,i+3.14])part(x+4*Math.sin(a),y+h*.43,z+4*Math.cos(a),3,.88,7,a,-.68,leaf)
      for(let k=0;k<7;k++){
        const a=k*2*Math.PI/7+i
        const r=(1.5+3.6*f)*size
        part(x+r*Math.sin(a),y+h+size*(3.5-2.8*f),z+r*Math.cos(a),2.6*size,1.1*size,5*size,a,-1.21+1.02*f,keepsake?memory:tint)
      }
      if(f>.12)part(x,y+h+1,z,2.6*f,2*f,2.6*f,0,0,gold)
    })
    initialized=true
    parts.instanceMatrix.needsUpdate=true
    if(parts.instanceColor)parts.instanceColor.needsUpdate=true
  }
}
