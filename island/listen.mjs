// Render a 16-second stereo tour through the same graph used in the island.
import {build} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const bundle=await build({configFile:false,build:{write:false,lib:{entry:'island/ambience.js',name:'AudioTour',formats:['iife']}}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  await page.setContent('<input type="checkbox" id="sound"><input id="volume" value="65"><input id="pause" type="checkbox"><script>'+bundle[0].output[0].code+'</script>')
  const samples=await page.evaluate(async()=>{
    const ctx=new OfflineAudioContext(2,16*24000,24000)
    window.AudioContext=class{constructor(){return ctx}}
    const vector=(x,y,z)=>({x,y,z,clone(){return vector(x,y,z)},sub(v){return vector(x-v.x,y-v.y,z-v.z)},
      dot(v){return x*v.x+y*v.y+z*v.z},lengthSq(){return x*x+y*y+z*z}})
    const model={perch:vector(-121,205,-88),grotto:vector(-26,-40,-289)}
    const camera={zoom:1,quaternion:{x:0,y:0,z:0,w:1}},controls={target:vector(0,105,0)}
    const update=AudioTour.soundscape(camera,controls,model,document.querySelector('#pause'))
    const toggle=document.querySelector('#sound')
    toggle.checked=true
    // OfflineAudioContext begins rendering only after the first automation points.
    const resume=ctx.resume.bind(ctx)
    ctx.resume=async()=>{}
    await toggle.onchange()
    const stops=[]
    for(let i=1;i<64;i++)stops.push(ctx.suspend(i/4))
    function frame(i){
      const t=i/4,a=Math.min(1,t/4)*Math.PI
      camera.quaternion.y=Math.sin(a/2)
      camera.quaternion.w=Math.cos(a/2)
      if(i>=16){
        camera.zoom=5
        controls.target=i<32?vector(262,-34,201):i<48?model.grotto:model.perch
      }
      update(t,{windPower:{value:.72},runoff:{value:.5},rain:{value:t>12?.46:0},iceCover:{value:0},daylight:{value:1}},i===34||i===45)
      if(i===62)toggle.click()
    }
    frame(0)
    const done=ctx.startRendering()
    for(let i=0;i<stops.length;i++){await stops[i];frame(i+1);await resume()}
    const rendered=await done,bytes=new Uint8Array(4*rendered.length),data=new DataView(bytes.buffer)
    let peak=0
    const rms=[]
    for(let c=0;c<2;c++){
      const x=rendered.getChannelData(c)
      for(let i=0;i<x.length;i++){
        data.setInt16(i*4+c*2,Math.round(32767*x[i]),true)
        peak=Math.max(peak,Math.abs(x[i]))
      }
      rms.push(Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length))
    }
    let text=''
    for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192))
    return {raw:btoa(text),peak,rms}
  })
  console.log(samples.peak,samples.rms)
  assert(samples.peak<1&&samples.rms.every(v=>v>.001))
  const pcm=Buffer.from(samples.raw,'base64'),h=Buffer.alloc(44)
  h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVEfmt ',8)
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(2,22)
  h.writeUInt32LE(24000,24);h.writeUInt32LE(96000,28);h.writeUInt16LE(4,32);h.writeUInt16LE(16,34)
  h.write('data',36);h.writeUInt32LE(pcm.length,40)
  mkdirSync('artifacts',{recursive:true})
  writeFileSync('artifacts/CozyDays-Island.wav',Buffer.concat([h,pcm]))
}finally{await browser.close()}
