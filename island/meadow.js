import {bank as creekBank,pathDistance} from './landscape.js'
import * as T from 'three'
const {sin,cos,exp,hypot,abs,min,max,PI,sqrt}=Math
const V=(...a)=>new T.Vector3(...a)
const ramp=x=>min(1,max(0,x))

// Shelter is baked against the prevailing west wind. Local gusts veer around it.
export function shelter(x,z,rocks){
  let exposure=1
  for(const [cx,cz,r] of rocks){
    const dx=x-cx
    if(dx<0||dx>5*r||abs(z-cz)>r*2)continue
    exposure*=1-.8*(1-dx/(5*r))*exp(-(((z-cz)/(r+.12*dx))**2))
  }
  return max(.12,exposure)
}
export function sow({grass,at,rim,height,pool,meadow,rand,vary,steps,rocks}){
  const data=[],roots=[],offsets=[]
  const obstacles=[[-194,-143,24],...rocks]
  for(let i=0;i<57000;i++){
    const a=rand(2*PI),r=sqrt(rand())*rim(a),x=r*cos(a),z=r*sin(a)
    const bank=pool(x,z)
    if(bank<1||creekBank(x,z)<2)continue
    const shade=ramp(1-hypot(x+194,z+143)/102)
    const path=pathDistance(x,z)
    const patch=.5+.25*sin(.06*x+.05*z)+.25*cos(.12*z-.032*x)
    if(path<1.02||rand()<shade*.88+.26*(1-patch))continue
    const p=at(x,z,-.72)
    const reed=ramp(1-bank/22)
    // On the hill, project the slope towards the sun. Dry exposed patches
    // stay shorter than damp hollows. The riverbank has its own reed mix.
    const aspect=x<80?((height(x+4,z+3)-height(x-4,z-3))/10):0
    const moisture=ramp(.5-aspect*.7+shade*.22)
    const length=(.85+.3*moisture)*(4+rand(6)+patch*3+reed*(6+rand(15)))*(1-.48*shade)*(.31+.69*ramp(path-1.1))
    const lx=vary(.35)+.12,lz=vary(.36),width=.62+rand(.96),b=rand(2*PI)
    const light=meadow(x,z).multiplyScalar((.66+rand(.68))*(1.12-.24*moisture))
    const tip=light.clone().lerp(new T.Color(reed>.4?0x9ed08c:0xf5f67a),rand(.64))
    const exposure=shelter(x,z,obstacles)*(.28+.72*ramp((min(bank,creekBank(x,z))-4)/18))
    const pos=p.clone()
    const k=grass.positions.length/3
    for(let j=0;j<=3;j++){
      if(j){
        const s=(j-.5)/3
        pos.add(V(lx*(.33+s),1,lz*(.33+s)).setLength(length/3))
      }
      const c=light.clone().lerp(tip,j/3).multiplyScalar(.47+j*.21)
      for(const side of j===3?[0]:[-1,1]){
        const w=width*side*(1-j*.27)
        const ox=cos(b)*w,oz=sin(b)*w
        grass.point(pos.clone().add(V(ox,0,oz)),c)
        roots.push(p.x,p.y,p.z)
        data.push(length,lx,lz,exposure)
        offsets.push(ox,oz,j)
      }
    }
    grass.quad(k,k+1,k+3,k+2)
    grass.quad(k+2,k+3,k+5,k+4)
    grass.indices.push(k+4,k+5,k+6)
  }
  return mesh=>{
    mesh.castShadow=false
    for(const [name,values,size] of [['rootPoint',roots,3],['bladeData',data,4],['bladeOffset',offsets,3]]){
      mesh.geometry.setAttribute(name,new T.Float32BufferAttribute(values,size))
    }
  }
}

// Paired pinnae on arching stems, concentrated around sheltered rock seams.
export function ferns({rocks,at,pool,edge,rand,vary,branch,blade,leaves,pinPlant}){
  for(const [x,z,r] of rocks){
    if(r<14||rand()<.49)continue
    const p=at(x+r*.85,z+r*.62,-1)
    if(pool(p.x,p.z)<2||edge(p.x,p.z)<5)continue
    for(let i=0;i<5;i++){
      const a=i*1.257+vary(.3), len=12+rand(17)
      const stem=t=>p.clone().add(V(cos(a)*t,1.65*t-1.18*t*t,sin(a)*t).multiplyScalar(len))
      branch(leaves,[p,stem(.5),stem(1)],[.55,.13],0x648335,3,5)
      for(let j=1;j<=7;j++)for(const dir of [-1,1]){
        const b=a+dir, l=len*(.34-j*.032)
        blade(leaves,stem(j/8),V(l*cos(b),l*.34,l*sin(b)),l*.22,0x739c38)
      }
    }
    pinPlant(p)
  }
}
