import assert from 'node:assert/strict'
import * as T from 'three'
import {buildIsland} from './model.js'
import {visitors,skimmer} from './habitat.js'
import {calendar,garden,year,sunHour} from './year.js'
import {lottery,suitable} from './encounters.js'
import {canopy,impactBuffer} from './traces.js'
import {minnow} from './shoal.js'
const terms=new Set()
for(let i=0;i<730;i++){
  const {index,fraction}=calendar(new Date(2026,0,i+1))
  assert(index>=0&&fraction>=0&&fraction<1)
  terms.add(index)
  const g=garden(index,fraction)
  assert(Object.values(g).every(Number.isFinite))
  assert(Math.abs(sunHour(12-g.hours/2,g.hours)-6)<1e-6)
}
assert.equal(terms.size,24)
assert.equal(year[calendar(new Date(2026,1,4)).index][0],'立春')
assert(garden(9).hours>garden(21).hours)
const history=Array.from({length:365},(_,i)=>lottery(i+20454))
const days=history.filter(Boolean).length
assert(days>30&&days<90&&new Set(history).size===5)
const clear={season:0,hour:8,afterRain:true,cloud:.2,wet:.5,rain:0,wind:.6}
assert(!suitable(1,{...clear,afterRain:false}))
assert(suitable(1,clear)&&!suitable(1,{...clear,wet:0}))
assert(suitable(4,clear)&&!suitable(4,{...clear,season:1}))
assert(suitable(2,{...clear,hour:23})&&!suitable(3,{...clear,hour:23}))
assert(suitable(3,{...clear,hour:23,season:3}))
console.log({terms:terms.size,days})
const model=buildIsland(),scene=new T.Scene(),hits=impactBuffer()
const visit=visitors(scene,model),summer=new T.Vector4(0,1,0,0)
const [bird,swarm]=scene.children
const patrol=skimmer(scene,hits)
const shed=canopy(scene,model,hits)
assert(visit(27,summer,1,.6,0,20,false))
assert(!visit(27,summer,1,.6,0,20,false))
assert(bird.position.distanceTo(model.perch)<.01&&!swarm.visible)
const drops=shed(27,.01,1,.6,summer,0,model.perch)
assert.equal(drops.water.length,5)
visit(28,summer,0,.5,0,20,true)
assert(!bird.visible&&swarm.visible&&swarm.geometry.drawRange.count===12)
visit(29,summer,0,.5,.5,20,false)
assert(!swarm.visible)
assert(!patrol(6,1,1,1,.5,20,0))
assert(patrol(6,1,1,1,0,20,0))
assert(!patrol(6,1,1,1,0,20,0))
assert(!patrol(23,1,1,1,0,20,.4))
assert(model.terrain.pool(hits.hits[0].x,hits.hits[0].y)<0)
let clearance=Infinity
for(let i=0;i<5;i++)for(let t=0;t<240;t+=.1)for(const shade of [0,.5,1]){
  const p=minnow(t,i,shade,1)
  clearance=Math.min(clearance,p.y-model.terrain.height(p.x,p.z))
  assert(model.terrain.pool(p.x,p.z)<-6)
}
assert(clearance>2)
console.log({clearance})

// The normal roll must not restart on subsequent frames that day.
const sky={style:{},getContext:()=>({clearRect(){},save(){},restore(){},beginPath(){},moveTo(){},quadraticCurveTo(){},stroke(){}})}
globalThis.document={createElement:()=>sky}
const {encounters}=await import('./encounters.js')
const render=encounters({querySelector:()=>({before(){}})})
delete globalThis.document
const birdDay=20454+history.indexOf(4)
render(4,0,birdDay,{...clear})
assert.equal(sky.hidden,false)
render(23,0,birdDay,{...clear})
render(55,0,birdDay,{...clear})
assert(sky.hidden)
render(56,4,birdDay,{...clear})
assert(!sky.hidden)
render(57,5,birdDay,{...clear})
assert(sky.hidden)

// Repeat the same simulated minute across refresh rates, including slow frames.
for(const hz of [10,30,60]){
  const world=new T.Scene(),buffer=impactBuffer()
  const watch=visitors(world,model),skim=skimmer(world,buffer)
  let dips=0,landings=0
  for(let frame=0;frame<=66*hz;frame++){
    const t=frame/hz
    if(watch(t,summer,1,.6,0,20,false))landings++
    if(skim(t,1,1,.6,0,20,0))dips++
  }
  assert.equal(dips,4)
  assert.equal(landings,2)
  assert.equal(buffer.hits.filter(v=>v.w>0).length,4)
  console.log({hz,dips,landings})
}
