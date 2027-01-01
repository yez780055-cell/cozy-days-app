import {chromium} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const before=process.argv[2]==='before'
const dir=before?'artifacts/E-before':'artifacts/E-after'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:360,height:640}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const file=before?'CozyDays-Island-P1':'CozyDays'
  await page.setContent('<script>window.requestAnimationFrame=fn=>window.tick=fn</script>'+readFileSync('artifacts/'+file+'.html','utf8'),{timeout:180000})
  let now=100
  for(const [name,f,s,w,h] of [['home',0,0,0,9],['path',3,0,0,9],['tree',4,0,0,9],['pond',2,1,0,11],
    ['summer',0,1,0,11],['autumn',0,2,4,17.25],
    ...(before?[]:[['brook',7,0,0,10],['vista',8,1,0,10]]),['winter',0,3,13,9],['night',0,3,13,22]]){
    if(process.env.SHOTS&&!process.env.SHOTS.split(',').includes(name))continue
    const result=await page.evaluate(([f,s,w,h,now])=>{
      const q=id=>document.getElementById(id)
      q('pause').checked=true
      q('hour').value=h
      q('season').selectedIndex=s
      q('skyMode').selectedIndex=w
      q('skyMode').dispatchEvent(new Event('change'))
      q('focus').selectedIndex=f
      q('focus').dispatchEvent(new Event('change'))
      tick(now)
      return q('focus').selectedIndex
    },[f,s,w,h,now+=100])
    assert.equal(result,f)
    await page.screenshot({path:dir+'/'+name+'.png',timeout:180000})
    assert.deepEqual(errors,[])
    console.log(name)
  }
}finally{await browser.close()}
