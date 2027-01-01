import assert from 'node:assert/strict'
import test from 'node:test'
import {buildIsland} from './model.js'
import {pondRing,stepSpring} from './pond-calendar.js'

test('pondRing places 28-31 evenly spaced stones inside the real pond rim',()=>{
  const island=buildIsland()
  for(const count of [28,30,31]){
    const ring=pondRing(island.terrain,count)
    assert.equal(ring.length,count)
    let minGap=Infinity,maxGap=0
    for(let i=0;i<count;i++){
      const p=ring[i],q=ring[(i+1)%count]
      assert.equal(p.day,i+1)
      assert.ok(island.terrain.pool(p.x,p.z)<0,`day ${p.day} must sit in pond water`)
      const gap=Math.hypot(q.x-p.x,q.z-p.z)
      minGap=Math.min(minGap,gap)
      maxGap=Math.max(maxGap,gap)
    }
    assert.ok(minGap>=14,`stones should not overlap (minGap=${minGap.toFixed(1)})`)
    assert.ok(maxGap/minGap<1.45,`spacing should stay visually even (${(maxGap/minGap).toFixed(2)})`)
  }
})

test('stepSpring overshoots for tactile duang bounce and settles cleanly at target',()=>{
  const s={v:0,vel:0,target:1}
  let peak=0,moving=true
  for(let i=0;i<240&&moving;i++){
    moving=stepSpring(s,1/60,280,15)
    peak=Math.max(peak,s.v)
  }
  assert.ok(peak>1.12,`expected visible overshoot > 1.12, got ${peak.toFixed(3)}`)
  assert.equal(moving,false)
  assert.equal(s.v,1)
  assert.equal(s.vel,0)
})
