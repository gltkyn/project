import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,validate,stamp} from '../../docs/model.mjs'
import {createCoordinator} from '../../docs/coordinator.mjs'
import {compileProtocols} from '../../docs/protocol-engine.mjs'
import {add,find,remove,update} from '../../docs/primitives.mjs'
import {workflows,events} from '../../docs/protocols.mjs'

const now=stamp('2026-12-21','08:00')
const setup=()=> {
  const engine=createCoordinator({now:()=>now}),book=empty()
  return {book, fire:(event,payload)=>engine.dispatch(event,book,payload)}
}
test('Primitive functions have no knowledge of record types',()=>{
  const a=[], b=[]
  const x=add(a,{name:'one'}), y=add(b,{name:'two'})
  assert.equal(find(a,'name','one'),x)
  update(y,{count:1})
  assert.equal(remove(b,'name','two'),y)
  assert.deepEqual(a,[{name:'one'}])
  assert.deepEqual(b,[])
})
test('Diary event composes capture, interpretation and Todo automatically',()=>{
  const {book,fire}=setup()
  const result=fire('diary:submit',{text:'I need to buy milk.'})
  assert.equal(result.entry.text,'I need to buy milk.')
  assert.equal(result.entry.created,now)
  assert.equal(book.tasks.length,1)
  assert.equal(book.tasks[0].text,'Buy milk')
  assert.equal(book.tasks[0].entryId,book.entries[0].id)
  assert.equal(result.item,book.tasks[0])
  validate(book)
  fire('diary:submit',{text:'There is no milk at home.'})
  assert.equal(book.tasks.length,1)
  validate(book)
})
test('Explicit entry and standalone Todo share the insertion recipe',()=>{
  const {book,fire}=setup()
  fire('diary:explicit',{kind:'literal',text:'  Exact text  '})
  assert.equal(book.entries[0].text,'  Exact text  ')
  const task=fire('record:add',{kind:'tasks',text:'  Read  '})
  assert.equal(task.text,'Read')
  assert.equal(task.created,now)
  fire('record:edit',{kind:'tasks',id:task.id,text:'Read notes'})
  const done=fire('todo:complete',{id:task.id})
  assert.equal(done.text,'Read notes')
  validate(book)
  fire('todo:reopen',{id:done.id})
  assert.equal(task.status,'Open')
  fire('record:remove',{kind:'tasks',id:task.id})
  validate(book)
})
test('Diary automatically creates a Todo and ghost for a clear duration',()=>{
  const {book,fire}=setup()
  const result=fire('diary:submit',{text:'I need to work at the library tomorrow for 4 hours.'})
  assert.equal(result.auto.ghost,true)
  assert.equal(book.tasks.length,1)
  const task=result.item
  assert.equal(task.minutes,240)
  assert.equal(task.entryId,result.entry.id)
  assert.equal(book.blocks[0].ghost,true)
  assert.throws(()=>fire('diary:approve',{entryId:result.entry.id,draft:result.analysis.drafts[0]}),/Already linked/)
  assert.equal(book.blocks[0].taskId,task.id)
  assert.equal(book.blocks[0].end-book.blocks[0].start,240*60000)
  validate(book)
})
test('Explicit timeline and diary write compose in one event',()=>{
  const {book,fire}=setup()
  const block=fire('timeline:save',{fromDiary:true,diaryText:'Reading',block:{text:'Reading',start:now,end:now+30*60000}})
  assert.equal(book.entries[0].text,'Reading')
  assert.equal(book.tasks[0].entryId,book.entries[0].id)
  assert.equal(book.tasks[0].id,block.taskId)
  assert.equal(book.tasks[0].minutes,30)
  assert.equal(book.blocks[0],block)
  validate(book)
})
test('Undo can restore the prior book while preserving the diary',()=>{
  const {book,fire}=setup()
  const prior=structuredClone(book)
  const {entry}=fire('diary:submit',{text:'I need to buy milk.'})
  fire('library:restore',{data:prior,preserveEntry:entry})
  assert.deepEqual(book.entries,[entry])
  assert.equal(book.tasks.length,0)
  validate(book)
})
test('New event route needs only configuration and existing functions',()=>{
  const configuration={workflows,events:{...events,'custom:add':'record.add'}}
  const engine=createCoordinator({configuration,now:()=>now})
  const book=empty()
  const result=engine.dispatch('custom:add',book,{kind:'tasks',text:'New route'})
  assert.equal(result,book.tasks[0])
  validate(book)
})
test('A new utility can wire generic primitives with no domain functions',()=>{
  const engine=compileProtocols({workflows:{
    insert:{inputs:['book','payload'],steps:[
      {op:'add',args:[{ref:'book.other'},{ref:'payload.value'}],as:'item'}
    ],result:{ref:'item'}}
  },events:{'other:add':'insert'}},{add:{arity:2,run:add}})
  const book={other:[]}
  const some={anything:'works'}
  assert.equal(engine.dispatch('other:add',book,{value:some}),some)
  assert.deepEqual(book.other,[some])
})
test('Compiler rejects unknown operations, references, wrong arity and recursion',()=>{
  const operations={add:{arity:2,run:add}}
  for (const step of [
    {op:'unknown',args:[]},
    {op:'add',args:[{ref:'missing'},2]},
    {op:'add',args:[{ref:'book.__proto__'},2]},
    {op:'add',args:[1]},
    {call:'a',args:[{ref:'book'},{ref:'payload'}]}
  ]) {
    assert.throws(()=>compileProtocols({workflows:{a:{inputs:['book','payload'],steps:[step]}},events:{a:'a'}},operations))
  }
})
test('Resolved operations stay bound even if the registry is later changed',()=>{
  const operations={add:{arity:2,run:add}}
  const config={workflows:{a:{inputs:['book','payload'],steps:[{op:'add',args:[{ref:'book.items'},{ref:'payload.value'}]}]}},events:{a:'a'}}
  const engine=compileProtocols(config,operations)
  operations.add.run=()=>{throw Error('replaced')}
  config.events.a='missing'
  const book={items:[]}
  engine.dispatch('a',book,{value:1})
  assert.deepEqual(book.items,[1])
})

test('Session events use the dispatcher and confirmed session produces linked Done',()=>{
  let time=now
  const engine=createCoordinator({now:()=>time}),book=empty()
  const fire=(event,payload)=>engine.dispatch(event,book,payload)
  const task=fire('record:add',{kind:'tasks',text:'Study'})
  const block=fire('timeline:save',{block:{taskId:task.id,text:task.text,start:now,end:now+3600000}})
  assert.equal(fire('diary:submit',{text:'I started'}).observed,block)
  time+=1200000
  fire('diary:submit',{text:'a break'})
  time+=300000
  fire('diary:submit',{text:'over'})
  time+=1200000
  fire('diary:submit',{text:'I finished'})
  const session=block.session
  fire('session:review',{id:block.id,answer:{start:session.start,end:session.end,breaks:session.breaks,location:''}})
  assert.equal(task.status,'Completed')
  assert.equal(book.dones[0].taskId,task.id)
  validate(book)
})

test('Timeline route searches tomorrow when an undated task no longer fits today',()=>{
  const now=new Date(2026,11,21,21).getTime()
  const slot=createCoordinator().dispatch('timeline:free-slot',empty(),{date:null,minutes:30,now})
  assert.equal(slot.start,new Date(2026,11,22,9).getTime())
})
