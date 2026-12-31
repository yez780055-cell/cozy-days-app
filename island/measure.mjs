import assert from 'node:assert/strict'
import {buildIsland} from './model.js'
import {centreline} from './wind.js'
import {sheetPoint,lipAngle} from './water.js'
const model=buildIsland()
const {height,rim,pool}=model.terrain
let triangles=0
for(const {geometry:g,name} of model.children){
  for(const a of Object.values(g.attributes)){
    assert.equal(a.count,g.attributes.position.count,name)
    assert(a.array.every(Number.isFinite),name)
  }
  assert(g.index.array.every(i=>i<g.attributes.position.count),name)
  triangles+=g.index.count/3
}
console.log({triangles,flowers:model.blooms.length})
const tree=model.getObjectByName('Tree').geometry.attributes.position
// Spatial hash verifies that every anchor lies on a shoot, not just that
// its stored coordinates agree with the leaf mesh.
const key=(x,y,z)=>Math.floor(x)*1e6+Math.floor(y)*1000+Math.floor(z)
const wood=new Set()
for(let i=0;i<tree.count;i++)wood.add(key(tree.getX(i),tree.getY(i),tree.getZ(i)))
function attached(x,y,z){
  for(let k=-1;k<=1;k++)for(let l=-1;l<=1;l++)for(let m=-1;m<=1;m++){
    if(wood.has(key(x+k,y+l,z+m)))return true
  }
  return false
}
const crown=model.getObjectByName('Crown').geometry.attributes
for(let i=0;i<crown.position.count;i+=5){
  assert(attached(...crown.position.array.subarray(3*i,3*i+3)))
  for(const axis of ['getX','getY','getZ'])assert.equal(crown.position[axis](i),crown.rootPoint[axis](i))
}
console.log('leaf anchors',crown.position.count/5,'wood vertices',tree.count)
for(let i=-10;i<=10;i++){
  const lip=sheetPoint(i/10,0,rim)
  assert(Math.abs(Math.hypot(lip.x,lip.z)-rim(lipAngle+i*.0053))<1e-5)
  assert(pool(lip.x,lip.z)<0)
  assert(height(lip.x,lip.z)<lip.y)
}
// A complete drift cycle must stay inside the wetted footprint.
for(let i=0;i<=1000;i++){
  const z=-124+i*.332,f=Math.max(0,Math.min(1,(z-98)/94)),s=f*f*(3-2*f)
  for(const wave of [-7,7]){
    const x=(226+31*Math.sin(z*.015)+wave)*(1-s)+267*s
    assert(pool(x,z)<0)
  }
}
const grass=model.getObjectByName('Grass').geometry.attributes
console.log('blades',grass.position.count/7)
for(const power of [0,1,1.65,2.178]){
  let n=0,stretch=0,under=0,total=0,max=0
  for(let i=0;i<grass.position.count;i+=70){
    const [x,y,z]=grass.rootPoint.array.subarray(i*3,i*3+3)
    const [length,lx,lz,shelter]=grass.bladeData.array.subarray(i*4,i*4+4)
    const base=centreline(x,z,length,lx,lz,shelter,0,0)
    for(let t=0;t<20;t+=.5){
      const {X,Y,Z,arc}=centreline(x,z,length,lx,lz,shelter,t,power)
      const shift=Math.hypot(X-base.X,Y-base.Y,Z-base.Z)
      total+=shift
      max=Math.max(max,shift)
      if(y+Y<height(x+X,z+Z))under++
      if(arc>1.2*base.arc)stretch++
      n++
    }
  }
  assert.equal(stretch,0)
  assert.equal(under,0)
  assert(power?total>0:total===0)
  console.log({power,n,stretch,under,avgTip:total/n,max})
}
