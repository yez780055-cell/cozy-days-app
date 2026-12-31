import assert from 'node:assert/strict'
import {conditions,forecasts,solar,tour} from './atmosphere.js'
import {buildIsland} from './model.js'

assert.equal(new Set(forecasts.map(f=>f[0])).size,15)
for(const [label,cover,visibility,temperature,intensity,phase,wind] of forecasts){
  const state=conditions({cover,visibility,temperature,intensity,phase,wind})
  assert(Math.abs(state.snow+state.rain-intensity/100)<1e-8,label)
  assert(state.haze>=0&&state.haze<=1&&state.wind===wind)
}
for(const [s,w,h] of tour)assert(s>=0&&s<4&&forecasts[w]&&h>=0&&h<24)
const custom={cover:50,visibility:3,intensity:100,phase:'auto',wind:.25}
assert.equal(conditions({...custom,temperature:-5}).snow,1)
assert.equal(conditions({...custom,temperature:5}).rain,1)
assert.equal(conditions({...custom,temperature:1}).rain,.5)
assert.equal(solar(0).daylight,0)
assert.equal(solar(12).daylight,1)
assert(solar(9).x<0&&solar(15).x>0)
const model=buildIsland()
const landings=model.blooms.filter(f=>f.perennial&&f.head.z>30&&f.head.y>21)
assert(landings.length>=6)
for(let i=0;i<4;i++){
  const habitats=model.children.filter(m=>m.userData.season===i)
  assert(habitats.length>=2)
  for(const m of habitats){
    const a=m.geometry.attributes
    assert(a.startAt.array.every(x=>x>=0&&x+.45<=1))
    assert.equal(a.rootPoint.count,a.position.count)
  }
  console.log(i,habitats.map(m=>m.name))
}
console.log('Verified 15 presets, solar cycle, habitats and',landings.length,'shared flower targets')
