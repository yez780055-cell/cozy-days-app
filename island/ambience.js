import {Vector3} from 'three'
import {randomStream} from './traces.js'

// Orthographic camera distance is fixed. Use its framing width for listener range.
export function spatial(source,target,right,zoom){
  const offset=source.clone().sub(target)
  const range=100+360/zoom
  return {pan:Math.tanh(offset.dot(right)/range*1.6),gain:1/(1+offset.lengthSq()/(range*range))}
}
export function soundscape(camera,controls,model,pause){
  const toggle=document.querySelector('#sound'),volume=document.querySelector('#volume')
  let ctx,bus,voices=[],lastCall=-1
  const right=new Vector3(),rng=randomStream(639)
  function init(){
    ctx=new AudioContext()
    bus=ctx.createGain()
    bus.gain.value=0
    bus.connect(ctx.destination)
    // Independent loops with different lengths prevent phase cancellation.
    function voice(point,hz,q){
      const pan=ctx.createStereoPanner(),gain=ctx.createGain()
      gain.gain.value=0
      gain.connect(pan).connect(bus)
      const v={point,pan,gain}
      if(hz){
        const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
        const buf=ctx.createBuffer(1,Math.floor(ctx.sampleRate*(3+rng()*2)),ctx.sampleRate)
        const samples=buf.getChannelData(0)
        for(let i=0;i<samples.length;i++)samples[i]=2*rng()-1
        noise.buffer=buf;noise.loop=true
        filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q
        noise.connect(filter).connect(gain)
        noise.start()
        v.filter=filter
      }
      return v
    }
    voices=[voice(new Vector3(262,-34,201),490,.56),voice(new Vector3(118,10,-182),2100,1.3),
      voice(model.perch,690,.88),voice(null,4900,.9),voice(model.grotto),voice(model.perch)]
  }
  function mute(){
    if(!ctx)return
    const on=toggle.checked&&!pause.checked&&!document.hidden&&!document.body.classList.contains('suspended')
    bus.gain.setTargetAtTime(on?Number(volume.value)/100:0,ctx.currentTime,.045)
  }
  toggle.onchange=async()=>{
    try{
      if(toggle.checked){
        if(!ctx)init()
        await ctx.resume()
      }
      mute()
    }catch{
      toggle.checked=false
      document.querySelector('#soundStatus').textContent='当前浏览器无法开启环境音'
    }
  }
  volume.oninput=mute
  pause.addEventListener('change',mute)
  document.addEventListener('visibilitychange',mute)
  document.addEventListener('island-visibility',mute)
  function chirp(i,start,stop,duration,delay=0){
    const osc=ctx.createOscillator(),env=ctx.createGain(),now=ctx.currentTime+delay
    osc.frequency.setValueAtTime(start,now)
    osc.frequency.exponentialRampToValueAtTime(stop,now+duration)
    env.gain.setValueAtTime(0,now)
    env.gain.linearRampToValueAtTime(.55,now+.009)
    env.gain.exponentialRampToValueAtTime(.0001,now+duration)
    osc.connect(env).connect(voices[i].gain)
    osc.start(now);osc.stop(now+duration+.01)
  }
  return (t,u,drip)=>{
    if(!ctx||!toggle.checked||pause.checked||document.hidden)return
    const wind=u.windPower.value,water=u.runoff.value,rain=u.rain.value
    const levels=[(.12+water*.18)*(1-.65*u.iceCover.value),.043+.09*water,
      (.026+.072*wind)*(.78+.22*Math.sin(t*1.8)),rain*.15,.17,.054]
    right.set(1,0,0).applyQuaternion(camera.quaternion)
    voices.forEach((v,i)=>{
      const {pan,gain}=v.point?spatial(v.point,controls.target,right,camera.zoom):{pan:0,gain:1}
      v.pan.pan.setTargetAtTime(pan,ctx.currentTime,.13)
      v.gain.gain.setTargetAtTime(levels[i]*gain,ctx.currentTime,.19)
    })
    voices[2].filter.frequency.setTargetAtTime(340+wind*490+65*Math.sin(t),ctx.currentTime,.22)
    if(drip)chirp(4,670,1950,.23)
    if(t%33<6&&u.daylight.value>.45&&rain<.1&&wind<1.4&&t>lastCall+1){
      lastCall=t+4+rng()*5
      chirp(5,2380,3890,.14)
      chirp(5,3580,2200,.17,.15)
    }
  }
}
