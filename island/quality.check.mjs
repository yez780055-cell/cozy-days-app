// Exercise the actual offline document, including visibility transitions.
import {chromium} from 'playwright'
import {readFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:240,height:427},deviceScaleFactor:2,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  const dir='artifacts/perf-controls'
  mkdirSync(dir,{recursive:true})
  const html=readFileSync('artifacts/CozyDays.html','utf8')
  await page.setContent(`<script>
    window.requestAnimationFrame=fn=>window.tick=fn
    window.calls=0
    const gl=WebGL2RenderingContext.prototype,draw=gl.drawElements
    gl.drawElements=function(...args){calls++;return draw.apply(this,args)}
    window.q=id=>document.getElementById(id)
    window.set=(id,value)=>{q(id).value=value;q(id).dispatchEvent(new Event('change'))}
    window.background=hidden=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:hidden})
      document.dispatchEvent(new Event('visibilitychange'))
    }
  </script>`+html,{timeout:180000})
  assert.deepEqual(errors,[])
  assert(await page.evaluate(()=>q('pause').checked&&calls>0))
  const dimensions=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas')
    const before=calls
    tick(100)
    tick(150)
    const idle=before===calls
    q('cycle').click()
    q('monitor').click()
    set('focus','池塘与泉眼')
    tick(200)
    const meter=q('metrics').textContent
    background(true)
    const count=calls
    q('pause').click()
    tick(30000)
    const stopped=calls===count
    background(false)
    tick(60000)
    return [idle,stopped,calls>count,canvas.width,meter,q('metrics').textContent,q('focus').selectedIndex]
  })
  assert.deepEqual(dimensions.slice(0,4),[true,true,true,360])
  assert(dimensions[4].includes('已暂停')&&dimensions[5].includes('采样中'))
  assert.equal(dimensions[6],2)
  for(const [level,width] of [['eco',240],['high',480],['balanced',360]]){
    const result=await page.evaluate(level=>{
      if(!q('pause').checked)q('pause').click()
      set('quality',level)
      tick(61000)
      const c=document.querySelector('canvas')
      return [c.width,c.height,q('focus').selectedIndex,q('pause').checked,q('season').selectedIndex,
        c.getContext('webgl2').getError()]
    },level)
    assert.deepEqual(result,[width,Math.round(width*16/9),2,true,0,0])
    await page.screenshot({path:dir+'/'+level+'.png',timeout:180000})
    assert.deepEqual(errors,[])
    console.log(level,result)
  }
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.evaluate(()=>{q('pause').click();tick(62000)})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForFunction(()=>q('pause').checked,null,{polling:100})
  await page.evaluate(()=>{q('gear').click()})
  const fits=await page.evaluate(()=>{
    const panel=document.querySelector('dialog')
    const label=q('quality').closest('label')
    return panel.scrollWidth<=panel.clientWidth&&label.scrollWidth<=label.clientWidth&&
      getComputedStyle(q('done')).position==='static'
  })
  assert(fits,'settings overflow on small screens')
  await page.screenshot({path:dir+'/settings.png',timeout:180000})
  assert.deepEqual(errors,[])
}finally{await browser.close()}
