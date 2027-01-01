// Deterministic isolated underside turntable. No shadow or reflection passes.
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const dir='artifacts/cliff'
mkdirSync(dir,{recursive:true})
const code=(await build({stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three'
import {buildIsland} from './island/model.js'
import {climate} from './island/climate.js'
const scene=new T.Scene(), model=buildIsland(),u=climate(model)
const renderer=new T.WebGLRenderer({antialias:true})
renderer.setSize(576,336)
renderer.setClearColor(0xcadffa)
const sun=new T.DirectionalLight(0xfff2d6,2.25)
sun.position.set(-530,850,-450)
scene.add(model,sun,new T.HemisphereLight(0xe3edff,0xffeddf,1.85))
const camera=new T.OrthographicCamera(-380,380,220,-220,1,4000)
for(const mesh of model.children)mesh.visible=['Limestone','Exposed roots','Trailing ivy','Meadow','Pebbles and stepping stones','Cascade'].includes(mesh.name)
window.frame=i=>{
  const angle=i*Math.PI/24
  camera.position.set(Math.sin(angle)*1800,-690,Math.cos(angle)*1800)
  camera.lookAt(0,-71,0)
  u.clockTime.value=i/8
  u.windPower.value=.65
  renderer.render(scene,camera)
  return renderer.domElement.toDataURL().split(',')[1]
}`},bundle:true,write:false})).outputFiles[0].text
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addScriptTag({content:code})
  for(let i=0;i<48;i++){
    const data=await page.evaluate(i=>window.frame(i),i)
    if(errors.length)throw Error(errors[0])
    writeFileSync(dir+'/'+i+'.png',Buffer.from(data,'base64'))
  }
}finally{await browser.close()}
