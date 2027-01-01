import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:360,height:640},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.setContent('<script>window.requestAnimationFrame=fn=>window.tick=fn</script>'+readFileSync('artifacts/CozyDays.html','utf8'),{timeout:180000})
  const detail=()=>page.evaluate(()=>document.querySelector('main').classList.contains('detail'))
  const reset=async()=>{
    await page.evaluate(()=>document.querySelector('#home').click())
    assert(!await detail())
  }
  const shot=async name=>{
    await page.evaluate(()=>{document.querySelector('#pause').checked=true;tick(performance.now())})
    await page.screenshot({path:'artifacts/'+name+'.png',timeout:120000})
    assert.deepEqual(errors,[])
    console.log(name)
  }
  await page.touchscreen.tap(293,371)
  await page.waitForFunction(()=>!document.querySelector('#home').hidden,null,{polling:100})
  assert(await detail())
  await shot('Inspect-Pond')
  await reset()
  await page.mouse.move(80,240)
  await page.mouse.wheel(0,-600)
  await page.waitForFunction(()=>!document.querySelector('#home').hidden,null,{polling:100})
  await shot('Inspect-Tree')
  await page.mouse.down()
  await page.mouse.move(136,230,{steps:3})
  await page.mouse.up()
  await page.keyboard.press('Home')
  assert(!await detail())
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,coords)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:coords.map(([x,y],id)=>({x,y,id}))})
  await touch('touchStart',[[260,380],[320,380]])
  await touch('touchMove',[[100,345],[290,345]])
  await touch('touchEnd',[])
  await shot('Inspect-Pinch')
  assert(await detail())
  await page.mouse.dblclick(178,350)
  await page.waitForTimeout(350)
  assert(!await detail())
  assert.deepEqual(errors,[])
}finally{await browser.close()}
