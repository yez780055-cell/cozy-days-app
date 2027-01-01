import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
mkdirSync('artifacts/link',{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:360,height:640},reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.setContent('<script>window.requestAnimationFrame=fn=>window.tick=fn</script>'+readFileSync('artifacts/CozyDays-Link-Demo.html','utf8'),{timeout:180000})
  assert.deepEqual(errors,[])
  let time=0
  for(const [name,index,clicks,focus] of [['tasks',0,3,16],['memory',2,2,17],['pearl',1,1,2],['reset',1,1,2]]){
    const actual=await page.evaluate(([index,clicks,time])=>{
      const buttons=document.querySelectorAll('#examples button')
      for(let i=0;i<clicks;i++)buttons[index].click()
      tick(time)
      return document.getElementById('focus').selectedIndex
    },[index,clicks,time+=100])
    assert.equal(actual,focus)
    await page.screenshot({path:'artifacts/link/'+name+'.png',timeout:120000})
    assert.deepEqual(errors,[])
    console.log(name)
  }
  assert(!readFileSync('artifacts/link/pearl.png').equals(readFileSync('artifacts/link/reset.png')))
}finally{await browser.close()}
