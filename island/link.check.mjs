import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
process.env.VITE_CLOUDBASE_ENABLED='false'
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false,watch:null,hmr:false},logLevel:'error'})
let browser
try{
  await server.listen()
  const url=server.resolvedUrls.local[0]
  mkdirSync('artifacts/link',{recursive:true})
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
  page.setDefaultTimeout(120000)
  const errors=[]
  page.on('pageerror',e=>{console.log(String(e));errors.push(String(e))})
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,400))})
  await page.clock.setFixedTime(new Date(2026,3,15,10))
  await page.goto(url+'?island=1',{waitUntil:'domcontentloaded'})
  const byName=name=>page.getByRole('button',{name,exact:true})
  const nav=page.getByRole('navigation',{name:'云岛功能'})
  const child=page.frameLocator('iframe[title="云岛景观"]')
  await page.waitForFunction(()=>document.querySelector("iframe")?.contentWindow?.cozyRender || document.querySelector(".world25d-base-img"))
  assert(await page.locator("iframe").count(),"3D initialization failed")
  console.log('WebGL ready')
  // Capture only the projection in an isolated test browser.
  await page.evaluate(()=>{
    const w=document.querySelector('iframe').contentWindow
    const render=w.cozyRender
    w.cozyRender=(state,hidden)=>{window.snapshot={state,hidden};render(state,hidden)}
  })
  await byName('快速记一条待办').click()
  await page.getByLabel('快速待办内容').fill('浇花')
  await byName('添加').click()
  await page.waitForFunction(()=>window.snapshot?.state.shoots===1)
  await page.screenshot({path:'artifacts/link/home.png'})
  await nav.getByRole('button',{name:/待办/}).click()
  await page.getByRole('region',{name:'待办页面'}).waitFor()
  await page.locator('.island-journal--open').waitFor()
  await page.screenshot({path:'artifacts/link/journal.png'})
  await byName('编辑：浇花').click()
  const editor=page.getByRole('dialog',{name:'编辑待办'})
  await editor.getByRole('textbox',{name:'待办内容'}).fill('给薄荷浇水')
  await editor.getByRole('button',{name:'保存',exact:true}).click()
  async function finish(){
    await byName('更多操作：给薄荷浇水').click()
    await byName('完成：给薄荷浇水').click()
  }
  await finish()
  await byName('撤销').last().click()
  await byName('编辑：给薄荷浇水').waitFor()
  await page.waitForFunction(()=>window.snapshot.state.flowers===0)
  await finish()
  await page.waitForFunction(()=>window.snapshot?.state.flowers===1&&window.snapshot.hidden)
  await page.goBack()
  await nav.waitFor()
  console.log('todo edit, undo, complete and back')
  await nav.getByRole('button',{name:/待办/}).click()
  await page.locator('.island-journal>button').click()
  await nav.waitFor()
  console.log('journal back button')
  for(const [name,region] of [['生理期','生理期页面'],['纪念日','纪念日拱门画廊']]){
    await nav.getByRole('button',{name}).click()
    await page.getByRole('region',{name:region}).waitFor()
    await page.goBack()
    await nav.waitFor()
    console.log(name,'and back')
  }
  await page.evaluate(async()=>{
    const {anniversaryRepository}=await import('/src/data/database.ts')
    const {periodRepository}=await import('/src/features/period/repository.ts')
    const {emptyData}=await import('/src/features/period/model.ts')
    const data=emptyData()
    data.periods.push({id:'demo',start:'2026-04-15'})
    await periodRepository.save(data,JSON.stringify(emptyData()))
    await anniversaryRepository.save({name:'合成纪念日',note:'private',theme:'生活',icon:'🌱',color:'mint',date:'2026-04-15',yearly:true,createdAt:1,updatedAt:1})
  })
  await page.waitForFunction(()=>window.snapshot.state.memory==='bloom'&&!window.snapshot.hidden)
  assert.deepEqual(await page.evaluate(()=>window.snapshot.state),{shoots:1,flowers:1,memory:'bloom',pearl:false})
  await byName('岛上时光').click()
  const gate=child.getByRole('checkbox',{name:'本次允许经期影响水色'})
  await gate.check()
  await page.waitForFunction(()=>window.snapshot.state.pearl)
  await gate.uncheck()
  await page.waitForFunction(()=>!window.snapshot.state.pearl)
  await child.locator('#done').click()
  await page.screenshot({path:'artifacts/link/garden.png'})
  console.log('anniversary and private opt-in verified')
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server.close()
}
