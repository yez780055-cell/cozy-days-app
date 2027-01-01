import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)
const mix=T.MathUtils.lerp

// Linen, stamped borders and a pressed daisy. No business data on the texture.
function binding(){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=720
  const c=canvas.getContext('2d')
  const g=c.createLinearGradient(0,0,512,0)
  for(const [x,color] of [[0,'#213d36'],[.06,'#508071'],[.09,'#284938'],[.13,'#507767'],[1,'#31594d']])g.addColorStop(x,color)
  c.fillStyle=g
  c.fillRect(0,0,512,720)
  for(let i=0;i<720;i+=3){
    c.fillStyle='#eee9ab14'
    c.fillRect(0,i,512,1)
    c.fillRect(i,0,1,720)
  }
  c.strokeStyle=c.fillStyle='#f7d89a'
  c.lineWidth=3
  c.strokeRect(72,29,410,662)
  c.lineWidth=1
  c.strokeRect(81,38,392,644)
  c.translate(277,320)
  c.textAlign='center'
  c.font='italic 49px Georgia,serif'
  c.fillText('Cozy Days',0,192)
  c.font='22px serif'
  c.fillText('日  常  手  账',0,245)
  c.lineWidth=4
  c.beginPath()
  c.moveTo(5,114)
  c.bezierCurveTo(-34,35,24,10,0,-57)
  c.stroke()
  function oval(x,y,w,h,r,color){
    c.fillStyle=color
    c.beginPath()
    c.ellipse(x,y,w,h,r,0,Math.PI*2)
    c.fill()
  }
  oval(-44,32,50,14,.68,'#b6cc8a')
  oval(38,54,54,16,-.73,'#dae5a1')
  c.translate(0,-84)
  for(let i=0;i<12;i++){
    c.rotate(Math.PI/6)
    oval(0,50,14,41,0,'#fff4cf')
  }
  oval(0,0,26,26,0,'#efb353')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

function model(){
  const book=new T.Group(),hinge=new T.Group()
  book.add(hinge)
  function layer(parent,w,h,d,z,color){
    const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,Math.min(2,d/2)),new T.MeshStandardMaterial({color,roughness:.85}))
    mesh.position.set(40,0,z)
    parent.add(mesh)
    return mesh
  }
  layer(book,84,116,4,-6,0x305447)
  layer(book,80,112,7,-.5,0xd3ad72)
  layer(book,79,111,1,3.4,0xffedc3)
  layer(book,78,110,1,4.2,0xfff5da)
  // Faint ruling, laid on the writing side of the leaf.
  const lines=[]
  for(let y=-48;y<=36;y+=6)lines.push(7,y,4.79,73,y,4.79)
  const ruling=new T.BufferGeometry()
  ruling.setAttribute('position',new T.Float32BufferAttribute(lines,3))
  book.add(new T.LineSegments(ruling,new T.LineBasicMaterial({color:0x967744,transparent:true,opacity:.23})))
  layer(hinge,84,116,4,3,0x345849)
  layer(hinge,79,111,1,0,0xffedc3)
  hinge.position.z=5.5
  const cover=new T.Mesh(new T.PlaneGeometry(82,114),new T.MeshBasicMaterial({map:binding()}))
  cover.position.set(40,0,5.1)
  hinge.add(cover)
  const ribbon=layer(book,7,21,1,3.7,0xb54e34)
  ribbon.position.set(65,-54,3.7)
  const sheets=[]
  for(let i=0;i<3;i++){
    const pivot=new T.Group()
    pivot.position.z=5.1+i*.09
    book.add(pivot)
    layer(pivot,78,110,.08,0,0xfff1cf)
    sheets.push(pivot)
  }
  return {book,hinge,sheets}
}

// One clock owns both directions. A back gesture can reverse an unfinished rise.
export function journal(scene,camera,controls,terrain,reset,canMove){
  let parts,flight,origin,progress=0,baseline=0,completed=false
  const root=new T.Vector3(-106,terrain.height(-106,-36)+6,-36)
  const target=root.clone().add(new T.Vector3(0,45,0))
  const path=new T.Vector3(-153,29,145)
  const near=new T.Vector3(180,990,1640),flowerView=new T.Vector3(-280,1050,1620)
  const offset=new T.Vector3(),anchor=new T.Vector3(),local=new T.Vector3()
  function stop(){
    flight=null
    if(parts)parts.book.visible=false
    progress=0
    controls.enabled=true
    reset()
  }
  function begin(open,flowers,done){
    if(!canMove()){stop();done();return}
    if(open){
      baseline=flowers
      completed=false
      origin={target:controls.target.clone(),offset:camera.position.clone().sub(controls.target),zoom:camera.zoom}
      if(!parts){parts=model();scene.add(parts.book)}
      parts.book.visible=true
    }else if(!origin||!progress){stop();done();return}
    const visit=!open&&completed&&flowers>baseline&&progress===1
    flight={open,done,visit,start:null,from:progress}
    controls.enabled=false
  }
  function pose(p,visit,home){
    const approach=flight?.from===1?1:ease(p,0,.5),lift=ease(p,.29,.61),turn=ease(p,.55,.86),fill=ease(p,.75,1)
    controls.target.copy(origin.target).lerp(target,approach).lerp(path,visit).lerp(controls.target0,home)
    offset.copy(origin.offset).lerp(near,approach).lerp(flowerView,visit)
    offset.lerp(local.copy(controls.position0).sub(controls.target0),home)
    // A straight chord from the far side could pass through the island.
    if(offset.length()<1100)offset.y+=1100-offset.length()
    camera.position.copy(controls.target).add(offset)
    camera.zoom=mix(mix(mix(origin.zoom,3.65,approach),5.1,visit),1,home)
    camera.updateProjectionMatrix()
    controls.update()
    const {book,hinge,sheets}=parts
    book.visible=lift>0
    if(!book.visible)return
    const width=2*camera.right/camera.zoom,height=2*camera.top/camera.zoom
    const scale=mix(Math.min(width/198,height/180),Math.max(width/76,height/106),fill)*lift
    const x=mix(-40,0,turn)
    anchor.copy(controls.target).add(local.set(mix(x,-40,fill)*scale,0,560).applyQuaternion(camera.quaternion))
    book.position.copy(root).lerp(anchor,lift)
    book.scale.setScalar(scale)
    book.quaternion.copy(camera.quaternion)
    book.rotateX(-.85*(1-lift)-.16*(1-fill))
    book.rotateZ(-.18*(1-turn))
    hinge.rotation.y=-Math.PI*turn
    sheets.forEach((s,i)=>{s.rotation.y=-Math.PI*ease(p,.64-.035*i,.92-.035*i)})
  }
  return {
    get moving(){return !!flight},
    get revealing(){return !!flight?.visit&&flight.elapsed<630},
    complete(){completed=true},
    begin,stop,
    step(now){
      if(!flight)return
      const f=flight
      f.start??=now
      const ms=f.elapsed=now-f.start
      const duration=f.open?1120:f.visit?1680:Math.max(180,930*f.from)
      if(!canMove()||ms>=duration){
        if(f.open&&canMove()){progress=1;pose(1,0,0);flight=null}
        else stop()
        f.done()
        return
      }
      if(f.open)progress=ms/duration
      else progress=f.from*(1-ms/(f.visit?920:duration))
      progress=Math.max(0,progress)
      const back=f.visit?ease(ms,1040,1680):ease(ms/duration,.44,1)
      pose(progress,f.visit?ease(ms,420,800):0,f.open?0:back)
    }
  }
}
