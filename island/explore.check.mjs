import {chromium} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=process.env.CAPTURE_DIR||'artifacts/E12'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:360,height:640}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.setContent(`<script>
    window.requestAnimationFrame=fn=>window.tick=fn
    window.q=id=>document.getElementById(id)
    window.AudioContext=class extends AudioContext{
      constructor(){super();window.audio=this;window.gains=[];window.pans=[]}
      createGain(){const g=super.createGain();gains.push(g);return g}
      createStereoPanner(){const p=super.createStereoPanner();pans.push(p);return p}
    }
  </script>`+readFileSync('artifacts/CozyDays.html','utf8'),{timeout:180000})
  assert.deepEqual(errors,[])
  assert(await page.evaluate(()=>!q('sound').checked&&!window.audio))
  let now=100
  for(const [name,f,m=0,h=10] of [['cave',13],['web',15,0,6.75],['garden',12],['full',0,3],['pool',14,3],['wax',0,2],
    ['wane',0,4],['crescent',0,5],['waning',0,8],['waxPool',14,2],['gibbous',0,6],['late',0,7],['dark',0,1],['home',0],['leaf',9],['path',3],['shore',2]]){
    if(process.env.SHOTS&&!process.env.SHOTS.split(',').includes(name))continue
    await page.evaluate(([f,m,h,now])=>{
      q('pause').checked=true
      q('term').selectedIndex=f===15?16:0
      q('term').dispatchEvent(new Event('change'))
      q('season').selectedIndex=f===15?2:0
      q('skyMode').selectedIndex=0
      q('skyMode').dispatchEvent(new Event('change'))
      q('hour').value=h
      for(const [id,i] of [['moonPhase',m],['focus',f]]){
        q(id).selectedIndex=i
        q(id).dispatchEvent(new Event('change'))
      }
      tick(now)
    },[f,m,h,now+=100])
    await page.screenshot({path:dir+'/'+name+'.png',timeout:180000})
    assert.deepEqual(errors,[])
    console.log(name)
  }
  const results=await page.evaluate(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms))
    q('gear').click()
    q('pause').click()
    q('sound').click()
    await audio.resume()
    tick(10000)
    tick(10100)
    await wait(550)
    const active=[audio.state,gains[0].gain.value,pans.length]
    q('pause').click()
    await wait(400)
    const stopped=gains[0].gain.value
    q('sound').click()
    return [...active,stopped]
  })
  console.log(results)
  assert(results[0]==='running'&&results[1]>.3&&results[2]===6&&results[3]<.002)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
