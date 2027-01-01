import {hideaways} from './hollows.js'
import {refuges} from './habitat.js'
import {limestone,tendrils} from './limestone.js'
import {steps,pathDistance,groundCover,channelBed,bank,riverside} from './landscape.js'
import {plantSeasons} from './seasons.js'
import {sow,ferns} from './meadow.js'
import {basin,waterGeometry,channel} from './water.js'
import * as T from 'three'

const {sin, cos, exp, sqrt, hypot, PI, max, min, abs} = Math
const V=(...a)=>new T.Vector3(...a), C=x=>new T.Color(x)
const tau=PI*2, up=V(0,1,0)
const clamp=x=>max(0,min(1,x))
const mix=(a,b,k)=>C(a).lerp(C(b),clamp(k))
const shade=(a,k)=>C(a).multiplyScalar(k)

// Batch by botanical or geological part. Vertex colors travel with the GLB.
class Surface {
  positions=[]; colors=[]; indices=[]
  point(p,c){
    this.positions.push(p.x,p.y,p.z)
    this.colors.push(c.r,c.g,c.b)
    return this.positions.length/3-1
  }
  quad(a,b,c,d){this.indices.push(a,b,d,b,c,d)}
  grid(rows,columns,fn){
    if((rows===134&&columns===320)||(rows===9&&columns===16)||(rows===5&&columns===8)){
      this.patches??=[]
      this.patches.push([this.indices.length,this.positions.length/3,rows,columns])
    }
    const w=columns+1
    for(let i=0;i<=rows;i++) for(let j=0;j<=columns;j++){
      const k=this.point(...fn(i/rows,j/columns,i,j))
      if(i&&j)this.quad(k-w-1,k-w,k,k-1)
    }
  }
  add(parent,name,options={}){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setIndex(this.indices)
    if(this.patches)g.patches=this.patches
    g.computeVertexNormals()
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({
      side:T.DoubleSide, vertexColors:true, roughness:.92,...options
    }))
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
}

export function buildIsland(){
  let seed=1298
  const rand=(s=1)=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)*s
  const vary=s=>rand(2*s)-s
  const island=new T.Group()
  island.name='Cozy Days'
  const ground=new Surface(), cliff=new Surface(), stones=new Surface()
  const grass=new Surface(), wood=new Surface(), foliage=new Surface()
  const leaves=new Surface(), petals=new Surface(), vines=new Surface()
  const pond=new Surface()
  const rim=a=>338+4*sin(3*a)+3*sin(7*a+.6)+2*cos(12*a)
  const edge=(x,z)=>rim(Math.atan2(z,x))-hypot(x,z)
  const pool=(x,z)=>basin(x,z,edge(x,z))
  const hill=(x,z)=>exp(-(((x+205)/150)**2+((z+173)/170)**2))
  const height=(x,z)=>{
    const d=pool(x,z)
    const h=10+79*hill(x,z)+4*sin(.031*x+.011*z)+3*cos(z*.05)+2*sin(.056*x-.073*z)
    const shelf=exp(-(((x-196)/31)**2+((z+122)/26)**2))
    const terrain=min(h,d*.68*(1-.66*shelf))+.45*sin(x*.26+z*.33)
    return channelBed(x,z,terrain)
  }
  const at=(x,z,h=0)=>V(x,height(x,z)+h,z)
  const rocks=[]
  const meadow=(x,z)=>{
    const light=.5+.24*sin(x*.056+z*.044)+.17*cos(x*.09-z*.037)+.12*sin(z*.13)
    const rootDist=hypot(x+194,z+143)
    const bare=clamp((42+7*sin(.24*x)-rootDist)/23)
    const wear=1-T.MathUtils.smoothstep(pathDistance(x,z),.88,1.62+.19*cos(x*.34))
    return mix(0x668730,0xc0d73d,light)
      .lerp(C(0x476928),clamp(1-rootDist/106))
      .lerp(C(0x856142),bare).lerp(C(0x947044),wear*.82)
      .lerp(C(0x767051),1-T.MathUtils.smoothstep(bank(x,z),-2,6)).multiplyScalar(.62+.51*clamp(edge(x,z)/21))
  }
  ground.grid(134,320,(t,u)=>{
    const a=tau*u, r=rim(a)*t, x=r*cos(a),z=r*sin(a)
    return [at(x,z),pool(x,z)<0?mix(0x22717a,0xd7cf9e,1+pool(x,z)/49):meadow(x,z)]
  })
  const wall=limestone(cliff,rim,height)
  function stone(x,z,r,h,w,lift=0){
    if(h>5&&pool(x,z)>1)rocks.push([x,z,r])
    const y=height(x,z)+lift, phase=rand(tau)
    stones.grid(9,16,(t,u)=>{
      const a=u*tau,l=PI*t,s=sin(l)*(1+.075*sin(3*a+phase)+.04*cos(6*a+l))
      return [V(x+r*s*cos(a),y+h*(cos(l)+s*.18*sin(a+phase)),z+w*s*sin(a)),
        mix(0x9f9291,0xfff6e7,.56+.4*cos(l)+vary(.09))]
    })
  }
  for(const [i,[x,z,r,w,c,s]] of steps.entries()){
    const y=height(x,z),slopeX=(height(x+9,z)-height(x-9,z))/18,slopeZ=(height(x,z+7)-height(x,z-7))/14
    stones.grid(9,16,(t,u)=>{
      const a=u*tau,l=PI*t
      const k=sin(l)**.58*(1+.1*cos(3*a+i)+.045*sin(7*a+i))
      const X=r*k*cos(a),Z=w*k*sin(a),dx=X*c-Z*s,dz=X*s+Z*c
      const top=Math.tanh(2.55*cos(l))*4.8
      const tint=mix(0x887668,0xf4e5cc,.58+.29*cos(l)+.09*cos(i*5)+vary(.048))
      tint.lerp(C(0x596b2d),clamp((k-.78)*3)*(.5+.48*sin(i+a*2)))
      return [V(x+dx,y+.84*(dx*slopeX+dz*slopeZ)+top-1+.47*sin(i*4+X*.21),z+dz),tint]
    })
  }
  for(let i=0;i<85;i++){
    const a=rand(tau),r=305+vary(17),x=cos(a)*r,z=sin(a)*r
    if(pool(x,z)>3&&abs(x-266)>17&&sin(a*7)+.8*cos(a*11)>-.34)stone(x,z,9+rand(16),5+rand(11),14)
  }
  for(const [x,z,r] of [[-255,-147,25],[-222,-62,17],[135,288,36],[245,-186,23],[-290,32,23]])stone(x,z,r,r*.55,r*.75)

  const finishGrass=sow({grass,at,rim,height,pool,meadow,rand,vary,steps,rocks})
  // Independent botanical seeds keep the silhouette stable as ground density changes.
  seed=108963665
  const barkCoords=[], crownBases=[]
  function branch(batch,path,radii,color,sides=9,segments=12){
    const line=new T.CatmullRomCurve3(path)
    const frames=line.computeFrenetFrames(segments,false)
    const pts=line.getSpacedPoints(segments)
    const length=line.getLength()
    batch.grid(segments,sides,(t,u,i)=>{
      if(batch===wood)barkCoords.push(u,t*length,radii[0])
      const a=u*tau,b=t*(radii.length-1),j=Math.floor(b)
      const r=(radii[j]+((radii[j+1]??radii[j])-radii[j])*(b-j))*(1+.1*cos(a*5+t*4)+.05*sin(a*9+t*8))
      return [pts[i].clone().addScaledVector(frames.normals[i],cos(a)*r).addScaledVector(frames.binormals[i],sin(a)*r),
        shade(color,.82+.31*sin(a*5+t*4)+.16*cos(a*9+t*8)+vary(.12))]
    })
  }
  // Creased, two-sided lanceolate leaf or rounded petal
  function blade(batch,p,d,w,c,round=false){
    c=C(c)
    const side=V().crossVectors(d,abs(d.y)>.98*d.length()?V(1,0,0):up).setLength(w)
    const q=p.clone().addScaledVector(d,round?.64:.48)
    const k=batch.point(p,shade(c,round?.8:.44))
    batch.point(q.clone().sub(side),c)
    batch.point(q.clone().add(V(0,w*.46,0)),shade(c,1.16))
    batch.point(q.clone().add(side),c)
    batch.point(p.clone().add(d),shade(c,1.2))
    batch.indices.push(k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+2,k+4,k+3)
  }
  const bark=0x795e47, root=at(-194,-143,-4)
  const local=(x,y,z)=>root.clone().add(V(.88*x,y,z))
  const scaffolds=[]
  function attach(p){
    let best=p,dist=Infinity
    for(const path of scaffolds)for(const q of path){
      if(q.distanceToSquared(p)<dist){dist=q.distanceToSquared(p);best=q}
    }
    return best.clone()
  }
  function limb(points,widths){
    const path=points.map(p=>local(...p))
    if(scaffolds.length)path[0]=attach(path[0])
    branch(wood,path,widths,bark,26,32)
    scaffolds.push(new T.CatmullRomCurve3(path).getSpacedPoints(32))
  }
  for(let i=0;i<10;i++){
    const a=i*tau/10+.18*sin(i*9)
    branch(wood,[local(0,36,0),local(cos(a)*16,9,sin(a)*16),at(root.x+33*cos(a+.2),root.z+33*sin(a+.2),3),at(root.x+(56+12*cos(i))*cos(a),root.z+(56+12*cos(i))*sin(a),-5)],[10,9,5,.4],bark)
  }
  limb([[0,0,0],[-8,30,2],[12,71,8],[8,101,2],[34,137,0],[39,176,-6],[68,210,-8],[77,245,-16]],[23,17,15,12,9,6,4,1])
  limb([[8,57,6],[46,84,4],[79,107,13],[115,112,9],[150,137,2],[206,150,-8]],[13,11,8,6,4,1])
  limb([[13,78,5],[-15,108,1],[-59,123,-6],[-96,150,-10],[-130,153,5]],[10,8,6,3,1])
  limb([[36,149,0],[14,179,4],[-20,188,12],[-52,213,12]],[7,5,3,1])
  // Short shoots share their centreline with leaf bases. Each petiole
  // continues into the midrib, including when the tip twists in the wind.
  function tuft(p,size){
    const hue=rand(),depth=clamp(.53+p.z*.0024+(p.y-240)*.003)
    for(let i=0;i<10;i++){
      const a=i*2.4+vary(.34),len=size*(.68+rand(.64))
      const d=V(cos(a),vary(1.05)+.25,1.25*sin(a)).setLength(len)
      const end=p.clone().add(d)
      const path=[p,p.clone().addScaledVector(d,.5).add(V(0,2,0)),end]
      branch(wood,path,[.54,.14],bark,3,5)
      const sites=new T.CatmullRomCurve3(path).getSpacedPoints(5)
      for(let j=1;j<=5;j++)for(const side of [-1,1]){
        const q=sites[j],b=a+side*(.96+vary(.32))
        const leafDir=V(cos(b),vary(.54)+.31,sin(b)).setLength(8.5+rand(7))
        const c=mix(0x1c5823,0xdde939,.04+.29*d.y/len+.28*hue+.055*j+.26*depth+vary(.14))
        for(let k=0;k<5;k++)crownBases.push(q.x,q.y,q.z)
        blade(foliage,q,leafDir,2.28+rand(2.06),c)
      }
    }
  }
  const buds=[]
  function fork(p,d,r,n){
    const q=p.clone().add(d)
    q.x=max(-332+vary(7),min(89+vary(12),q.x))
    branch(wood,[p,p.clone().addScaledVector(d,.55).add(V(vary(7),vary(6),vary(7))),q],[r,r*.68,r*.39],bark,6,5)
    if(n===0){buds.push(q);return}
    for(const sign of [-1,1]){
      const v=d.clone().multiplyScalar(.61).add(V(sign*(10+rand(12)),vary(20),vary(32)))
      fork(q,v,r*.59,n-1)
    }
  }
  for(const [x,y,z,X,Y,Z] of [
    [-59,123,-6,-55,-6,44],[-96,150,-10,-29,15,-12],[-15,108,1,-8,32,-61],
    [14,179,4,-36,31,0],[-20,188,12,-28,16,50],[39,176,-6,14,33,-54],
    [68,210,-8,-4,34,-4],[77,245,-16,-13,12,24],[39,176,-6,49,29,47],
    [34,137,0,57,26,-59],[79,107,13,17,26,61],[115,112,9,56,5,32],
    [150,137,2,41,21,-39],[206,150,-8,18,-15,38],[206,150,-8,12,13,-7],
    [46,84,4,35,13,-69],[8,101,2,-30,18,66],[68,210,-8,32,7,-28]
  ])fork(attach(local(x,y,z)),V(X,Y,Z),4,3)
  for(const p of buds)tuft(p,18+rand(11))
  const stub=attach(local(6,85,3))
  branch(wood,[stub,stub.clone().add(V(-8,4,10)),stub.clone().add(V(-11,8,16))],[6,4,1.1],bark,11,6)
  for(const [x,y,z,r] of [[11,54,14,6],[5,91,-7,4],[-51,122,1,3]]){
    const p=attach(local(x,y,z))
    branch(wood,[p,p.clone().add(V(-r,r*.82,r*2)),p.clone().add(V(-r*1.5,r*1.64,r*3.3))],[r*1.4,r*.86,r*.67],0x69492f,11,8)
  }
  seed=3319006779

  // Each flower bends around its own root. Retain flower centres for pollinators.
  const anchors=new Map([[leaves,[]],[petals,[]]])
  const blooms=[]
  const lifetimes=new Map([[leaves,[]],[petals,[]]])
  function pinPlant(p,kind=0){
    for(const [part,roots] of anchors){
      while(roots.length<part.positions.length){roots.push(p.x,p.y,p.z);lifetimes.get(part).push(kind)}
    }
  }
  function flower(x,z,size,pink){
    const p=at(x,z), q=p.clone().add(V(vary(6),size*2.4+rand(9),vary(5)))
    branch(leaves,[p,p.clone().lerp(q,.55).add(V(2,0,0)),q],[.72,.41],0x648823,4,3)
    for(let j=0;j<7;j++){
      const a=j*2.4
      blade(leaves,p,V(cos(a)*size*1.55,rand(14)+4,sin(a)*size*1.55),size*.31,mix(0x367022,0x9caf27,rand()))
    }
    const tilt=.4+rand(.85)
    for(let j=0;j<10;j++){
      const a=j*tau/10, d=V(cos(a),.25+vary(.14),sin(a)).multiplyScalar(size).applyAxisAngle(V(1,0,0),tilt)
      blade(petals,q,d,size*.23,pink?0xffa9b6:0xfffdf5,true)
    }
    petals.grid(4,7,(t,u)=>[q.clone().add(V(cos(u*tau)*sin(PI*t),cos(t*PI),sin(u*tau)*sin(PI*t)).multiplyScalar(size*.235)),C(0xffb413)])
    const perennial=blooms.length%4===0
    blooms.push({root:p,head:q,perennial})
    pinPlant(p,perennial?0:1)
  }
  for(const [cx,cz,s,count] of [[-239,213,13,36],[-176,277,10,25],[-292,-68,9,32],[-137,-272,7,28],[112,291,9,55],[206,-230,10,46],[-321,42,9,20],[0,331,6,13]]){
    for(let i=0;i<count;i++){
      const x=cx+vary(43),z=cz+vary(25)
      if(edge(x,z)>3&&pool(x,z)>0)flower(x,z,s*(.44+rand(.7)),cx>0&&rand()<.48)
    }
    if(cx>0)for(let i=0;i<4;i++){
      const p=at(cx+vary(26),cz-14+vary(9)),h=48+rand(30)
      branch(leaves,[p,p.clone().add(V(0,h,0))],[1,.3],0x5b8724,5,2)
      for(let j=0;j<76;j++){
        const a=j*2.4,t=j/76
        blade(petals,p.clone().add(V(0,h*(.4+.6*t),0)),V(cos(a)*(8-6*t),6,sin(a)*(8-6*t)),2.4,mix(0x8744ae,0xffc2ee,t+vary(.3)),true)
      }
      pinPlant(p,2)
    }
  }
  for(let i=0;i<148;i++){
    const a=rand(tau),r=rim(a)-rand(24),x=cos(a)*r,z=sin(a)*r
    if(bank(x,z)>5&&pool(x,z)>2&&cos(9*a)+sin(6*a)>-.35)flower(x,z,3+rand(4),false)
  }
  for(let i=0;i<17;i++){
    const a=rand(tau),r=rim(a),p=at(r*cos(a),r*sin(a),3)
    if(pool(p.x,p.z)<10)continue
    const h=39+rand(72)
    const path=Array.from({length:16},(_,j)=>p.clone().add(V(15*cos(a)+3*sin(j),-h*j/15,15*sin(a))))
    branch(vines,[p,...path],[1.4,.26],0x66832e,4,18)
    path.forEach((q,j)=>{
      for(let k=0;k<4;k++)blade(vines,q,V(vary(13),-rand(11),vary(12)),4-j*.17,mix(0x43721b,0xbbcc3c,rand()))
    })
  }
  // Triangulate the water at the zero contour of the meadow
  for(let i=0;i<16;i++){
    const z=-114+i*19+7*sin(i*1.65),x=sqrt((324+4*sin(i*2.6))**2-z*z)
    if(abs(channel(x,z))>.101)stone(x,z,9+rand(6),5+rand(5),(12+rand(6))*(.72+.42*cos(i*1.35)))
  }
  for(let i=0;i<12;i++)flower(-232+vary(33),236+vary(18),10+rand(6),false)
  groundCover({at,branch,blade,leaves,petals,pinPlant,rand,vary,pool,flower})
  riverside({stones,at,pool,stone,leaves,branch,blade,pinPlant,rand,vary})
  ferns({rocks,at,pool,edge,rand,vary,branch,blade,leaves,pinPlant})
  waterGeometry({island,Surface,pond,rim,edge,pool,height,stone,rand,vary})
  // Static contact occlusion follows footprints only. Directional shadows
  // are cast by the moving light, independent of this short-range falloff.
  const contacts=[...rocks.map(([x,z,r])=>[x,z,r,r]),[-194,-143,34,28],
    ...steps]
  for(let k=0;k<ground.positions.length;k+=3){
    const x=ground.positions[k],z=ground.positions[k+2]
    let occlusion=0
    for(const [cx,cz,rx,rz,c=1,s=0] of contacts){
      if(abs(cx-x)>rx*1.7||abs(cz-z)>rz*1.7)continue
      occlusion=max(occlusion,clamp(1.55-hypot(((x-cx)*c+(z-cz)*s)/rx,((z-cz)*c-(x-cx)*s)/rz)))
    }
    for(let j=0;j<3;j++)ground.colors[k+j]*=1-.53*occlusion
  }
  ground.add(island,'Meadow')
  const shell=cliff.add(island,'Limestone').geometry
  // Weld the angular seam and the rounded base before averaging normals.
  const stride=321,base=shell.attributes.position.count-stride
  const index=shell.index.array
  for(let i=0;i<index.length;i++){
    if(index[i]>=base)index[i]=base
    else if(index[i]%stride===stride-1)index[i]-=stride-1
  }
  shell.computeVertexNormals()
  stones.add(island,'Pebbles and stepping stones')
  finishGrass(grass.add(island,'Grass'))
  // Preserve the trunk silhouette while keeping the crown clear of the date
  for(const part of [wood,foliage,{positions:crownBases}]){
    const coords=part.positions
    for(let i=0;i<coords.length;i+=3){
      coords[i+1]-=max(0,coords[i+1]-255)*.32
      coords[i]=coords[i]+max(0,-coords[i]-225)*.18
      if(part.colors&&coords[i+1]>220)part.colors[i+1]*=1.13
    }
  }
  wood.add(island,'Tree').geometry.setAttribute('barkCoords',new T.Float32BufferAttribute(barkCoords,3))
  foliage.add(island,'Crown').geometry.setAttribute('rootPoint',new T.Float32BufferAttribute(crownBases,3))
  for(const [part,roots] of anchors){
    const mesh=part.add(island,part===leaves?'Herbs':'Daisies and lupines')
    mesh.geometry.setAttribute('flowerKind',new T.Float32BufferAttribute(lifetimes.get(part),1))
    mesh.geometry.setAttribute('rootPoint',new T.Float32BufferAttribute(roots,3))
  }
  Object.defineProperty(island,'blooms',{value:blooms})
  Object.defineProperty(island,'terrain',{value:{height,rim,pool,steps}})
  plantSeasons({Surface,island,crownBases,rocks,at,pool,edge,rand,vary,blade,branch,steps})
  tendrils({Surface,island,wall,branch,blade,vines,at,rim})
  vines.add(island,'Trailing ivy')
  refuges({island,Surface,branch,fork:attach(local(79,107,13))})
  hideaways({Surface,island,wall,at,branch,blade})
  return island
}
