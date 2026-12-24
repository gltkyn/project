import test from 'node:test'
import assert from 'node:assert/strict'
import {coordinator} from '../../docs/coordinator.mjs'
import {empty,write,stamp,schedule,validate} from '../../docs/model.mjs'

test('Local search combines Unicode text, location, tags and planned dates without mutating records',()=>{
  const b=empty()
  const t=write(b,'tasks','Read a book')
  Object.assign(t,{plannedDay:'2026-12-23',location:'İstanbul',tags:['Books']})
  const note=write(b,'entries','I read a book in İstanbul. #books')
  const before=structuredClone(b)
  const search=coordinator.dispatch('library:search',b)
  assert.deepEqual(search({query:'read istanbul #BOOKS',date:'2026-12-23'}),[{kind:'tasks',id:t.id,date:t.plannedDay}])
  assert.equal(search({query:'#book'}).length,0)
  assert.equal(search({query:'read',kind:'entries'})[0].id,note.id)
  assert.equal(search({kind:'tasks',date:'2026-12-22'}).length,0)
  assert.deepEqual(b,before)
  t.tags=[]
  assert.equal(search({query:'#books'}).length,1)
  assert.equal(coordinator.dispatch('library:search',b)({query:'#books'}).length,0)
})
test('Search covers nights and excludes a midnight end from the next day',()=>{
  const b=empty()
  const block=schedule(b,{text:'Read',start:stamp('2026-12-22','23:00'),end:stamp('2026-12-23','00:30')})
  validate(b)
  const search=coordinator.dispatch('library:search',b)
  for (const date of ['2026-12-22','2026-12-23']) assert.equal(search({date})[0].id,block.id)
  block.end=stamp('2026-12-23','00:00')
  assert.equal(coordinator.dispatch('library:search',b)({date:'2026-12-23'}).length,0)
})
test('One routine appears alongside its own copies, suggestions and completions',()=>{
  const b=empty()
  const [t]=coordinator.dispatch('daily:save',b,{text:'Study',weekdays:[0,1,2,3,4,5,6]})
  const kinds=()=>coordinator.dispatch('library:search',b)({query:'study'}).map(x=>x.kind).sort()
  assert.ok(kinds().includes('routines'))
  coordinator.dispatch('todo:complete',b,{id:t.id})
  assert.deepEqual(kinds(),[...Array(6).fill('blocks'),'dones','routines',...Array(7).fill('tasks')])
  validate(b)
})
