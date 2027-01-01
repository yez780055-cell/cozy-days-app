import {illumination,moonBody} from './moon.js'
import * as T from 'three'

// cloud cover %, visibility km, °C, precipitation %, phase, wind
export const forecasts=[
  ['晴',8,35,20,0,'auto',1],
  ['多云',62,21,18,0,'auto',.85],
  ['小雨',84,9,16,42,'rain',1.08],
  ['飘雪',76,8,-4,55,'snow',.51],
  ['晴间多云',34,30,24,0,'auto',.7],
  ['阴天',99,14,16,0,'auto',.47],
  ['晨雾',40,1,10,0,'auto',.12],
  ['毛毛雨',70,6,13,13,'rain',.32],
  ['大雨',96,4,19,98,'rain',1.39],
  ['雷阵雨',100,3,22,89,'rain',1.65],
  ['雨后初晴',29,15,21,0,'auto',.42],
  ['初雪',61,16,1,19,'snow',.32],
  ['大雪',94,3,-8,98,'snow',1.14],
  ['雪后晴天',12,32,-6,0,'auto',.29],
  ['雨夹雪',90,6,1,52,'auto',.73]
]
export const tour=[[0,0,9],[0,1,11],[0,6,6.5],[0,7,8],[1,4,13],[1,9,16],[1,10,17.5],[1,0,21],[2,0,15],[2,5,16],[2,2,17],[2,0,18],[3,11,8],[3,3,12],[3,12,15],[3,13,17],[3,13,22]]
const smooth=T.MathUtils.smoothstep
export function conditions({cover,visibility,temperature,intensity,phase,wind}){
  const ice=phase==='rain'?0:phase==='snow'?1:1-smooth(temperature,-1,3)
  return {cloud:cover/100,haze:1-Math.exp(-2.2/visibility),rain:intensity*(1-ice)/100,
    snow:intensity*ice/100,cold:1-smooth(temperature,-5,4),wind}
}

export function solar(hour){
  const a=(hour-6)*Math.PI/12
  const y=Math.sin(a)
  const daylight=smooth(y,-.22,.23)
  const dusk=1-smooth(Math.abs(y),.02,.46)
  const x=-Math.cos(a)
  return {x,y,daylight,dusk}
}

const $=id=>document.getElementById(id)
const lerp=T.MathUtils.lerp
export function atmosphere(main,scene,camera,controls,key,fill,ambient,u){
  const fog=new T.Fog(0xcedaee,1500,5000)
  scene.fog=fog
  const sky=$('sky'),mist=$('mist'),shade=$('shade'),sun=$('sun'),stars=$('stars')
  const lunar=moonBody(scene,camera,u.lunarDirection)
  const warm=new T.Color(0xffa168),noon=new T.Color(0xfff3d4),moon=new T.Color(0x86aaff)
  const air=new T.Color(),pos=new T.Vector3()
  for(let i=1;i<=125;i++){
    const star=document.createElement('em')
    star.style.cssText='left:'+((i*71.381)%100)+'%;top:'+((i*i*3.97)%84)+'%;opacity:'+(.24+(i%9)*.08)+';width:'+(i%3+1)+'px'
    stars.appendChild(star)
  }
  return function light(t,hour,haze,storm,reduced,paused){
    const {x,y,daylight,dusk}=solar(hour)
    const cloud=u.overcast.value,night=1-daylight
    const phase=u.phaseAngle.value,lit=illumination(phase)
    const passing=1-cloud*.46*(1+Math.sin(t*.24+hour))
    u.moonlight.value=lit*night*passing*(1-cloud)*(1-haze)
    const az=controls.getAzimuthalAngle()
    const parallax=Math.sin(az)
    const flash=reduced||paused?0:storm*Math.pow(Math.max(0,Math.cos(.49*t+1)),120)
    key.position.set(x*(2*daylight-1),Math.max(.16,Math.abs(y)),-.6).setLength(1120)
    key.color.copy(moon).lerp(noon,daylight).lerp(warm,dusk*.92)
    key.intensity=(.11+.48*lit*passing+daylight*(3.12-.48*lit*passing))*(1-.91*cloud)*(1-.47*haze)+flash*.45
    fill.intensity=.18+.66*daylight-.14*cloud+flash*.6
    fill.color.copy(moon).lerp(noon,daylight).lerp(warm,dusk*.65)
    ambient.intensity=.55-.18*night*(1-lit)+1.31*daylight+.22*cloud
    ambient.color.set(0x7396df).lerp(air.set(0xe3edff),daylight).lerp(warm,.28*dusk)
    ambient.groundColor.set(0x47577e).lerp(air.set(0xffeddf),daylight)
    fog.color.set(0x334773).lerp(air.set(0xdeeaf4),daylight).lerp(warm,dusk*.43)
    fog.near=lerp(1920,1350,haze)
    fog.far=lerp(7200,2580,haze)
    u.daylight.value=daylight
    u.sunDir.value.copy(key.position).normalize()
    u.skyTint.value.copy(fog.color)
    main.style.setProperty('--ink',daylight<.62?'#f5f6ff':'#25384c')
    main.style.setProperty('--night',night)
    main.style.setProperty('--dusk',dusk)
    main.style.setProperty('--veil',haze*.53)
    shade.style.opacity=Math.min(1,night+.88*dusk)
    stars.style.opacity=night*(1-cloud)*(1-haze)*(1-.59*lit)
    stars.style.setProperty('--spark',.65+.25*Math.sin(t*1.4))
    stars.style.transform='translateX('+(4*parallax+1.3*Math.sin(t*.007))+ '%)'
    mist.style.opacity=Math.min(1,cloud*.89+haze*.22)
    mist.style.filter='brightness('+(1-.69*night-.13*cloud+flash*.42)+')'
    sky.style.filter='saturate('+(1-cloud*.82)+') brightness('+(1-.2*cloud-.67*night)+')'
    sky.style.transform='translateX('+(3*parallax+2*Math.sin(t*.032))+'%)'
    mist.style.transform='translateX('+(4*parallax+2.6*Math.sin(t*.068))+'%)'
    $('lowCloud').style.transform='translateX('+(10*parallax+6*Math.sin(t*.081))+'%)'
    $('lowCloud').style.opacity=(.21+haze*.6+.16*cloud)*(.55+.45*daylight)
    // Project a distant light behind the opaque scene. Tree and terrain
    // silhouettes naturally mask the disc as the observer orbits.
    camera.updateMatrixWorld()
    pos.copy(key.position).setLength(392)
    pos.y+=88
    pos.project(camera)
    const transmission=(1-cloud)**1.5*(1-haze)*smooth(Math.abs(y),.04,.18)
    const mx=.43-.42*x+.19*parallax,my=.58-.28*(1-Math.abs(y))
    lunar(mx,my,phase,night*passing*transmission,.52+.16*parallax+.08*x)
    stars.style.maskImage=night*lit>.001?
      'radial-gradient(circle at '+(50+mx*50)+'% '+(50-my*50)+'%,transparent 4.45cqw,black 4.9cqw)':'none'
    sun.style.left=(50+pos.x*50)+'%'
    sun.style.top=(50-pos.y*50)+'%'
    sun.style.opacity=daylight*transmission
    $('glow').style.opacity=flash*.21
  }
}
