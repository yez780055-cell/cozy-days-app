import assert from 'node:assert/strict'
import test from 'node:test'
import {buildIsland} from './model.js'
import {MAX_VISIBLE_STAKES,stakeSlots} from './todo-stakes.js'

test('stakeSlots places up to 6 non-overlapping stakes flanking the meadow path on valid ground',()=>{
  const island=buildIsland()
  for(const count of [1,3,6]){
    const slots=stakeSlots(island.terrain,count)
    assert.equal(slots.length,count)
    for(let i=0;i<slots.length;i++){
      const a=slots[i]
      assert.equal(a.slot,i)
      assert.ok(Number.isFinite(a.y),'stake y should match terrain height')
      assert.ok(island.terrain.pool(a.x,a.z)>0,`stake ${i} should sit on meadow grass outside pond`)
      for(let j=i+1;j<slots.length;j++){
        const b=slots[j]
        const dist=Math.hypot(a.x-b.x,a.z-b.z)
        assert.ok(dist>=36,`stakes ${i} and ${j} should not overlap (dist=${dist.toFixed(1)})`)
      }
    }
  }
  assert.equal(stakeSlots(island.terrain,12).length,MAX_VISIBLE_STAKES)
})
