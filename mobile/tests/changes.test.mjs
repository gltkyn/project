import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,write,stamp,validate} from '../../docs/model.mjs'
import {recordEvents} from '../../docs/changes.mjs'
import {createCoordinator,executeEvent} from '../../docs/coordinator.mjs'
import {events,workflows} from '../../docs/protocols.mjs'

const now=stamp('2026-12-21','08:00')
const config={workflows,events,triggers:{
  sources:['record:changed'],
  targets:['record.add'],
  definitions:[{
    id:'completion-test',on:'record:changed',run:'record.add',
    when:[
      {ref:'payload.kind',op:'eq',value:'tasks'},
      {ref:'payload.before.status',op:'eq',value:'Open'},
      {ref:'payload.after.status',op:'eq',value:'Completed'}
    ],
    payload:{kind:'tasks',text:'Follow-up'}
  }]
}}
const setup=()=>{
  const book=empty(), trace=[]
  let n=0
  const fire=(event,payload,at=now)=>executeEvent(book,event,payload,at,trace,'job-'+ ++n,config)
  return {book,trace,fire}
}
const followups=book=>book.tasks.filter(t=>t.text==='Follow-up')
test('Generic record change events carry prior and next facts, operation, origin, stable identity',()=>{
  const before=empty(), after=structuredClone(before)
  const item=write(after,'tasks','Task')
  const events=recordEvents(before,after,'record:add','job-1')
  assert.equal(events.length,1)
  const {event,payload}=events[0]
  assert.equal(event,'record:changed')
  assert.equal(payload.operation,'create')
  assert.equal(payload.kind,'tasks')
  assert.equal(payload.before,null)
  assert.deepEqual(payload.after,item)
  assert.equal(payload.origin,'record:add')
  assert.deepEqual(recordEvents(before,after,'record:add','job-1'),events)
  assert.notEqual(recordEvents(before,after,'record:add','job-2')[0].payload.eventId,payload.eventId)
  assert.equal(recordEvents(after,after,'record:add','job-1').length,0)
  assert.equal(recordEvents(after,before,'record:remove','job-3')[0].payload.operation,'remove')
})
test('Actual button completion produces one follow-up; reopen alone or duplicate completion does not',()=>{
  const {book,trace,fire}=setup()
  const task=fire('record:add',{kind:'tasks',text:'Read'})
  assert.equal(followups(book).length,0)
  const done=fire('todo:complete',{id:task.id})
  assert.equal(followups(book).length,1)
  assert.throws(()=>fire('todo:complete',{id:task.id}))
  assert.equal(followups(book).length,1)
  fire('todo:reopen',{id:done.id})
  assert.equal(followups(book).length,1)
  assert.equal(trace.filter(t=>t==='trigger:completion-test').length,1)
  validate(book)
})
test('Diary completion of an existing Todo produces the same transition',()=>{
  const {book,fire}=setup()
  const task=fire('record:add',{kind:'tasks',text:'Buy milk'})
  const result=fire('diary:submit',{text:'I bought milk.'})
  const draft=result.analysis.drafts[0]
  assert.equal(draft.matchId,task.id)
  assert.equal(followups(book).length,0)
  fire('diary:approve',{entryId:result.entry.id,draft})
  assert.equal(task.status,'Completed')
  assert.equal(followups(book).length,1)
  validate(book)
})
test('Session confirmation produces the same transition',()=>{
  const {book,fire}=setup()
  const block=fire('timeline:save',{fromDiary:true,diaryText:'Read',block:{text:'Read',start:now,end:now+30*60000}})
  fire('session:control',{id:block.id,command:'start'},now)
  fire('session:review',{id:block.id,answer:{...block.session}},now+30*60000)
  assert.equal(book.tasks.find(t=>t.id===block.taskId).status,'Completed')
  assert.equal(followups(book).length,1)
  validate(book)
})
test('Restore, plain query dispatch and direct submission of a derived name cannot fire the follow-up',()=>{
  const {book,fire}=setup()
  const prior=fire('record:add',{kind:'tasks',text:'Read'})
  const backup=structuredClone(book)
  createCoordinator({now:()=>now}).dispatch('todo:complete',backup,{id:prior.id})
  fire('library:restore',{data:backup})
  assert.equal(followups(book).length,0)
  const engine=createCoordinator({configuration:config,now:()=>now})
  engine.dispatch('list:read',book,{kind:'tasks'})
  assert.throws(()=>engine.dispatch('record:changed',book,{}),/Unknown event/)
  assert.equal(followups(book).length,0)
})

test('A triggered record can trigger a different workflow in the next wave',()=>{
  const book=empty(),trace=[]
  const chained={...config,triggers:{...config.triggers,definitions:[
    ...config.triggers.definitions,{
      id:'next',on:'record:changed',run:'record.add',
      when:[{ref:'payload.kind',op:'eq',value:'tasks'},{ref:'payload.operation',op:'eq',value:'create'},
        {ref:'payload.after.text',op:'eq',value:'Follow-up'}],
      payload:{kind:'tasks',text:'Second follow-up'}
    }
  ]}}
  const task=write(book,'tasks','Read')
  executeEvent(book,'todo:complete',{id:task.id},now,trace,'chain',chained)
  assert.equal(book.tasks.filter(t=>t.text==='Follow-up').length,1)
  assert.equal(book.tasks.filter(t=>t.text==='Second follow-up').length,1)
  assert.deepEqual(trace.filter(t=>t.startsWith('trigger:')),['trigger:completion-test','trigger:next'])
  validate(book)
})

test('No-op triggered workflows do not start another wave',()=>{
  const book=empty(),trace=[]
  const inert={...config,triggers:{sources:['record:changed'],targets:['tags.set'],definitions:[{
    id:'no-op',on:'record:changed',run:'tags.set',
    when:[{ref:'payload.kind',op:'eq',value:'tasks'},{ref:'payload.after.tags',op:'contains',value:'ready'}],
    payload:{kind:'tasks',id:{ref:'payload.id'},tags:['ready']}
  }]}}
  executeEvent(book,'record:add',{kind:'tasks',text:'Read',tags:['ready']},now,trace,'inert',inert)
  assert.deepEqual(trace.filter(t=>t.startsWith('trigger:')),['trigger:no-op'])
  validate(book)
})
