import {test} from 'node:test'
import assert from 'node:assert/strict'
import {empty,stamp} from '../../docs/model.mjs'
import {createCoordinator} from '../../docs/coordinator.mjs'
import {interpret} from '../../docs/interpreter.mjs'
const now=stamp('2026-12-23','08:00')
const parse=(text,k)=>interpret(text,now,k).proposals
test('One plan, different orders, identical Diary → Todo → Timeline',()=>{
  for (const text of [
    'I will study tomorrow from 14:00 to 16:00.',
    'Tomorrow from 14:00 to 16:00 I will study.',
    'From 14:00 to 16:00 tomorrow, studying is my plan.',
    'My plan tomorrow is to study between 14:00 and 16:00.',
    'I, tomorrow, will study from 14:00 to 16:00.',
    'I plan on studying from 14:00 to 16:00 tomorrow.'
  ]) {
    const book=empty()
    createCoordinator({now:()=>now}).dispatch('diary:submit',book,{text})
    assert.equal(book.entries[0].text,text)
    assert.deepEqual(book.tasks.map(t=>t.text),['Study'],text)
    assert.deepEqual(book.blocks.map(b=>[b.start,b.end]),[[stamp('2026-12-24','14:00'),stamp('2026-12-24','16:00')]],text)
  }
})
test('Place and duration move without changing the object',()=>{
  for (const text of ['At the library tomorrow, I will study English for two hours',
    'For two hours tomorrow, I will study English at the library',
    'Tomorrow I will at the library study English for two hours']) {
    assert.deepEqual(parse(text).map(p=>[p.text,p.location,p.minutes,p.date]),[['Study English at the library','the library',120,'2026-12-24']],text)
  }
})
test('One personal rule handles fronted place and time and a paraphrase',()=>{
  const k={words:'Blue Hall = place',patterns:'I will rehearse at {place} => todo Practise at {place}'}
  for (const text of ['At Blue Hall tomorrow, I will rehearse','Tomorrow my plan is to rehearse at Blue Hall','I will tomorrow rehearse at Blue Hall'])
    assert.equal(parse(text,k)[0].text,'Practise at Blue Hall',text)
})
test('Completed actions retain tense and separate plans keep separate clocks',()=>{
  assert.equal(parse('Yesterday at school I studied')[0].kind,'dones')
  assert.deepEqual(parse('At school, I will study from 09:00 to 10:00 and I will run from 11:00 to 12:00').map(p=>[p.text,p.start]),[['Study at school','09:00'],['Run','11:00']])
})
test('Do not convert other people, questions, denials or conditions into plans',()=>{
  for (const text of ['At school tomorrow, will I study?', 'Tomorrow studying is not my plan','At school, Ali will study','If I have time, I will study','“Studying is my plan.”'])
    assert.deepEqual(parse(text),[],text)
})
