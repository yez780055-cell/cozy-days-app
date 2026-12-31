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
  const pond=new Surface(), falls=new Surface(), foam=new Surface()
  const rim=a=>338+4*sin(3*a)+3*sin(7*a+.6)+2*cos(12*a)
  const edge=(x,z)=>rim(Math.atan2(z,x))-hypot(x,z)
  const pool=(x,z)=>min(max(hypot((x-229-33*sin(z*.015))*1.05,(z-16)*.54)-91,16-edge(x,z)),
    hypot((x-266)*1.3,(z-156)*.42)-29)
  const hill=(x,z)=>exp(-(((x+205)/150)**2+((z+173)/170)**2))
  const height=(x,z)=>{
    const d=pool(x,z)
    const h=10+79*hill(x,z)+4*sin(.031*x+.011*z)+3*cos(z*.05)+2*sin(.056*x-.073*z)
    return min(h,d*.68)+.45*sin(x*.26+z*.33)
  }
  const at=(x,z,h=0)=>V(x,height(x,z)+h,z)
  const meadow=(x,z)=>{
    const light=.5+.24*sin(x*.056+z*.044)+.17*cos(x*.09-z*.037)+.12*sin(z*.13)
    const v=z-.64*x
    const shadow=exp(-(((v-40)/111)**2+((x+92)/184)**2))*
      clamp(.73+.26*sin(.046*x+.07*z)+.15*cos(z*.12-x*.083)+.07*cos(x*.35+z*.17))
    return mix(0x5d8a21,0xc0d73d,light).lerp(C(0x375b22),shadow).multiplyScalar((.51+.69*clamp(edge(x,z)/21))*(1-.55*shadow))
  }
  ground.grid(134,320,(t,u)=>{
    const a=tau*u, r=rim(a)*t, x=r*cos(a),z=r*sin(a)
    return [at(x,z),pool(x,z)<0?C(0x62bfb8):meadow(x,z)]
  })
  // Shelves of limestone taper to an offset keel
  const layers=[[1,0],[.997,22],[.93,38],[.81,64],[.64,95],[.5,118],[.31,159],[.18,185],[0,235]]
  for(let i=1;i<layers.length;i++){
    const [r0,y0]=layers[i-1], [r1,y1]=layers[i]
    cliff.grid(10,240,(t,u)=>{
      const a=u*tau, f=r0+(r1-r0)*t
      const layer=i-1+t
      const r=rim(a)*f+(9+6*cos(a*9+i))*sin(t*PI)+f*(1-f)*(49*cos(5*a+layer*.45)+31*sin(8*a))
      const y=height(cos(a)*rim(a),sin(a)*rim(a))*f**4-y0-(y1-y0)*t+
        (1-f)*19*sin(4*a+layer*.3)*min(1,5*f)+(5*sin(13*a+layer)+2*cos(24*a+layer*3))*f*min(layer,1)+12*sin(6*a+layer*.4)*f*(1-f)*4
      const rock=mix(0xaaa3ac,0xfff8f2,.3+.61*sin(PI*t)+.09*cos(a*17+t*4))
      return [V(r*cos(a)-43*(1-f),y,r*sin(a)+70*(1-f)),rock]
    })
  }
  function stone(x,z,r,h,w){
    const y=height(x,z), phase=rand(tau)
    stones.grid(9,16,(t,u)=>{
      const a=u*tau,l=PI*t,s=sin(l)*(1+.075*sin(3*a+phase)+.04*cos(6*a+l))
      return [V(x+r*s*cos(a),y+h*(cos(l)+s*.18*sin(a+phase)),z+w*s*sin(a)),
        mix(0x9f9291,0xfff6e7,.56+.4*cos(l)+vary(.09))]
    })
  }
  const steps=[]
  for(let i=0;i<13;i++){
    const t=i/12,x=-145-42*sin(PI*t)+146*t**2,z=84-256*t
    steps.push([x,z])
    stone(x,z,21-t*7,4,10-t*2)
  }
  for(let i=0;i<85;i++){
    const a=rand(tau),r=305+vary(17),x=cos(a)*r,z=sin(a)*r
    if(pool(x,z)>-5&&abs(x-266)>17)stone(x,z,9+rand(16),5+rand(11),14)
  }
  for(const [x,z,r] of [[-255,-147,25],[-222,-62,17],[135,288,36],[245,-186,23],[-290,32,23]])stone(x,z,r,r*.55,r*.75)

  // Blades with a dark root and translucent-looking sunlit tip
  for(let i=0;i<94000;i++){
    const a=rand(tau),r=sqrt(rand())*rim(a),x=r*cos(a),z=r*sin(a)
    if(pool(x,z)<1||steps.some(([sx,sz],j)=>((x-sx)/(20-j*.55))**2+((z-sz)/9)**2<1))continue
    const p=at(x,z,-1),l=3+rand(6),w=.5+rand(.93),b=rand(tau)
    const c=meadow(x,z).multiplyScalar(.73+rand(.55))
    const k=grass.point(p.clone().add(V(-w*cos(b),0,-w*sin(b))),shade(c,.58))
    grass.point(p.clone().add(V(w*cos(b),0,w*sin(b))),c)
    grass.point(p.add(V(2+vary(3),l,vary(4))),mix(c,0xf5ff77,rand(.75)))
    grass.indices.push(k,k+1,k+2)
  }

  function branch(batch,path,radii,color,sides=9,segments=12){
    const line=new T.CatmullRomCurve3(path)
    const frames=line.computeFrenetFrames(segments,false)
    const pts=line.getSpacedPoints(segments)
    batch.grid(segments,sides,(t,u,i)=>{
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
  const limb=(points,widths)=>branch(wood,points.map(p=>local(...p)),widths,bark,22,25)
  for(let i=0;i<10;i++){
    const a=i*tau/10
    branch(wood,[local(0,36,0),local(cos(a)*16,9,sin(a)*16),at(root.x+33*cos(a+.2),root.z+33*sin(a+.2),3),at(root.x+61*cos(a),root.z+61*sin(a),-3)],[10,9,5,.4],bark)
  }
  limb([[0,0,0],[-8,30,2],[12,71,8],[8,101,2],[34,137,0],[39,176,-6],[68,210,-8],[77,245,-16]],[23,17,15,12,9,6,4,1])
  limb([[8,57,6],[46,84,4],[79,107,13],[115,112,9],[150,137,2],[206,150,-8]],[13,11,8,6,4,1])
  limb([[13,78,5],[-15,108,1],[-59,123,-6],[-96,150,-10],[-130,153,5]],[10,8,6,3,1])
  limb([[36,149,0],[14,179,4],[-20,188,12],[-52,213,12]],[7,5,3,1])
  function tuft(p,size){
    const hue=rand()
    for(let i=0;i<115;i++){
      const a=rand(tau),r=sqrt(rand()),y=vary(1)*sqrt(1-r*r)
      const q=p.clone().add(V(cos(a)*r*size,y*size*.79,sin(a)*r*size))
      const c=mix(0x276326,0xcada30,.45+.34*y+.19*hue+vary(.23))
      blade(foliage,q,V(vary(8),vary(6)+2,vary(8)),1.6+rand(1.6),c)
    }
  }
  function fork(p,d,r,n){
    const q=p.clone().add(d)
    q.x=max(-332+vary(7),min(89+vary(12),q.x))
    branch(wood,[p,p.clone().addScaledVector(d,.55).add(V(vary(7),vary(6),vary(7))),q],[r,r*.68,r*.39],bark,6,5)
    if(n===0){tuft(q,17+rand(12));return}
    for(const sign of [-1,1]){
      const v=d.clone().multiplyScalar(.61).add(V(sign*(10+rand(12)),vary(16),vary(25)))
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
  ])fork(local(x,y,z),V(X,Y,Z),4,3)

  // Each flower bends around its own root. Retain flower centres for pollinators.
  const anchors=new Map([[leaves,[]],[petals,[]]])
  const blooms=[]
  function pinPlant(p){
    for(const [part,roots] of anchors){
      while(roots.length<part.positions.length)roots.push(p.x,p.y,p.z)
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
    blooms.push({root:p,head:q})
    pinPlant(p)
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
      pinPlant(p)
    }
  }
  for(let i=0;i<230;i++){
    const a=rand(tau),r=rim(a)-rand(24),x=cos(a)*r,z=sin(a)*r
    if(pool(x,z)>2)flower(x,z,3+rand(4),false)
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
    const z=-114+i*19,x=sqrt(326**2-z*z)
    stone(x,z,9+rand(6),5+rand(5),12+rand(6))
  }
  for(let i=0;i<12;i++)flower(-232+vary(33),236+vary(18),10+rand(6),false)
  const grid=new Map()
  function waterPoint(x,z){
    const id=x*1000+z
    if(!grid.has(id)){
      const wave=sin(.059*x+.31*z+sin(.09*x)+cos(z*.13))+cos(.14*x-.42*z+sin(.1*z+.06*x))
      const c=mix(0x138b9b,0x8aefed,.34+.07*wave+.27*sin(z*.015)+vary(.028)+.28*exp(-((wave-1.76)**2)*19))
      grid.set(id,pond.point(V(x,.04*wave,z),c))
    }
    return grid.get(id)
  }
  for(let x=120;x<350;x+=2)for(let z=-164;z<238;z+=2){
    if(pool(x,z)>3||edge(x,z)<-1)continue
    pond.quad(waterPoint(x,z),waterPoint(x,z+2),waterPoint(x+2,z+2),waterPoint(x+2,z))
  }
  for(let i=0;i<38;i++){
    const x=267+vary(11),h=86+rand(42)
    let z=sqrt(338**2-x*x)
    while(edge(x,z)>0)z++
    while(edge(x,z)<0)z--
    falls.grid(15,2,(t,u)=>{
      const drop=max(0,(t-.25)/.75)
      const p=V(x+(u-.5)*3+8*drop,.65-h*drop*drop,z-22+min(t*4,1)*25+26*drop)
      return [p,mix(0x39b1d1,0xfaffff,.19+.63*t+vary(.31))]
    })
    for(let j=0;j<8;j++){
      const p=V(x+6+vary(8),-h+vary(13),z+25+vary(11))
      blade(foam,p,V(.7,rand(4),1),.8,C(0xffffff))
    }
  }
  ground.add(island,'Meadow')
  cliff.add(island,'Limestone')
  stones.add(island,'Pebbles and stepping stones')
  grass.add(island,'Grass').castShadow=false
  // Preserve the trunk silhouette while keeping the crown clear of the date
  for(const part of [wood,foliage]){
    const coords=part.positions
    for(let i=0;i<coords.length;i+=3){
      coords[i+1]-=max(0,coords[i+1]-255)*.32
      coords[i]=coords[i]+max(0,-coords[i]-225)*.18
      if(coords[i+1]>220)part.colors[i+1]*=1.13
    }
  }
  wood.add(island,'Tree')
  foliage.add(island,'Crown')
  for(const [part,roots] of anchors){
    const mesh=part.add(island,part===leaves?'Herbs':'Daisies and lupines')
    mesh.geometry.setAttribute('rootPoint',new T.Float32BufferAttribute(roots,3))
  }
  Object.defineProperty(island,'blooms',{value:blooms})
  vines.add(island,'Trailing ivy')
  pond.add(island,'Spring',{roughness:.24}).castShadow=false
  falls.add(island,'Cascade',{transparent:true,opacity:.52,depthWrite:false}).castShadow=false
  foam.add(island,'Spray')
  return island
}
