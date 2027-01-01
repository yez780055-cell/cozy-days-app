import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { stepSpring } from './pond-calendar.js'

const {sin,cos,abs,min,max,PI,hypot}=Math

export const MAX_VISIBLE_STAKES=6

// Sample up to 6 staggered slots flanking the real meadow stepping-stone path
// from near-foreground up toward the main tree roots.
export function stakeSlots(terrain,count=MAX_VISIBLE_STAKES){
  const n=max(0,min(MAX_VISIBLE_STAKES,count))
  if(!n)return []
  const out=[]
  for(let i=0;i<n;i++){
    const f=n===1?.45:i/(n-1)
    // Stay along the open sunlit stepping-stone path ahead of low tree branches.
    const t=T.MathUtils.lerp(.56,.02,f)
    const cx=-129-52*sin(PI*t)+66*t*t
    const cz=111-254*t
    // Tangent along the path to offset cleanly left/right of the stones.
    const dx=-52*PI*cos(PI*t)+132*t
    const dz=-254
    const len=max(1,hypot(dx,dz))
    const nx=-dz/len,nz=dx/len
    const side=i%2===0?-1:1
    const offset=35+((i%2)*4)
    const x=cx+nx*side*offset
    const z=cz+nz*side*offset
    const y=terrain.height(x,z)
    out.push({
      slot:i,
      x,
      y,
      z,
      side,
      // Flower grows slightly toward the path edge beside each wooden stake.
      flowerX:x-nx*side*13,
      flowerZ:z-nz*side*13,
      flowerY:terrain.height(x-nx*side*13,z-nz*side*13),
    })
  }
  return out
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

function wrapLines(ctx,text,maxWidth,maxLines=2){
  const chars=[...(text||'未命名待办')]
  const lines=[]
  let cur=''
  for(const ch of chars){
    const test=cur+ch
    if(ctx.measureText(test).width>maxWidth&&cur){
      lines.push(cur)
      cur=ch
      if(lines.length===maxLines-1)break
    }else{
      cur=test
    }
  }
  if(lines.length<maxLines&&cur)lines.push(cur)
  // Append ellipsis if truncated.
  const used=lines.join('').length
  if(used<chars.length&&lines.length){
    let last=lines[lines.length-1]
    while(last.length>1&&ctx.measureText(last+'…').width>maxWidth)last=last.slice(0,-1)
    lines[lines.length-1]=last+'…'
  }
  return lines
}

function drawSignCanvas(canvas,item){
  const c=canvas.getContext('2d')
  const w=canvas.width,h=canvas.height
  c.clearRect(0,0,w,h)

  const pal=catPalette(item.categoryId)
  // Warm paper-wood face; subtle sage wash when completed.
  c.fillStyle=item.completed?'#eef6f0':'#fffaf0'
  c.fillRect(0,0,w,h)

  // Top category accent bar
  c.fillStyle=pal.accent
  c.fillRect(0,0,w,14)

  // Selected highlight border
  if(item.selected){
    c.strokeStyle='#335c4c'
    c.lineWidth=10
    c.strokeRect(5,5,w-10,h-10)
  }else{
    c.strokeStyle='rgba(75, 98, 86, 0.18)'
    c.lineWidth=4
    c.strokeRect(2,2,w-4,h-4)
  }

  // Left check circle
  const cx=42,cy=h/2+6,cr=18
  c.beginPath()
  c.arc(cx,cy,cr,0,PI*2)
  if(item.completed){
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
  }else{
    c.strokeStyle=pal.accent
    c.lineWidth=3.8
    c.stroke()
  }

  // Title text
  c.fillStyle=item.completed?'#6b7f75':'#23382f'
  c.font='700 28px system-ui,-apple-system,sans-serif'
  c.textBaseline='middle'
  const textX=76
  const maxW=w-textX-18
  const lines=wrapLines(c,item.text,maxW,2)
  const lineH=34
  const startY=lines.length===1?cy:cy-lineH/2+2
  lines.forEach((line,idx)=>{
    const ly=startY+idx*lineH
    c.fillText(line,textX,ly)
    if(item.completed){
      const tw=c.measureText(line).width
      c.strokeStyle='#6b7f75'
      c.lineWidth=2.5
      c.beginPath()
      c.moveTo(textX,ly+1)
      c.lineTo(textX+tw,ly+1)
      c.stroke()
    }
  })
}

function buildFlowerMesh(){
  const root=new T.Group()
  const stemMat=new T.MeshStandardMaterial({color:0x588642,roughness:.75,emissive:0x1b3314,emissiveIntensity:.35})
  const stem=new T.Mesh(new T.CylinderGeometry(.9,1.25,13,7),stemMat)
  stem.position.y=6.5
  stem.castShadow=true
  root.add(stem)

  const leafGeo=new T.SphereGeometry(1,8,6)
  for(const side of [-1,1]){
    const leaf=new T.Mesh(leafGeo,stemMat)
    leaf.scale.set(3.2,.9,5.5)
    leaf.position.set(side*3.2,5.8,side*1.2)
    leaf.rotation.set(-.55,side*1.1,0)
    root.add(leaf)
  }

  const head=new T.Group()
  head.position.y=13.2
  root.add(head)

  const petalMat=new T.MeshStandardMaterial({
    color:0xffcf9c,
    roughness:.45,
    emissive:0x5e4124,
    emissiveIntensity:.38,
  })
  const petalGeo=new T.SphereGeometry(1,8,6)
  const petals=[]
  for(let k=0;k<6;k++){
    const pivot=new T.Group()
    pivot.rotation.y=(k*PI*2)/6
    const p=new T.Mesh(petalGeo,petalMat)
    p.scale.set(2.3,1.1,4.8)
    p.position.set(0,1.2,3.4)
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
  const core=new T.Mesh(new T.SphereGeometry(2.4,10,8),coreMat)
  core.position.y=1.2
  head.add(core)

  return {root,head,petals,petalMat,core}
}

export function todoStakes(scene,camera,controls,terrain,domElement,reset,canMove){
  const group=new T.Group()
  group.name='TodoPathStakes'
  group.visible=false
  scene.add(group)

  const postGeo=new T.CylinderGeometry(1.7,2.1,22,10)
  const postMat=new T.MeshStandardMaterial({color:0x8a6440,roughness:.8,emissive:0x2b1e12,emissiveIntensity:.32})
  const boardGeo=new RoundedBoxGeometry(52,25,3.8,3,1.8)
  const boardMat=new T.MeshStandardMaterial({color:0x9e7750,roughness:.72,emissive:0x322316,emissiveIntensity:.3})
  const faceGeo=new T.PlaneGeometry(49,22.5)
  const hitGeo=new T.BoxGeometry(58,34,18)
  const hitMat=new T.MeshBasicMaterial({visible:false})

  const hitTargets=[]
  const slots=[]

  for(let i=0;i<MAX_VISIBLE_STAKES;i++){
    const pivot=new T.Group()
    pivot.visible=false

    const stakeGroup=new T.Group()
    pivot.add(stakeGroup)

    const post=new T.Mesh(postGeo,postMat)
    post.position.y=10
    post.castShadow=true
    post.receiveShadow=true
    stakeGroup.add(post)

    const boardPivot=new T.Group()
    boardPivot.position.y=24
    stakeGroup.add(boardPivot)

    const board=new T.Mesh(boardGeo,boardMat)
    board.castShadow=true
    board.receiveShadow=true
    boardPivot.add(board)

    const canvas=document.createElement('canvas')
    canvas.width=320
    canvas.height=148
    const tex=new T.CanvasTexture(canvas)
    tex.colorSpace=T.SRGBColorSpace
    const faceMat=new T.MeshBasicMaterial({map:tex})
    const face=new T.Mesh(faceGeo,faceMat)
    face.position.z=2.05
    boardPivot.add(face)

    const hit=new T.Mesh(hitGeo,hitMat)
    hit.position.y=22
    hit.userData.slotIndex=i
    stakeGroup.add(hit)
    hitTargets.push(hit)

    const flower=buildFlowerMesh()
    pivot.add(flower.root)

    group.add(pivot)
    slots.push({
      pivot,stakeGroup,boardPivot,canvas,tex,flower,hit,
      x:0,y:0,z:0,
      flowerDx:0,flowerDy:0,flowerDz:0,
      id:null,completed:false,selected:false,sig:'',
      pop:{v:0,vel:0,target:0},
      bounce:{v:0,vel:0,target:0},
      bloom:{v:0,vel:0,target:0},
      delay:0,
    })
  }

  let active=false
  let closing=false
  let awaitCam=false
  let onSelectCb=null
  let closeDoneCb=null
  let currentCount=0
  let currentBatchKey=''
  let origin=null
  let camT=0,camFrom=0,camTo=0,camStart=0,camDur=720,camMoving=false
  const pathTarget=new T.Vector3(-154,18,52)
  const pathOffset=new T.Vector3(260,1040,1260)
  const tmpOffset=new T.Vector3(),tmpHome=new T.Vector3()
  const raycaster=new T.Raycaster(),pointer=new T.Vector2()
  let downPos=null

  function fitZoom(){
    const w=camera.right*2,h=camera.top*2
    return Math.min(w/250,h/440)
  }

  function applyState(state,forcePop){
    const items=Array.isArray(state?.items)?state.items.slice(0,MAX_VISIBLE_STAKES):[]
    const batchKey=state?.batchKey||''
    const isNewBatch=forcePop||batchKey!==currentBatchKey
    currentBatchKey=batchKey
    currentCount=items.length
    const placements=stakeSlots(terrain,currentCount)

    for(let i=0;i<MAX_VISIBLE_STAKES;i++){
      const s=slots[i]
      if(i>=currentCount){
        s.pivot.visible=false
        s.id=null
        s.pop.target=0
        continue
      }
      const item=items[i]
      const place=placements[i]
      const prevId=s.id
      const prevCompleted=s.completed
      const prevSelected=s.selected
      const sig=`${item.id}|${item.text}|${item.completed?1:0}|${item.selected?1:0}|${item.categoryId||''}`

      s.x=place.x
      s.y=place.y
      s.z=place.z
      s.flowerDx=place.flowerX-place.x
      s.flowerDy=place.flowerY-place.y
      s.flowerDz=place.flowerZ-place.z
      s.id=item.id
      s.completed=!!item.completed
      s.selected=!!item.selected

      const pal=catPalette(item.categoryId)
      s.flower.petalMat.color.setHex(pal.petal)

      if(s.sig!==sig){
        s.sig=sig
        drawSignCanvas(s.canvas,item)
        s.tex.needsUpdate=true
      }

      if(isNewBatch||prevId!==item.id){
        s.pop.v=0
        s.pop.vel=0
        s.pop.target=1
        s.bounce.v=0
        s.bounce.vel=0
        s.bloom.v=s.completed?1:0
        s.bloom.vel=0
        s.bloom.target=s.completed?1:0
        s.delay=.03+i*.05
      }else{
        s.pop.target=1
        s.bloom.target=s.completed?1:0
        if(prevCompleted!==s.completed){
          s.bounce.vel=max(s.bounce.vel,s.completed?13:8.5)
          s.bloom.vel=s.completed?8:-4
        }else if(!prevSelected&&s.selected){
          s.bounce.vel=max(s.bounce.vel,7.5)
        }
      }
      s.pivot.visible=!awaitCam
    }
  }

  function onPointerDown(e){
    if(!active||closing||awaitCam||e.button>0)return
    downPos={x:e.clientX,y:e.clientY}
  }

  function onPointerUp(e){
    if(!active||closing||awaitCam||!downPos)return
    const dx=e.clientX-downPos.x,dy=e.clientY-downPos.y
    downPos=null
    if(hypot(dx,dy)>10)return
    const rect=domElement.getBoundingClientRect()
    pointer.x=((e.clientX-rect.left)/rect.width)*2-1
    pointer.y=-((e.clientY-rect.top)/rect.height)*2+1
    raycaster.setFromCamera(pointer,camera)
    const activeHits=hitTargets.slice(0,currentCount)
    const hits=raycaster.intersectObjects(activeHits,false)
    if(!hits.length)return
    const idx=hits[0].object.userData.slotIndex
    const s=slots[idx]
    if(!s||s.id===null)return
    s.bounce.vel=9.5
    onSelectCb?.(s.id)
  }

  domElement.addEventListener('pointerdown',onPointerDown)
  domElement.addEventListener('pointerup',onPointerUp)

  function open(state,onSelect,onReady){
    onSelectCb=onSelect||null
    closing=false
    closeDoneCb=null
    active=true
    group.visible=true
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
      for(let i=0;i<currentCount;i++){
        slots[i].delay=0
        slots[i].pop.v=1
        slots[i].pop.vel=0
        slots[i].pivot.visible=true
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
    for(let i=0;i<currentCount;i++){
      slots[i].pop.target=0
      slots[i].delay=i*.02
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
    for(let i=0;i<currentCount;i++){
      const s=slots[i]
      if(awaitCam){
        s.pivot.visible=false
        moving=true
        continue
      }
      s.pivot.visible=true
      if(s.delay>0){
        s.delay-=stepDt
        moving=true
      }else{
        if(stepSpring(s.pop,stepDt,270,14))moving=true
      }
      if(stepSpring(s.bounce,stepDt,330,14))moving=true
      if(stepSpring(s.bloom,stepDt,240,13))moving=true

      const pop=max(0,s.pop.v)
      const hover=s.selected?3.6+sin(simTime*3.6)*.9:0
      const bounceY=s.bounce.v*2.4
      const y=T.MathUtils.lerp(s.y-24,s.y,pop)+hover+bounceY

      const velScale=T.MathUtils.clamp(s.pop.vel*.024+s.bounce.vel*.026,-.2,.26)
      const baseScale=s.selected?1.1:1
      const scaleXZ=max(.001,pop*baseScale*(1-velScale*.5))
      const scaleY=max(.001,pop*baseScale*(1+velScale))

      s.pivot.position.set(s.x,y,s.z)
      s.stakeGroup.scale.set(scaleXZ,scaleY,scaleXZ)
      // Face camera cleanly so wooden signboards stay effortlessly legible.
      s.boardPivot.quaternion.copy(camera.quaternion)
      if(s.completed){
        s.boardPivot.rotateX(-.14)
      }

      // Position companion flower beside the stake and animate bud -> bloom.
      s.flower.root.position.set(s.flowerDx,s.flowerDy,s.flowerDz)
      const fScale=max(.001,pop*(.85+.3*max(0,s.bloom.v)))
      s.flower.root.scale.setScalar(fScale)
      const openAmt=T.MathUtils.clamp(s.bloom.v,0,1.2)
      s.flower.head.position.y=12.5+openAmt*2.2
      s.flower.head.rotation.y=simTime*.25+i
      s.flower.core.scale.setScalar(max(.01,.25+openAmt*.85))
      const petalTilt=T.MathUtils.lerp(-1.18,-.08,min(1.15,openAmt))
      for(const p of s.flower.petals){
        p.rotation.x=petalTilt
      }
      if(s.selected)moving=true
    }
    return moving
  }

  return {
    get active(){return active},
    get moving(){return camMoving},
    get awaitingFocus(){return awaitCam},
    open,
    update,
    close,
    stop,
    step,
  }
}
