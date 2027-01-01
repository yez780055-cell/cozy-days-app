import * as T from 'three'

const {PI,sin,cos}=Math
const vec=(...p)=>new T.Vector3(...p)
const color=c=>new T.Color(c)
const radial=(a,r,y)=>vec(cos(a)*r,y,sin(a)*r)

// A batch per habitat. Each plant has its own local origin and bud-break date.
export function plantSeasons({Surface,island,crownBases,rocks,at,pool,edge,rand,vary,blade,branch,steps}){
  function habitat(name,season,mode='stem'){
    const part=new Surface(),roots=[],dates=[]
    function plant(root,grow){
      grow(root)
      const start=rand(.52)
      while(roots.length<part.positions.length){
        roots.push(root.x,root.y,root.z)
        dates.push(start)
      }
    }
    function oval(p,w,h,d,c){
      part.grid(5,8,(t,s)=>{
        const a=2*PI*s,b=t*PI
        return [p.clone().add(vec(w*sin(b)*cos(a),h*cos(b),d*sin(b)*sin(a))),color(c).multiplyScalar(1.07-.38*t)]
      })
    }
    function rosette(p,r,c,n=6,lift=.45){
      for(let j=0;j<n;j++)blade(part,p,radial(j*2*PI/n,r,r*(lift+vary(.14))),r*.4,c,true)
      oval(p.clone().add(vec(0,r*.19,0)),r*.24,r*.24,r*.24,0xffc346)
    }
    function stem(p,h,reed=false){
      const q=p.clone().add(vec(vary(reed?12:4),h,vary(4)))
      branch(part,[p,q],reed?[.7,.24]:[.84,.39],reed?0xaf7326:0x679339,4,2)
      return q
    }
    function finish(){
      const mesh=part.add(island,name)
      mesh.geometry.setAttribute('rootPoint',new T.Float32BufferAttribute(roots,3))
      mesh.geometry.setAttribute('startAt',new T.Float32BufferAttribute(dates,1))
      mesh.userData={season,mode}
      return mesh
    }
    return {part,plant,oval,rosette,stem,finish}
  }
  function patch(batch,x,z,count,r,fn){
    for(let i=0;i<count;i++){
      const X=x+vary(r),Z=z+vary(r)
      if(edge(X,Z)>3&&pool(X,Z)>1)batch.plant(at(X,Z),fn)
    }
  }
  const flowers=habitat('Orchard blossom',0,'branch')
  for(let i=0;i<crownBases.length;i+=15*19){
    const p=vec(...crownBases.slice(i,i+3))
    flowers.plant(p,()=>flowers.rosette(p,5+rand(4),rand()<.45?0xffefef:0xffabc9,5))
  }
  flowers.finish()
  const bulbs=habitat('Spring crocus',0)
  for(const [x,z] of [[-108,277],[172,-90],[-260,28]])patch(bulbs,x,z,26,32,p=>{
    const q=bulbs.stem(p,12+rand(13))
    bulbs.rosette(q,6,rand()<.5?0xaa79ed:0xffd358,6,1.25)
    for(let j=0;j<4;j++)blade(bulbs.part,p,radial(j*1.57,9,14),1.6,0x609331)
  })
  bulbs.finish()

  const water=habitat('Water lilies',1,'float')
  for(const [x,z,r] of [[181,-36,20],[211,-75,13],[197,-14,15],[263,46,18],[288,63,13],[244,70,14],[278,100,10]]){
    water.plant(vec(x,1,z),p=>{
      water.part.grid(3,22,(t,s)=>{
        const a=s*5.82+x
        return [p.clone().add(radial(a,r*t,t*t*(1.15+.55*cos(a*7)))),color(0x488d45).multiplyScalar(.65+t*.8)]
      })
      if(r>14){
        water.rosette(p.clone().add(vec(0,1,0)),r*.68,0xf591b0,11,.42)
        water.rosette(p.clone().add(vec(0,2,0)),r*.44,0xffe4f3,8,1.15)
      }
    })
  }
  water.finish()
  const bush=habitat('Blue hydrangea',1)
  for(const [x,z] of [[-234,174],[102,277],[136,-245],[-302,-62]])patch(bush,x,z,9,22,p=>{
    const q=bush.stem(p,19+rand(24))
    for(let j=0;j<7;j++)blade(bush.part,p,radial(j*2.4,18,10+rand(15)),7,0x327846,true)
    for(let j=0;j<22;j++){
      const y=j/22
      const centre=q.clone().add(radial(j*2.4,13*Math.sqrt(1-y*y),13*y))
      for(let k=0;k<4;k++)blade(bush.part,centre,radial(k*PI/2,5,2+vary(2)),2.8,rand()<.6?0x7d9cfd:0xb8baff,true)
    }
  })
  bush.finish()

  const meadow=habitat('Silver grass and asters',2)
  for(const [x,z] of [[-276,84],[75,294],[132,-121],[-46,-298],[-178,224]])patch(meadow,x,z,22,25,p=>{
    const tall=rand()<.5,q=meadow.stem(p,tall?26+rand(28):17+rand(15),true)
    for(let k=0;k<5;k++)blade(meadow.part,p,radial(k*2.4,12,18+rand(11)),1.3,0xc89741)
    if(tall){
      for(let j=0;j<15;j++)blade(meadow.part,q.clone().add(vec(j*.62,j,0)),radial(j*2.4,5,9),2.3,0xffe5b4)
    }else meadow.rosette(q,10,rand()<.5?0xc35436:0xffb22e,14)
  })
  meadow.finish()
  const litter=habitat('Leaf litter and mushrooms',2,'ground')
  for(let i=0;i<540;i++){
    const p=at(-154+vary(161),-78+vary(199),3.5)
    if(edge(p.x,p.z)<6)continue
    litter.plant(p,()=>{
      const a=rand(6.28)
      for(let j=-1;j<=1;j++)blade(litter.part,p,radial(a+j*.7,5+rand(6),vary(1.5)),2.2,i%2?0xc95412:0xf3a527)
    })
  }
  for(const [x,z] of [[-230,-104],[-127,-130],[155,263]])patch(litter,x,z,7,14,p=>{
    const h=6+rand(10)
    litter.oval(p.clone().add(vec(0,h*.44,0)),2,h*.6,2,0xffefce)
    litter.oval(p.clone().add(vec(0,h,0)),h*.69,h*.42,h*.69,0xb74f28)
  })
  litter.finish()

  const winter=habitat('Winter holly',3)
  for(const [x,z] of [[-185,248],[126,281],[-279,-2],[173,-199]])patch(winter,x,z,12,21,p=>{
    const q=winter.stem(p,16+rand(18))
    for(let j=0;j<6;j++){
      blade(winter.part,p,radial(j*2.4,13,rand(16)+9),4.1,0x195737)
      winter.oval(q.clone().add(radial(j*2.4,4,vary(3))),2.7,3,2.7,0xde2533)
    }
  })
  winter.finish()
  const caps=habitat('Snow pillows',3,'ground')
  for(const [x,z,r] of rocks){
    if(r<11)continue
    const p=at(x,z,r*.45)
    caps.plant(p,()=>caps.oval(p,r*.98,r*.46,r*.85,0xf7fbff))
  }
  for(const [x,z,r,w,c,s] of steps){
    const p=at(x+s*3,z-c*3,3)
    caps.plant(p,()=>caps.oval(p,13,3,6,0xf7fbff))
  }
  for(let j=0;j<18;j++){
    const a=.66+(j%2?1:-1)*(.067+rand(.066))
    const p=at(341*cos(a),341*sin(a),-7)
    caps.plant(p,()=>branch(caps.part,[p,p.clone().add(vec(0,-22-rand(40),0))],[4,.08],0xbce9ff,6,4))
  }
  caps.finish()
  // Revisit the same south-facing patch throughout the year.
  for(const [season,name] of ['Bluebells','Lavender','Cosmos','Snowdrops'].entries()){
    const bed=habitat(name,season)
    for(const [x,z,n] of [[-101,255,8],[-71,235,11],[-49,254,6]]){
      patch(bed,x,z,n,13,p=>{
        const h=[20,35,31,15][season]+rand(11)
        const tip=bed.stem(p,h)
        for(let i=0;i<4;i++)blade(bed.part,p,radial(i*2.4,6+rand(6),h*.52),1.65,season===3?0x255738:0x567634)
        if(season===2){
          bed.rosette(tip,6+rand(4),[0xd5446d,0xffb1cc,0xfff6da][Math.floor(rand(3))],8,.18)
        }else if(season===1){
          for(let i=0;i<11;i++){
            const q=tip.clone().lerp(p,i*.029).add(radial(i*2.4,1.3,0))
            bed.oval(q,1.4,2.1,1.4,i%3?0x7855b8:0xbd9af5)
          }
        }else{
          const count=season===0?4:1
          for(let i=0;i<count;i++){
            const a=i*1.8+p.x
            const base=tip.clone().lerp(p,i*.1)
            const bell=base.clone().add(radial(a,5,-1))
            branch(bed.part,[base,base.clone().add(radial(a,3,1.6)),bell],[.55,.34],0x4c7b31,4,4)
            for(let k=0;k<6;k++)blade(bed.part,bell,radial(k*PI/3,2.6,season===0?-5:-8),
              1.44,season===0?(k%2?0x819afa:0x596ed4):0xfcffef,true)
          }
        }
      })
    }
    bed.finish()
  }
}

export function seasonalMotion({season,mode}){
  const motion={
    branch:'transformed+=branchOffset(rootPoint);',
    ground:'',
    float:'transformed.y+=.44*sin(rootPoint.z*.28-clockTime*2.6);',
    stem:'transformed.xz+=wind.xy*breeze(rootPoint)*max(0.,transformed.y-rootPoint.y)*.146;'
  }
  const growth=season===3&&mode==='ground'?'pack':`seasons[${season}]`
  return `
    float openBud=smoothstep(startAt,startAt+.45,${growth}${mode==='ground'?'':'*growthScale.z'});
    transformed=rootPoint+(position-rootPoint)*openBud;
    ${motion[mode]}
  `
}
