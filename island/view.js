import {journalDemo} from './journal-demo.js'
import {journal} from './journal.js'
import {pondCalendar} from './pond-calendar.js'
import {todoStakes} from './todo-stakes.js'
import {demoControls} from './link-demo.js'
import {lifeGarden} from './life.js'
import {soundscape} from './ambience.js'
import {web,seepage} from './hollows.js'
import {lunarPhase} from './moon.js'
import {calendar,garden,sunHour,year} from './year.js'
import {encounters,previews} from './encounters.js'
import {visitors,skimmer} from './habitat.js'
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
  const ratio=main.clientHeight/Math.max(1,main.clientWidth)
  if(document.body.classList.contains('embedded')&&ratio>0){
    camera.right=Math.max(360,640/ratio)
    camera.left=-camera.right
    camera.top=camera.right*ratio
    camera.bottom=-camera.top
    camera.updateProjectionMatrix()
  }
  const width=Math.min(profile.width,Math.round(main.clientWidth*Math.min(profile.dpr,devicePixelRatio)))
  const height=Math.round(width*(document.body.classList.contains('embedded')?ratio:16/9))
  if(renderer.domElement.width!==width||renderer.domElement.height!==height)renderer.setSize(width,height,false)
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
const visit=visitors(scene,model),patrol=skimmer(scene,u.impacts)
const reflectWater=reflections(renderer,scene,camera,model,u)
const $=selector=>document.querySelector(selector)
const cycle=$('#cycle'), pause=$('#pause'), season=$('#season'), weather=$('#skyMode')
const term=$('#term'),special=$('#event'),skyEvent=encounters(main)
for(const [name] of year)term.add(new Option(name))
let today,stage=-1,phenology=garden(-1)
function setStage(i,fraction=0){
  stage=i
  phenology=garden(i,fraction)
  if(i<0)return
  season.selectedIndex=Math.floor(i/6)
  preset(year[i][8])
  inputs.temperature.value=[4,7,12,16,16,19,22,24,26,28,31,33,29,26,21,17,12,7,4,1,-3,-6,-8,-10][i]
  trace.pack=phenology.snow
  trace.iceCover=phenology.ice
  updateLabel()
}
function checkDate(){
  const d=new Date()
  const day=Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000
  if(today!==day){
    today=day
    if(term.selectedIndex===1)followDate(d)
  }
}
function followDate(d){
  const {index,fraction}=calendar(d)
  term.options[1].text='今天 · '+year[index][0]
  setStage(index,fraction)
}
const sound=soundscape(camera,controls,model,pause),dripping=seepage(scene,model),silk=web(scene,model)
const phasePresets=[null,0,.25,.5,.75,.125,.375,.625,.875]
const moonPhase=$('#moonPhase')
moonPhase.onchange=()=>{
  manual()
  if(moonPhase.selectedIndex)inputs.hour.value=23
  updateLabel()
}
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
const weights=new T.Vector4(),weights3=new T.Vector3()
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
function manual(){
  cycle.checked=false
  elapsed=0
  if(special.selectedIndex!==5)special.selectedIndex=0
}
term.onchange=()=>{
  manual()
  if(term.selectedIndex===1)followDate(new Date())
  else setStage(Math.max(-1,term.selectedIndex-2))
  dirty=true
}
special.onchange=()=>{
  const preview=previews[special.selectedIndex-1]
  if(preview){
    cycle.checked=false
    term.selectedIndex=0
    setStage(-1)
    trace.pack=preview[0]===3?.94:0
    trace.iceCover=preview[0]===3?.81:0
    season.selectedIndex=preview[0]
    inputs.hour.value=preview[2]
    preset(preview[1])
    setFocus(0)
  }
  dirty=true
}
weather.onchange=()=>{manual();preset(weather.selectedIndex)}
season.onchange=()=>{manual();term.selectedIndex=0;setStage(-1);updateLabel()}
for(const [name,input] of Object.entries(inputs)){
  input.oninput=()=>{
    manual()
    if(name!=='hour'&&name!=='wind')weather.selectedIndex=forecasts.length
    updateLabel()
  }
}
cycle.onchange=()=>{
  if(cycle.checked){
    term.selectedIndex=0
    setStage(-1)
    if(special.selectedIndex!==5)special.selectedIndex=0
  }
  elapsed=0
  index=Math.max(0,tour.findIndex(([s,w])=>s===season.selectedIndex&&w===weather.selectedIndex))
}
preset(0)
const embedded=import.meta.env.DEV&&window.parent!==window&&new URLSearchParams(location.search).get('embedded')==='1'
let suspended=false,signals={shoots:0,flowers:0,memory:'quiet',pearl:false}
const bookDemo=import.meta.env.MODE==='journal-demo'
const demo=bookDemo||import.meta.env.MODE==='link-demo'
const gardenView=embedded||demo?lifeGarden(scene,model):null
if(embedded){
  document.body.classList.add('embedded')
  resize()
  term.selectedIndex=1
  term.onchange()
  inputs.hour.value=new Date().getHours()
  updateLabel()
}
const canAnimate=()=>!pause.checked&&!reduced.matches&&!document.hidden&&!renderer.getContext().isContextLost()
const diary=embedded||demo?journal(scene,camera,controls,model.terrain,()=>setFocus(0),canAnimate):null
const pond=pondCalendar(scene,camera,controls,model.terrain,u.impacts,renderer.domElement,()=>setFocus(0),canAnimate)
const stakes=todoStakes(scene,camera,controls,model.terrain,renderer.domElement,()=>setFocus(0),canAnimate)
let beforeBook=signals
function draw(delta,now=0){
  diary?.step(now)
  checkDate()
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
  u.growthScale.value.lerp(weights3.set(phenology.canopy,phenology.grass,phenology.bloom),amount)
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
  u.phaseAngle.value=phasePresets[moonPhase.selectedIndex]??lunarPhase(today*86400000+43200000)
  u.macro.value=quality.value==='eco'?0:T.MathUtils.smoothstep(camera.zoom,1.52,3.6)
  light(t,sunHour(hour,phenology.hours),haze,storm,reduced.matches,pause.checked)
  // Entering winter supplies an initial snowpack. A warm spell can then
  // melt it completely even with winter plants still in view.
  if(stage<0&&seasons.w>winterPeak&&winterPeak<.96){
    trace.pack=Math.max(trace.pack,seasons.w*.94)
    trace.iceCover=Math.max(trace.iceCover,seasons.w*.81)
  }
  winterPeak=seasons.w
  advance(trace,dt,{rain,snow,temperature:settings.temperature,daylight:u.daylight.value,wind})
  const morning=Math.exp(-((hour-6.6)**2)*.42)
  trace.dew=Math.max(trace.dew,phenology.dew*morning)
  if(stage>=0){
    trace.pack=Math.max(trace.pack,phenology.snow*.64)
    trace.iceCover=Math.max(trace.iceCover,phenology.ice*.72)
  }
  skyEvent(t,special.selectedIndex,today,{hour,season:season.selectedIndex,cloud:u.overcast.value,wet:trace.wet,liquid:rain,rain:rain+snow,wind})
  for(const name in trace)u[name].value=trace[name]
  lod.update(camera,quality.value)
  for(const mesh of model.children){
    if(mesh.userData.deciduous)mesh.visible=seasons.w<.67
    const s=mesh.userData.season
    if(s!==undefined)mesh.visible=(mesh.name==='Snow pillows'?trace.pack:seasons.getComponent(s))>.001
  }
  // The leaf and herb shaders contract these entire batches to zero in winter.
  model.getObjectByName('Crown').visible=seasons.w<.9999
  for(const name of ['Herbs','Daisies and lupines'])model.getObjectByName(name).visible=seasons.x+seasons.y>.001
  fly(t,wind,seasons,u.daylight.value,phenology.bloom<.6||stormComing||rain+snow>.01||trace.pack>.27||settings.temperature<8,instant)
  fall(t,dt,wind,rain,snow)
  const landed=visit(t,seasons,u.daylight.value,wind,rain+snow,settings.temperature,quality.value==='eco')
  const dip=patrol(t,seasons.y,u.daylight.value,wind,rain+snow,settings.temperature,trace.iceCover)
  shed(t,dt,wind,trace.dew,seasons,trace.pack,landed?model.perch:null,u.growthScale.value.x)
  if(pond.step(dt,now,t))dirty=true
  if(stakes.step(dt,now,t))dirty=true
  u.hasHits.value=u.hits.value.some(hit=>t-hit.z<.74)
  const noon=seasons.y*Math.exp(-((hour-12)**2)*.22)*(1-u.overcast.value)
  swim(dt,trace.iceCover,u.daylight.value,noon,dip)
  silk(t,u.macro.value,trace.dew,wind)
  sound(t,u,dripping(t,trace.runoff))
  distant(t,haze,quality.value,focus.selectedIndex===8)
  if(gardenView){
    u.pearl.value=signals.pearl?1:0
    gardenView(diary?.revealing?beforeBook:signals,u,dt,instant)
  }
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
  const active3d=diary?.moving||pond.active||stakes.active
  if((!suspended||active3d)&&!document.hidden&&(active3d||dirty||(!pause.checked&&now>=nextFrameAt-.5))){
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
  home.hidden=pond.active||stakes.active||(focus.selectedIndex===0&&Math.abs(camera.zoom-1)<1e-6&&controls.target.distanceToSquared(controls.target0)<1e-6)
},()=>pond.active||stakes.active||!!diary?.moving)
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
    [0,92,0,-560,495,1880,.74],
    [...model.perch.toArray(),-799,875,1219,9.4],
    [135,43,110,480,465,1800,2.8],
    [-74,30,244,210,770,1800,5.3],
    [-145,84,-238,280,740,-1700,4.5],
    [...model.grotto.toArray(),-165,468,-1800,5.9],
    [225,2,5,75,1280,1480,3.1],
    [...model.silk.toArray(),170,210,-1800,11.4],
    [-153,29,145,-280,1050,1620,5.1],
    [-91,model.terrain.height(-91,-65)+25,-65,280,880,1550,4.7]
  ]
  if(index===14){
    manual()
    inputs.hour.value=23
    updateLabel()
  }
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
main.ondblclick=()=>{if(!pond.active&&!stakes.active)setFocus(0)}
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
  if(e.key==='Home'&&!pond.active&&!stakes.active)setFocus(0)
  if(e.key==='h')document.querySelector('.overlay').toggleAttribute('hidden')
  if(e.key==='g')download()
}
const journalApi={
    start(open,done){
      if(open)beforeBook=signals
      syncInspection()
      diary.begin(open,signals.flowers,done)
      dirty=true
    },
    complete:()=>diary.complete(),
    stop:()=>diary.stop(),
  }
const pondApi={
  open(state,onSelect,onReady){
    syncInspection()
    pond.open(state,onSelect,onReady)
    last=0
    dirty=true
  },
  update(state){
    pond.update(state)
    dirty=true
  },
  close(done){
    pond.close(done)
    dirty=true
  },
  stop(){
    pond.stop()
    dirty=true
  },
}
const stakesApi={
  open(state,onSelect,onReady){
    syncInspection()
    stakes.open(state,onSelect,onReady)
    last=0
    dirty=true
  },
  update(state){
    stakes.update(state)
    dirty=true
  },
  scrollBy(delta){
    stakes.scrollBy(delta)
    dirty=true
  },
  close(done){
    stakes.close(done)
    dirty=true
  },
  stop(){
    stakes.stop()
    dirty=true
  },
}
if(bookDemo){
  cycle.checked=false
  journalDemo(journalApi,next=>{signals=next;dirty=true},hidden=>{suspended=hidden;last=0})
}else if(demo){
  cycle.checked=false
  demoControls(next=>{signals=next;dirty=true},setFocus)
}
u.windPower.value=1
draw(0)
requestAnimationFrame(frame)
main.dataset.triangles=renderer.info.render.triangles

window.cozyPond=pondApi
window.cozyStakes=stakesApi
if(embedded){
  window.cozyJournal=journalApi
  window.cozyRender=(snapshot,hidden)=>{
    signals=snapshot
    suspended=hidden
    document.body.classList.toggle('suspended',hidden)
    document.dispatchEvent(new Event('island-visibility'))
    last=0
    dirty=true
  }
}
