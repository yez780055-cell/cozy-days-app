import assert from 'node:assert/strict'
import * as T from 'three'
import {buildIsland} from './model.js'
import {spatial} from './ambience.js'
import {caveAngle,recess,seepage} from './hollows.js'
import {illumination,terminator,lunarPhase} from './moon.js'

assert.equal(lunarPhase(Date.UTC(2000,0,6,18,14)),0)
assert(illumination(lunarPhase(Date.UTC(2024,3,8,18)))<.01)
assert(illumination(lunarPhase(Date.UTC(2024,2,25,7)))>.99)
for(let k=0;k<8;k++){
  let lit=0,total=0
  for(let i=-60;i<=60;i++)for(let j=-60;j<=60;j++){
    if(i*i+j*j>3600)continue
    if(terminator(i/60,j/60,k/8)>0)lit++
    total++
  }
  assert(Math.abs(lit/total-illumination(k/8))<.012)
}
assert(terminator(.7,0,.25)>0&&terminator(.7,0,.75)<0)
const src=new T.Vector3(262,-34,201),right=new T.Vector3(1,0,0),center=new T.Vector3()
assert(spatial(src,center,right,1).pan>0)
assert(spatial(src,center,right.clone().negate(),1).pan<0)
assert(spatial(src,src,right,4).gain>spatial(src,center,right,4).gain)
assert(recess(caveAngle,2.24)===1&&recess(caveAngle,0)===0)
const model=buildIsland(),scene=new T.Scene()
const drip=seepage(scene,model)
let splashes=0
for(let i=0;i<280;i++){
  if(drip(i/10,.5))splashes++
  assert(!drip(i/10,.5))
}
assert.equal(splashes,10)
for(const name of ['Woodland glade','Cave quartz','Fern shelf']){
  const g=model.getObjectByName(name).geometry
  assert(g.attributes.position.array.every(Number.isFinite))
  assert(g.index.array.every(i=>i<g.attributes.position.count))
}
console.log('Eight phases, two reference dates, stereo rotation, attenuation and ten individual cave drips passed')
