import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,write,schedule,stamp,occupied,validate} from '../../docs/model.mjs'
import {createCoordinator} from '../../docs/coordinator.mjs'
import {freeSlot,conflicts} from '../../docs/blocks.mjs'
import {pending,segments} from '../../docs/librarian.mjs'

const date='2026-12-23',start=stamp(date,'09:00'),hour=3600000,end=start+3*hour,finish=end-hour
function setup(){
  const book=empty(), task=write(book,'tasks','Work')
  const block=schedule(book,{taskId:task.id,start,end})
  const run=(at,event,payload)=>createCoordinator({now:()=>at}).dispatch(event,book,payload)
  const diary=(at,text)=>run(at,'diary:submit',{text})
  return {book,task,block,run,diary}
}
for (const mode of ['Diary','Timeline','Todo']) test(mode+' releases the third hour immediately and preserves the plan',()=>{
  const {book,task,block,run,diary}=setup()
  const id=block.id
  if(mode==='Timeline') run(start,'session:control',{id,command:'start'})
  else diary(start,'I started')
  assert.equal(conflicts(book,{start:finish,end}),true)
  if(mode==='Timeline') run(finish,'session:control',{id,command:'finish'})
  else if(mode==='Todo') run(finish,'todo:complete',{id:task.id})
  else diary(finish,'I finished')
  assert.equal(block.end,end)
  assert.equal(block.session.end-block.session.start,2*hour)
  assert.equal(occupied(block).end,finish)
  assert.equal(pending(book,finish).length,1)
  assert.equal(conflicts(book,{start:finish,end}),false)
  assert.deepEqual(freeSlot(book,date,60,finish),{start:finish,end})
  schedule(book,{text:'Read',start:finish,end})
  validate(JSON.parse(JSON.stringify(book)))
  assert.throws(()=>run(finish,'session:review',{id,answer:null}),/occupied/)
  run(finish,'session:review',{id,answer:block.session})
  assert.equal(book.dones.length,1)
  assert.equal(task.status,'Completed')
  assert.equal(block.session.end,finish)
  validate(book)
})
test('a plan without a start is not evidence of time worked',()=>{
  const {book,block,diary}=setup()
  diary(finish,'I finished')
  assert.equal(block.session,undefined)
  assert.equal(book.dones.length,0)
})
test('breaks are preserved and discard restores an unused reservation',()=>{
  const {book,block,run,diary}=setup()
  diary(start,'I started')
  diary(start+hour,'a break')
  diary(finish,'I finished')
  assert.deepEqual(segments(block.session).map(x=>x.rest),[false,true])
  run(finish,'session:review',{id:block.id,answer:null})
  assert.equal(occupied(block).end,end)
  validate(book)
})
test('an overnight finish releases time across the date boundary',()=>{
  const book=empty(), from=stamp(date,'23:00')
  const block=schedule(book,{text:'Read',start:from,end:from+3*hour})
  const run=(at,text)=>createCoordinator({now:()=>at}).dispatch('diary:submit',book,{text})
  run(from,'I started')
  run(from+2*hour,'I finished')
  assert.equal(occupied(block).end,from+2*hour)
  assert.equal(conflicts(book,{start:from+2*hour,end:block.end}),false)
  validate(book)
})
