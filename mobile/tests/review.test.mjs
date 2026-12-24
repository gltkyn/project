import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,stamp,validate,links} from '../../docs/model.mjs'
import {createCoordinator} from '../../docs/coordinator.mjs'

function setup() {
  const book=empty()
  let now=stamp('2026-12-22','08:00')
  const c=createCoordinator({now:()=>now})
  const fire=(event,payload={})=>{
    const result=c.dispatch(event,book,payload)
    validate(book)
    return result
  }
  return {book,fire,say:text=>fire('diary:submit',{text}),
    next:()=>{now=stamp('2026-12-23','08:00')}}
}

test('Repeated names leave every Todo open until a specific copy is chosen',()=>{
  const {book,fire,say,next}=setup()
  const [first,second]=fire('daily:save',{text:'Walk',weekdays:[2,3],minutes:30})
  next()
  fire('daily:generate')
  const {entry,analysis}=say('I walked.')
  const [draft]=analysis.drafts
  assert.deepEqual(draft.matchIds,[second.id,first.id])
  assert.equal(draft.matchId,null)
  assert.deepEqual(entry.reviewParts,[0])
  assert.equal(book.dones.length,0)
  const done=fire('diary:approve',{entryId:entry.id,draft:{...draft,matchId:first.id}})
  assert.equal(entry.reviewParts,undefined)
  assert.equal(done.taskId,first.id)
  assert.equal(first.status,'Completed')
  assert.equal(second.status,'Open')
  assert.ok(book.blocks.some(b=>b.taskId===second.id))
  assert.ok(!book.blocks.some(b=>b.taskId===first.id))
  assert.deepEqual(links(book,entry.id),[done])
})
test('Review can be resumed after backup, resolved per action, and dismissed without altering the Diary',()=>{
  const {book,fire,say}=setup()
  const {entry}=say('I might walk. I might read.')
  assert.deepEqual(entry.reviewParts,[0,1])
  const entryId=entry.id
  fire('library:restore',{data:JSON.parse(JSON.stringify(book))})
  const saved=book.entries[0]
  fire('review:dismiss',{entryId,part:0})
  assert.deepEqual(saved.reviewParts,[1])
  assert.throws(()=>fire('review:dismiss',{entryId,part:0}))
  const {drafts}=fire('diary:preview',{entryId,created:saved.created,text:saved.text,now:saved.created})
  fire('diary:approve',{entryId,draft:drafts[1]})
  assert.equal(saved.reviewParts,undefined)
  assert.equal(saved.text,entry.text)
  assert.deepEqual(book.tasks.map(t=>t.text),['Read'])
})
test('No pending actions for plain notes, explicit Diary only or automatic captures',()=>{
  const {fire,say}=setup()
  for (const e of [say('Hello.').entry,say('I need to go home.').entry,
    fire('diary:explicit',{text:'I might walk.',kind:'literal'})]) assert.equal(e.reviewParts,undefined)
  const entry=say('I might read.').entry
  fire('record:edit',{kind:'entries',id:entry.id,text:'Another thought.'})
  assert.equal(entry.reviewParts,undefined)
  const other=say('I might walk.').entry
  fire('diary:link',{id:other.id,text:other.text,kind:'tasks'})
  assert.equal(other.reviewParts,undefined)
})
test('A duration request can be declined without changing the Todo',()=>{
  const {book,fire,say}=setup()
  const task=say('I must read.').item
  const {entry}=say('The pie will take 45 minutes.')
  assert.equal(entry.question.minutes,45)
  fire('review:dismiss',{entryId:entry.id})
  assert.equal(entry.question,undefined)
  assert.equal(task.minutes,null)
  assert.equal(book.entries.length,2)
})
test('Backup validation rejects malformed review metadata',()=>{
  const {book,say}=setup()
  const {entry}=say('I might walk.')
  for (const value of [null,[],[2,1],[0,0],[-1],['1'],[1.5]]) {
    entry.reviewParts=value
    assert.throws(()=>validate(book))
  }
})
