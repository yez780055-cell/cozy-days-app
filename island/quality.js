import * as T from 'three'

// CSS controls and the sky retain their native resolution.
export const profiles={
  high:{width:900,dpr:2,shadow:1536,interval:.12,mirror:320,fps:40},
  balanced:{width:660,dpr:1.5,shadow:1024,interval:.2,mirror:240,fps:30},
  eco:{width:450,dpr:1,shadow:512,interval:.36,mirror:160,fps:24}
}

// Reuse the original attributes and vertex IDs. Reducing a blade to one
// triangle still evaluates the same full three-segment curve at the tip.
function grassIndex(g,coarse){
  const out=[],length=g.attributes.bladeData
  for(let i=0;i<length.count;i+=7){
    if(coarse||length.getX(i)<9)out.push(i,i+1,i+6)
    else out.push(i,i+1,i+4,i+1,i+5,i+4,i+4,i+5,i+6)
  }
  return out
}

// Preserve the outside ring exactly and retain full meadow depth samples
// at the shore. Round objects keep both poles and their closing meridian.
function gridIndex(g){
  const out=[],src=g.index.array
  let cursor=0
  for(const [start,base,rows,cols] of g.patches){
    while(cursor<start)out.push(src[cursor++])
    const stride=cols+1, meadow=rows===134
    const step=meadow?1:2
    for(let r=0;r<rows;){
      const next=Math.min(rows,r+(meadow&&r>42?1:2))
      for(let c=0;c<cols;c+=step){
        const a=base+r*stride+c,b=base+next*stride+c
        out.push(a,a+step,b,a+step,b+step,b)
      }
      r=next
    }
    cursor=start+rows*cols*6
  }
  while(cursor<src.length)out.push(src[cursor++])
  return out
}

// Near views see only a fraction of the meadow. Batch visible cells into
// one index buffer. Enlarged bounds include the longest gust-bent reeds.
function grassCells(g){
  const root=g.attributes.rootPoint, data=g.attributes.bladeData
  const cells=new Map(),v=new T.Vector3()
  for(let i=0;i<root.count;i+=7){
    v.fromBufferAttribute(root,i)
    const id=Math.floor(v.x/48)*100+Math.floor(v.z/48)
    if(!cells.has(id))cells.set(id,{box:new T.Box3(),indices:[],pad:0})
    const cell=cells.get(id)
    cell.box.expandByPoint(v)
    cell.pad=Math.max(cell.pad,data.getX(i)*1.25+3)
    for(let j=0;j<15;j++)cell.indices.push(g.index.array[i/7*15+j])
  }
  for(const cell of cells.values()){
    cell.indices=new Uint32Array(cell.indices)
    cell.box.expandByScalar(cell.pad)
  }
  const index=new T.BufferAttribute(new Uint32Array(g.index.count),1).setUsage(T.DynamicDrawUsage)
  const frustum=new T.Frustum(),vp=new T.Matrix4()
  return camera=>{
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    let count=0
    for(const {box,indices} of cells.values()){
      if(!frustum.intersectsBox(box))continue
      index.array.set(indices,count)
      count+=indices.length
    }
    index.clearUpdateRanges()
    if(count)index.addUpdateRange(0,count)
    index.needsUpdate=true
    g.setDrawRange(0,count)
    return index
  }
}

// Three normally tests one bounding sphere per batch. The meadow spans the
// whole island, so small close-ups still submitted the far bank and hillside.
// Bound short contiguous runs without splitting the draw call. Bind the
// cropped index only for the eye camera, never for shadows or the mirror.
function closeups(model,camera){
  const vp=new T.Matrix4(),frustum=new T.Frustum(),v=new T.Vector3()
  const clipped=[]
  for(const mesh of model.children){
    const g=mesh.geometry
    if(mesh.name==='Grass'||mesh.material.transparent||g.index.count<24000)continue
    const {position,rootPoint}=g.attributes
    const full=g.index
    const index=new T.BufferAttribute(new full.array.constructor(full.count),1).setUsage(T.DynamicDrawUsage)
    const runs=[]
    const pad=rootPoint?42:mesh.name==='Tree'||mesh.name==='Trailing ivy'?30:1
    for(let start=0;start<full.count;start+=144){
      const src=full.array.subarray(start,start+144)
      const box=new T.Box3()
      for(const i of src){
        box.expandByPoint(v.fromBufferAttribute(position,i))
        if(rootPoint)box.expandByPoint(v.fromBufferAttribute(rootPoint,i))
      }
      runs.push({src,box:box.expandByScalar(pad)})
    }
    let count=0,bound=false
    mesh.onBeforeRender=(_renderer,_scene,eye)=>{
      if(!active||eye!==camera||count===full.count)return
      bound=true
      g.setIndex(index)
      g.setDrawRange(0,count)
    }
    mesh.onAfterRender=()=>{
      if(!bound)return
      bound=false
      g.setIndex(full)
      g.setDrawRange(0,Infinity)
    }
    clipped.push(()=>{
      count=0
      for(const {src,box} of runs){
        if(!frustum.intersectsBox(box))continue
        index.array.set(src,count)
        count+=src.length
      }
      if(count&&count<full.count){
        index.clearUpdateRanges()
        index.addUpdateRange(0,count)
        index.needsUpdate=true
      }
    })
  }
  let active=false
  return enabled=>{
    active=enabled
    if(!active)return
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const update of clipped)update()
  }
}

export function detail(model){
  const grass=model.getObjectByName('Grass').geometry
  const items=model.children.filter(m=>m.geometry===grass||m.geometry.patches)
    .map(({geometry:g})=>({g,full:g.index}))
  const q=new T.Matrix4()
  let near=false,previous='',cells,crop
  function update(camera,level){
    camera.updateMatrixWorld()
    // Hysteresis keeps trackpad zoom near the boundary from toggling detail.
    near=camera.zoom>(near?1.35:1.6)
    const mode=near?'near':level
    if(mode===previous&&(!near||q.equals(camera.matrixWorld)&&lastZoom===camera.zoom))return
    previous=mode
    lastZoom=camera.zoom
    q.copy(camera.matrixWorld)
    for(const item of items){
      const {g,full}=item
      g.setDrawRange(0,Infinity)
      if(near&&g===grass){
        if(!cells){g.setIndex(full);cells=grassCells(g)}
        g.setIndex(cells(camera))
      }else if(near||level==='high')g.setIndex(full)
      else{
        const variant=g===grass?level:'reduced'
        if(!item[variant]){
          g.setIndex(full)
          g.setIndex(g===grass?grassIndex(g,level==='eco'):gridIndex(g))
          item[variant]=g.index
        }else g.setIndex(item[variant])
      }
    }
    if(near&&!crop)crop=closeups(model,camera)
    crop?.(near)
  }
  let lastZoom
  // A static export must never inherit a cropped or simplified index.
  function exportModel(){
    const copy=model.clone()
    for(const mesh of copy.children){
      const item=items.find(i=>i.g===mesh.geometry)
      if(item){
        mesh.geometry=item.g.clone()
        mesh.geometry.setIndex(item.full)
        mesh.geometry.setDrawRange(0,Infinity)
      }
    }
    return copy
  }
  return {update,exportModel}
}

export function stats(samples){
  const sorted=[...samples].sort((a,b)=>a-b),n=sorted.length
  return {median:(sorted[(n-1)>>1]+sorted[n>>1])/2,p95:sorted[Math.ceil(n*.95)-1]}
}
