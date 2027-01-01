// Advance the same scene in 50 ms steps between software-rendered stills.
// This test-only bundle skips intermediate draw calls, not simulation updates.
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const input=readFileSync('island/view.js','utf8')
  .replace('function draw(delta,now=0)','function draw(delta,skip=false,now=0)')
  .replace('  reflectWater(profile.mirror)','  if(skip)return; reflectWater(profile.mirror)')
  .replace('  fly(t,','  window.bugs=fly(t,')
const script=(await build({stdin:{resolveDir:process.cwd()+'/island',contents:input+`
window.run=(s,w,f,steps)=>{
  manual()
  season.selectedIndex=s
  preset(w)
  setFocus(f)
  for(let i=1;i<=steps;i++)draw(.05,i<steps)
  const hits=u.hits.value.filter(v=>t-v.z<.74).length
  return {...trace,hits,visitors:window.bugs.filter(b=>b.bug.visible).length}
}`},bundle:true,write:false})).outputFiles[0].text
const html=readFileSync('island/index.html','utf8')
  .replace('./sky.png','data:image/png;base64,'+readFileSync('island/sky.png').toString('base64'))
  .replace('<script type="module" src="./view.js"></script>','')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:450,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.setContent('<script>window.requestAnimationFrame=()=>{}</script>'+html)
  await page.addScriptTag({content:script})
  const states={}
  for(const [name,...args] of process.env.VISIT?[
    ['Approach',0,0,6,70],['Landing',0,0,6,30],['Takeoff',0,0,6,52]
  ]:[
    ['Home',0,0,0,1],['Cliffs',0,0,5,1],['Flowers',0,0,6,91],
    ['Drizzle',0,7,2,120],['Pour',0,8,2,160],['Clearing',0,10,2,148],
    ['AfterSnow',3,12,0,205],['ColdSun',3,13,0,140],['Thaw',3,0,0,240]
  ]){
    const state=await page.evaluate(a=>window.run(...a),args)
    states[name]=state
    await page.screenshot({path:'artifacts/'+name+'.png',timeout:180000})
    assert.deepEqual(errors,[])
    console.log(name,JSON.stringify(state))
  }
  if(process.env.VISIT)assert(states.Landing.visitors)
  else{
    assert(states.Flowers.visitors&&states.Pour.visitors===0)
    assert(states.Pour.hits>states.Drizzle.hits&&states.Drizzle.hits>0)
    assert(states.Clearing.wet>.4&&states.Clearing.dew>.1)
    assert(states.ColdSun.pack>.95&&states.Thaw.pack<.4)
  }
}finally{await browser.close()}
