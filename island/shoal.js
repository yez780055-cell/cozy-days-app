import * as T from 'three'
const {cos,sin,PI}=Math
// Follow a curved route through the deeper middle, below floating lilies.
export function minnow(t,i,shade=0,alarm=0){
  const a=t*.38+i*.32+.18*sin(.72*t+i)
  const z=13+(59+i*3)*sin(a)+4*cos(t+i)
  const p=new T.Vector3(224+30*sin(.015*z)+(15+i*2.1)*cos(a),-8-i*.83+sin(a*2)-alarm*5,z)
  // Summer noon refuge below the two lily beds.
  const side=i<3?-1:1
  p.x+=(side*17+8*sin(a*2+i)+226-p.x)*shade*.87
  p.z+=(side*51+13*cos(a*1.8+i)-p.z)*shade*.87
  return p
}
export function shoal(scene){
  const g=new T.BufferGeometry(),p=[],c=[],idx=[]
  for(const [j,[z,r]] of [[-7,1.67],[-4,.32],[-1,1.15],[2,1.38],[4,.68],[5,.1]].entries()){
    for(let i=0;i<8;i++){
      const k=p.length/3,a=i*PI/4
      p.push(r*sin(a),r*1.1*cos(a),z)
      c.push(...new T.Color(j===0?0xe99340:i===0?0xad5927:0xffc16d).toArray())
      if(j){
        const next=i===7?k-7:k+1
        idx.push(k-8,k,next,next,next-8,k-8)
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const clock={value:0}
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
  mat.onBeforeCompile=program=>{
    program.uniforms.swimTime=clock
    program.vertexShader='uniform float swimTime;\n'+program.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n transformed.x+=max(0.,-position.z)*.24*sin(swimTime*10.+position.z*.51+float(gl_InstanceID));')
  }
  const fish=new T.InstancedMesh(g,mat,5),pose=new T.Object3D()
  fish.frustumCulled=false
  scene.add(fish)
  let travel=0,alarm=0,shade=0
  return (dt,ice,day,noon=0,dip=false)=>{
    alarm=dip?1:alarm*Math.exp(-dt*1.9)
    shade+=(noon-shade)*(1-Math.exp(-dt*.84))
    travel+=dt*(1-.75*ice)*(1-.49*shade+alarm*2.1)
    clock.value=travel
    fish.visible=ice<.93&&day>.12
    if(!fish.visible)return
    for(let i=0;i<5;i++){
      pose.position.copy(minnow(travel,i,shade,alarm))
      pose.lookAt(minnow(travel+.09,i,shade,alarm))
      pose.scale.setScalar((1-.07*i)*(1-T.MathUtils.smoothstep(ice,.5,.93))*T.MathUtils.smoothstep(day,.12,.45))
      pose.updateMatrix()
      fish.setMatrixAt(i,pose.matrix)
    }
    fish.instanceMatrix.needsUpdate=true
  }
}
