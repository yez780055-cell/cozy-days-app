import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
mkdirSync('artifacts/link',{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:360,height:640},reducedMotion:'no-preference'})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.setContent('<script>window.requestAnimationFrame=fn=>window.tick=fn</script>'+readFileSync('artifacts/CozyDays-Journal.html','utf8'),{timeout:180000})
  async function shot(ms,name){
    await page.evaluate(ms=>tick(ms),ms)
    if(name)await page.screenshot({path:'artifacts/link/'+name+'.png',timeout:120000})
    assert.deepEqual(errors,[])
    console.log(ms,name)
  }
  async function tap(selector){
    const box=await page.locator(selector).boundingBox()
    assert(box)
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2)
  }
  await tap('article>button')
  await shot(10)
  await shot(630,'binding')
  await shot(810,'hinge')
  await shot(970,'pages')
  await shot(1140,'list')
  await tap('article label:first-child')
  await tap('article>div>button')
  await shot(1200)
  await shot(1820)
  await shot(1960)
  await shot(2110)
  await shot(2240,'bloom')
  await shot(2920,'returned')
  assert.match(await page.locator('article>button:visible').innerText(),/1 \/ 3/)
}finally{await browser.close()}
