import test from 'node:test'
import assert from 'node:assert/strict'
import {createCoordinator} from '../../docs/coordinator.mjs'
import {empty,stamp,clock,day,schedule,validate} from '../../docs/model.mjs'

const date='2026-12-22'
const at=time=>stamp(date,time)
function setup() {
  const book=empty()
  let now=at('08:00')
  const c=createCoordinator({now:()=>now})
  function fire(event,payload) {
    const value=c.dispatch(event,book,payload)
    validate(book)
    return value
  }
  return {book,fire,time:t=>{now=at(t)},preview:t=>fire('ghost:preview',{taskId:t.id}),
    move:(t,slot)=>fire('ghost:move',{taskId:t.id,...slot})}
}
test('Move previews skip other suggestions and reservations, preserving IDs, tags and time constraints',()=>{
  const {book,fire,preview,move}=setup()
  const t=fire('diary:submit',{text:'I must read today for 30 minutes.'}).item
  const [b]=book.blocks
  b.tags=['quiet']
  fire('diary:submit',{text:'I must walk today for 30 minutes.'})
  schedule(book,{text:'Work',start:at('10:00'),end:at('12:10')})
  const before=structuredClone(book)
  const slot=preview(t)
  assert.equal(clock(slot.start),'12:15')
  assert.deepEqual(book,before)
  const result=move(t,slot)
  assert.equal(result.id,b.id)
  assert.equal(result.ghost,true)
  assert.deepEqual(result.tags,['quiet'])
  assert.equal(t.plannedDay,date)
  assert.equal(t.status,'Open')
  assert.equal(book.blocks.length,3)
  assert.equal(book.dones.length,0)
})
test('Stale proposals cannot displace a newer reservation or change any records',()=>{
  const {book,fire,preview,move}=setup()
  const t=fire('diary:submit',{text:'I need to read for 15 minutes.'}).item
  const slot=preview(t)
  schedule(book,{text:'Meeting',start:slot.start,end:slot.end})
  const before=structuredClone(book)
  assert.throws(()=>move(t,slot),/free time changed/)
  assert.deepEqual(book,before)
})
test('Suggest a placeholder, move it later on the same day, and protect a confirmed block',()=>{
  const {book,fire,preview,move}=setup()
  const t=fire('record:add',{kind:'tasks',text:'Write'})
  const b=move(t,preview(t))
  assert.equal(day(b.start),'2026-12-23')
  assert.equal(t.minutes,undefined)
  const slot=preview(t)
  assert.equal(slot.start,b.end)
  move(t,slot)
  fire('blocks:save',{block:{id:b.id,taskId:t.id,start:b.start,end:b.end}})
  assert.equal(preview(t),null)
  assert.throws(()=>move(t,slot))
  assert.equal(book.blocks[0].ghost,undefined)
})
test('A past ghost never completes a Todo or silently changes an explicit day',()=>{
  const {book,fire,preview,time}=setup()
  const t=fire('diary:submit',{text:'I must walk today for 45 minutes.'}).item
  time('19:12')
  assert.equal(clock(preview(t).start),'19:15')
  time('20:30')
  assert.equal(preview(t),null)
  assert.equal(t.status,'Open')
  assert.equal(book.dones.length,0)
})
test('Fixed starts, coupled journeys and completed Todos stay out of rescheduling',()=>{
  const {fire,preview}=setup()
  const plan=fire('diary:submit',{text:'I will work tomorrow at 14:00.'})
  assert.equal(preview(plan.item),null)
  const {items}=fire('diary:submit',{text:'I need to go to library tomorrow and work there for 4 hours.'})
  assert.equal(items.length,2)
  for (const item of items) assert.equal(preview(item),null)
  const t=fire('record:add',{kind:'tasks',text:'Bake'})
  fire('todo:complete',{id:t.id})
  assert.equal(preview(t),null)
})
