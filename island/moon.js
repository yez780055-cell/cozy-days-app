const tau=Math.PI*2
export function lunarPhase(time){
  const months=(time-Date.UTC(2000,0,6,18,14))/(29.530588853*86400000)
  return months-Math.floor(months)
}
export function illumination(phase){return .5-.5*Math.cos(tau*phase)}
export function terminator(x,y,phase){
  return x*Math.sin(tau*phase)-Math.sqrt(Math.max(0,1-x*x-y*y))*Math.cos(tau*phase)
}
export function moonFace(sun){
  const disc=document.createElement('canvas')
  disc.width=disc.height=128
  disc.style.cssText='position:absolute;left:34%;top:34%;width:32%;height:32%;pointer-events:none'
  sun.appendChild(disc)
  const ctx=disc.getContext('2d')
  let previous=-1
  return phase=>{
    if(previous===phase)return
    previous=phase
    const image=ctx.createImageData(128,128)
    for(let i=0;i<128*128;i++){
      const x=(i%128-63.5)/63,y=(Math.floor(i/128)-63.5)/63
      if(x*x+y*y>1)continue
      const k=Math.min(1,Math.max(0,terminator(x,y,phase)*31+.5))
      const mare=Math.sin(7*x+Math.cos(y*12))+Math.cos(5*y+Math.sin(x*10))+.3*Math.sin(x*17+y*31)
      const shade=.98-.065*Math.max(0,mare)-.075*(x*x+y*y)
      image.data.set([26+229*k*shade,42+211*k*shade,72+159*k*shade,252],4*i)
    }
    ctx.putImageData(image,0,0)
  }
}
