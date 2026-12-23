import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,write,schedule,stamp,validate,complete,reopen,remove} from '../../docs/model.mjs'
import {createCoordinator} from '../../docs/coordinator.mjs'
import {skyGraph,gaps} from '../../docs/spaces.mjs'
import {completedTags} from '../../docs/sky.mjs'

const date='2026-12-23', at=time=>stamp(date,time), now=at('21:10')
const run=(book,start,end)=>createCoordinator({now:()=>now}).dispatch('space:fill',book,{start,end,text:'  made donuts  '})

test('A partial space keeps the words, leaves two gaps and restores offline',()=>{
  const book=empty()
  const start=at('10:00'),end=at('11:00')
  const entry=run(book,start,end)
  assert.equal(entry.text,'  made donuts  ')
  assert.equal(book.tasks.length,0)
  assert.equal(book.blocks[0].doneId,book.dones[0].id)
  const restored=validate(JSON.parse(JSON.stringify(book)))
  assert.equal(skyGraph(restored).nodes.get(entry.id).group.length,3)
  assert.deepEqual(gaps(restored,date,now),[{start:at('00:00'),end:start},{start:end,end:now}])
  for (const times of [[start,end],[now,now+60000],[end,start],[end,end]])
    assert.throws(()=>run(book,...times))
  assert.equal(book.entries.length,1)
})

test('A past ghost can move and the new record is never merged by title',()=>{
  const book=empty(), task=write(book,'tasks','made donuts')
  schedule(book,{start:at('09:00'),end:at('09:30'),taskId:task.id}).ghost=true
  run(book,at('09:00'),at('09:30'))
  validate(book)
  assert.equal(task.status,'Open')
  assert.equal(skyGraph(book).nodes.get(book.entries[0].id).group.length,3)
})

test('Four modules, multiple blocks, secondary sources, reopening and detachment',()=>{
  const book=empty(),entry=write(book,'entries','I will read'), t=write(book,'tasks','read',entry.id)
  t.durationEntryId=write(book,'entries','one hour').id
  t.minutes=60
  t.tags=['study']
  for (const h of [10,11]) schedule(book,{taskId:t.id,start:at(h+':00'),end:at(h+':30')})
  const done=complete(book,t.id)
  done.reportId=write(book,'entries','I read').id
  const graph=skyGraph(validate(book))
  assert.equal(graph.nodes.get(entry.id).group.length,7)
  assert.equal(graph.nodes.get(done.id).links.length,3)
  assert.ok(completedTags(book).has('study'))
  reopen(book,done.id)
  assert.equal(completedTags(book).size,0)
  remove(book,'entries',entry.id)
  assert.ok(!skyGraph(validate(book)).nodes.has(entry.id))
})

test('Clip overnight blocks at local midnight and never offer the future',()=>{
  const book=empty()
  schedule(book,{text:'sleep',start:stamp('2026-12-22','22:00'),end:at('07:00')})
  assert.deepEqual(gaps(book,date,now),[{start:at('07:00'),end:now}])
  assert.deepEqual(gaps(book,'2026-12-24',now),[])
})

test('Session cues keep their actual block link until the session is discarded',()=>{
  const book=empty()
  const block=schedule(book,{text:'work',start:at('09:00'),end:at('10:00')})
  const run=(time,event,payload)=>createCoordinator({now:()=>at(time)}).dispatch(event,book,payload)
  run('09:00','diary:submit',{text:'I started'})
  run('09:45','diary:submit',{text:'I finished'})
  assert.equal(skyGraph(validate(book)).nodes.get(block.id).group.length,3)
  run('10:00','session:review',{id:block.id,answer:null})
  assert.equal(skyGraph(validate(book)).nodes.get(block.id).group.length,1)
})

import {nearestBlock} from '../../docs/sky.mjs'
test('Timeline focus follows the viewport, including long and clipped blocks',()=>{
  const rects=[{id:'off',top:0,bottom:150},{id:'a',top:170,bottom:210},{id:'b',top:300,bottom:950}]
  assert.equal(nearestBlock(rects,420,150,780),'b')
  assert.equal(nearestBlock(rects,230,150,780),'a')
  assert.equal(nearestBlock(rects,420,150,165),undefined)
})
