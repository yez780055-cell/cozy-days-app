import {randomStream} from './traces.js'

export const previews=[[0,10,7.5],[1,0,22],[3,13,22],[2,4,16]]
const duration=[0,22,1.7,32,18]
export function lottery(day){
  const r=randomStream(day*7919)
  return r()<.17?1+Math.floor(r()*4):0
}
export function suitable(id,{hour,season,cloud,wet,rain,wind,afterRain}){
  if(rain>.02||cloud>.56)return false
  const dark=hour>20||hour<4
  return [false,afterRain&&wet>.19&&(hour>6&&hour<9||hour>15&&hour<18),
    dark,dark&&season===3,wind<1.2&&(season===0||season===2)&&hour>7&&hour<17][id]
}
export function encounters(main){
  const sky=document.createElement('canvas')
  sky.width=720
  sky.height=1280
  sky.style.cssText='pointer-events:none;z-index:0'
  main.querySelector('#mist').before(sky)
  const ctx=sky.getContext('2d')
  let rainAt=-Infinity,active=0,start=0,used=-1,mode=-1
  return (t,choice,day,env)=>{
    if(env.liquid>.1)rainAt=t
    env.afterRain=t-rainAt<45
    if(mode!==choice){
      active=choice>0&&choice<5?choice:0
      start=t
      mode=choice
    }
    if(!choice&&day!==used&&!active&&t>3){
      const id=lottery(day)
      if(id&&suitable(id,env)){active=id;start=t;used=day}
    }
    if(!active){sky.hidden=true;return}
    const f=choice?((t-start)/duration[active]+.45)%1:(t-start)/duration[active]
    if(!choice&&(f>=1||env.rain>.15||env.cloud>.76||!suitable(active,{...env,afterRain:true,wet:1,rain:0,cloud:0}))){
      active=0;sky.hidden=true;return
    }
    sky.hidden=false
    ctx.clearRect(0,0,720,1280)
    ctx.save()
    ctx.globalAlpha=Math.min(1,f*7,(1-f)*7)
    if(active===1){
      const x=env.hour<12?660:60
      const g=ctx.createRadialGradient(x,823,479,x,823,548)
      const colors=['#984aff00','#9558e84d','#45bff750','#62ef9959','#fdfa6255','#ffab5659','#ff73524a','#ff745200']
      colors.forEach((color,i)=>g.addColorStop(i/7,color))
      ctx.fillStyle=g
      ctx.fillRect(0,0,720,810)
    }else if(active===2){
      const x=790-690*f,y=27+331*f
      const g=ctx.createLinearGradient(x,y,x+175,y-84)
      g.addColorStop(0,'white');g.addColorStop(1,'#acdfff00')
      ctx.fillStyle=g
      ctx.shadowBlur=9
      ctx.shadowColor='#7feaff'
      ctx.beginPath()
      ctx.moveTo(x,y-2);ctx.lineTo(x+175,y-84);ctx.lineTo(x,y+2);ctx.fill()
    }else if(active===3){
      const a=f*6.283
      for(let x=0;x<720;x+=2){
        const y=332+73*Math.sin(x*.008+a)+23*Math.sin(x*.027-a)+6*Math.cos(x*.08+a)
        const g=ctx.createLinearGradient(0,y-230,0,y+23)
        g.addColorStop(0,'#ac74ff00');g.addColorStop(.5,'#6ba6ff35')
        g.addColorStop(.88,'#5bffc574');g.addColorStop(1,'#3fffc800')
        ctx.fillStyle=g
        ctx.globalAlpha=Math.min(1,f*7,(1-f)*7)*(.78+.14*Math.sin(.16*x+a)+.08*Math.cos(.51*x-a))
        ctx.fillRect(x,y-230,2,253)
      }
    }else{
      ctx.strokeStyle='#435367aa'
      ctx.lineWidth=2.2
      for(let i=-4;i<=5;i++){
        const x=f*1040-90-Math.abs(i)*31,y=346+i*15+14*Math.sin(i+f*8)
        const flap=Math.sin(t*5+i)*5
        ctx.beginPath();ctx.moveTo(x-11,y+flap)
        ctx.quadraticCurveTo(x-4,y-4,x,y+2)
        ctx.quadraticCurveTo(x+4,y-4,x+9,y+flap);ctx.stroke()
      }
    }
    ctx.restore()
  }
}
