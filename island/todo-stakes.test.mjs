import assert from 'node:assert/strict'
import test from 'node:test'
import {buildIsland} from './model.js'
import {edgeVisibility,stakePosition} from './todo-stakes.js'

test('edgeVisibility keeps center slips full size and shrinks scrolled-up slips smoothly before vanishing',()=>{
  assert.equal(edgeVisibility(2).scale,1)
  assert.equal(edgeVisibility(2).visible,true)

  const midTop=edgeVisibility(-0.4)
  assert.ok(midTop.scale>0&&midTop.scale<1,`expected partial shrink while sliding up, got ${midTop.scale}`)
  assert.equal(midTop.visible,true)

  const goneTop=edgeVisibility(-1.1)
  assert.equal(goneTop.scale,0)
  assert.equal(goneTop.visible,false)

  const midBot=edgeVisibility(5.7)
  assert.ok(midBot.scale>0&&midBot.scale<1,`expected partial shrink at bottom edge, got ${midBot.scale}`)
})

test('stakePosition places horizontal slips neatly on open meadow grass outside pond',()=>{
  const island=buildIsland()
  for(let i=0;i<6;i++){
    const p=stakePosition(island.terrain,i)
    assert.ok(Number.isFinite(p.y))
    assert.ok(island.terrain.pool(p.x,p.z)>0,`slot ${i} should stay outside the pond`)
  }
})
