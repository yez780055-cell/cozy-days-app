import assert from 'node:assert/strict'
import * as T from 'three'
import {detail,profiles,stats} from './quality.js'
import {buildIsland} from './model.js'

assert.deepEqual(stats([70,10,50,20]),{median:35,p95:70})
assert.equal(stats(Array.from({length:100},(_,i)=>100-i)).p95,95)
const model=buildIsland(),lod=detail(model)
const g=model.getObjectByName('Grass').geometry
const camera=new T.OrthographicCamera(-360,360,640,-640,1,4000)
const full=new Map(model.children.map(m=>[m.name,m.geometry.index]))
const sizes={}
for(const mode of ['high','balanced','eco']){
  lod.update(camera,mode)
  let n=0
  for(const {geometry,name} of model.children){
    const {index,attributes}=geometry
    assert.equal(index.count%3,0)
    assert(index.array.every(i=>i<attributes.position.count),name)
    if(mode==='high')assert.equal(index,full.get(name))
    n+=index.count/3
  }
  sizes[mode]=n
  const blades=new Set()
  for(const i of g.index.array)if(i%7===6)blades.add(i)
  assert.equal(blades.size,g.attributes.rootPoint.count/7)
}
console.log(sizes)
assert(sizes.high>sizes.balanced&&sizes.balanced>sizes.eco)
assert(profiles.high.width>profiles.balanced.width&&profiles.balanced.width>profiles.eco.width)
const point=new T.Vector3()
for(const [x,y,z,zoom] of [[230,0,15,3.25],[-93,22,33,3.6],[265,-40,202,4.6],[-224,39,238,3.7]]){
  camera.position.set(x+290,y+1560,z+1230)
  camera.lookAt(x,y,z)
  camera.zoom=zoom
  camera.updateProjectionMatrix()
  lod.update(camera,'balanced')
  const drawn=new Set(g.index.array.subarray(0,g.drawRange.count))
  assert(g.drawRange.count>0&&g.drawRange.count<full.get('Grass').count)
  for(let i=0;i<g.attributes.position.count;i++){
    point.fromBufferAttribute(g.attributes.position,i).project(camera)
    if(Math.max(Math.abs(point.x),Math.abs(point.y))<=1)assert(drawn.has(i),'missing visible blade')
  }
  let saved=0
  const mirror=camera.clone()
  for(const m of model.children){
    if(m.geometry===g)continue
    const geo=m.geometry
    const original=geo.index
    m.onBeforeRender(null,null,mirror)
    assert.equal(geo.index,original)
    m.onAfterRender()
    m.onBeforeRender(null,null,camera)
    if(geo.index!==original){
      saved+=original.count-geo.drawRange.count
      const retained=new Set(geo.index.array.subarray(0,geo.drawRange.count))
      for(const idx of new Set(original.array)){
        point.fromBufferAttribute(geo.attributes.position,idx).project(camera)
        if(Math.max(Math.abs(point.x),Math.abs(point.y))<=1)assert(retained.has(idx),m.name)
      }
    }
    m.onAfterRender()
    assert.equal(geo.index,original)
    assert.equal(geo.drawRange.count,Infinity)
  }
  assert(saved>0)
  console.log('crop',x,z,g.drawRange.count/3,'other triangles skipped',saved/3)
}
const exported=lod.exportModel()
for(const m of exported.children){
  assert.equal(m.geometry.index.count,full.get(m.name).count)
  assert.equal(m.geometry.drawRange.count,Infinity)
}
const close=g.index
for(const [zoom,expectedNear] of [[1.51,true],[1.33,false],[1.51,false],[1.72,true]]){
  camera.zoom=zoom
  camera.updateProjectionMatrix()
  lod.update(camera,'balanced')
  assert.equal(g.index===close,expectedNear)
}
camera.zoom=1
lod.update(camera,'high')
assert.equal(g.index,full.get('Grass'))
assert.equal(g.drawRange.count,Infinity)
