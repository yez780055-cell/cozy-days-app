import {Raycaster,Vector3} from 'three'

// Orthographic zoom preserves screen position but cannot infer surface depth.
// Pick only when selecting a point or starting an orbit after zooming/panning.
export function inspection(controls,model,onView,isBlocked=()=>false){
  const camera=controls.object,canvas=controls.domElement
  controls.zoomToCursor=true
  controls.enablePan=true
  controls.screenSpacePanning=true
  controls.maxZoom=12
  const ray=new Raycaster(),lastTarget=new Vector3()
  let pending,gesture,needsDepth=false,zoom
  const pointers=new Set()
  function remember(){
    lastTarget.copy(controls.target)
    zoom=camera.zoom
  }
  function cancel(){
    clearTimeout(pending)
    gesture=null
  }
  function sync(){
    cancel()
    needsDepth=false
    remember()
  }
  function pick(x,y){
    camera.updateMatrixWorld()
    ray.setFromCamera({x,y},camera)
    const meshes=[]
    model.traverseVisible(m=>{
      if(m.isMesh&&m.material.visible&&m.material.opacity>0&&m.name!=='Mist')meshes.push(m)
    })
    return ray.intersectObjects(meshes,false)[0]?.point
  }
  function pivot(point,scale){
    if(!point)return
    camera.position.sub(controls.target).add(point)
    controls.target.copy(point)
    camera.zoom=scale
    camera.updateProjectionMatrix()
    controls.update()
    sync()
  }
  remember()
  controls.addEventListener('change',()=>{
    if(zoom!==camera.zoom||lastTarget.distanceToSquared(controls.target)>1e-8){
      needsDepth=true
      remember()
    }
    onView()
  })
  canvas.addEventListener('wheel',cancel,true)
  canvas.addEventListener('pointerdown',e=>{
    cancel()
    pointers.add(e.pointerId)
    if(!isBlocked()&&pointers.size===1&&e.button===0&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey){
      gesture={x:e.clientX,y:e.clientY}
    }
  },true)
  canvas.addEventListener('pointermove',e=>{
    if(!gesture||!pointers.has(e.pointerId))return
    if(needsDepth&&camera.zoom>1.1){
      needsDepth=false
      const point=pick(0,0)
      if(point){
        // Translate only along the optical axis. Keep the drag in progress.
        camera.position.sub(controls.target).add(point)
        controls.target.copy(point)
        remember()
      }
    }
    if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>5)gesture=null
  },true)
  canvas.addEventListener('pointercancel',e=>{
    pointers.delete(e.pointerId)
    cancel()
  },true)
  canvas.addEventListener('pointerup',e=>{
    if(!pointers.delete(e.pointerId)||!gesture||isBlocked())return
    const {left,top,width,height}=canvas.getBoundingClientRect()
    const x=2*(e.clientX-left)/width-1,y=1-2*(e.clientY-top)/height
    gesture=null
    // Give double-click reset priority over the first tap.
    pending=setTimeout(()=>{if(!isBlocked())pivot(pick(x,y),Math.max(camera.zoom,2.6))},260)
  },true)
  return sync
}
