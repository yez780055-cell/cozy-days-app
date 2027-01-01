// Render the production source with a deterministic clock. Readback fences the
// GPU queue. Do not interpret these synchronous timings as device FPS.
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const level=process.argv[2]||'balanced',n=Number(process.env.FRAMES||8)
const out='artifacts/perf-'+level
mkdirSync(out,{recursive:true})
const source=readFileSync('island/view.js','utf8')
const script=(await build({stdin:{resolveDir:process.cwd()+'/island',contents:source+`
renderer.info.autoReset=false
const gl=renderer.getContext(),pixel=new Uint8Array(4)
function fence(){
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
}
fence()
window.measure=(s,w,f,change,count,level)=>{
  const selector=document.querySelector('#quality')
  if(selector&&selector.value!==level){
    selector.value=level
    selector.dispatchEvent(new Event('change'))
  }
  manual()
  season.selectedIndex=s
  preset(w)
  setFocus(f)
  pause.checked=true
  draw(0)
  fence()
  pause.checked=false
  if(change)season.selectedIndex=1
  const frames=[]
  for(let i=0;i<count;i++){
    renderer.info.reset()
    const start=performance.now()
    draw(.05)
    fence()
    const {calls,triangles,lines,points}=renderer.info.render
    frames.push({ms:performance.now()-start,calls,triangles,lines,points})
  }
  const ext=gl.getExtension('WEBGL_debug_renderer_info')
  return {gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),dpr:devicePixelRatio,
    buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],frames}
}
`},bundle:true,write:false})).outputFiles[0].text
const html=readFileSync('island/index.html','utf8')
  .replace('./sky.png','data:image/png;base64,'+readFileSync('island/sky.png').toString('base64'))
  .replace('<script type="module" src="./view.js"></script>','')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const viewport={width:360,height:640}
  const page=await browser.newPage({viewport})
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  await page.setContent('<script>window.requestAnimationFrame=()=>{}</script>'+html)
  await page.addScriptTag({content:script})
  const data={level,viewport,browser:browser.version(),scenes:{}}
  for(const [name,...args] of [['sun',0,0,0,false],['rain',0,8,0,false],['pond',0,8,2,false],['change',0,0,0,true],['snow',3,12,0,false]]){
    const result=await page.evaluate(a=>window.measure(...a),[...args,n,level])
    assert.deepEqual(errors,[])
    const times=result.frames.map(r=>r.ms).sort((a,b)=>a-b)
    const mean=k=>Math.round(result.frames.reduce((v,r)=>v+r[k],0)/n)
    const summary={median:(times[Math.floor((n-1)/2)]+times[Math.floor(n/2)])/2,p95:times[Math.ceil(n*.95)-1],calls:mean('calls'),triangles:mean('triangles')}
    data.scenes[name]={...result,...summary}
    console.log(name,summary)
    writeFileSync(out+'/data.json',JSON.stringify(data,null,2))
    await page.screenshot({path:out+'/'+name+'.png',timeout:180000})
  }
}finally{await browser.close()}
