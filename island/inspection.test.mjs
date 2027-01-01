import assert from 'node:assert/strict'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {inspection} from './inspection.js'

const canvas=Object.assign(new EventTarget(),{
  getRootNode:()=>canvas,style:{},clientWidth:360,clientHeight:640,
  getBoundingClientRect:()=>({left:40,top:10,width:360,height:640}),
  setPointerCapture(){},releasePointerCapture(){}
})
const camera=new T.OrthographicCamera(-360,360,640,-640,1,4000)
camera.position.z=1900
const controls=new OrbitControls(camera,canvas)
const model=new T.Mesh(new T.PlaneGeometry(680,500),new T.MeshBasicMaterial())
model.position.z=155
model.updateMatrixWorld()
inspection(controls,model,()=>{})
function send(type,x,y,button=0){
  canvas.dispatchEvent(Object.assign(new Event(type),{pointerType:'mouse',pointerId:1,clientX:x,clientY:y,
    pageX:x,pageY:y,button,deltaY:-600,deltaMode:0}))
}
function centered(){
  const p=controls.target.clone().project(camera)
  assert(Math.hypot(p.x,p.y)<1e-6)
  assert(Math.abs(controls.target.z-155)<1e-5)
}
send('pointerdown',340,390)
send('pointerup',340,390)
await new Promise(resolve=>setTimeout(resolve,300))
assert(controls.target.distanceTo(new T.Vector3(240,-120,155))<1e-5)
assert.equal(camera.zoom,2.6)
send('pointerdown',220,330)
send('pointermove',280,340)
send('pointerup',280,340)
camera.updateMatrixWorld()
centered()
controls.reset()
camera.updateMatrixWorld()
const p=new T.Vector3(-200,100,155)
for(let i=0;i<10;i++){
  send('wheel',120,280)
  camera.updateMatrixWorld()
  const ndc=p.clone().project(camera)
  assert(Math.abs(ndc.x+200/360)<1e-6&&Math.abs(ndc.y-100/640)<1e-6)
}
assert.equal(camera.zoom,12)
send('pointerdown',220,330,2)
send('pointermove',240,330,2)
send('pointerup',240,330,2)
assert(Math.abs(controls.target.x-(-200*11/12-40/12))<1e-5)
send('pointerdown',220,330)
send('pointermove',250,330)
send('pointerup',250,330)
camera.updateMatrixWorld()
centered()
console.log('Picked surface, orbit, cursor zoom through 12x, pan and depth correction passed')
