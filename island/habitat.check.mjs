import {chromium} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const before=process.argv[2]==='before'
const dir=before?'artifacts/E8-before':'artifacts/E8-after'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:360,height:640}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const file=before?'E4-base':'CozyDays'
  await page.setContent('<script>window.requestAnimationFrame=fn=>window.tick=fn</script>'+readFileSync('artifacts/'+file+'.html','utf8'),{timeout:180000})
  assert.deepEqual(errors,[])
  let now=100
  for(const [name,f,s,w,h,term=0,event=0] of [
    ['home',0,0,0,9],['night',0,1,0,21],['cliffs',5,0,0,9],
    ...(before?[]:[['nest',9,0,0,9],['lights',10,1,0,21],
    ['spring',11,0,0,10],['summer',11,1,0,10],['autumn',11,2,0,10],['bud',0,0,0,9,2],['bloom',0,0,0,9,5],['rainbow',0,0,0,9,0,1],
    ['meteor',0,1,0,21,0,2],['birds',0,2,0,16,0,4],['winter',11,3,13,10],['aurora',0,3,13,22,0,3]])]){
    if(process.env.SHOTS&&!process.env.SHOTS.split(',').includes(name))continue
    const result=await page.evaluate(([f,s,w,h,term,event,before,now])=>{
      const q=id=>document.getElementById(id)
      q('pause').checked=true
      q('hour').value=h
      q('season').selectedIndex=s
      q('skyMode').selectedIndex=w
      q('skyMode').dispatchEvent(new Event('change'))
      if(!before){
        q('term').selectedIndex=term
        q('term').dispatchEvent(new Event('change'))
        q('event').selectedIndex=event
        q('event').dispatchEvent(new Event('change'))
      }
      q('focus').selectedIndex=f
      q('focus').dispatchEvent(new Event('change'))
      tick(now)
      return q('focus').selectedIndex
    },[f,s,w,h,term,event,before,now+=100])
    assert.equal(result,f)
    await page.screenshot({path:dir+'/'+name+'.png',timeout:180000})
    assert.deepEqual(errors,[])
    console.log(name)
  }
}finally{await browser.close()}
