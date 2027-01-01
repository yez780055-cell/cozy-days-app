import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { stepSpring } from './pond-calendar.js'

const {sin,abs,min,max,PI,hypot}=Math

export const VISIBLE_WINDOW=5.4
const POOL_SIZE=10
const STEP_Z=25
const BASE_X=-36
const TOP_Z=18

// Compute edge scale & opacity for a continuous slot index relative to scroll:
// - inside [0.25, VISIBLE_WINDOW - 0.35]: full scale 1.0
// - sliding past top (< 0.25): smoothly shrinks to 0 before disappearing at -1.05
// - sliding past bottom (> VISIBLE_WINDOW - 0.35): smoothly shrinks to 0 at VISIBLE_WINDOW + 0.9
export function edgeVisibility(slotPos){
  const topShrink=T.MathUtils.smoothstep(slotPos,-1.05,.25)
  const botShrink=1-T.MathUtils.smoothstep(slotPos,VISIBLE_WINDOW-.35,VISIBLE_WINDOW+.95)
  const scale=max(0,min(1,topShrink*botShrink))
  return {scale,visible:scale>.015}
}

// Compute ground-hugging horizontal stake placement on the open sunlit meadow.
export function stakePosition(terrain,slotPos){
  const z=TOP_Z+slotPos*STEP_Z
  // Subtle gentle curve on the open central meadow beside the stone path.
  const x=BASE_X-5*sin(slotPos*.42)
  const y=terrain.height(x,z)+7.5
  const flowerX=x+62
  const flowerZ=z+1
  const flowerY=terrain.height(flowerX,flowerZ)
  return {x,y,z,flowerX,flowerZ,flowerY}
}

const CAT_COLORS={
  work:    {accent:'#4c7ca8',petal:0x9fc7f0},
  life:    {accent:'#3c7a62',petal:0xffcf9c},
  study:   {accent:'#c68b38',petal:0xf7d788},
  shopping:{accent:'#cf6868',petal:0xf6a9b6},
  default: {accent:'#4b8b7c',petal:0xd6c7ff},
}

function catPalette(categoryId){
  return CAT_COLORS[categoryId]||CAT_COLORS.default
}

function truncateText(ctx,text,maxWidth){
  const raw=(text||'未命名待办').trim()
  if(ctx.measureText(raw).width<=maxWidth)return raw
  let out=raw
  while(out.length>1&&ctx.measureText(out+'…').width>maxWidth){
    out=out.slice(0,-1)
  }
  return out+'…'
}

function drawFrontCanvas(canvas,item){
  const c=canvas.getContext('2d')
  const w=canvas.width,h=canvas.height
  c.clearRect(0,0,w,h)
  const pal=catPalette(item.categoryId)

  // Warm hinoki/bamboo wood surface with subtle grain lines.
  c.fillStyle=item.selected?'#fffdf5':'#f8eed8'
  c.fillRect(0,0,w,h)
  c.fillStyle='rgba(155, 118, 72, 0.06)'
  for(let y=8;y<h;y+=12)c.fillRect(0,y,w,2)

  // Left lacquered category tip (omikuji / wooden slip look).
  c.fillStyle=pal.accent
  c.fillRect(0,0,28,h)

  // Subtle decorative notch line near the lacquer band.
  c.fillStyle='rgba(255,255,255,0.45)'
  c.fillRect(28,0,3,h)

  // Selected ring accent border
  if(item.selected){
    c.strokeStyle='#335c4c'
    c.lineWidth=8
    c.strokeRect(4,4,w-8,h-8)
  }else{
    c.strokeStyle='rgba(116, 88, 56, 0.22)'
    c.lineWidth=3
    c.strokeRect(1.5,1.5,w-3,h-3)
  }

  // Title text horizontally along the wooden slip.
  c.fillStyle='#24382f'
  c.font='700 38px system-ui,-apple-system,sans-serif'
  c.textBaseline='middle'
  const textX=50
  const maxW=w-textX-64
  c.fillText(truncateText(c,item.text,maxW),textX,h/2+1)

  // Right end subtle dot indicator
  c.beginPath()
  c.arc(w-32,h/2,10,0,PI*2)
  c.strokeStyle=pal.accent
  c.lineWidth=3.5
  c.stroke()
}

function drawBackCanvas(canvas,item){
  const c=canvas.getContext('2d')
  const w=canvas.width,h=canvas.height
  c.clearRect(0,0,w,h)

  // Soft sage-tinted finished wooden back face.
  c.fillStyle='#e4f1e8'
  c.fillRect(0,0,w,h)
  c.fillStyle='#3b7a5e'
  c.fillRect(0,0,28,h)

  if(item.selected){
    c.strokeStyle='#335c4c'
    c.lineWidth=8
    c.strokeRect(4,4,w-8,h-8)
  }else{
    c.strokeStyle='rgba(59, 122, 94, 0.28)'
    c.lineWidth=3
    c.strokeRect(1.5,1.5,w-3,h-3)
  }

  // Checkmark seal on the left
  const cx=60,cy=h/2
  c.beginPath()
  c.arc(cx,cy,18,0,PI*2)
  c.fillStyle='#3b7a5e'
  c.fill()
  c.strokeStyle='#fffaf2'
  c.lineWidth=4.5
  c.lineCap='round'
  c.lineJoin='round'
  c.beginPath()
  c.moveTo(cx-7,cy+1)
  c.lineTo(cx-1.5,cy+6.5)
  c.lineTo(cx+8.5,cy-6)
  c.stroke()

  // Title with gentle strikethrough
  c.fillStyle='#4e6b5e'
  c.font='600 36px system-ui,-apple-system,sans-serif'
  c.textBaseline='middle'
  const textX=94
  const maxW=w-textX-26
  const txt=truncateText(c,item.text,maxW)
  c.fillText(txt,textX,cy+1)
  const tw=c.measureText(txt).width
  c.strokeStyle='#5a7a6c'
  c.lineWidth=3
  c.beginPath()
  c.moveTo(textX,cy+2)
  c.lineTo(textX+tw,cy+2)
  c.stroke()
}

function buildFlowerMesh(){
  const root=new T.Group()
  const stemMat=new T.MeshStandardMaterial({color:0x588642,roughness:.75,emissive:0x1b3314,emissiveIntensity:.35})
  const stem=new T.Mesh(new T.CylinderGeometry(.8,1.15,10,7),stemMat)
  stem.position.y=5
  stem.castShadow=true
  root.add(stem)

  const head=new T.Group()
  head.position.y=10.5
  root.add(head)

  const petalMat=new T.MeshStandardMaterial({
    color:0xffcf9c,
    roughness:.45,
    emissive:0x5e4124,
    emissiveIntensity:.4,
  })
  const petalGeo=new T.SphereGeometry(1,8,6)
  const petals=[]
  for(let k=0;k<6;k++){
    const pivot=new T.Group()
    pivot.rotation.y=(k*PI*2)/6
    const p=new T.Mesh(petalGeo,petalMat)
    p.scale.set(2.1,1,4.3)
    p.position.set(0,1,3.1)
    pivot.add(p)
    head.add(pivot)
    petals.push(pivot)
  }

  const coreMat=new T.MeshStandardMaterial({
    color:0xf4b942,
    roughness:.4,
    emissive:0x78500b,
    emissiveIntensity:.55,
  })
  const core=new T.Mesh(new T.SphereGeometry(2.1,10,8),coreMat)
  core.position.y=1.1
  head.add(core)

  return {root,head,petals,petalMat,core}
}

export function todoStakes(scene,camera,controls,terrain,domElement,reset,canMove){
  const group=new T.Group()
  group.name='TodoPathStakes'
  group.visible=false
  scene.add(group)

  // Slender horizontal wooden slip lying flat on the meadow grass.
  const slipGeo=new RoundedBoxGeometry(108,4.6,18,3,1.8)
  const slipMat=new T.MeshStandardMaterial({
    color:0xd8bc94,
    roughness:.66,
    metalness:.03,
    emissive:0x3f3222,
    emissiveIntensity:.32,
  })
  const faceGeo=new T.PlaneGeometry(104,15.6)
  const hitGeo=new T.BoxGeometry(118,16,23)
  const hitMat=new T.MeshBasicMaterial({visible:false})

  const hitTargets=[]
  const pool=[]

  for(let i=0;i<POOL_SIZE;i++){
    const pivot=new T.Group()
    pivot.visible=false

    const slipGroup=new T.Group()
    pivot.add(slipGroup)

    const body=new T.Mesh(slipGeo,slipMat)
    body.castShadow=true
    body.receiveShadow=true
    slipGroup.add(body)

    const frontCanvas=document.createElement('canvas')
    frontCanvas.width=512
    frontCanvas.height=96
    const frontTex=new T.CanvasTexture(frontCanvas)
    frontTex.colorSpace=T.SRGBColorSpace
    const frontFace=new T.Mesh(faceGeo,new T.MeshBasicMaterial({map:frontTex}))
    frontFace.rotation.x=-PI/2
    frontFace.position.y=2.42
    slipGroup.add(frontFace)

    const backCanvas=document.createElement('canvas')
    backCanvas.width=512
    backCanvas.height=96
    const backTex=new T.CanvasTexture(backCanvas)
    backTex.colorSpace=T.SRGBColorSpace
    const backFace=new T.Mesh(faceGeo,new T.MeshBasicMaterial({map:backTex}))
    // Rotate so when the wooden slip flips 180° around X, backFace reads upright!
    backFace.rotation.x=PI/2
    backFace.position.y=-2.42
    slipGroup.add(backFace)

    const hit=new T.Mesh(hitGeo,hitMat)
    hit.userData.poolIndex=i
    slipGroup.add(hit)
    hitTargets.push(hit)

    const flower=buildFlowerMesh()
    pivot.add(flower.root)

    group.add(pivot)
    pool.push({
      pivot,slipGroup,frontCanvas,frontTex,backCanvas,backTex,flower,hit,
      itemIndex:-1,
      itemId:null,
      sig:'',
    })
  }

  // Per-item spring state keyed by todo id so scrolling never loses flip/pull animation.
  const itemSprings=new Map()
  function ensureSpring(item,index,isNewBatch){
    let st=itemSprings.get(item.id)
    if(!st){
      st={
        pop:{v:0,vel:0,target:1},
        pull:{v:0,vel:0,target:item.selected?1:0},
        flip:{v:item.completed?1:0,vel:0,target:item.completed?1:0},
        bloom:{v:item.completed?1:0,vel:0,target:item.completed?1:0},
        delay:isNewBatch?.03+min(index,6)*.045:0,
        completed:!!item.completed,
        selected:!!item.selected,
      }
      itemSprings.set(item.id,st)
      return st
    }
    if(isNewBatch){
      st.pop.v=0;st.pop.vel=0;st.pop.target=1
      st.delay=.03+min(index,6)*.045
    }else{
      st.pop.target=1
    }
    st.pull.target=item.selected?1:0
    if(st.completed!==!!item.completed){
      st.completed=!!item.completed
      st.flip.target=st.completed?1:0
      st.flip.vel=st.completed?6:-6
      st.bloom.target=st.completed?1:0
      st.bloom.vel=st.completed?7:-4
    }
    st.selected=!!item.selected
    return st
  }

  let active=false
  let closing=false
  let awaitCam=false
  let onSelectCb=null
  let closeDoneCb=null
  let items=[]
  let currentBatchKey=''
  let scroll=0
  let scrollTarget=0
  let scrollVel=0
  let origin=null
  let camT=0,camFrom=0,camTo=0,camStart=0,camDur=720,camMoving=false

  // High-angle meadow view so horizontal slips read cleanly with zero canopy occlusion.
  const pathTarget=new T.Vector3(-34,14,82)
  const pathOffset=new T.Vector3(50,1520,760)
  const tmpOffset=new T.Vector3(),tmpHome=new T.Vector3()
  const raycaster=new T.Raycaster(),pointer=new T.Vector2()

  // Pointer drag scrolling + tap picking (1a: tap slip to pull out, tap empty grass to put back).
  let drag=null

  function maxScroll(){
    return max(0,items.length-5)
  }

  function fitZoom(){
    const w=camera.right*2,h=camera.top*2
    return Math.min(w/188,h/350)
  }

  function applyState(state,forcePop){
    const nextItems=Array.isArray(state?.items)?state.items:[]
    const batchKey=state?.batchKey||''
    const isNewBatch=forcePop||batchKey!==currentBatchKey
    currentBatchKey=batchKey
    items=nextItems

    const keepIds=new Set(items.map(it=>it.id))
    for(const id of itemSprings.keys()){
      if(!keepIds.has(id))itemSprings.delete(id)
    }

    if(isNewBatch){
      scroll=0
      scrollTarget=0
      scrollVel=0
    }else{
      const limit=maxScroll()
      if(scrollTarget>limit)scrollTarget=limit
      if(scrollTarget<0)scrollTarget=0
    }

    items.forEach((item,idx)=>{
      ensureSpring(item,idx,isNewBatch)
    })
  }

  function onPointerDown(e){
    if(!active||closing||awaitCam||e.button>0)return
    drag={x:e.clientX,y:e.clientY,lastY:e.clientY,moved:false,time:performance.now()}
    scrollVel=0
  }

  function onPointerMove(e){
    if(!active||closing||awaitCam||!drag)return
    const dy=e.clientY-drag.lastY
    const totalMove=hypot(e.clientX-drag.x,e.clientY-drag.y)
    if(totalMove>6)drag.moved=true
    if(drag.moved&&items.length>0){
      // Drag finger UP (negative dy) scrolls list DOWN (increases scrollTarget) so upper slips shrink & vanish.
      const deltaSlots=-dy/56
      scrollTarget+=deltaSlots
      const limit=maxScroll()
      // Soft rubber-band resistance past ends.
      if(scrollTarget<-.45)scrollTarget=-.45
      if(scrollTarget>limit+.45)scrollTarget=limit+.45
      scrollVel=deltaSlots*18
    }
    drag.lastY=e.clientY
  }

  function onPointerUp(e){
    if(!active||closing||awaitCam||!drag)return
    const wasDrag=drag.moved
    drag=null
    // Clamp rubber-band back to valid scroll range on release.
    scrollTarget=T.MathUtils.clamp(scrollTarget,0,maxScroll())
    if(wasDrag)return

    const rect=domElement.getBoundingClientRect()
    pointer.x=((e.clientX-rect.left)/rect.width)*2-1
    pointer.y=-((e.clientY-rect.top)/rect.height)*2+1
    raycaster.setFromCamera(pointer,camera)
    const activeHits=pool.filter(p=>p.pivot.visible&&p.itemId!==null).map(p=>p.hit)
    const hits=raycaster.intersectObjects(activeHits,false)
    if(!hits.length){
      // 1a: tapping empty grass puts the pulled slip back cleanly.
      onSelectCb?.(null)
      return
    }
    const pIdx=hits[0].object.userData.poolIndex
    const slot=pool[pIdx]
    if(!slot||slot.itemId===null)return
    onSelectCb?.(slot.itemId)
  }

  function onWheel(e){
    if(!active||closing||awaitCam)return
    e.preventDefault()
    scrollTarget=T.MathUtils.clamp(scrollTarget+e.deltaY/120,0,maxScroll())
  }

  domElement.addEventListener('pointerdown',onPointerDown)
  domElement.addEventListener('pointermove',onPointerMove)
  domElement.addEventListener('pointerup',onPointerUp)
  domElement.addEventListener('pointercancel',()=>{drag=null;scrollTarget=T.MathUtils.clamp(scrollTarget,0,maxScroll())})
  domElement.addEventListener('wheel',onWheel,{passive:false})

  function open(state,onSelect,onReady){
    onSelectCb=onSelect||null
    closing=false
    closeDoneCb=null
    active=true
    group.visible=true
    // Disable OrbitControls drag while in meadow list so vertical swipe smoothly scrolls wooden slips.
    controls.enabled=false
    if(!origin){
      origin={
        target:controls.target.clone(),
        offset:camera.position.clone().sub(controls.target),
        zoom:camera.zoom,
      }
    }
    if(!canMove()){
      awaitCam=false
      applyState(state,true)
      camT=1;camMoving=false
      controls.target.copy(pathTarget)
      camera.position.copy(pathTarget).add(pathOffset)
      camera.zoom=fitZoom()
      camera.updateProjectionMatrix()
      controls.update()
      for(const st of itemSprings.values()){
        st.delay=0;st.pop.v=1;st.pop.vel=0
      }
      onReady?.()
      return
    }
    awaitCam=true
    applyState(state,true)
    camFrom=camT
    camTo=1
    camStart=0
    camDur=720
    camMoving=true
    onReady?.()
  }

  function update(state){
    if(!active||closing)return
    applyState(state,false)
  }

  function close(done){
    if(!active){done?.();return}
    closing=true
    awaitCam=false
    closeDoneCb=done||null
    let idx=0
    for(const st of itemSprings.values()){
      st.pop.target=0
      st.pull.target=0
      st.delay=(idx++)*.015
    }
    if(!canMove()){
      stop()
      done?.()
      return
    }
    camFrom=camT
    camTo=0
    camStart=0
    camDur=620
    camMoving=true
  }

  function stop(){
    active=false
    closing=false
    awaitCam=false
    camMoving=false
    camT=0
    drag=null
    scroll=0
    scrollTarget=0
    scrollVel=0
    group.visible=false
    origin=null
    currentBatchKey=''
    onSelectCb=null
    closeDoneCb=null
    controls.enabled=true
    reset()
  }

  function step(dt,now,simTime){
    if(!active)return false
    let moving=false
    if(camMoving&&origin){
      camStart=camStart||now
      const p=min(1,(now-camStart)/camDur)
      const e=T.MathUtils.smoothstep(p,0,1)
      camT=T.MathUtils.lerp(camFrom,camTo,e)
      const toTarget=closing?controls.target0:pathTarget
      const toOffset=closing?tmpHome.copy(controls.position0).sub(controls.target0):pathOffset
      const fromTarget=closing?pathTarget:origin.target
      const fromOffset=closing?pathOffset:origin.offset
      const u=closing?1-camT:camT
      controls.target.copy(fromTarget).lerp(toTarget,u)
      tmpOffset.copy(fromOffset).lerp(toOffset,u)
      if(tmpOffset.length()<1100)tmpOffset.y+=1100-tmpOffset.length()
      camera.position.copy(controls.target).add(tmpOffset)
      camera.zoom=T.MathUtils.lerp(closing?fitZoom():origin.zoom,closing?1:fitZoom(),u)
      camera.updateProjectionMatrix()
      controls.update()
      moving=true
      if(p>=1){
        camMoving=false
        if(closing){
          const cb=closeDoneCb
          stop()
          cb?.()
          return false
        }
        awaitCam=false
      }
    }

    const stepDt=min(.05,max(.001,dt))

    // Smooth scroll + gentle inertia decay.
    if(!drag&&abs(scrollVel)>.02){
      scrollTarget=T.MathUtils.clamp(scrollTarget+scrollVel*stepDt,0,maxScroll())
      scrollVel*=Math.exp(-stepDt*7.5)
      moving=true
    }
    const scrollDiff=scrollTarget-scroll
    if(abs(scrollDiff)>1e-3){
      scroll+=scrollDiff*min(1,stepDt*14)
      moving=true
    }else{
      scroll=scrollTarget
    }

    if(awaitCam){
      for(const p of pool)p.pivot.visible=false
      return true
    }

    // Pick up to POOL_SIZE items around current scroll window.
    const startIdx=max(0,Math.floor(scroll)-1)
    const endIdx=min(items.length,startIdx+POOL_SIZE)

    for(let slotIdx=0;slotIdx<POOL_SIZE;slotIdx++){
      const p=pool[slotIdx]
      const itemIdx=startIdx+slotIdx
      if(itemIdx>=endIdx){
        p.pivot.visible=false
        p.itemId=null
        continue
      }
      const item=items[itemIdx]
      const st=ensureSpring(item,itemIdx,false)
      const slotPos=itemIdx-scroll
      const edge=edgeVisibility(slotPos)

      if(!edge.visible){
        p.pivot.visible=false
        p.itemId=null
        continue
      }

      if(st.delay>0){
        st.delay-=stepDt
        moving=true
      }else{
        if(stepSpring(st.pop,stepDt,280,15))moving=true
      }
      if(stepSpring(st.pull,stepDt,260,16))moving=true
      if(stepSpring(st.flip,stepDt,210,15))moving=true
      if(stepSpring(st.bloom,stepDt,240,13))moving=true

      const sig=`${item.id}|${item.text}|${item.selected?1:0}|${item.categoryId||''}`
      if(p.sig!==sig){
        p.sig=sig
        drawFrontCanvas(p.frontCanvas,item)
        p.frontTex.needsUpdate=true
        drawBackCanvas(p.backCanvas,item)
        p.backTex.needsUpdate=true
      }

      const pal=catPalette(item.categoryId)
      p.flower.petalMat.color.setHex(pal.petal)

      const pop=max(0,st.pop.v)
      const pull=max(0,st.pull.v)
      const combinedScale=max(.001,pop*edge.scale)

      const pos=stakePosition(terrain,slotPos)
      // Pulled-out slip glides slightly right and lifts softly off the grass.
      const liftY=pull*(8.5+sin(simTime*3.4)*.8)+(1-edge.scale)*(-4)
      const pullX=pull*10
      const dropY=T.MathUtils.lerp(-18,0,pop)

      p.pivot.visible=true
      p.itemId=item.id
      p.itemIndex=itemIdx
      p.pivot.position.set(pos.x+pullX,pos.y+dropY+liftY,pos.z)

      // Smooth scale shrink at top/bottom edges + subtle tactile squash on pop.
      const squash=T.MathUtils.clamp(st.pop.vel*.018,-.14,.18)
      p.slipGroup.scale.set(
        combinedScale*(1+squash*.35),
        combinedScale*(1-squash*.35),
        combinedScale*(1+squash*.35),
      )
      // Slight gentle tilt toward camera + 180° X flip when completed.
      p.slipGroup.rotation.set(.18+st.flip.v*PI,0,pull*.025)

      // Companion flower sits beside the right end of each wooden slip.
      p.flower.root.position.set(pos.flowerX-pos.x-pullX,pos.flowerY-pos.y-dropY-liftY,pos.flowerZ-pos.z)
      p.flower.root.scale.setScalar(max(.001,combinedScale*(.85+.25*max(0,st.bloom.v))))
      const openAmt=T.MathUtils.clamp(st.bloom.v,0,1.2)
      p.flower.head.position.y=10+openAmt*2
      p.flower.head.rotation.y=simTime*.25+itemIdx
      p.flower.core.scale.setScalar(max(.01,.25+openAmt*.85))
      const petalTilt=T.MathUtils.lerp(-1.18,-.08,min(1.15,openAmt))
      for(const petal of p.flower.petals)petal.rotation.x=petalTilt

      if(pull>.01)moving=true
    }
    return moving
  }

  return {
    get active(){return active},
    get moving(){return camMoving},
    get awaitingFocus(){return awaitCam},
    get scroll(){return scroll},
    scrollBy(delta){
      scrollTarget=T.MathUtils.clamp(scrollTarget+delta,0,maxScroll())
    },
    open,
    update,
    close,
    stop,
    step,
  }
}
