import {recess} from './hollows.js'
import {Color,Vector3} from 'three'
import {lipAngle} from './water.js'
const {sin,cos,abs,PI,max,min,exp}=Math
const tau=2*PI
const clamp=x=>min(1,max(0,x))

// One continuous shell. Rows share vertices across strata and use the
// meadow's angular samples at the rim. Fractures lean through several beds.
export function limestone(cliff,rim,height){
  const depth=[0,23,41,67,99,122,161,187,235]
  const radii=[1,.987,.94,.81,.66,.48,.32,.16,0]
  const point=(a,l,offset=0)=>{
    const i=min(7,Math.floor(l)), t=l-i
    const f=radii[i]+t*(radii[i+1]-radii[i])
    const h=depth[i]+(i===7?t*(1.54-.54*t):t)*(depth[i+1]-depth[i])
    const lip=exp(-((2-2*cos(a-lipAngle))*54))
    const taper=clamp(f*2.5)
    const strength=clamp(l*2)*taper*taper*(3-2*taper)
    const joint=abs(sin(8*a+.16*l+1.8*sin(3*a)+.18*sin(19*a+.6*l)))
    const crack=exp(-joint*joint*34)
    const bed=.5+.5*cos(5*a+i*2.3+sin(11*a))
    const ledge=(4+bed*14)*sin(PI*t)*(1-lip)
    const grain=sin(39*a+l)+.55*cos(73*a-1.4*l)+.3*sin(106*a+l)
    const hollow=recess(a,l)
    const r=-71*hollow+(338+(rim(a)-338)*taper)*f+strength*(ledge-11*crack+grain*1.7-lip*(13+6*sin(33*a))
      +(1-f)*(24*cos(5*a+l*.45)+16*sin(8*a)))
    const y=height(cos(a)*rim(a),sin(a)*rim(a))*f**4-h+
      strength*(7*sin(4*a+l*.44)+4*sin(13*a+.7*l)+1.4*grain+3*crack+6*cos(6*a+.48*l))
    const p=new Vector3((r+offset)*cos(a)-43*(1-f),y,(r+offset)*sin(a)+70*(1-f))
    const warmth=.52+.2*cos(9*a+l)+.14*grain+.11*sin(28*a)
    const c=new Color(0xb0a7a8).lerp(new Color(0xfff3df),clamp(warmth))
    c.multiplyScalar((.77+.25*sin(PI*t)-.32*crack+.06*grain)*(1-.23*(1-f)))
    c.lerp(new Color(0x53636a),lip*(.41+.21*crack)*clamp(3-l))
    const moss=clamp(.34+.33*sin(8*a)+.32*cos(23*a)+.16*grain)*clamp(1.6-l)
    c.lerp(new Color(0x677b35),moss*.81)
    c.lerp(new Color(0xc1b4a4),1-taper)
    c.lerp(new Color(0x132735),hollow*.98)
    return [p,c]
  }
  cliff.grid(80,320,(v,u)=>point(u*tau,v*8))
  return (a,l,offset)=>point(a,l,offset)[0]
}

export function tendrils({Surface,island,wall,branch,blade,vines,at,rim}){
  const roots=new Surface()
  for(const [i,a] of [1.12,1.23,1.95,2.08,2.76,3.37,3.51,3.65,3.81,4.02,4.19,5.27,5.8].entries()){
    const length=1.45+1.1*(1+sin(5*i))
    const path=[at((rim(a)-17)*cos(a),(rim(a)-17)*sin(a),-2)]
    for(let k=0;k<=16;k++){
      const l=length*k/16
      const angle=a+.028*sin(l*3+i)+.047*l*cos(i)
      path.push(wall(angle,l,k===16?-4:2))
      if(k%5===3){
        const fork=[path.at(-1)]
        for(let j=1;j<=6;j++)fork.push(wall(angle+.009*j*sin(i+k),l+.09*j,j===6?-2:2))
        branch(roots,fork,[1.65,.95,.1],0x87664a,5,10)
      }
    }
    branch(roots,path,[3.7,2.5,1.3,.16],0x795638,7,36)
    if(i%3!==1)continue
    for(let j=0;j<3;j++){
      const angle=a+.018*j
      const p=wall(angle,0,0)
      const trail=[p]
      for(let k=1;k<=20;k++){
        const q=p.clone().add(new Vector3(17*cos(angle)+4*sin(k*.6+j),-k*(4+j*1.42),17*sin(angle)+3*cos(k*.5)))
        trail.push(q)
        blade(vines,q,new Vector3((k%2?1:-1)*9,-8,5*cos(k)),4.3-.12*k,0x739738,true)
      }
      branch(vines,trail,[1,.14],0x58742d,4,26)
    }
  }
  roots.add(island,'Exposed roots')
}
