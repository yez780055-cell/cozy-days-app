import assert from 'node:assert/strict'
import {buildIsland} from './model.js'
import {brook,steps,pathDistance,bank} from './landscape.js'
import {minnow} from './shoal.js'
const model=buildIsland()
const {height,pool}=model.terrain
const radius=f=>Math.hypot(f.root.x,f.root.z)
const rim=model.blooms.filter(f=>radius(f)>338*.85)
const interior=model.blooms.filter(f=>radius(f)<338*.6)
const overlap=model.blooms.filter(f=>pathDistance(f.root.x,f.root.z)<1||bank(f.root.x,f.root.z)<0)
console.log({total:model.blooms.length,rim:rim.length,interior:interior.length,overlap:overlap.length})
assert(interior.length>=20&&rim.length/model.blooms.length<.84)
assert.equal(overlap.length,0)
assert(steps.every(([x,z])=>pathDistance(x,z)===0))
let last=Infinity
for(let x=54;x<=194;x+=.5){
  const {y,z}=brook(x)
  assert(y<=last&&y>height(x,z))
  last=y
}
assert(pool(194,brook(194).z)<0&&last<.3)
let clearance=Infinity
for(let i=0;i<5;i++)for(let t=0;t<240;t+=.1){
  const {x,y,z}=minnow(t,i)
  clearance=Math.min(clearance,y-height(x,z))
  assert(y< -4&&pool(x,z)<-6)
}
console.log({clearance})
assert(clearance>2)
for(const name of ['Eelgrass','Duckweed','Seep'])assert(model.getObjectByName(name))

// Exercise camera space independently of the browser's cloud texture rasterizer.
import * as T from 'three'
import {horizon} from './horizon.js'
const scene=new T.Scene(),camera=new T.OrthographicCamera()
let az=0
const controls={target:new T.Vector3(),getAzimuthalAngle:()=>az,getPolarAngle:()=>1.24}
const light={daylight:{value:1},skyTint:{value:new T.Color(0xb8daff)}}
globalThis.document={createElement:()=>({getContext:()=>({
  createRadialGradient:()=>({addColorStop(){}}),fillRect(){}
})})}
const update=horizon(scene,camera,controls,light)
delete globalThis.document
const [rig]=scene.children
const rocks=rig.children.filter(m=>m.isMesh)
update(0,0,'balanced',false)
assert.equal(rocks.length,5)
assert(rocks.every(m=>m.visible&&m.position.z<-700))
const xs=rocks.map(m=>m.position.x)
const clearOpacity=rocks[0].material.opacity
az=.6
update(1,.7,'balanced',false)
assert(rocks[0].position.x-xs[0]>rocks[2].position.x-xs[2])
assert(rocks[0].material.opacity<clearOpacity)
update(1,0,'eco',false)
assert.equal(rocks.filter(m=>m.visible).length,2)
camera.zoom=3
update(1,0,'balanced',false)
assert(!rig.visible)
