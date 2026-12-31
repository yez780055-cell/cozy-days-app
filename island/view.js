import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {buildIsland} from './model.js'

const main=document.querySelector('main')
const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
renderer.setSize(900,1600,false)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
main.prepend(renderer.domElement)
const scene=new T.Scene(), model=buildIsland()
const camera=new T.OrthographicCamera(-360,360,640,-640,1,4000)
const controls=new OrbitControls(camera,renderer.domElement)
controls.enablePan=false
controls.target.y=105
camera.position.set(0,755,1900)
controls.update()
controls.minZoom=.55
controls.maxZoom=3
controls.saveState()
const key=new T.DirectionalLight(0xfff2c9,3.1)
key.position.set(-530,850,-450)
key.castShadow=true
Object.assign(key.shadow.camera,{left:-456,right:456,top:456,bottom:-456,near:200,far:1800})
key.shadow.mapSize.set(2048,2048)
key.shadow.bias=-.0003
key.shadow.normalBias=1.1
const fill=new T.DirectionalLight(0xfff5ea,.85)
fill.position.set(3,4,6)
scene.add(model,key,fill,new T.HemisphereLight(0xe3edff,0xffeddf,1.85))
function draw(){
  document.querySelector('#sun').style.opacity=Math.max(0,1-Math.abs(controls.getAzimuthalAngle())*3-Math.abs(camera.zoom-1)*4)
  renderer.render(scene,camera)
}
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
controls.addEventListener('change',draw)
main.ondblclick=()=>controls.reset()
async function download(){
  const glb=await new GLTFExporter().parseAsync(model,{binary:true})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([glb]))
  a.download='CozyDays.glb'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
window.onkeydown=e=>{
  if(e.key==='Home')controls.reset()
  if(e.key==='h')document.querySelector('.overlay').toggleAttribute('hidden')
  if(e.key==='g')download()
}
draw()
main.dataset.triangles=renderer.info.render.triangles
