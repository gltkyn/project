import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,validate,write,schedule,stamp,remove,complete} from '../../docs/model.mjs'
import {prepare,applyDraft,freeSlot} from '../../docs/actions.mjs'
import {observe,segments,running,pending,reviewSession,cue} from '../../docs/librarian.mjs'

const date='2026-12-21'
const at=t=>stamp(date,t)
function plan() {
  const book=empty()
  const entry=write(book,'entries','I will work today from 18:00 to 20:00.')
  entry.created=at('17:00')
  const result=prepare(book,entry.text,entry.created)
  assert.ok(result.automatic)
  applyDraft(book,entry.id,result.drafts[0])
  return validate(book)
}
function say(book,time,text) {
  const entry=write(book,'entries',text)
  entry.created=at(time)
  const block=observe(book,entry)
  validate(book)
  return block
}
const reload=book=>validate(JSON.parse(JSON.stringify(book)))

test('Diary alone drives the plan, two work periods, review after restart and one linked Done',()=>{
  let book=plan()
  const raw='  I started!  '
  say(book,'17:54',raw)
  assert.equal(book.entries[0].text,raw)
  const session=running(book,at('18:00')).session
  session.location='Home'
  say(book,'18:30','a break')
  book=reload(book)
  assert.deepEqual(segments(book.blocks[0].session,at('18:32')).map(p=>p.rest),[false,true])
  say(book,'18:34','over')
  assert.equal(pending(book,at('19:59')).length,0)
  book=reload(book)
  const [b]=pending(book,at('20:00'))
  assert.equal(running(book,at('20:00')),undefined)
  assert.equal(b.session.location,'Home')
  assert.equal(book.dones.length,0)
  assert.equal(book.tasks[0].status,'Open')
  assert.deepEqual(segments(b.session),[
    {start:at('17:54'),end:at('18:30'),rest:false},
    {start:at('18:30'),end:at('18:34'),rest:true},
    {start:at('18:34'),end:at('20:00'),rest:false}
  ])
  assert.equal(segments(b.session).reduce((n,p)=>n+(p.rest?0:(p.end-p.start)/60000),0),122)
  reviewSession(book,b.id,at('20:05'),b.session)
  assert.equal(b.start,at('18:00'))
  assert.equal(b.end,at('20:00'))
  assert.equal(book.tasks[0].status,'Completed')
  assert.equal(book.dones[0].taskId,b.taskId)
  assert.throws(()=>reviewSession(book,b.id,at('20:06'),b.session))
  assert.equal(book.dones.length,1)
  assert.equal(pending(reload(book),at('21:00')).length,0)
})

test('No invented session from ambiguous, distant, quoted, invalid or repeated cues',()=>{
  const book=plan()
  for (const text of ['"I started"','I started?','I started reading','I did not start','over there']) assert.equal(cue(text),undefined)
  assert.equal(say(empty(),'17:54','I started'),undefined)
  assert.equal(say(book,'17:44','I started'),undefined)
  const other=schedule(book,{text:'Tea',start:at('17:50'),end:at('18:00')})
  assert.equal(say(book,'17:54','I started'),undefined)
  remove(book,'blocks',other.id)
  assert.equal(say(book,'17:55','a break'),undefined)
  const {session:s}=say(book,'18:02','I started.')
  for (const text of ['over','I started','I started work','I finished a book.']) assert.equal(say(book,'18:06',text),undefined)
  say(book,'18:30','a break')
  assert.equal(say(book,'18:24','over'),undefined)
  assert.equal(say(book,'18:32','break'),undefined)
  assert.equal(say(book,'20:00','over'),undefined)
  assert.deepEqual(s.breaks,[{start:at('18:30'),end:null}])
  assert.equal(segments(s).at(-1).end,at('20:00'))
  assert.equal(book.dones.length,0)
})

test('Discard leaves the original plan and diary. An early finish requests review immediately',()=>{
  const book=plan()
  const b=say(book,'17:54','I started')
  assert.throws(()=>reviewSession(book,b.id,at('18:00'),b.session))
  say(book,'18:10','I finished')
  assert.equal(pending(book,at('18:10'))[0].id,b.id)
  reviewSession(book,b.id,at('18:10'),null)
  assert.equal(b.session,undefined)
  assert.equal(b.start,at('18:00'))
  assert.equal(b.end,at('20:00'))
  assert.equal(book.entries.length,3)
  assert.equal(book.tasks[0].status,'Open')
  validate(book)
})

test('Review accepts corrected boundaries and location, preserves the original diary and rejects conflicts',()=>{
  const book=plan()
  const b=say(book,'17:54','I started')
  say(book,'18:30','a break')
  say(book,'18:34','over')
  const original=structuredClone(book.entries)
  const end=at('20:00')
  const prior={text:'Travel',start:at('17:20'),end:at('17:54')}
  assert.throws(()=>schedule(book,{...prior,end:at('17:59')}))
  schedule(book,prior)
  for (const change of [{start:at('17:52')},{end:end+60000},{breaks:[{start:at('18:30'),end:at('18:24')}]}]) {
    assert.throws(()=>reviewSession(book,b.id,end,{...b.session,...change}))
    assert.equal(book.dones.length,0)
  }
  reviewSession(book,b.id,end,{...b.session,location:'Library',breaks:[],end:at('19:50')})
  assert.equal(b.session.location,'Library')
  assert.equal(segments(b.session).length,1)
  assert.deepEqual(book.entries,original)
  assert.equal(b.end,end)
  reload(book)
})

test('Multiple breaks across midnight, independent block, no duplicate Done for a completed Todo',()=>{
  const book=empty()
  const end=stamp('2026-12-22','01:00')
  const b=schedule(book,{text:'Read',start:at('23:30'),end})
  say(book,'23:27','I started')
  say(book,'23:35','break')
  say(book,'23:40','over')
  say(book,'23:59','break')
  assert.equal(segments(b.session).length,4)
  reviewSession(book,b.id,end,b.session)
  assert.equal(book.dones[0].id,b.doneId)
  assert.equal(book.tasks.length,0)
  reload(book)
  const linked=plan()
  const taskBlock=say(linked,'18:00','I started')
  complete(linked,taskBlock.taskId)
  reviewSession(linked,taskBlock.id,end,taskBlock.session)
  assert.equal(linked.dones.length,1)
  validate(linked)
})

test('Early starts occupy the suggestion window. Backups reject corrupt and overlapping sessions',()=>{
  const book=plan()
  const b=say(book,'17:45','I started')
  assert.equal(freeSlot(book,date,15,at('17:45')).start,at('20:00'))
  assert.throws(()=>schedule(book,{id:b.id,text:'Moved',start:at('19:00'),end:at('20:00')}))
  for (const bad of [{location:[]},{confirmed:1},{breaks:[null]},{breaks:[{start:at('18:30'),end:null},{start:at('19:00'),end:null}]}]) {
    const copy=structuredClone(book)
    Object.assign(copy.blocks[0].session,bad)
    assert.throws(()=>validate(copy))
  }
  const earlier=schedule(book,{text:'Tea',start:at('17:00'),end:at('17:40')})
  earlier.end=at('17:48')
  assert.throws(()=>validate(book))
})

test('Until confirmation the original interval is reserved. An early finish then frees the tail',()=>{
  const book=plan()
  const b=say(book,'17:54','I started')
  say(book,'19:00','I finished')
  const extra={start:at('19:00'),end:at('19:45'),text:'Read'}
  assert.throws(()=>schedule(book,extra))
  reviewSession(book,b.id,at('19:00'),b.session)
  schedule(book,extra)
  validate(book)
  assert.equal(b.end,at('20:00'))
})
