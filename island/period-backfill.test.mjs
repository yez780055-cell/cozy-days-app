import assert from 'node:assert/strict'
import test from 'node:test'
import {emptyData,findExtendablePeriod,planPeriodStart,validatePeriod} from '../src/features/period/model.ts'

test('starting on today or recent days without later periods creates an ongoing entry',()=>{
  const data=emptyData()
  assert.deepEqual(planPeriodStart('2027-01-01',data,'2027-01-01'),{
    mode:'ongoing',
    start:'2027-01-01',
  })
  assert.deepEqual(planPeriodStart('2026-12-30',data,'2027-01-01'),{
    mode:'ongoing',
    start:'2026-12-30',
  })
})

test('backfilling an older December date creates a closed entry instead of stretching to today',()=>{
  const data=emptyData()
  const plan=planPeriodStart('2026-12-10',data,'2027-01-01')
  assert.deepEqual(plan,{
    mode:'backfill',
    start:'2026-12-10',
    end:'2026-12-14',
  })
  assert.equal(validatePeriod({id:'p1',start:plan.start,end:plan.end},data.periods,'2027-01-01'),undefined)
})

test('backfilling November after December exists never conflicts with December',()=>{
  const data={
    ...emptyData(),
    periods:[{id:'dec',start:'2026-12-10',end:'2026-12-15'}],
  }
  const plan=planPeriodStart('2026-11-12',data,'2027-01-01')
  assert.deepEqual(plan,{
    mode:'backfill',
    start:'2026-11-12',
    end:'2026-11-17',
  })
  assert.equal(validatePeriod({id:'nov',start:plan.start,end:plan.end},data.periods,'2027-01-01'),undefined)
})

test('backfilling right before an existing period clamps end to the day before',()=>{
  const data={
    ...emptyData(),
    periods:[{id:'dec',start:'2026-12-10',end:'2026-12-15'}],
  }
  const plan=planPeriodStart('2026-12-08',data,'2027-01-01')
  assert.deepEqual(plan,{
    mode:'backfill',
    start:'2026-12-08',
    end:'2026-12-09',
  })
  assert.equal(validatePeriod({id:'early',start:plan.start,end:plan.end},data.periods,'2027-01-01'),undefined)
})

test('findExtendablePeriod locates a nearby closed period without overlapping later entries',()=>{
  const data={
    ...emptyData(),
    periods:[
      {id:'nov',start:'2026-11-12',end:'2026-11-16'},
      {id:'dec',start:'2026-12-10',end:'2026-12-15'},
    ],
  }
  assert.equal(findExtendablePeriod('2026-11-18',data)?.id,'nov')
  assert.equal(findExtendablePeriod('2026-12-02',data),undefined)
})
