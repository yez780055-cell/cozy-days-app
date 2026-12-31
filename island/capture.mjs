// Run from the repo root. Isolate the outlet for matched motion studies.
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {writeFileSync,mkdirSync} from 'node:fs'
const dir='artifacts/'+(process.argv[2]||'after')
mkdirSync(dir,{recursive:true})
const code=(await build({stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three'
import {buildIsland} from './island/model.js'
import {climate} from './island/climate.js'
const scene=new T.Scene(),island=buildIsland(), u=climate(island)
const renderer=new T.WebGLRenderer({antialias:true})
renderer.setSize(256,320)
renderer.setClearColor(0xbad7f5)
const sun=new T.DirectionalLight(0xfff2c9,3.1)
sun.position.set(-530,850,-450)
scene.add(island,sun,new T.HemisphereLight(0xe3edff,0xffeddf,1.85))
const camera=new T.OrthographicCamera(-96,96,120,-120,1,3000)
// Local crop avoids submitting the rest of the island on software WebGL.
for(const mesh of island.children){
 const g=mesh.geometry, p=g.attributes.position, keep=[]
 for(let j=0;j<g.index.count;j+=3){
   const i=g.index.array[j]
   if(p.getX(i)>140&&p.getZ(i)>40)keep.push(i,g.index.array[j+1],g.index.array[j+2])
 }
 g.setIndex(keep)
 if(!keep.length)mesh.visible=false
}
window.shot=(side,mode,t)=>{
 const wet=Number(mode===2)
 u.windPower.value=[0,1,2.178][mode];u.clockTime.value=t
 u.rain.value=wet;u.overcast.value=wet
 if(u.runoff)u.runoff.value=wet
 sun.intensity=3.1-2.72*wet
 camera.position.set(side?1250:270,285,side?55:1200)
 camera.lookAt(270,-52,211)
 renderer.render(scene,camera)
 return renderer.domElement.toDataURL('image/png').split(',')[1]
}`},bundle:true,write:false})).outputFiles[0].text
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.addScriptTag({content:code})
 for(let mode=0;mode<3;mode++)for(let side=0;side<2;side++){
   for(let i=0;i<16;i++){
     const data=await page.evaluate(a=>window.shot(...a),[side,mode,2+i/16])
     if(errors.length)throw Error(errors[0])
     writeFileSync(dir+'/'+mode+'-'+side+'-'+i+'.png',Buffer.from(data,'base64'))
   }
   console.log(dir,mode,side)
 }
}finally{await browser.close()}
