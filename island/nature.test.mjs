import assert from 'node:assert/strict'
import {Scene,Vector3,Vector4} from 'three'
import {buildIsland} from './model.js'
import {advance,canopy,impactBuffer,surfaceState} from './traces.js'
import {wildlife,rainHit} from './wildlife.js'

const model=buildIsland(),scene=new Scene()
const stone=model.getObjectByName('Limestone').geometry.attributes.position
const meadow=model.getObjectByName('Meadow').geometry.attributes.position
const vertex=(a,i)=>new Vector3().fromBufferAttribute(a,i)
for(let i=0;i<=80;i++)assert(vertex(stone,i*321).distanceTo(vertex(stone,i*321+320))<1e-4)
for(let i=0;i<=320;i++){
  assert(vertex(stone,i).distanceTo(vertex(meadow,134*321+i))<1e-4)
  assert(vertex(stone,80*321+i).distanceTo(vertex(stone,80*321))<1e-4)
}
const s=surfaceState(),dt=.05
function weather(seconds,rain,snow,temperature){
  for(let i=0;i<seconds/dt;i++)advance(s,dt,{rain,snow,temperature,wind:1,daylight:1})
}
weather(6,1,0,17)
weather(5,0,0,21)
assert(s.wet>s.dew&&s.dew>.2&&s.runoff>.2)
const frozen={...s}
advance(s,0,{rain:1,snow:1,temperature:0})
assert.deepEqual(s,frozen)
weather(60,0,0,21)
assert(s.wet<.02&&s.dew<.001)
weather(10,0,1,-7)
weather(7,0,0,-5)
assert(s.pack>.95&&s.iceCover>.7)
weather(25,0,0,20)
assert(s.pack===0&&s.iceCover<.35&&s.wet>0)
const impacts=impactBuffer(),{pool}=model.terrain
const age=963/1680,rate=(.75+.5*.28)*.89
rainHit(age-.01*rate,(230+510-age*196)/1120,.5,.03,.025,1,pool,impacts,1)
assert(impacts.hits[0].clone().sub(new Vector4(230,0,.01,1)).length()<1e-6)
const shed=canopy(scene,model,impacts)
let land=0,drift=0
for(let i=0;i<2400;i++){
  const {litter,water}=shed(i*dt,dt,1.45,i<100?1:0,new Vector4(0,0,1,0),0)
  if(i===105)assert(water.length)
  for(const l of litter)if(l.landed){
    if(l.floating){assert(pool(l.p.x,l.p.z)<0);drift++}
    else land++
  }
}
assert(land&&drift)
const fly=wildlife(scene,model),spring=new Vector4(1,0,0,0)
const visited=new Set()
let quiet=0,rests=0,departures=0
for(let i=0;i<2400;i++){
  const bugs=fly(i*dt,.75,spring,1,false)
  assert(bugs.filter(b=>b.bug.visible).length<=3)
  if(bugs.every(b=>!b.bug.visible))quiet+=dt
  for(const b of bugs){
    if(b.state==='rest'){
      visited.add(b.target)
      rests++
    }
    if(b.state==='leave')departures++
    assert.equal(new Set(b.recent).size,b.recent.length)
    assert(b.bug.position.toArray().every(Number.isFinite))
  }
}
console.log({heads:visited.size,quiet,rests,departures,land,drift})
assert(quiet>1&&rests&&departures&&visited.size>6)
for(let i=0;i<30;i++){
  const bugs=fly(120+i*dt,.75,spring,1,true)
  assert(bugs.every(b=>!b.target))
  if(i>23)assert(bugs.every(b=>!b.bug.visible))
}
for(let i=0;i<2400;i++){
  const bugs=fly(122+i*dt,.75,new Vector4(0,1,0,0),1,false)
  assert(bugs.every(b=>!b.target||b.target.perennial))
}

// Force a storm warning during a visit rather than during a quiet interval.
const warning=wildlife(scene,model)
for(let i=0;i<=100;i++)warning(i*dt,1,spring,1,false)
const leaving=warning(5.01,1,spring,1,true)
assert(leaving.some(b=>b.state==='leave'&&!b.target))
assert(warning(6.15,1,spring,1,true).every(b=>!b.bug.visible))
const fade=wildlife(scene,model)
fade(0,1,spring,1,false)
const autumn=new Vector4(0,0,1,0)
assert(fade(1,1,autumn,1,false).every(b=>!b.target))
assert(fade(3,1,autumn,1,false).every(b=>!b.bug.visible))
