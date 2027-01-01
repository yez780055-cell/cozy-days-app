import * as T from 'three'

const {sin,cos,abs,min,max,PI,hypot}=Math

// Two-stage spring integrator for snappy overshoot ("duang") and clean settling.
export function stepSpring(s,dt,stiffness=280,damping=15){
  const force=(s.target-s.v)*stiffness-s.vel*damping
  s.vel+=force*dt
  s.v+=s.vel*dt
  if(abs(s.target-s.v)<1e-3&&abs(s.vel)<1e-3){
    s.v=s.target
    s.vel=0
    return false
  }
  return true
}

// Trace the real pond basin zero-contour and place `count` stones clockwise
// starting from the top (12 o'clock) along the shallow inner rim.
export function pondRing(terrain,count=30){
  const cx=225,cz=12
  const samples=240
  const raw=[]
  for(let i=0;i<samples;i++){
    // Start near -PI/2 (top of pond in camera view) and go clockwise (+angle in XZ).
    const a=-PI/2+(i/samples)*PI*2
    const dx=cos(a),dz=sin(a)
    let lo=16,hi=185
    // Keep the ring on the main pond bowl, skipping the narrow waterfall outlet throat.
    for(let k=0;k<16;k++){
      const mid=(lo+hi)/2
      const x=cx+dx*mid,z=cz+dz*mid
      const inOutlet=z>118
      if(!inOutlet&&terrain.pool(x,z)<0)lo=mid
      else hi=mid
    }
    const r=max(30,lo-13)
    raw.push({x:cx+dx*r,z:cz+dz*r,a})
  }
  // Smooth radial jitter slightly so adjacent stones form a natural arc.
  const smooth=raw.map((p,i)=>{
    const prev=raw[(i-1+samples)%samples],next=raw[(i+1)%samples]
    return {x:(prev.x+p.x*2+next.x)/4,z:(prev.z+p.z*2+next.z)/4}
  })
  // Cumulative arc length for even spacing.
  const arc=[0]
  for(let i=1;i<=samples;i++){
    const a=smooth[i-1],b=smooth[i%samples]
    arc.push(arc[i-1]+hypot(b.x-a.x,b.z-a.z))
  }
  const total=arc[samples]
  const out=[]
  let seg=0
  for(let i=0;i<count;i++){
    const target=(i/count)*total
    while(seg<samples-1&&arc[seg+1]<target)seg++
    const span=max(1e-5,arc[seg+1]-arc[seg])
    const f=(target-arc[seg])/span
    const a=smooth[seg],b=smooth[(seg+1)%samples]
    const x=a.x+(b.x-a.x)*f
    const z=a.z+(b.z-a.z)*f
    const angle=Math.atan2(z-cz,x-cx)
    out.push({day:i+1,x,z,angle})
  }
  return out
}

const PALETTES={
  '':       {stone:0xe4e8e1,ink:'#1f332a',rough:.52,emissive:0x4b5650},
  actual:   {stone:0xe36b6b,ink:'#fffcf8',rough:.32,emissive:0x752121},
  predicted:{stone:0xf0bcc1,ink:'#4d2128',rough:.45,emissive:0x5e343a},
  ovulation:{stone:0xf0cc82,ink:'#45300e',rough:.42,emissive:0x634c1c},
  fertile:  {stone:0x9ed4c8,ink:'#183831',rough:.44,emissive:0x275248},
}

function makeNumberTexture(day,ink){
  const canvas=document.createElement('canvas')
  canvas.width=128
  canvas.height=128
  const c=canvas.getContext('2d')
  c.clearRect(0,0,128,128)
  c.fillStyle=ink
  c.font='800 72px system-ui,-apple-system,sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillText(String(day),64,68)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.needsUpdate=true
  return tex
}

function makeDashedRingTexture(color='#f7d7da'){
  const canvas=document.createElement('canvas')
  canvas.width=128
  canvas.height=128
  const c=canvas.getContext('2d')
  c.strokeStyle=color
  c.lineWidth=8
  c.setLineDash([14,10])
  c.beginPath()
  c.arc(64,64,52,0,PI*2)
  c.stroke()
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

function makeGlowRingTexture(color='#fff7dc'){
  const canvas=document.createElement('canvas')
  canvas.width=128
  canvas.height=128
  const c=canvas.getContext('2d')
  c.strokeStyle=color
  c.lineWidth=10
  c.beginPath()
  c.arc(64,64,52,0,PI*2)
  c.stroke()
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

export function pondCalendar(scene,camera,controls,terrain,impacts,domElement,reset,canMove){
  const group=new T.Group()
  group.name='PondCalendarStones'
  group.visible=false
  scene.add(group)

  const hitTargets=[]
  const stones=[]
  const stoneGeo=new T.SphereGeometry(1,20,14)
  const labelGeo=new T.CircleGeometry(7.8,20)
  labelGeo.rotateX(-PI/2)
  const ringGeo=new T.PlaneGeometry(29,29)
  ringGeo.rotateX(-PI/2)
  const dewGeo=new T.SphereGeometry(2.35,10,8)
  const hitGeo=new T.CylinderGeometry(14.5,14.5,16,12)
  const hitMat=new T.MeshBasicMaterial({visible:false})
  const dewMat=new T.MeshStandardMaterial({color:0xbef4ff,roughness:.12,metalness:.1,emissive:0x2c6b7a,emissiveIntensity:.5})
  const dashedTex=makeDashedRingTexture('#f9d6da')
  const selectedTex=makeGlowRingTexture('#fff9e6')
  const todayTex=makeGlowRingTexture('#d9f7ff')

  // Cache number textures per (day, inkColor) so toggling colors never recreates canvases.
  const labelCache=new Map()
  function labelTexture(day,ink){
    const key=`${day}|${ink}`
    let tex=labelCache.get(key)
    if(!tex){
      tex=makeNumberTexture(day,ink)
      labelCache.set(key,tex)
    }
    return tex
  }

  // Pre-build 31 reusable pebble slots.
  for(let i=0;i<31;i++){
    const day=i+1
    const pivot=new T.Group()
    pivot.visible=false

    const mat=new T.MeshStandardMaterial({
      color:PALETTES[''].stone,
      roughness:PALETTES[''].rough,
      metalness:.06,
      emissive:PALETTES[''].emissive,
      emissiveIntensity:.55,
    })
    const pebble=new T.Mesh(stoneGeo,mat)
    pebble.castShadow=true
    pebble.receiveShadow=true
    // Natural slight organic variation per stone.
    const rx=10.6+((i*7)%5)*.38
    const ry=5.2+((i*3)%4)*.24
    const rz=9.8+((i*5)%5)*.38
    pebble.scale.set(rx,ry,rz)
    pebble.rotation.y=((i*1.618)%1)*PI*2
    pivot.add(pebble)

    const labelMat=new T.MeshBasicMaterial({
      map:labelTexture(day,PALETTES[''].ink),
      transparent:true,
      depthWrite:false,
    })
    const label=new T.Mesh(labelGeo,labelMat)
    label.position.y=ry+.35
    pivot.add(label)

    const ringMat=new T.MeshBasicMaterial({
      map:selectedTex,
      transparent:true,
      opacity:0,
      depthWrite:false,
    })
    const ring=new T.Mesh(ringGeo,ringMat)
    ring.position.y=-1.2
    pivot.add(ring)

    const dew=new T.Mesh(dewGeo,dewMat)
    dew.position.set(7.5,ry+2.1,-5.5)
    dew.visible=false
    pivot.add(dew)

    const hit=new T.Mesh(hitGeo,hitMat)
    hit.position.y=3
    hit.userData.stoneIndex=i
    pivot.add(hit)
    hitTargets.push(hit)

    group.add(pivot)
    stones.push({
      day,pivot,pebble,mat,label,labelMat,ring,ringMat,dew,hit,
      rx,ry,rz,
      x:225,z:12,
      date:'',status:'',today:false,selected:false,hasLog:false,
      pop:{v:0,vel:0,target:0},
      bounce:{v:0,vel:0,target:0},
      delay:0,
      rippled:false,
      targetColor:new T.Color(PALETTES[''].stone),
      targetEmissive:new T.Color(0x000000),
    })
  }

  let active=false
  let closing=false
  let awaitCam=false
  let onSelectCb=null
  let closeDoneCb=null
  let currentMonth=''
  let currentCount=0
  let origin=null
  let camT=0,camFrom=0,camTo=0,camStart=0,camDur=720,camMoving=false
  let clockT=0
  const pondTarget=new T.Vector3(225,0,26)
  const pondOffset=new T.Vector3(70,1520,1160)
  const tmpOffset=new T.Vector3(),tmpHome=new T.Vector3()
  const raycaster=new T.Raycaster(),pointer=new T.Vector2()
  let downPos=null

  function fitZoom(){
    // Ensure the full ~200x320 pond ring fits comfortably with room for bottom controls.
    const w=camera.right*2,h=camera.top*2
    return Math.min(w/255,h/445)
  }

  function applyState(state,isNewMonth){
    if(!state||!Array.isArray(state.days))return
    const count=min(31,state.days.length)
    currentCount=count
    const positions=pondRing(terrain,count)
    for(let i=0;i<31;i++){
      const s=stones[i]
      if(i>=count){
        s.pivot.visible=false
        s.pop.target=0
        continue
      }
      const d=state.days[i]
      const pos=positions[i]
      const prevStatus=s.status
      const prevSelected=s.selected
      const prevLogSig=s.logSig
      s.x=pos.x
      s.z=pos.z
      s.date=d.date
      s.status=d.status||''
      s.today=!!d.today
      s.selected=!!d.selected
      s.hasLog=!!d.hasLog
      s.logSig=d.logSig||''

      const pal=PALETTES[s.status]||PALETTES['']
      s.targetColor.setHex(pal.stone)
      s.targetEmissive.setHex(pal.emissive)
      s.mat.roughness=pal.rough
      const nextTex=labelTexture(s.day,pal.ink)
      if(s.labelMat.map!==nextTex){
        s.labelMat.map=nextTex
        s.labelMat.needsUpdate=true
      }
      s.dew.visible=s.hasLog

      if(s.selected){
        s.ringMat.map=selectedTex
        s.ringMat.opacity=.95
      }else if(s.today){
        s.ringMat.map=todayTex
        s.ringMat.opacity=.78
      }else if(s.status==='predicted'){
        s.ringMat.map=dashedTex
        s.ringMat.opacity=.72
      }else{
        s.ringMat.opacity=0
      }

      s.pivot.visible=true
      if(isNewMonth){
        s.pop.v=0
        s.pop.vel=0
        s.pop.target=1
        s.bounce.v=0
        s.bounce.vel=0
        s.delay=.03+i*.022
        s.rippled=false
        s.mat.color.copy(s.targetColor)
        s.mat.emissive.copy(s.targetEmissive)
      }else{
        s.pop.target=1
        if(prevStatus!==s.status){
          // Satisfying bounce + water ripple when a day turns actual/changed.
          s.bounce.vel=max(s.bounce.vel,13.5)
          impacts?.add(s.x,s.z,clockT,s.status==='actual'?1.15:.75)
        }else if(prevLogSig!==s.logSig){
          // Gentle duang + ripple whenever flow/symptoms/mood are recorded.
          s.bounce.vel=max(s.bounce.vel,9.2)
          impacts?.add(s.x,s.z,clockT,.68)
        }else if(!prevSelected&&s.selected){
          s.bounce.vel=max(s.bounce.vel,8.5)
          impacts?.add(s.x,s.z,clockT,.55)
        }
      }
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
    const idx=hits[0].object.userData.stoneIndex
    const s=stones[idx]
    if(!s||!s.date)return
    s.bounce.vel=10.5
    impacts?.add(s.x,s.z,clockT,.7)
    onSelectCb?.(s.date)
  }

  domElement.addEventListener('pointerdown',onPointerDown)
  domElement.addEventListener('pointerup',onPointerUp)

  function open(state,onSelect,onReady){
    onSelectCb=onSelect||null
    closing=false
    closeDoneCb=null
    active=true
    group.visible=true
    const newMonth=state?.month!==currentMonth||!origin
    currentMonth=state?.month||''
    if(!origin){
      origin={
        target:controls.target.clone(),
        offset:camera.position.clone().sub(controls.target),
        zoom:camera.zoom,
      }
    }
    applyState(state,newMonth)
    if(!canMove()){
      awaitCam=false
      camT=1;camMoving=false
      controls.target.copy(pondTarget)
      camera.position.copy(pondTarget).add(pondOffset)
      camera.zoom=fitZoom()
      camera.updateProjectionMatrix()
      controls.update()
      for(let i=0;i<currentCount;i++){
        stones[i].delay=0
        stones[i].pop.v=1
        stones[i].pop.vel=0
      }
      onReady?.()
      return
    }
    // Focus camera onto the pond first, then pop stones sequentially.
    awaitCam=true
    camFrom=camT
    camTo=1
    camStart=0
    camDur=720
    camMoving=true
    onReady?.()
  }

  function update(state){
    if(!active||closing)return
    const newMonth=state?.month!==currentMonth
    currentMonth=state?.month||''
    applyState(state,newMonth)
  }

  function close(done){
    if(!active){done?.();return}
    closing=true
    awaitCam=false
    closeDoneCb=done||null
    for(let i=0;i<currentCount;i++){
      stones[i].pop.target=0
      stones[i].delay=i*.006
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
    currentMonth=''
    onSelectCb=null
    closeDoneCb=null
    controls.enabled=true
    reset()
  }

  function step(dt,now,simTime){
    clockT=simTime
    if(!active)return false
    let moving=false
    if(camMoving&&origin){
      camStart=camStart||now
      const p=min(1,(now-camStart)/camDur)
      const e=T.MathUtils.smoothstep(p,0,1)
      camT=T.MathUtils.lerp(camFrom,camTo,e)
      const toTarget=closing?controls.target0:pondTarget
      const toOffset=closing?tmpHome.copy(controls.position0).sub(controls.target0):pondOffset
      const fromTarget=closing?pondTarget:origin.target
      const fromOffset=closing?pondOffset:origin.offset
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
        // Camera has focused on the pond: now release the duang-duang stone ring.
        awaitCam=false
      }
    }

    const stepDt=min(.05,max(.001,dt))
    for(let i=0;i<currentCount;i++){
      const s=stones[i]
      if(awaitCam){
        // Hold stones submerged until the camera finishes focusing on the pond.
        s.pivot.visible=false
        moving=true
        continue
      }
      s.pivot.visible=true
      if(s.delay>0){
        s.delay-=stepDt
        moving=true
      }else{
        if(stepSpring(s.pop,stepDt,280,15))moving=true
        if(!s.rippled&&s.pop.target>0&&s.pop.v>.35){
          s.rippled=true
          impacts?.add(s.x,s.z,simTime,.65)
        }
      }
      if(stepSpring(s.bounce,stepDt,340,14))moving=true

      // Smooth color transition when status changes.
      const colorBlend=min(1,stepDt*10)
      s.mat.color.lerp(s.targetColor,colorBlend)
      s.mat.emissive.lerp(s.targetEmissive,colorBlend)

      const pop=max(0,s.pop.v)
      const hover=s.selected?4.2+sin(simTime*3.6)*1.1:0
      const bounceY=s.bounce.v*2.6
      const y=T.MathUtils.lerp(-18,1.8,pop)+hover+bounceY

      // Squash & stretch for tactile duang-duang feel.
      const velScale=T.MathUtils.clamp((s.pop.vel*.025)+(s.bounce.vel*.028),-.22,.28)
      const baseScale=(s.today?1.12:1)*(s.selected?1.14:1)
      const scaleXZ=max(.001,pop*baseScale*(1-velScale*.55))
      const scaleY=max(.001,pop*baseScale*(1+velScale))

      s.pivot.position.set(s.x,y,s.z)
      s.pivot.scale.set(scaleXZ,scaleY,scaleXZ)
      // Keep the ring sitting gently on the water surface rather than floating up with the stone.
      s.ring.position.y=(1.2-y)/max(.2,scaleY)
      if(s.selected){
        const pulse=1+sin(simTime*4.2)*.06
        s.ring.scale.setScalar(pulse)
        moving=true
      }else{
        s.ring.scale.setScalar(1)
      }
      if(s.hasLog){
        s.dew.position.y=s.ry+2.2+sin(simTime*3+i)*.55
      }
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
