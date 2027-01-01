// Build the offline file first. Step the frame clock between screenshots so this
// also works on CPU-only CI where consecutive frames can take many seconds.
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:450,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  const html=readFileSync('artifacts/CozyDays.html','utf8')
  await page.setContent('<script>window.requestAnimationFrame=cb=>window.nextFrame=cb</script>'+html,{timeout:180000})
  await page.waitForSelector('[data-triangles]',{timeout:120000})
  const capture=async name=>{
    await page.screenshot({path:'artifacts/'+name+'.png',timeout:180000})
    assert.deepEqual(errors,[])
    console.log(name)
  }
  await capture('Spring')
  if(process.env.DETAILS){
    for(const [i,name] of ['Outlet','Pond','Path','Oak','Reset'].entries()){
      const index=await page.evaluate(i=>{
        const f=document.querySelector('#focus')
        if(i===4)document.querySelector('main').ondblclick()
        else{
          f.selectedIndex=i+1
          f.dispatchEvent(new Event('change'))
        }
        window.nextFrame(10+i*10)
        return f.selectedIndex
      },i)
      assert.equal(index,(i+1)%5)
      await capture(name)
    }
  }
  const label=await page.evaluate(()=>{
    window.nextFrame(100)
    window.nextFrame(14100)
    return document.querySelector('#weather b').textContent
  })
  assert.equal(label,'多云')
  for(const [s,w,name] of [[1,2,'Rain'],[2,0,'Autumn'],[3,3,'Snow']]){
    const result=await page.evaluate(([s,w])=>{
      const q=id=>document.querySelector(id)
      q('#gear').click()
      q('#season').selectedIndex=s
      q('#skyMode').selectedIndex=w
      q('#skyMode').dispatchEvent(new Event('change'))
      q('#done').click()
      q('#pause').click()
      window.nextFrame(15000+s*1000)
      window.nextFrame(15500+s*1000)
      return [q('dialog').open,q('#cycle').checked,q('#pause').checked]
    },[s,w])
    assert.deepEqual(result,[false,false,true])
    await capture(name)
    await page.evaluate(()=>document.querySelector('#pause').click())
  }
  if(process.env.SEASONS){
    let time=20000
    for(const [name,s,w,h] of [
      ['SpringDay',0,0,9],['SummerDay',1,0,9],['AutumnDay',2,0,9],['WinterDay',3,0,9],
      ['Morning',0,6,7],['Sunset',2,4,17.25],['Moon',1,0,22],['Storm',1,9,15]
    ]){
      time+=1000
      const label=await page.evaluate(([s,w,h,time])=>{
        const q=id=>document.getElementById(id)
        q('season').selectedIndex=s
        q('skyMode').selectedIndex=w
        q('hour').value=h
        q('skyMode').dispatchEvent(new Event('change'))
        if(!q('pause').checked)q('pause').click()
        window.nextFrame(time)
        return q('weather').textContent.trim()
      },[s,w,h,time])
      assert(label)
      await capture(name)
    }
    const custom=await page.evaluate(()=>{
      const q=id=>document.getElementById(id)
      q('gear').click()
      document.querySelector('details').open=true
      for(const [id,value] of Object.entries({temperature:1,phase:'auto',intensity:55,wind:.45})){
        q(id).value=value
        q(id).dispatchEvent(new Event('input'))
      }
      return [q('skyMode').value,q('weather').textContent.trim(),q('cycle').checked]
    })
    assert.deepEqual(custom,['自定义','雨夹雪',false])
    await capture('Controls')
  }
}finally{await browser.close()}
