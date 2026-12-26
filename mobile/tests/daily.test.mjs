import test from 'node:test'
import assert from 'node:assert/strict'
import {createCoordinator} from '../../docs/coordinator.mjs'
import {empty,validate,stamp,clock,day} from '../../docs/model.mjs'
import {differences} from '../../docs/storage.mjs'
import {due,starterRoutines} from '../../docs/daily.mjs'

const routine={text:'Read',minutes:25,weekdays:[1,2,3,4,5],tags:['books'],location:'Home'}
const daily={...routine,weekdays:[0,1,2,3,4,5,6]}
const dates=tasks=>tasks.map(t=>t.routineDay)
function setup() {
  const book=empty()
  let at=stamp('2026-12-22','08:00')
  const c=createCoordinator({now:()=>at})
  return {book,set:(d,time='08:00')=>at=stamp(d,time),now:()=>at,fire:(event,payload={})=>{
    const result=c.dispatch(event,book,payload)
    validate(book)
    return result
  }}
}

test('Daily fills seven upcoming occurrences and replenishes three as days pass',()=>{
  const {book,set,now,fire}=setup()
  const original=fire('daily:save',daily)
  const [first,second]=original
  assert.equal(original.length,7)
  assert.deepEqual(dates(original),['2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27','2026-12-28'])
  assert.equal(book.blocks.length,7)
  assert.equal(book.blocks[0].ghost,true)
  assert.equal(book.blocks[0].locationGhost.place,'home')
  first.tags.push('edited')
  fire('todo:complete',{id:first.id})
  fire('record:remove',{kind:'tasks',id:second.id})
  assert.deepEqual(fire('daily:generate'),[])
  assert.equal(due(book,book.routines[0],now()),false)
  set('2026-12-25')
  assert.equal(due(book,book.routines[0],now()),true)
  const copies=fire('daily:generate')
  assert.deepEqual(dates(copies),['2026-12-29','2026-12-30','2026-12-31'])
  assert.ok(copies.every(t=>t.status==='Open' && t.tags.join()==='books'))
  assert.ok(book.tasks.length>7)
  assert.deepEqual(fire('daily:generate'),[])
  set('2026-12-22')
  assert.deepEqual(fire('daily:generate'),[])
  assert.equal(book.dones.length,1)
})

test('Three-day interval and sparse weekdays obey the date horizon and skip ungenerated past dates',()=>{
  const {book,set,fire}=setup()
  const copies=fire('daily:save',{...daily,everyDays:3,suggestTime:false})
  assert.deepEqual(dates(copies),['2026-12-22','2026-12-25','2026-12-28','2026-12-31','2027-01-03'])
  const weekly=fire('daily:save',{...daily,text:'Laundry',weekdays:[2],suggestTime:false})
  assert.deepEqual(dates(weekly),['2026-12-22','2026-12-29','2027-01-05'])
  assert.equal(book.blocks.length,0)
  set('2027-01-20')
  const future=fire('daily:generate')
  assert.ok(future.every(t=>t.routineDay>='2027-01-20' && t.routineDay<='2027-02-03'))
  assert.equal(future.filter(t=>t.text==='Read').length,5)
  assert.deepEqual(fire('daily:generate'),[])
})

test('Pause, resume, editing, removal and backwards clock preserve all existing copies',()=>{
  const {book,set,fire}=setup()
  const first=fire('daily:save',routine)
  const id=book.routines[0].id
  const edited={...routine,id,text:'Write'}
  fire('daily:save',{...edited,paused:true})
  set('2026-12-24')
  assert.deepEqual(fire('daily:generate'),[])
  set('2026-12-26')
  const added=fire('daily:save',edited)
  assert.ok(added.length>0 && added.every(t=>t.text==='Write'))
  assert.ok(first.every(t=>t.text==='Read'))
  const count=book.tasks.length, blocks=book.blocks.length
  fire('record:remove',{kind:'routines',id})
  assert.equal(book.tasks.length,count)
  assert.ok(book.tasks.every(t=>!t.routineId && !t.routineDay))
  assert.equal(book.blocks.length,blocks)
})

test('Daily respects occupied time and leaves a late occurrence unscheduled',()=>{
  const {book,set,fire}=setup()
  fire('blocks:save',{block:{text:'Breakfast',start:stamp('2026-12-22','09:00'),end:stamp('2026-12-22','10:00')}})
  const [copy]=fire('daily:save',{...routine,minutes:null})
  const block=book.blocks.find(b=>b.taskId===copy.id)
  assert.equal(clock(block.start),'10:00')
  assert.equal(block.end-block.start,1800000)
  assert.equal(copy.minutes,undefined)
  set('2026-12-23','22:00')
  const [late]=fire('daily:save',{...routine,text:'Late',minutes:25})
  assert.equal(late.plannedDay,'2026-12-23')
  assert.equal(late.waitingSlot,true)
  assert.ok(!book.blocks.some(b=>b.taskId===late.id))
  assert.ok(book.blocks.filter(b=>b.taskId && b.taskId!==copy.id).every(b=>day(b.start)===book.tasks.find(t=>t.id===b.taskId).plannedDay))
})

test('Routine journal, old backups, round trips and malformed input',()=>{
  const {book,fire}=setup()
  const old=empty()
  delete old.routines
  assert.throws(()=>fire('daily:save',{...routine,weekdays:[]}))
  assert.throws(()=>fire('daily:save',{...routine,everyDays:0}))
  assert.throws(()=>fire('daily:save',{...routine,anchorDay:'2026-02-31'}))
  fire('daily:save',routine)
  assert.ok(differences(empty(),book).some(x=>x.kind==='routines'))
  const backup=JSON.parse(JSON.stringify(book))
  for (const bad of [{lastDay:'2026-02-31'},{minutes:0},{paused:'no'},{weekdays:[7]},{everyDays:-1},{anchorDay:'2026-02-31'}])
    assert.throws(()=>validate({...backup,routines:[{...backup.routines[0],...bad}]}))
  fire('library:restore',{data:old})
  assert.deepEqual(book,empty())
  fire('library:restore',{data:backup})
  assert.deepEqual(fire('daily:generate'),[])
  assert.deepEqual(book,backup)
})

test('Repeat a Diary Todo after its scheduled date, preserving the original and its ghost',()=>{
  const {book,fire}=setup()
  const {entry,item}=fire('diary:submit',{text:'I must read tomorrow for 25 minutes.'})
  const block=structuredClone(book.blocks[0])
  const input={...routine,sourceId:item.id}
  const copies=fire('daily:save',input)
  assert.equal(copies.length,6)
  assert.equal(copies[0].plannedDay,'2026-12-24')
  assert.equal(item.entryId,entry.id)
  assert.equal(item.routineId,book.routines[0].id)
  assert.throws(()=>fire('daily:save',input))
  assert.equal(book.routines.length,1)
  assert.deepEqual(book.blocks.find(b=>b.id===block.id),block)
  assert.ok(copies.every(t=>t.routineId===item.routineId && t.entryId===null && t.minutes===25))
  assert.equal(book.tasks.length,7)
})

test('Starter routines are explicit, independent, idempotent, and leave times unassigned',()=>{
  const {book,fire}=setup()
  assert.equal(book.routines.length,0)
  const copies=fire('daily:starter')
  assert.equal(book.routines.length,starterRoutines.length)
  assert.ok(copies.length>7)
  assert.equal(book.blocks.length,0)
  assert.ok(copies.filter(t=>t.text==='Work out').every(t=>t.tags.includes('after-workout-bathe')))
  assert.equal(copies.filter(t=>t.text==='Bathe on workout day').length,0)
  assert.equal(copies.filter(t=>t.text.endsWith('prayer')).length,35)
  assert.deepEqual(fire('daily:starter'),[])
  assert.equal(book.routines.length,starterRoutines.length)
})

test('Existing weekday definitions migrate without duplicating their issued date',()=>{
  const {book,fire}=setup()
  const [first]=fire('daily:save',daily)
  book.tasks=[first];book.blocks=book.blocks.filter(b=>b.taskId===first.id)
  delete first.routineDay
  const r=book.routines[0]
  r.lastDay='2026-12-22'
  delete r.anchorDay;delete r.everyDays;delete r.suggestTime
  validate(book)
  const added=fire('daily:generate')
  assert.equal(added.length,6)
  assert.equal(added[0].plannedDay,'2026-12-23')
})

test('Rescheduling a projected Todo preserves its occurrence identity and never issues it twice',()=>{
  const {book,set,fire}=setup()
  const [,second]=fire('daily:save',daily)
  const original=second.routineDay
  const ghost=book.blocks.find(b=>b.taskId===second.id)
  fire('blocks:save',{block:{id:ghost.id,taskId:second.id,text:second.text,start:stamp('2026-12-30','10:00'),end:stamp('2026-12-30','10:25')}})
  assert.equal(second.plannedDay,'2026-12-30')
  assert.equal(second.routineDay,original)
  assert.deepEqual(fire('daily:generate'),[])
  set('2026-12-23')
  assert.deepEqual(dates(fire('daily:generate')),['2026-12-29'])
  assert.equal(book.tasks.filter(t=>t.routineDay===original).length,1)
})

test('Diary recurring plan creates one linked Daily, five projected copies and no standalone Todo',()=>{
  const {book,fire}=setup()
  const text='i need to work out every 3 days'
  const {entry,item,auto}=fire('diary:submit',{text})
  assert.equal(entry.text,text)
  assert.equal(auto.kind,'routines')
  assert.equal(item,book.routines[0])
  assert.equal(item.entryId,entry.id)
  assert.equal(item.part,0)
  assert.equal(item.text,'Work out')
  assert.equal(item.everyDays,3)
  assert.equal(item.anchorDay,'2026-12-22')
  assert.deepEqual(dates([...book.tasks].reverse()),['2026-12-22','2026-12-25','2026-12-28','2026-12-31','2027-01-03'])
  assert.ok(book.tasks.every(t=>t.routineId===item.id))
  assert.deepEqual(fire('blocks:connections').itemsFor(entry),[item])
  assert.equal(fire('blocks:connections').sourceFor(item),entry)
  const preview=fire('diary:preview',{text,created:entry.created,entryId:entry.id,now:entry.created})
  assert.equal(preview.drafts[0].used,true)
  assert.throws(()=>fire('diary:approve',{entryId:entry.id,draft:preview.drafts[0]}),/Already linked/)
  assert.deepEqual(fire('daily:generate'),[])
})

test('Diary recurring wording can be inverted, textual, weekday-based, or anchored tomorrow',()=>{
  for (const [text,expected,anchor,weekdays] of [
    ['Every three days, I need to work out',3,'2026-12-22'],
    ['I will read every day for 30 minutes',1,'2026-12-22'],
    ['I need to work out every other day',2,'2026-12-22'],
    ['I need to work out every 3 days starting tomorrow',3,'2026-12-23'],
    ['I need to work out every Monday',null,'2026-12-22',[1]],
    ['I will read weekly',7,'2026-12-22'],
    ['I will read every weekday',null,'2026-12-22',[1,2,3,4,5]]
  ]) {
    const {book,fire}=setup()
    const result=fire('diary:submit',{text})
    assert.equal(result.auto?.kind,'routines',text)
    const r=book.routines[0]
    assert.equal(r.everyDays,expected,text)
    assert.equal(r.anchorDay,anchor,text)
    if (weekdays) assert.deepEqual(r.weekdays,weekdays,text)
    if (text.includes('30 minutes')) assert.equal(r.minutes,30)
    assert.ok(book.tasks.every(t=>t.routineId===r.id))
  }
})

test('Unsupported periods, past routines, questions and negative statements never create a Daily',()=>{
  for (const text of [
    'I need to work out every 3 hours',
    'I worked out every 3 days',
    'Do I need to work out every 3 days?',
    'I must not work out every 3 days',
    'I need to work out every Monday and Tuesday',
    'I need to work out every 0 days',
    'I need to work out every day except Sunday'
  ]) {
    const {book,fire}=setup()
    fire('diary:submit',{text})
    assert.equal(book.routines.length,0,text)
    assert.equal(book.tasks.length,0,text)
    assert.equal(book.dones.length,0,text)
    assert.equal(book.entries[0].text,text)
  }
  const {book,fire}=setup()
  const {analysis}=fire('diary:submit',{text:'I will read the daily newspaper'})
  assert.equal(book.routines.length,0)
  assert.equal(analysis.drafts[0].text,'Read the daily newspaper')
})

test('Uncertain and duplicate recurring plans require review; approval creates exactly one Daily',()=>{
  const {book,fire}=setup()
  const {entry,analysis}=fire('diary:submit',{text:'I want to work out every 3 days'})
  assert.deepEqual(entry.reviewParts,[0])
  assert.equal(book.tasks.length,0)
  assert.equal(analysis.drafts[0].kind,'routines')
  const r=fire('diary:approve',{entryId:entry.id,draft:analysis.drafts[0]})
  assert.equal(r,book.routines[0])
  assert.equal(entry.reviewParts,undefined)
  const duplicate=fire('diary:submit',{text:'I need to work out every 3 days'})
  assert.equal(duplicate.auto,undefined)
  assert.match(duplicate.analysis.drafts[0].warnings.join(' '),/already exists/)
  assert.equal(book.routines.length,1)
  const fixed=fire('diary:submit',{text:'I need to read every day at 8 am'})
  assert.equal(fixed.auto,undefined)
  assert.match(fixed.analysis.drafts[0].warnings.join(' '),/Fixed recurring clock/)
})

test('Daily links survive backup and support undo, source deletion and independent mixed clauses',()=>{
  const {book,fire}=setup()
  const prior=structuredClone(book)
  const {entry,items}=fire('diary:submit',{text:'I need to work out every 3 days and I need to buy milk.'})
  assert.equal(items.length,2)
  assert.equal(book.routines.length,1)
  assert.equal(book.tasks.filter(t=>!t.routineId).length,1)
  const backup=JSON.parse(JSON.stringify(book))
  validate(backup)
  fire('record:remove',{kind:'entries',id:entry.id})
  assert.equal(book.routines[0].entryId,undefined)
  assert.equal(book.tasks.length,6)
  fire('library:restore',{data:prior,preserveEntry:entry})
  assert.equal(book.routines.length,0)
  assert.equal(book.tasks.length,0)
  assert.equal(book.entries[0].text,entry.text)
})
