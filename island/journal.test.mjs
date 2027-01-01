import assert from 'node:assert/strict'
import * as T from 'three'
import {journal} from './journal.js'

// Only the printed cover needs a canvas. Exercise real meshes and hinge transforms.
const brush=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>brush})}
const scene=new T.Scene(),camera=new T.OrthographicCamera(-360,360,640,-640,1,4000)
const target0=new T.Vector3(0,105,0),position0=new T.Vector3(0,755,1900)
const controls={target0,position0,target:target0.clone(),enabled:true,update(){camera.lookAt(this.target)}}
function reset(){
  camera.position.copy(position0)
  camera.zoom=1
  controls.target.copy(target0)
}
reset()
let motion=true,opens=0,returns=0
const api=journal(scene,camera,controls,{height:()=>40},reset,()=>motion)
const enter=()=>api.begin(true,0,()=>opens++)
const back=n=>api.begin(false,n,()=>returns++)
enter()
api.step(0)
api.step(620)
const book=scene.children[0]
assert(book.visible&&book.scale.x>0)
assert(!controls.enabled)
const angle=book.children[0].rotation.y
api.step(800)
assert(book.children[0].rotation.y<angle)
back(0)
api.step(810)
api.step(1600)
assert.equal(opens,0)
assert.equal(returns,1)
assert(controls.enabled&&!book.visible)
for(const [local,count,visit] of [[false,1,false],[true,0,false],[true,1,true]]){
  enter()
  api.step(0)
  api.step(1120)
  if(local)api.complete()
  back(count)
  api.step(1200)
  assert.equal(api.revealing,visit)
  api.step(2140)
  assert.equal(api.moving,visit)
  if(visit)assert.equal(camera.zoom,5.1)
  api.step(3000)
  assert(!api.moving&&!book.visible&&camera.zoom===1)
}
motion=false
enter()
back(1)
assert.equal(opens,4)
assert.equal(returns,5)
assert.equal(scene.children.length,1)
console.log('hinge, reverse, remote update, undone, local bloom, reduced motion and reuse passed')
