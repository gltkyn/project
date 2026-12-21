import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,write,stamp} from '../../docs/model.mjs'
import {prepare,applyDraft} from '../../docs/actions.mjs'
import {reading} from '../../docs/lexical.mjs'

const now=stamp('2026-12-21','12:00')
test('Dictionary distinguishes inflection candidates from unknown words',()=>{
  for (const [word,lemma] of Object.entries({photographed:'photograph',wandering:'wander',
    cycled:'cycle',studied:'study',jogging:'jog',swept:'sweep',batteries:'battery'}))
    assert.equal(reading(word)?.lemma,lemma,word)
  assert.ok(reading('astronomy'))
  assert.equal(reading('florpxxy'),undefined)
})
test('Every extended reading is a draft, even with explicit times',()=>{
  for (const [s,kind,title] of [
    ['I ought to get some groceries.','tasks','Get some groceries'],
    ['It slipped my mind to call him.','tasks','Call him'],
    ['Spent the entire afternoon wandering around.','dones','Wander around'],
    ['I spent the entire afternoon wandering around.','dones','Wander around'],
    ['I should probably get around to fixing that.','tasks','Fix that'],
    ['I’m supposed to call Sam tomorrow from 14:00 to 15:00.','tasks','Call Sam'],
    ['I ended up cycling home.','dones','Cycle home'],
    ['I photographed birds.','dones','Photograph birds'],
    ['I swept the floor.','dones','Sweep the floor'],
    ['Bought milk.','dones','Buy milk'],
    ['I managed to wash the car.','dones','Wash the car']
  ]) {
    const {drafts,automatic}=prepare(empty(),s,now)
    assert.equal(automatic,false,s)
    assert.deepEqual(drafts.map(d=>[d.kind,d.text]),[[kind,title]],s)
  }
})
test('Negation, conditions, unrelated subjects and questions stay in Diary',()=>{
  for (const s of ['I never photographed birds.','I ought to call if he agrees.',
    'Sam swept the floor.','I managed to finish?','“I ought to read.”',
    'I was tired.','I wanted to cycle.','I tried to call.','I failed to call.'])
    assert.deepEqual(prepare(empty(),s,now).drafts,[],s)
})
test('Review a reference to one previous Todo, including reopening the diary entry',()=>{
  const book=empty()
  const entry=write(book,'entries','I need to buy milk.')
  entry.created=now-1000
  const task=write(book,'tasks','Buy milk',entry.id,0)
  const s='I finished it.'
  const result=prepare(book,s,now)
  assert.equal(result.automatic,false)
  assert.equal(result.drafts[0].matchId,task.id)
  assert.equal(task.status,'Open')
  const report=write(book,'entries',s)
  report.created=now
  const draft=prepare(book,s,now,report.id).drafts[0]
  assert.equal(draft.matchId,task.id)
  applyDraft(book,report.id,draft)
  assert.equal(task.status,'Completed')
  assert.equal(book.dones.length,1)
})
test('No guessed match across days, multiple links or an intervening note',()=>{
  const b=empty(),e=write(b,'entries','Two chores')
  const check=()=>assert.equal(prepare(b,'I finished it.',now).drafts[0].matchId,null)
  e.created=now-86400000
  write(b,'tasks','Call Sam',e.id,0)
  check()
  e.created=now-1000
  write(b,'tasks','Wash car',e.id,1)
  check()
  b.tasks.shift()
  write(b,'entries','Hello').created=now-500
  check()
})
