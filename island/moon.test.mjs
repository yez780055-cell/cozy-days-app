import * as T from 'three'
import assert from 'node:assert/strict'
import {moonBody,phaseLight,illumination} from './moon.js'
const scene=new T.Scene(),camera=new T.OrthographicCamera(-360,360,640,-640,1,4000)
const direction={value:new T.Vector3()}
const show=moonBody(scene,camera,direction)
const [body,glow]=scene.children
assert(body.geometry.isSphereGeometry||body.geometry.type==='SphereGeometry')
const p=body.geometry.attributes.position
const sample=new T.Vector3()
const radii=Array.from({length:p.count},(_,i)=>sample.fromBufferAttribute(p,i).length())
assert(Math.max(...radii)-Math.min(...radii)>.005)
for(const zoom of [.55,1,3.5,12]){
  camera.zoom=zoom
  camera.position.set(330,410,-1500)
  camera.lookAt(0,0,0)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  for(let i=0;i<8;i++){
    const phase=i/8
    show(.32,.57,phase,1,.53)
    assert.equal(body.visible,i!==0)
    assert.equal(glow.visible,i!==0)
    if(!i)continue
    const center=body.position.clone().project(camera)
    assert(Math.abs(center.x-.32)<1e-6&&Math.abs(center.y-.57)<1e-6)
    assert(Math.abs(center.z)<1)
    assert.equal(body.scale.x*zoom,34)
    assert.equal(body.material.uniforms.sunward,direction)
    assert(Math.abs((1+direction.value.z)/2-illumination(phase))<1e-7)
  }
}
assert(phaseLight(.25).x>0&&phaseLight(.75).x<0)
assert(phaseLight(.25).y<0&&phaseLight(.75).y<0)
show(0,0,.5,0,.54)
assert(!body.visible&&!glow.visible)
console.log('Checked 8 phases, shared light direction, 4 zoom levels, relief and obscuration')
