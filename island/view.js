import {inspection} from "./inspection.js"
import {horizon} from './horizon.js'
import {shoal} from './shoal.js'
import {detail,profiles,stats} from './quality.js'
import {surfaceState,advance,canopy} from './traces.js'
import {atmosphere,conditions,forecasts,tour} from './atmosphere.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {buildIsland} from './model.js'

import {windState} from './wind.js'
import {reflections} from './water.js'
import {climate} from './climate.js'
import {precipitation,wildlife} from './wildlife.js'

const main=document.querySelector('main')
const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
const quality=document.querySelector('#quality')
let profile=profiles[quality.value]
function resize(){
  const width=Math.min(profile.width,Math.round(main.clientWidth*Math.min(profile.dpr,devicePixelRatio)))
  if(renderer.domElement.width!==width||renderer.domElement.height!==Math.round(width*16/9))renderer.setSize(width,Math.round(width*16/9),false)
}
resize()
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
main.prepend(renderer.domElement)
const scene=new T.Scene(), model=buildIsland()
const camera=new T.OrthographicCamera(-360,360,640,-640,1,4000)
const controls=new OrbitControls(camera,renderer.domElement)
controls.target.y=105
camera.position.set(0,755,1900)
controls.update()
controls.minZoom=.55
controls.saveState()
const key=new T.DirectionalLight(0xfff2c9,3.1)
key.position.set(-530,850,-450)
key.castShadow=true
Object.assign(key.shadow.camera,{left:-456,right:456,top:456,bottom:-456,near:200,far:1800})
key.shadow.mapSize.setScalar(profile.shadow)
key.shadow.bias=-.0003
key.shadow.normalBias=1.1
const fill=new T.DirectionalLight(0xfff5ea,.85)
fill.position.set(3,4,6)
const ambient=new T.HemisphereLight(0xe3edff,0xffeddf,1.85)
scene.add(model,key,fill,ambient)
const u=climate(model), fly=wildlife(scene,model), fall=precipitation(scene,model,u.impacts)
const trace=surfaceState(),shed=canopy(scene,model,u.impacts)
let rainStart=-1,winterPeak=0
const lod=detail(model)
const distant=horizon(scene,camera,controls,u),swim=shoal(scene)
const reflectWater=reflections(renderer,scene,camera,model,u)
const $=selector=>document.querySelector(selector)
const cycle=$('#cycle'), pause=$('#pause'), season=$('#season'), weather=$('#skyMode')
const dialog=$('dialog')
$('#gear').onclick=$('#weather').onclick=()=>dialog.showModal()
$('#done').onclick=$('#close').onclick=()=>dialog.close()
pause.checked=matchMedia('(prefers-reduced-motion: reduce)').matches
$('time').textContent=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(new Date()).replace('星期',' · 星期')
const icons=[
  $('#weather svg').innerHTML,
  '<path d="M6 19a5 5 0 1 1 1-10 6 6 0 0 1 12 1 4.5 4.5 0 0 1 0 9Z"/>',
  '<path d="M5 14a4 4 0 0 1 1-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 1 7ZM8 17l-2 4m7-4-2 4m7-4-2 4"/>',
  '<path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3"/>'
]
const light=atmosphere(main,scene,camera,controls,key,fill,ambient,u)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const names=['cover','visibility','temperature','intensity','phase','wind']
const inputs=Object.fromEntries([...names,'hour'].map(name=>[name,$('#'+name)]))
const units={cover:'%',visibility:' km',temperature:'°C',intensity:'%',wind:''}
for(const [title] of forecasts)weather.add(new Option(title))
weather.add(new Option('自定义'))
let t=0,elapsed=0,index=0,last=0,lastShadow=-1,dirty=true
let hour=9,haze=0,storm=0
const weights=new T.Vector4()
const metrics=$('#metrics'),monitor=$('#monitor')
let samples=[],lastReading=0,nextFrameAt=0
function resetMeter(){
  samples=[]
  lastReading=0
  metrics.hidden=!monitor.checked
  metrics.textContent='采样中…'
}
function measure(now,delta){
  if(!monitor.checked)return
  if(delta>0&&!pause.checked){
    samples.push(delta*1000)
    if(samples.length>120)samples.shift()
  }
  if(!dirty&&now-lastReading<500)return
  lastReading=now
  const {calls,triangles}=renderer.info.render
  const {width,height}=renderer.domElement
  const {median,p95}=samples.length?stats(samples):{}
  const timing=pause.checked?'已暂停':samples.length<5?'采样中…':
    '帧间隔中位数 '+median.toFixed(1)+' ms · P95 '+p95.toFixed(1)+' ms'
  metrics.textContent=timing+'\n'+width+' × '+height+' · '+calls+' 次绘制 · '+(triangles/10000).toFixed(1)+' 万面'
}
monitor.onchange=()=>{resetMeter();dirty=true}
quality.onchange=()=>{
  profile=profiles[quality.value]
  nextFrameAt=0
  lastShadow=-1
  resize()
  key.shadow.mapSize.setScalar(profile.shadow)
  key.shadow.map?.setSize(profile.shadow,profile.shadow)
  resetMeter()
  dirty=true
}

function values(){
  return Object.fromEntries(names.map(k=>[k,k==='phase'?inputs[k].value:Number(inputs[k].value)]))
}
function updateLabel(){
  const {rain,snow,cloud}=conditions(values())
  const h=Number(inputs.hour.value)
  for(const out of document.querySelectorAll('output')){
    const k=out.getAttribute('for')
    out.value=k==='hour'?String(Math.floor(h)).padStart(2,'0')+':'+String(h*60%60).padStart(2,'0'):inputs[k].value+units[k]
  }
  const label=weather.selectedIndex===forecasts.length?
    (rain&&snow?'雨夹雪':rain?'雨':snow?'雪':Number(inputs.visibility.value)<4?'雾':cloud>.5?'多云':'晴'):weather.value
  $('#weather b').textContent=label
  $('#weather svg').innerHTML=snow>rain?icons[3]:rain?icons[2]:cloud>.4?icons[1]:
    h<6||h>=18?'<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>':icons[0]
  dirty=true
}
function preset(i){
  weather.selectedIndex=i
  if(forecasts[i])names.forEach((k,j)=>{inputs[k].value=forecasts[i][j+1]})
  updateLabel()
}
function manual(){cycle.checked=false;elapsed=0}
weather.onchange=()=>{manual();preset(weather.selectedIndex)}
season.onchange=()=>{manual();updateLabel()}
for(const [name,input] of Object.entries(inputs)){
  input.oninput=()=>{
    manual()
    if(name!=='hour'&&name!=='wind')weather.selectedIndex=forecasts.length
    updateLabel()
  }
}
cycle.onchange=()=>{
  elapsed=0
  index=Math.max(0,tour.findIndex(([s,w])=>s===season.selectedIndex&&w===weather.selectedIndex))
}
preset(0)
function draw(delta,now=0){
  renderer.info.reset()
  const dt=Math.min(.12,delta)
  t+=dt
  if(cycle.checked&&(elapsed+=delta)>=14){
    index=(index+1)%tour.length
    const [s,w,h]=tour[index]
    season.selectedIndex=s
    inputs.hour.value=h
    elapsed=0
    preset(w)
  }
  const instant=pause.checked||!t
  const amount=instant?1:1-Math.exp(-dt*1.15)
  const adjust=(param,value,k=amount)=>param.value+=(value-param.value)*k
  const seasons=u.seasons.value.lerp(weights.setScalar(0).setComponent(season.selectedIndex,1),instant?1:1-Math.exp(-dt*.64))
  const settings=values(),target=conditions(settings)
  const stormComing=target.rain+target.snow>0
  if(!stormComing)rainStart=-1
  else if(rainStart<0)rainStart=instant?t:t+1.15
  const precip=instant?1:1-Math.exp(-dt*.76)
  const rain=adjust(u.rain,instant||t>=rainStart?target.rain:0,precip)
  const snow=adjust(u.snow,instant||t>=rainStart?target.snow:0,precip)
  adjust(u.overcast,target.cloud)
  adjust(u.cold,target.cold)
  const wind=adjust(u.windPower,target.wind)
  hour=((hour+((Number(inputs.hour.value)-hour+36)%24-12)*amount)+24)%24
  haze+=(target.haze-haze)*amount
  storm+=(Number(weather.value==='雷阵雨')-storm)*amount
  u.clockTime.value=t
  u.wind.value.fromArray(windState(t))
  light(t,hour,haze,storm,reduced.matches,pause.checked)
  // Entering winter supplies an initial snowpack. A warm spell can then
  // melt it completely even with winter plants still in view.
  if(seasons.w>winterPeak&&winterPeak<.96){
    trace.pack=Math.max(trace.pack,seasons.w*.94)
    trace.iceCover=Math.max(trace.iceCover,seasons.w*.81)
  }
  winterPeak=seasons.w
  advance(trace,dt,{rain,snow,temperature:settings.temperature,daylight:u.daylight.value,wind})
  for(const name in trace)u[name].value=trace[name]
  lod.update(camera,quality.value)
  for(const mesh of model.children){
    const s=mesh.userData.season
    if(s!==undefined)mesh.visible=(mesh.name==='Snow pillows'?trace.pack:seasons.getComponent(s))>.001
  }
  // The leaf and herb shaders contract these entire batches to zero in winter.
  model.getObjectByName('Crown').visible=seasons.w<.9999
  for(const name of ['Herbs','Daisies and lupines'])model.getObjectByName(name).visible=seasons.x+seasons.y>.001
  fly(t,wind,seasons,u.daylight.value,stormComing||rain+snow>.01||trace.pack>.27||settings.temperature<8,instant)
  fall(t,dt,wind,rain,snow)
  shed(t,dt,wind,trace.dew,seasons,trace.pack)
  u.hasHits.value=u.hits.value.some(hit=>t-hit.z<.74)
  swim(dt,trace.iceCover,u.daylight.value)
  distant(t,haze,quality.value,focus.selectedIndex===8)
  reflectWater(profile.mirror)
  if(t-lastShadow>=profile.interval||lastShadow<0||instant&&dirty){renderer.shadowMap.needsUpdate=true;lastShadow=t}
  renderer.render(scene,camera)
  measure(now,delta)
  dirty=false
}
renderer.info.autoReset=false
renderer.shadowMap.autoUpdate=false
controls.addEventListener('change',()=>{dirty=true})
window.addEventListener('resize',()=>{resize();dirty=true})
pause.onchange=()=>{last=0;resetMeter();dirty=true}
reduced.addEventListener('change',event=>{
  if(event.matches){pause.checked=true;pause.onchange()}
})
document.addEventListener('visibilitychange',()=>{last=0;resetMeter();dirty=true})
function frame(now){
  if(!document.hidden&&(dirty||(!pause.checked&&now>=nextFrameAt-.5))){
    // Retain fractional time across display ticks. Drop missed frames rather
    // than catching up after changing tabs or a long compilation stall.
    const period=1000/profile.fps
    nextFrameAt=(dirty||!last||now-nextFrameAt>=period?now:nextFrameAt)+period
    draw(pause.checked||!last?0:(now-last)/1000,now)
    last=now
  }
  requestAnimationFrame(frame)
}
const focus=$('#focus')
const home=$("#home")
const syncInspection=inspection(controls,model,()=>{
  main.classList.toggle("detail",focus.selectedIndex!==0||camera.zoom>1.15)
  home.hidden=focus.selectedIndex===0&&Math.abs(camera.zoom-1)<1e-6&&controls.target.distanceToSquared(controls.target0)<1e-6
})
home.onclick=()=>setFocus(0)
function setFocus(index){
  const presets=[
    null,
    [265,-40,202,440,380,1740,4.6],
    [230,0,15,290,1560,1230,3.25],
    [-93,22,33,580,670,1750,3.6],
    [-150,177,-125,-540,390,1800,2.12],
    [0,-88,0,540,-390,1800,.94],
    [-224,39,238,210,690,1650,3.7],
    [126,9,-173,170,1490,1280,3.28],
    [0,92,0,-560,495,1880,.74]
  ]
  resetMeter()
  main.classList.toggle('detail',index!==0)
  focus.selectedIndex=index
  if(!index)controls.reset()
  else{
    const [x,y,z,dx,dy,dz,zoom]=presets[index]
    controls.target.set(x,y,z)
    camera.position.set(x+dx,y+dy,z+dz)
    camera.zoom=zoom
    camera.updateProjectionMatrix()
    controls.update()
  }
  syncInspection()
  home.hidden=index===0
  dirty=true
}
// Reset pending taps and the depth cache when switching preset cameras.
focus.onchange=()=>setFocus(focus.selectedIndex)
main.ondblclick=()=>setFocus(0)
async function download(){
  const glb=await new GLTFExporter().parseAsync(lod.exportModel(),{binary:true})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([glb]))
  a.download='CozyDays.glb'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
window.onkeydown=e=>{
  if(dialog.open)return
  if(e.key==='Home')setFocus(0)
  if(e.key==='h')document.querySelector('.overlay').toggleAttribute('hidden')
  if(e.key==='g')download()
}
u.windPower.value=1
draw(0)
requestAnimationFrame(frame)
main.dataset.triangles=renderer.info.render.triangles
