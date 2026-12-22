import test from 'node:test'
import assert from 'node:assert/strict'
import {createCoordinator} from '../../docs/coordinator.mjs'
import {empty,validate,stamp,clock} from '../../docs/model.mjs'
import {differences} from '../../docs/storage.mjs'

const routine={text:'Read',minutes:25,weekdays:[1,2,3,4,5],tags:['books'],location:'Home'}
function setup() {
  const book=empty()
  let at=stamp('2026-12-22','08:00')
  const c=createCoordinator({now:()=>at})
  return {book,set:(day,time='08:00')=>at=stamp(day,time),fire:(event,payload={})=>{
    const result=c.dispatch(event,book,payload)
    validate(book)
    return result
  }}
}

test('Daily makes independent copies and preserves the date across completion and deletion',()=>{
  const {book,set,fire}=setup()
  const [first]=fire('daily:save',routine)
  assert.equal(first.plannedDay,'2026-12-22')
  assert.equal(book.blocks[0].ghost,true)
  assert.equal(book.blocks[0].locationGhost.place,'home')
  first.tags.push('edited')
  fire('todo:complete',{id:first.id})
  assert.deepEqual(fire('daily:generate'),[])
  set('2026-12-23','00:00')
  const [second]=fire('daily:generate')
  assert.notEqual(second.id,first.id)
  assert.deepEqual(second.tags,['books'])
  assert.equal(second.status,'Open')
  fire('record:remove',{kind:'tasks',id:second.id})
  assert.deepEqual(fire('daily:generate'),[])
  set('2026-12-22')
  assert.deepEqual(fire('daily:generate'),[])
  assert.equal(book.dones.length,1)
})

test('Pause, resume, selected weekdays, no backfill, and removal keep existing Todos',()=>{
  const {book,set,fire}=setup()
  const [first]=fire('daily:save',routine)
  const id=book.routines[0].id
  const edited={...routine,id,text:'Write'}
  fire('daily:save',{...edited,paused:true})
  set('2026-12-24')
  assert.deepEqual(fire('daily:generate'),[])
  set('2026-12-26')
  assert.deepEqual(fire('daily:save',edited),[])
  set('2026-12-28')
  const [next]=fire('daily:generate')
  assert.equal(next.text,'Write')
  assert.equal(first.text,'Read')
  fire('record:remove',{kind:'routines',id})
  assert.equal(book.tasks.length,2)
  assert.ok(book.tasks.every(t=>!t.routineId))
  assert.equal(book.blocks.length,2)
})

test('Daily respects occupied time and never reserves tomorrow for a late copy',()=>{
  const {book,set,fire}=setup()
  fire('blocks:save',{block:{text:'Breakfast',start:stamp('2026-12-22','09:00'),end:stamp('2026-12-22','10:00')}})
  const [copy]=fire('daily:save',{...routine,minutes:null})
  const block=book.blocks.find(b=>b.taskId===copy.id)
  assert.equal(clock(block.start),'10:00')
  assert.equal(block.end-block.start,1800000)
  assert.equal(copy.minutes,undefined)
  set('2026-12-23','22:00')
  const [late]=fire('daily:generate')
  assert.equal(late.waitingSlot,true)
  assert.ok(!book.blocks.some(b=>b.taskId===late.id))
})

test('Routine journal, old backups, round trips and malformed input',()=>{
  const {book,fire}=setup()
  const old=empty()
  delete old.routines
  assert.throws(()=>fire('daily:save',{...routine,weekdays:[]}))
  fire('daily:save',routine)
  assert.ok(differences(empty(),book).some(x=>x.kind==='routines'))
  const backup=JSON.parse(JSON.stringify(book))
  for (const bad of [{lastDay:'2026-02-31'},{minutes:0},{paused:'no'},{weekdays:[7]}])
    assert.throws(()=>validate({...backup,routines:[{...backup.routines[0],...bad}]}))
  fire('library:restore',{data:old})
  assert.deepEqual(book,empty())
  fire('library:restore',{data:backup})
  assert.deepEqual(fire('daily:generate'),[])
  assert.deepEqual(book,backup)
})

test('Repeat a Diary Todo after its scheduled date without duplicating it or moving its ghost',()=>{
  const {book,fire,set}=setup()
  const {entry,item}=fire('diary:submit',{text:'I must read tomorrow for 25 minutes.'})
  const block=structuredClone(book.blocks[0])
  const input={...routine,sourceId:item.id}
  assert.deepEqual(fire('daily:save',input),[])
  assert.equal(item.entryId,entry.id)
  assert.equal(item.routineId,book.routines[0].id)
  assert.throws(()=>fire('daily:save',input))
  assert.equal(book.routines.length,1)
  assert.deepEqual(book.blocks,[block])
  set('2026-12-23')
  assert.deepEqual(fire('daily:generate'),[])
  set('2026-12-24')
  const [copy]=fire('daily:generate')
  assert.equal(copy.routineId,item.routineId)
  assert.equal(copy.entryId,null)
  assert.equal(copy.minutes,25)
  assert.equal(book.tasks.length,2)
})
