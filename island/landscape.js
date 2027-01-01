import * as T from 'three'
const {sin,cos,PI,hypot,abs,min,max}=Math
const V=(...p)=>new T.Vector3(...p)
const smooth=T.MathUtils.smoothstep

// The stone footprint drives the worn verge, occlusion and planting masks.
export const steps=Array.from({length:13},(_,i)=>{
  const t=i/12
  const x=-129-52*sin(PI*t)+66*t*t+2.5*sin(i*4)
  const z=111-254*t+2*sin(5*i)
  const a=Math.atan2(-163*cos(PI*t)+132*t,254)+.19*sin(i*5.7)
  return [x,z,18-5*t+2*cos(i*2),9+1.6*sin(i*2.8),cos(a),sin(a)]
})
export function pathDistance(x,z){
  let best=12
  for(const [sx,sz,r,w,c,s] of steps){
    const X=x-sx,Z=z-sz
    if(abs(X)>45||abs(Z)>45)continue
    best=min(best,hypot((X*c+Z*s)/r,(Z*c-X*s)/w))
  }
  return best
}
export function brook(x){
  const t=max(0,min(1,(x-54)/140))
  const z=-214+81*t+11*sin(2*PI*t)+5*sin(4*PI*t)
  const y=.16+8.8*(1-t)+2.7*(1-smooth(t,.34,.44))+1.7*(1-smooth(t,.68,.74))
  return {z,y,w:6+5*t+1.6*sin(13*t)}
}
export function bank(x,z){
  if(x<32||x>207||z> -110||z< -240)return 100
  const p=brook(x)
  return hypot(z-p.z,max(54-x,0,x-194))-p.w
}
export function channelBed(x,z,h){
  const d=bank(x,z)
  if(d>8)return h
  const p=brook(x)
  const bed=p.y-4+6*smooth(d,-4,1)
  return T.MathUtils.lerp(bed,h,smooth(d,1,8))
}

export function groundCover({at,branch,blade,leaves,petals,pinPlant,rand,vary,pool,flower}){
  for(const [cx,cz,n,spread] of [[-178,118,13,26],[-199,19,10,24],[-125,-33,6,17],[-100,-99,5,14],[-229,-98,9,24],[89,125,6,18],[54,-166,8,21]]){
    for(let j=0;j<n;j++){
      const x=cx+vary(spread),z=cz+vary(spread)
      if(pathDistance(x,z)>1.5&&pool(x,z)>16&&bank(x,z)>6)flower(x,z,3+rand(4),rand()<.18)
    }
  }
  for(const [cx,cz] of [[-113,96],[-174,18],[-134,-69],[-229,-86],[81,134],[-61,201],[-258,115]]){
    for(let i=0;i<32;i++){
      const x=cx+vary(23),z=cz+vary(25)
      if(pathDistance(x,z)<1.05||pool(x,z)<6)continue
      const p=at(x,z),q=p.clone().add(V(vary(4),7+rand(7),vary(4)))
      branch(leaves,[p,q],[.38,.19],0x53772b,3,2)
      if(i%11){
        for(let j=0;j<3;j++){
          const a=j*PI*2/3+i
          blade(leaves,q,V(cos(a)*5,1.6,sin(a)*5),2.7,0x539542,true)
        }
      }else{
        for(let j=0;j<14;j++){
          const a=j*2.4
          blade(petals,q,V(cos(a)*4,rand(3),sin(a)*4),.78,0xffcc30,true)
        }
      }
      pinPlant(p)
    }
  }
}

export function riverside({stones,at,pool,stone,leaves,branch,blade,pinPlant,rand,vary}){
  // Spring boulders, broken shelves and a fan of gravel at the mouth.
  for(const [x,z,r] of [[49,-219,14],[56,-204,10],[44,-210,8],[96,-176,9],[138,-195,7]])stone(x,z,r,r*.75,r*.84)
  for(let i=0;i<64;i++){
    const x=57+rand(126),p=brook(x)
    const z=p.z+(i%2?-1:1)*(p.w+rand(5))
    const r=1.5+rand(4)
    stone(x,z,r,r*.68,r*.76)
  }
  for(let i=0;i<78;i++){
    const x=195+vary(28),z=-123+vary(30)
    if(pool(x,z)>1)continue
    const r=1.5+rand(3.5)
    // Low-poly gravel set into the sloping bed.
    const p=at(x,z)
    stones.grid(4,6,(t,u)=>[p.clone().add(V(cos(2*PI*u)*sin(t*PI)*r,cos(t*PI)*r*.52,sin(2*PI*u)*sin(t*PI)*r*.71)),
      new T.Color(i%3?0xd1bd95:0x7d9283).multiplyScalar(1-.36*t)])
  }
  for(const [cx,cz] of [[123,-31],[150,58],[283,-79],[187,-134],[103,-171]]){
    for(let i=0;i<17;i++){
      const x=cx+vary(17),z=cz+vary(25)
      if(pool(x,z)<-12||bank(x,z)<0)continue
      const p=at(x,z),h=19+rand(33)
      for(let j=0;j<5;j++)blade(leaves,p,V(vary(12),h*(.42+rand(.52)),vary(13)),1.4,0x739534)
      if(i%3===0){
        const q=p.clone().add(V(vary(5),h+6,vary(4)))
        branch(leaves,[p,q],[.67,.45],0x819237,4,3)
        branch(leaves,[q,q.clone().add(V(0,8,0))],[1.4,1.6,.6],0x95532b,6,3)
      }
      pinPlant(p)
    }
  }
}
