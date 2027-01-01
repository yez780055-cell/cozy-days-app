import {strict as assert} from 'node:assert'
import {islandSignals} from '../src/dev/islandSignals.ts'
import {Scene,Vector4} from 'three'
import {lifeGarden} from './life.js'
const make=(total,done,days,status='actual')=>({
  todo:{total,done,topTasks:[{text:'not-for-renderer'}]},
  anniversary:{featured:days==null?undefined:{days,name:'private'}},
  period:{state:status,cycleDay:2}
})
for(let total=0;total<64;total++)for(let done=0;done<=total;done++){
  const s=islandSignals(make(total,done,0))
  assert.equal(s.shoots,Math.min(8,total))
  assert(s.flowers<=s.shoots)
  assert.equal(s.flowers===s.shoots,total===done)
  assert.equal(s.pearl,false)
}
const data=make(4,1,7)
assert.deepEqual(islandSignals(data),{shoots:4,flowers:1,memory:'bud',pearl:false})
assert.equal(islandSignals(data,true).pearl,true)
for(const status of ['predicted','ovulation','fertile','']){
  assert.deepEqual(islandSignals(make(4,1,7,status),true),islandSignals(data))
}
for(const days of [undefined,-1,8,500])assert.equal(islandSignals(make(0,0,days)).memory,'quiet')
const scene=new Scene()
const render=lifeGarden(scene,{terrain:{height:()=>1}})
const mesh=scene.children[0]
const u={seasons:{value:new Vector4()},rain:{value:0},snow:{value:0}}
for(let season=0;season<4;season++)for(const rain of [0,1]){
  u.seasons.value.setScalar(0).setComponent(season,1)
  u.rain.value=rain
  const all=islandSignals(make(9,9,0))
  render(all,u,0,true)
  assert.equal(mesh.count,121)
  const original=mesh.instanceMatrix.array.slice()
  assert(original.every(Number.isFinite))
  render(all,u,.1,false)
  assert.deepEqual(mesh.instanceMatrix.array,original)
  render(islandSignals(make(0,0)),u,0,true)
  assert.equal(mesh.count,0)
}
console.log('2080 task combinations, seven-day anniversary window, opt-in, prediction privacy and 8 weather/season fixtures passed')
