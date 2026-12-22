import test from 'node:test'
import assert from 'node:assert/strict'
import {tokenize,tokenizerName,fallback} from '../../docs/tokenize.mjs'
import {interpret} from '../../docs/interpreter.mjs'
import {prepare,applyDraft,freeSlot} from '../../docs/actions.mjs'
import {empty,write,clock,stamp,interval,day,links,remove,reopen,rename,schedule,validate} from '../../docs/model.mjs'

const now=stamp('2026-12-31','14:10'), tomorrow='2027-01-01'
const parse=(s,book=empty())=>prepare(book,s,now)
const sample='  i need to go to school tomorrow and read ther e for a 3 hours.'
function save(book,s) {
  const result=parse(s,book)
  const entry=write(book,'entries',s)
  entry.created=now
  return {entry,...result}
}

test('Rust on the phone and the local fallback preserve raw UTF-8 byte ranges',()=>{
  assert.equal(tokenizerName,'Rust')
  for (const s of [sample,'İzmir, Başla! 🌱 3.5hr 04:00–07:30','I’ll finish Özge’s book.\nI can’t.',"one-two… e\u0301 ⌛",' ', '9:00 a.m.']) {
    const bytes=Buffer.from(s)
    const raw=tokenize(s)
    assert.deepEqual(raw,fallback(s))
    for (const t of raw) assert.equal(t.raw,bytes.subarray(t.start,t.end).toString())
  }
})
test('Contractions, infinitives, prepositions and verb forms get separate tags',()=>{
  const {tokens}=interpret('I’ll need to go to school. I bought books.',now)
  assert.deepEqual(tokens.slice(0,6).map(t=>t.tag),['auxiliary','verb','infinitive','verb','preposition','place'])
  assert.equal(tokens[8].lemma,'buy')
  assert.equal(tokens[8].form,'past')
})
test('Destination, typo repair, part of speech, number and calendar boundary',()=>{
  const result=interpret(sample,now), p=result.proposals[0]
  assert.deepEqual(interpret(sample,now),result)
  assert.equal(result.tokens[0].start,2)
  assert.equal(result.tokens.length,16)
  assert.equal(p.text,'Read at school')
  assert.equal(p.location,'school')
  assert.equal(p.minutes,180)
  assert.equal(p.date,tomorrow)
  assert.equal(p.start,null)
  assert.ok(p.evidence.includes('ther e → there'))
})
test('Preview is read-only for an automatic ghost and a clause cannot be applied twice',()=>{
  const book=empty()
  const {entry,drafts:[d],automatic}=save(book,sample)
  assert.equal(automatic,true)
  assert.equal(book.tasks.length+book.blocks.length,0)
  assert.deepEqual([d.proposed,d.start,d.end],[true,'09:00','12:00'])
  const task=applyDraft(book,entry.id,d)
  assert.equal(book.blocks[0].taskId,task.id)
  assert.equal(book.blocks[0].end-book.blocks[0].start,180*60000)
  assert.equal(entry.text,sample)
  assert.throws(()=>applyDraft(book,entry.id,d),/Already linked/)
  assert.equal(prepare(book,sample,now,entry.id).drafts[0].used,true)
  validate(JSON.parse(JSON.stringify(book)))
})
test('Proposed windows consider occupied blocks, adjacent slots, the present and full days',()=>{
  const book=empty()
  assert.equal(clock(freeSlot(book,day(now),30,now).start),'14:15')
  assert.equal(freeSlot(book,'2026-12-30',10,now),null)
  schedule(book,{text:'Meeting',...interval(tomorrow,'10:00','12:07')})
  const draft=parse(sample,book).drafts[0]
  assert.deepEqual([draft.start,draft.end],['12:15','15:15'])
  schedule(book,{text:'Class',...interval(tomorrow,'12:07','21:00')})
  const blocked=parse(sample,book)
  assert.equal(blocked.automatic,true)
  assert.equal(blocked.drafts[0].bookTime,false)
  const e=write(book,'entries',sample)
  const task=applyDraft(book,e.id,blocked.drafts[0])
  assert.deepEqual([task.plannedDay,task.minutes,book.blocks.length],[tomorrow,180,2])
})
test('First person commitments route to Todo with dates and explicit hours',()=>{
  for (const [s,start,end] of [
    ['I will work tomorrow from 14:00 to 16:00.','14:00','16:00'],
    ['Tomorrow, I’ll study at 9 am for 45 minutes.','09:00','09:45'],
    ['I plan to work on 2027-01-01 from 8:30 a.m. to 10:00 a.m.','08:30','10:00'],
    ['I have to read at noon tomorrow for half an hour.','12:00','12:30'],
    ['I must study tomorrow at 8pm for one hour and 15 minutes.','20:00','21:15'],
    ['I need to walk tomorrow at 17:00 for 1.5 hours.','17:00','18:30'],
    ['I will study Friday at 05:15 for two and a half hours.','05:15','07:45'],
    ['I will work tomorrow between 2 pm and 4 pm.','14:00','16:00']
  ]) {
    const b=empty()
    const {entry,drafts:[d],automatic}=save(b,s)
    assert.equal(automatic,true,s)
    assert.deepEqual([d.kind,d.date,d.start,d.end],['tasks',tomorrow,start,end],s)
    applyDraft(b,entry.id,d)
    assert.equal(b.blocks.length,1)
    validate(b)
  }
})
test('A delay is different from a duration',()=>{
  const [d]=parse('I need to call Mira in two hours for 30 minutes.').drafts
  assert.deepEqual([d.text,d.start,d.end,d.minutes],['Call Mira','16:10','16:40',30])
})
test('Calendar dates are anchored to the entry, including reinspection',()=>{
  const {entry}=save(empty(),sample)
  const d=prepare(empty(),sample,entry.created,null,stamp('2027-01-08','12:00')).drafts[0]
  assert.equal(d.date,tomorrow)
  assert.equal(d.start,null)
  assert.equal(parse('I must walk the day after tomorrow.').drafts[0].date,'2027-01-02')
  assert.equal(parse('I need to send a letter in three days.').drafts[0].date,'2027-01-03')
})
test('Questions, negation, quoted speech, other people and conditions stay in Diary',()=>{
  for (const s of ['I don’t need to call Sam.',"I didn't finish the report.",'I will not study tomorrow.',
    'Will I need to buy tea?', 'I need to call?', 'I might have done that.',
    'I need to buy milk if the shop is open.', 'If I have time, I will study.', 'I need to call unless plans change.',
    'We will run tomorrow.','Sam needs to do it.','“I will read. I will walk.”','She said I must work.',
    'I am working right now.', 'I need tomorrow off.', 'I willeat cake.', 'I planned to travel.',
    'I forgot to call.', '   ', 'I love this place.']) assert.equal(parse(s).drafts.length,0,s)
})
test('Tentative plans, invalid dates, ambiguous hours and unknown verbs demand review',()=>{
  for (const s of ['I might buy milk.','I want to read.', 'I need to florp the file.',
    'I need to run at 5.', 'I will go to the gym at 22:90.', 'I will call tomorrow from 9 to 11.',
    'I will call on 2027-02-30 at noon for an hour.', 'I will run tomorrow for 0 hours.',
    'I will work tomorrow by 3 pm.', 'I will study from 23:30 to 01:00 tomorrow.',
    'I need to work there for four hours tomorrow.']) {
    const result=parse(s)
    assert.equal(result.automatic,false,s)
    assert.ok(result.drafts[0]?.warnings.length,s)
  }
})
test('Overlaps never auto-book, and an edited interval is rechecked',()=>{
  const b=empty()
  schedule(b,{...interval(tomorrow,'14:00','15:00'),text:'Busy'})
  const {entry,drafts:[d],automatic}=save(b,'I will read tomorrow from 14:30 to 16:00.')
  assert.equal(automatic,true) // Automatic Todo, occupied interval stays unbooked.
  assert.equal(d.bookTime,false)
  assert.throws(()=>applyDraft(structuredClone(b),entry.id,{...d,bookTime:true}),/occupies/)
  applyDraft(b,entry.id,{...d,bookTime:true,start:'15:00'})
  validate(b)
})
test('Matching completed action requires confirmation and keeps both sources until reopened',()=>{
  const b=empty(), original=write(b,'entries','I must buy milk.')
  const task=write(b,'tasks','Buy milk',original.id)
  const {entry,drafts:[d],automatic}=save(b,'I bought milk.')
  assert.equal(automatic,false)
  assert.equal(d.matchId,task.id)
  assert.equal(task.status,'Open')
  const finished=applyDraft(b,entry.id,d)
  assert.equal(task.status,'Completed')
  assert.equal(links(b,entry.id)[0],finished)
  assert.equal(links(b,original.id)[0],task)
  validate(b)
  reopen(b,finished.id)
  assert.equal(links(b,entry.id).length,0)
  assert.equal(task.status,'Open')
  validate(b)
})
test('Standalone past events are linked to historical blocks and survive rename, detach and restore',()=>{
  const b=empty()
  const {entry,drafts:[d],automatic}=save(b,'I studied French yesterday from 14:00 to 16:00.')
  assert.equal(automatic,true)
  assert.deepEqual([d.kind,d.text,d.date],['dones','Study French','2026-12-30'])
  const done=applyDraft(b,entry.id,d)
  rename(b,'dones',done.id,'French class')
  assert.equal(b.blocks[0].text,done.text)
  validate(JSON.parse(JSON.stringify(b)))
  remove(b,'entries',entry.id)
  remove(b,'dones',done.id)
  assert.equal(b.blocks[0].doneId,null)
  validate(b)
})
test('Only independent clear intentions qualify for automatic capture, each clause links once',()=>{
  for (const s of ['I need to call Ada and buy milk tomorrow.', 'I need to call Ada. I will buy milk.', 'I must call Ada and I need to buy milk.']) {
    const b=empty()
    const {entry,drafts,automatic}=save(b,s)
    assert.equal(automatic,!s.includes('and buy'))
    assert.deepEqual(drafts.map(x=>x.text),['Call Ada','Buy milk'])
    for (const d of drafts) applyDraft(b,entry.id,d)
    assert.equal(links(b,entry.id).length,2)
    assert.throws(()=>write(b,'dones','Duplicate',entry.id))
    validate(b)
  }
})
test('Large notes bypass interpretation and malformed optional metadata fails validation',()=>{
  assert.equal(parse('I need to walk. '.repeat(1500)).drafts.length,0)
  const b=empty(), t=write(b,'tasks','Read')
  t.plannedDay='2026-02-29'
  assert.throws(()=>validate(b))
  t.plannedDay=null
  t.minutes=-50
  assert.throws(()=>validate(b))
})

test('Undated durations qualify for ghosts and manual approval can still omit the block',()=>{
  for (const bookTime of [true,false]) {
    const book=empty()
    schedule(book,{text:'Busy',...interval(day(now),'14:00','21:00')})
    const {entry,automatic,drafts:[d]}=save(book,'I need to read for 30 minutes.')
    assert.deepEqual([automatic,d.date,d.suggestedDay,d.start,d.end],[true,null,tomorrow,'09:00','09:30'])
    assert.equal(book.blocks.length,1)
    const task=applyDraft(book,entry.id,{...d,bookTime})
    assert.equal(task.plannedDay,bookTime?tomorrow:null)
    assert.equal(task.minutes,30)
    assert.equal(task.plannedTime,null)
    assert.equal(book.blocks.length,bookTime?2:1)
    validate(book)
  }
})

test('Seven local days including today, with no spillover from an explicit date',()=>{
  const book=empty()
  for (let i=0;i<7;i++) {
    const date=i?'2027-01-0'+i:day(now)
    const d=parse('I need to read for 30 minutes.',book).drafts[0]
    assert.equal(d.suggestedDay,date)
    assert.equal(d.start,i?'09:00':'14:15')
    schedule(book,{text:'Busy',...interval(date,'09:00','21:00')})
    assert.equal(parse('I need to read today for 30 minutes.',book).drafts[0].bookTime,false)
  }
  const d=parse('I need to read for 30 minutes.',book).drafts[0]
  assert.equal(d.proposed,false)
  assert.match(d.warnings.join(' '),/No free/)
})

test('Compound delays stay separate from the activity duration',()=>{
  for (const phrase of ['an hour and a half','one and a half hours','1 hour 30 minutes','1h30m','an hour and thirty minutes']) {
    const [d]=parse('I need to read in '+phrase+' for 20 minutes.').drafts
    assert.deepEqual([d.text,d.start,d.end,d.minutes],['Read','15:40','16:00',20],phrase)
    const [s]=parse('I need to read for '+phrase+'.').drafts
    assert.deepEqual([s.text,s.minutes,s.proposed],['Read',90,true],phrase)
  }
  const [d]=parse('I finished reading an hour and a quarter ago.').drafts
  assert.deepEqual([d.start,d.end,d.minutes],['12:55',null,null])
})

test('Day and week offsets work before and after the action',()=>{
  for (const [text,date] of [
    ['In twenty-one days, I need to read.','2027-01-21'],
    ['In two weeks, I need to read.','2027-01-14'],
    ['I need to read in a week.','2027-01-07'],
    ['I need to read in ten days.','2027-01-10'],
    ['The day after tomorrow, I need to read.','2027-01-02'],
    ['I finished reading the day before yesterday.','2026-12-29'],
    ['Two weeks ago, I finished reading.','2026-12-17'],
    ['I finished reading 3 days ago.','2026-12-28']
  ]) {
    const [d]=parse(text).drafts
    assert.equal(d.date,date,text)
    assert.doesNotMatch(d.text,/day|week|ago/i)
  }
})

test('Deadlines, invalid offsets and vague dates never get a guessed time',()=>{
  for (const phrase of ['by tomorrow','in 0 days','in 9999 weeks','in a month','next week','yesterday']) {
    const result=parse('I need to read for one hour '+phrase+'.')
    assert.equal(result.automatic,false,phrase)
    assert.equal(result.drafts[0].proposed,false,phrase)
    assert.ok(result.drafts[0].warnings.length,phrase)
  }
})

test('A conflict offers a later gap on the same day without moving the original request',()=>{
  const book=empty()
  schedule(book,{text:'Busy',...interval(tomorrow,'13:00','14:07')})
  const text='I will read tomorrow from 13:30 to 14:00.'
  const {entry,automatic,drafts:[d]}=save(book,text)
  assert.deepEqual([automatic,d.bookTime,d.start,d.end],[true,false,'13:30','14:00'])
  assert.deepEqual(d.alternative,{start:'14:15',end:'14:45'})
  assert.equal(book.blocks.length,1)
  const task=applyDraft(book,entry.id,{...d,...d.alternative,bookTime:true})
  const block=book.blocks.find(b=>b.taskId===task.id)
  assert.equal(block.start,stamp(tomorrow,'14:15'))
  assert.equal(block.end,stamp(tomorrow,'14:45'))
  assert.equal(entry.text,text)
  validate(book)
  schedule(book,{text:'Busy again',...interval(tomorrow,'14:45','21:00')})
  assert.equal(parse(text,book).drafts[0].alternative,null)
})

test('A single AM/PM marker previews the nearest interval and always asks',()=>{
  for (const [phrase,start,end] of [
    ['from 10:30 to 11:30 pm','22:30','23:30'],
    ['from 9 to 10 am','09:00','10:00'],
    ['from 11 to 1 pm','11:00','13:00'],
    ['between 2 pm and 4','14:00','16:00'],
    ['from 11 pm to 1','23:00','01:00'],
    ['from 12 to 1 am','00:00','01:00']
  ]) {
    const {automatic,drafts:[d]}=parse('I will read tomorrow '+phrase+'.')
    assert.deepEqual([automatic,d.text,d.start,d.end],[false,'Read',start,end],phrase)
    assert.match(d.warnings.join(' '),/AM or PM/)
  }
  assert.equal(parse('I will read tomorrow from 10:30 to 11:30.').automatic,true)
  assert.equal(parse('I will read tomorrow from 10:30 am to 11:30 pm.').automatic,true)
})

test('A stated hour with a day period previews a clock without inventing an hour',()=>{
  for (const [phrase,start] of [['9 in the morning','09:00'],['2:15 in the afternoon','14:15'],['6 in the evening','18:00']]) {
    const result=parse('I will read tomorrow at '+phrase+' for 30 minutes.')
    assert.equal(result.automatic,false)
    assert.equal(result.drafts[0].start,start)
    assert.equal(result.drafts[0].text,'Read')
  }
  for (const phrase of ['in the morning','at 12 in the morning','in the evening']) {
    const result=parse('I will read tomorrow '+phrase+' for 30 minutes.')
    assert.equal(result.automatic,false)
    assert.equal(result.drafts[0].start,null)
  }
})

test('Spaced and hyphenated numbers retain the whole duration',()=>{
  const ones='zero one two three four five six seven eight nine'.split(' ')
  const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety']
  for (let n=21;n<100;n++) for (const join of ['-',' ']) {
    const words=tens[Math.floor(n/10)]+(n%10?join+ones[n%10]:'')
    const [d]=parse('I need to read for '+words+' minutes.').drafts
    assert.deepEqual([d.text,d.minutes],['Read',n],words)
  }
  const [d]=parse('I need to read in forty-five minutes for an hour and twenty five minutes.').drafts
  assert.deepEqual([d.text,d.start,d.end,d.minutes],['Read','14:55','16:20',85])
})

test('Recognise coordinated verbs with a shared plan cue and keep the written action order',()=>{
  for (const [text,titles] of [
    ['i need to go home and bath',['Go home','Bath']],
    ['I need to go gome and bath.',['Go home','Bath']],
    ['I must go home and bathe.',['Go home','Bathe']],
    ['I will go home, then take a bath.',['Go home','Take a bath']],
    ['I have to go home and then shower and sleep.',['Go home','Shower','Sleep']],
    ['I need to call Ada and buy milk.',['Call Ada','Buy milk']],
    ['I must go to the gym and then call Ada.',['Go to the gym','Call Ada']],
    ['I need to walk and to read.',['Walk','Read']]
  ]) {
    const result=parse(text)
    assert.equal(result.automatic,true,text)
    assert.deepEqual(result.drafts.map(d=>d.text),titles,text)
  }
})

test('Protect object lists, compound quantities and the library reference from over-splitting',()=>{
  for (const text of ['I need to buy bread and milk.','I must buy soap and bath towels.',
      'I have to buy soap and water.','I need to pack a towel and shower gel.',
      'I must try and call Ada.','I need to wash and clean the car.']) {
    assert.equal(parse(text).drafts.length,1,text)
  }
  const {drafts}=parse('I need to go to the library tomorrow and work there for one hour and a half.')
  assert.deepEqual(drafts.map(d=>[d.text,d.minutes]),[['Work at the library',90],['Go to the library',null]])
  const parts=parse('I must read for one hour and 15 minutes and then bathe for 20 minutes.').drafts
  assert.deepEqual(parts.map(d=>[d.text,d.minutes]),[['Read',75],['Bathe',20]])
})

test('Conjunctions do not detach actions from uncertainty, negation or conditions',()=>{
  for (const text of ['I need to go home and bath if I have time.','I need to go home and not shower.',
    'I need to go home and bath?', '“I need to go home and bath.”']) {
    assert.deepEqual(parse(text).drafts,[],text)
  }
  const tentative=parse('I might go home and bathe.')
  assert.equal(tentative.automatic,false)
  assert.equal(tentative.drafts.length,2)
  assert.ok(tentative.drafts.every(d=>d.warnings.includes('Check the intention or tense.')))
})


test('Time-first clauses keep a shared day but assign the interval only once',()=>{
  const result=interpret('Tomorrow 14:00–16:00 I will study and then cook.',now)
  assert.deepEqual(result.proposals.map(p=>[p.text,p.date,p.start,p.end]),[
    ['Study',tomorrow,'14:00','16:00'],
    ['Cook',tomorrow,null,null]
  ])
  for (const text of [
    'Tomorrow from 14:00 to 16:00 will I study?',
    'Tomorrow from 14:00 to 16:00 I will not study.',
    'Tomorrow from 14:00 to 16:00 I will study if I can.',
    '“Tomorrow from 14:00 to 16:00 I will study.”'
  ]) assert.deepEqual(interpret(text,now).proposals,[],text)
})
