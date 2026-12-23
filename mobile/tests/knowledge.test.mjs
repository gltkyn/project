import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCoordinator} from '../../docs/coordinator.mjs'
import {empty,validate,stamp} from '../../docs/model.mjs'
import {interpret} from '../../docs/interpreter.mjs'

const now=stamp('2026-12-23','08:00')
const engine=createCoordinator({now:()=>now})
const rules={
  words:'mosque = place\nGrand Mosque = place\npraying = activity\noud = instrument',
  patterns:[
    'I am at {place} => location {place}',
    'I am {activity} => activity {activity}',
    'Add a visit to {place} => todo Visit {place}',
    'Practised {instrument} => done Practise {instrument}',
    'Practice time => todo Practise'
  ].join('\n')
}
const read=(text,source=rules)=>interpret(text,now,source)
test('Save personal knowledge and use it through Diary, Todo and Timeline',()=>{
  const book=empty()
  const text='Add a visit to Grand Mosque tomorrow for 30 minutes.'
  assert.equal(interpret(text,now).proposals.length,0)
  engine.dispatch('knowledge:save',book,rules)
  const result=engine.dispatch('diary:submit',book,{text})
  assert.equal(result.entry.text,text)
  assert.equal(book.tasks[0].text,'Visit Grand Mosque')
  assert.equal(book.tasks[0].location,'Grand Mosque')
  assert.equal(book.tasks[0].plannedDay,'2026-12-24')
  assert.equal(book.blocks[0].taskId,book.tasks[0].id)
  assert.ok(book.blocks[0].ghost)
  validate(book)
})
test('User categories and literal patterns create linked records',()=>{
  const book=empty()
  engine.dispatch('knowledge:save',book,rules)
  engine.dispatch('diary:submit',book,{text:'Practised oud.'})
  assert.equal(book.dones[0].text,'Practise oud')
  assert.equal(book.dones[0].entryId,book.entries[0].id)
  assert.equal(read('Practice time!').proposals[0].text,'Practise')
})
test('Personal observations remain in inspection without creating tasks',()=>{
  const a=read('I am at Mosque. I am praying.')
  assert.equal(a.tokens[3].tag,'place')
  assert.match(a.notes[0].reason,/location · Mosque/)
  assert.match(a.notes[1].reason,/activity · praying/)
  assert.equal(a.proposals.length,0)
})
test('Ambiguous patterns and protected clauses stay out of automatic actions',()=>{
  const other={...rules,patterns:rules.patterns+'\nAdd a visit to mosque => done Something'}
  assert.match(read('Add a visit to mosque',other).notes[0].reason,/Multiple/)
  for (const text of ['Practice time?', '“Practice time”','I never play','If I play','I said play'])
    assert.equal(read(text,{words:'',patterns:text.replace(/[?“”]/g,'')+' => todo Play'}).proposals.length,0)
})
test('Rejected edits preserve existing knowledge. Clearing restores defaults',()=>{
  const book=empty()
  const save=data=>engine.dispatch('knowledge:save',book,data)
  save(rules)
  for (const patterns of ['I play {sport} => todo Play','I play => done {instrument}','Run => todo Run\nrun => done Run','.* => todo Run'])
    assert.throws(()=>save({...rules,patterns}),/Patterns line/)
  assert.deepEqual(book.knowledge,rules)
  const copy=validate(JSON.parse(JSON.stringify(book)))
  save({words:'',patterns:''})
  assert.equal(read('Practice time',book.knowledge).proposals.length,0)
  assert.equal(read('Practice time',copy.knowledge).proposals.length,1)
  delete copy.knowledge
  validate(copy)
  assert.deepEqual(copy.knowledge,book.knowledge)
  assert.equal(read('Tomorrow from 14:00 to 16:00 I will study').proposals[0].start,'14:00')
})
test('Personal words extend built-in plans without a new syntax rule',()=>{
  const source={words:'zorb = activity\nBlue Hall = place',patterns:''}
  const [p]=read('I will zorb at Blue Hall tomorrow.',source).proposals
  assert.deepEqual(p.warnings,[])
  assert.equal(p.location,'Blue Hall')
  assert.ok(p.evidence.includes('Personal activity → zorb'))
})
