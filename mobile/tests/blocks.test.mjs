import test from 'node:test'
import assert from 'node:assert/strict'
import {createCoordinator} from '../../docs/coordinator.mjs'
import {empty,validate,stamp,interval,clock,day,links} from '../../docs/model.mjs'

const today='2026-12-31', tomorrow='2027-01-01'
const library='  I need to work at the library tomorrow for 4 hours.  '
function setup() {
  let now=stamp(today,'08:05')
  const engine=createCoordinator({now:()=>now})
  const book=empty()
  function fire(event,payload) {
    const result=engine.dispatch(event,book,payload)
    validate(book)
    return result
  }
  const say=text=>fire('diary:submit',{text})
  const change=(kind,record,text)=>fire('record:edit',{kind,id:record.id,text})
  const remove=(kind,record)=>fire('record:remove',{kind,id:record.id})
  const at=(date,time)=>{now=stamp(date,time)}
  return {book,fire,say,change,remove,at}
}
test('Timed work links verbatim words, one bullet and one four-hour suggestion in both directions',()=>{
  const {book,say,fire}=setup()
  const {entry,item}=say(library)
  assert.equal(entry.text,library)
  assert.equal(item.location,'the library')
  assert.equal(item.text,'Work at the library')
  assert.equal(item.entryId,entry.id)
  assert.equal(item.plannedDay,tomorrow)
  assert.equal(book.blocks.length,1)
  const [b]=book.blocks
  assert.deepEqual([b.ghost,b.taskId,b.start,b.end],[true,item.id,stamp(tomorrow,'09:00'),stamp(tomorrow,'13:00')])
  const index=fire('blocks:connections')
  assert.deepEqual(index.itemsFor(entry),[item])
  assert.deepEqual(index.blocksFor(item),[b])
  assert.equal(index.itemFor(b),item)
  assert.equal(index.sourceFor(item),entry)
  assert.equal(fire('diary:preview',{entryId:entry.id,text:entry.text,created:entry.created}).drafts[0].used,true)
  assert.deepEqual(validate(JSON.parse(JSON.stringify(book))),book)
})

test('A stated start stays open while a day alone gets a tentative time',()=>{
  const {book,say,fire}=setup()
  const {item}=say('I will study tomorrow at 10 pm.')
  assert.deepEqual([item.plannedDay,item.plannedTime,item.minutes],[tomorrow,'22:00',null])
  assert.equal(say('I must call Ada tomorrow.').item.plannedDay,tomorrow)
  assert.equal(book.blocks.length,1)
  assert.deepEqual([book.blocks[0].ghost,book.blocks[0].taskId,day(book.blocks[0].start)],[true,book.tasks[0].id,tomorrow])
  const block=fire('blocks:save',{block:{taskId:item.id,...interval(tomorrow,'22:00','23:00')}})
  assert.deepEqual([block.taskId,item.minutes],[item.id,60])
  assert.equal(book.tasks.length,2)
})

test('Firm times move ghosts without changing IDs and never move each other',()=>{
  const {book,say,fire}=setup()
  const {item}=say(library)
  const [ghost]=book.blocks
  fire('tags:set',{kind:'blocks',id:ghost.id,tags:['books']})
  const {item:call}=say('I will call Ada tomorrow from 09:00 to 10:07.')
  assert.equal(book.blocks.length,2)
  assert.equal(book.blocks.find(b=>b.taskId===item.id),ghost)
  assert.deepEqual([clock(ghost.start),clock(ghost.end),ghost.tags],['10:15','14:15',['books']])
  const {item:busy,auto}=say('I will walk tomorrow from 09:30 to 10:00.')
  assert.equal(auto.conflict,true)
  assert.deepEqual([busy.plannedDay,busy.plannedTime,busy.minutes],[tomorrow,'09:30',30])
  assert.equal(book.blocks.length,3)
  assert.equal(book.blocks.find(b=>b.taskId===busy.id).ghost,true)
  assert.equal(book.blocks.find(b=>b.taskId===call.id).start,stamp(tomorrow,'09:00'))
})

test('No free time leaves the Todo intact and respects explicit dates, including displacement',()=>{
  const {book,say}=setup()
  const first=say(library).item
  say('I will study tomorrow from 09:00 to 21:00.')
  const next=say('I need to walk tomorrow for 30 minutes.').item
  assert.equal(book.blocks.length,1)
  assert.equal(book.tasks.length,3)
  assert.deepEqual([first.minutes,next.minutes,first.plannedDay,next.plannedDay],[240,30,tomorrow,tomorrow])
})

test('An undated ghost can move across midnight and confirmation pins the same block',()=>{
  const {book,say,fire}=setup()
  const {item}=say('I need to make a pie at home for 30 minutes.')
  const [b]=book.blocks
  assert.equal(item.plannedDay,null)
  say('I need to work today from 09:00 to 21:00.')
  assert.equal(day(b.start),tomorrow)
  const pinned=fire('blocks:save',{block:{taskId:item.id,...interval(tomorrow,'20:00','20:30')}})
  assert.equal(pinned,b)
  assert.equal(b.ghost,undefined)
  assert.deepEqual([item.plannedDay,item.plannedTime,item.minutes],[tomorrow,'20:00',30])
  assert.equal(say('I will read tomorrow from 20:00 to 21:00.').auto.conflict,true)
  assert.equal(book.blocks.length,3)
  assert.equal(clock(b.start),'20:00')
})

test('An automatic batch fits around stated times, links in clause order and never overlaps',()=>{
  const {say,book}=setup()
  const {entry,items}=say('I must walk tomorrow for 30 minutes. I will work tomorrow from 09:00 to 10:00. I need to read tomorrow for one hour.')
  assert.deepEqual(items.map(t=>[t.text,t.part]),[['Walk',0],['Work',1],['Read',2]])
  assert.equal(links(book,entry.id).length,3)
  assert.deepEqual(items.map(t=>clock(book.blocks.find(b=>b.taskId===t.id).start)),['10:00','09:00','10:30'])
  const overlap=say('I will study tomorrow from 14:00 to 16:00. I will write tomorrow from 15:00 to 17:00.')
  assert.equal(overlap.items.length,2)
  assert.equal(book.blocks.length,5)
  assert.equal(overlap.items[1].plannedTime,'15:00')
})

test('Duplicates, vague plans and mixed intentions remain reviewable without double writing',()=>{
  const {book,say,fire}=setup()
  for (const s of ['I must read. I might walk.', 'I must read. I will read.', 'I need to call Ada and buy milk tomorrow.',
      'I need to read tomorrow at 5.', 'I did not work.', 'I will read if there is time.']) {
    assert.equal(say(s).auto,undefined)
  }
  fire('diary:explicit',{kind:'literal',text:library})
  assert.equal(book.tasks.length,0)
  say(library)
  assert.equal(say(library).auto,undefined)
  assert.equal(book.tasks.length,1)
  assert.equal(book.blocks.length,1)
})

test('Changing one automatic Diary plan updates IDs in place, removes obsolete times and keeps manual corrections',()=>{
  const {book,say,change,fire,at}=setup()
  const {entry,item}=say(library)
  const [block]=book.blocks
  fire('tags:set',{kind:'tasks',id:item.id,tags:['study']})
  at(today,'19:00')
  assert.equal(change('entries',entry,'I must read tomorrow from 17:00 to 18:00.'),'scheduled')
  assert.equal(book.tasks[0],item)
  assert.equal(book.blocks[0],block)
  assert.deepEqual([block.ghost,block.text,clock(block.start),item.minutes,item.tags],[undefined,'Read','17:00',60,['study']])
  assert.equal(change('entries',entry,'I need to buy milk.'),'scheduled')
  assert.equal(book.blocks[0],block)
  assert.deepEqual([block.ghost,day(block.start),item.minutes],[true,tomorrow,null])
  assert.equal(item.text,'Buy milk')
  change('entries',entry,'I need to buy milk tomorrow for 15 minutes.')
  assert.equal(book.blocks.length,1)
  assert.equal(change('entries',entry,'Maybe.'),'kept')
  change('tasks',item,'Buy two bottles')
  assert.equal(change('entries',entry,'I need to walk tomorrow for 30 minutes.'),'kept')
  assert.equal(book.blocks[0].text,'Buy two bottles')
  assert.equal(book.tasks.length,1)
})

test('A manual time, a dismissed suggestion or a completed Todo cannot be overwritten by source edits',()=>{
  for (const choice of ['pin','dismiss','complete']) {
    const {book,say,fire,change,remove}=setup()
    const {entry,item}=say(library)
    const [b]=book.blocks
    if (choice==='pin') fire('blocks:save',{block:{...b,...interval(tomorrow,'14:00','16:00')}})
    if (choice==='dismiss') remove('blocks',b)
    if (choice==='complete') fire('todo:complete',{id:item.id})
    assert.equal(change('entries',entry,'I must write tomorrow for 3 hours.'),'kept')
    assert.equal(item.text,'Work at the library')
    assert.equal(book.blocks.length,choice==='pin'?1:0)
    if (choice==='pin') assert.equal(clock(b.start),'14:00')
    assert.equal(book.tasks.length,1)
  }
})

test('Starting a ghost pins it, session confirmation and reopening retain both directions',()=>{
  const {book,say,fire,at}=setup()
  const {entry,item}=say(library)
  const [b]=book.blocks
  at(tomorrow,'08:55')
  assert.equal(say('I started').observed,b)
  assert.equal(b.ghost,undefined)
  at(tomorrow,'10:00')
  say('I finished')
  fire('session:review',{id:b.id,answer:{...b.session}})
  const [done]=book.dones, index=fire('blocks:connections')
  assert.equal(index.itemFor(b),done)
  assert.equal(index.sourceFor(done),entry)
  assert.deepEqual(index.blocksFor(done),[b])
  assert.deepEqual(index.itemsFor(entry),[done])
  fire('todo:reopen',{id:done.id})
  assert.equal(fire('blocks:connections').itemFor(b),item)
})

test('Undo preserves the raw entry and restores the previous ghost, including its time',()=>{
  const {book,say,fire}=setup()
  say(library)
  const before=structuredClone(book)
  const {entry}=say('I will call Ada tomorrow from 09:00 to 10:00.')
  fire('library:restore',{data:before,preserveEntry:entry})
  assert.deepEqual(book.blocks,before.blocks)
  assert.deepEqual(book.tasks,before.tasks)
  assert.equal(book.entries[0].text,entry.text)
})

test('Manual Timeline additions create one Todo and removing it releases future time',()=>{
  const {book,fire,remove}=setup()
  const b=fire('blocks:save',{block:{text:'Read',...interval(tomorrow,'14:00','15:00')}})
  assert.equal(book.tasks.length,1)
  assert.equal(book.tasks[0].id,b.taskId)
  assert.equal(book.tasks[0].entryId,null)
  remove('tasks',book.tasks[0])
  assert.equal(book.blocks.length,0)
})

test('Backups reject invalid, orphaned, duplicate or mismatched ghost intervals',()=>{
  const {book,say}=setup()
  say(library)
  for (const patch of [{ghost:'true'},{taskId:null},{end:book.blocks[0].end+60000}]) {
    const data=structuredClone(book)
    Object.assign(data.blocks[0],patch)
    assert.throws(()=>validate(data))
  }
  const data=structuredClone(book)
  data.blocks.push({...data.blocks[0],id:crypto.randomUUID(),...interval(tomorrow,'14:00','18:00')})
  assert.throws(()=>validate(data))
})

test('A duration in the next Diary entry gives the original bullet time and keeps both sources',()=>{
  const {book,say,fire,remove}=setup()
  const {entry,item}=say('I need to make a pie tomorrow.')
  const before=structuredClone(book)
  const update=say('It will take 30 minutes.')
  assert.equal(update.item,item)
  assert.equal(book.tasks.length,1)
  const [b]=book.blocks
  assert.deepEqual([b.taskId,b.ghost,b.end-b.start],[item.id,true,30*60000])
  assert.equal(item.entryId,entry.id)
  const index=fire('blocks:connections')
  assert.equal(index.durationSourceFor(item),update.entry)
  assert.deepEqual(index.itemsFor(update.entry),[item])
  assert.equal(fire('diary:preview',{entryId:update.entry.id,text:update.entry.text,created:update.entry.created}).drafts[0].used,true)
  assert.deepEqual(validate(JSON.parse(JSON.stringify(book))),book)
  remove('entries',update.entry)
  assert.equal(item.durationEntryId,undefined)
  assert.equal(item.minutes,30)
  fire('library:restore',{data:before,preserveEntry:update.entry})
  assert.equal(book.entries.length,2)
  assert.equal(book.tasks[0].minutes,null)
  assert.deepEqual(book.blocks,before.blocks)
})

test('A time followed by a duration produces a firm block or keeps the Todo if busy',()=>{
  for (const busy of [false,true]) {
    const {book,say}=setup()
    if (busy) say('I must walk tomorrow from 14:00 to 15:00.')
    const {item}=say('I need to work tomorrow at 14:00.')
    assert.equal(say('That takes one hour and thirty minutes.').item,item)
    assert.equal(item.minutes,90)
    const b=book.blocks.find(b=>b.taskId===item.id)
    if (busy) assert.equal(b.ghost,true)
    else assert.deepEqual([b.ghost,clock(b.start),clock(b.end)],[undefined,'14:00','15:30'])
  }
})

test('Duration references never cross days, ambiguous entries, manual plans or intervening notes',()=>{
  for (const input of ['I need to work. I must read.','I need to read tomorrow for 30 minutes.',
      'I will walk.','I will write.','I must study.','I need to read.']) {
    const {say,book,at,change}=setup()
    const {item}=say(input)
    if (input==='I will walk.') at(tomorrow,'08:05')
    if (input==='I will write.') say('Nice weather.')
    if (input==='I must study.') change('tasks',item,'Study French')
    const before=structuredClone(book.tasks)
    const update=say(input==='I need to read.'?'It will take 30 minutes if I get home.':'It will take 30 minutes.')
    assert.equal(update.auto,undefined)
    assert.deepEqual(book.tasks,before)
  }
})

test('A shared intention writes independent siblings in order, all linked to the original words',()=>{
  const {book,fire,say}=setup()
  const prior=say('I need to buy milk.').item
  const text='  i need to go home and bath  '
  const {items,entry,analysis}=say(text)
  assert.equal(entry.text,text)
  assert.deepEqual(items.map(t=>[t.text,t.part,t.entryId]),[['Go home',0,entry.id],['Bath',1,entry.id]])
  assert.deepEqual(book.tasks,[...items,prior])
  assert.equal(book.blocks.length,3)
  assert.ok(book.blocks.every(b=>b.ghost && day(b.start)===tomorrow))
  assert.ok(analysis.drafts[1].evidence.includes('Action 2 of 2 → bath'))
  for (const draft of analysis.drafts)
    assert.throws(()=>fire('diary:approve',{entryId:entry.id,draft}),/Already linked/)
  const [home,bath]=items
  const done=fire('todo:complete',{id:home.id})
  assert.equal(bath.status,'Open')
  assert.deepEqual(fire('blocks:connections').itemsFor(entry),[done,bath])
  const block=fire('blocks:save',{block:{taskId:bath.id,...interval(today,'19:00','19:30')}})
  assert.equal(block.taskId,bath.id)
  assert.equal(home.minutes,null)
  assert.deepEqual(validate(JSON.parse(JSON.stringify(book))),book)
})

test('Independent actions keep their own durations and locations despite placement priority',()=>{
  const {book,say}=setup()
  const {items}=say('Tomorrow, I need to go home and bath for 20 minutes and then read from 09:00 to 10:00.')
  assert.deepEqual(items.map(t=>[t.text,t.location,t.plannedDay,t.minutes]),[
    ['Go home','home',tomorrow,null],['Bath',null,tomorrow,20],['Read',null,tomorrow,60]
  ])
  assert.deepEqual(book.tasks,items)
  assert.equal(book.blocks.length,3)
  const bath=book.blocks.find(b=>b.taskId===items[1].id)
  assert.deepEqual([bath.ghost,clock(bath.start),clock(bath.end)],[true,'10:00','10:20'])
})

test('Undo on a split keeps one Diary entry and removes the whole new group',()=>{
  const {book,say,fire}=setup()
  const prior=structuredClone(book)
  const {entry,items}=say('I need to go home then take a bath for half an hour.')
  assert.equal(items.length,2)
  assert.equal(book.blocks.length,2)
  fire('library:restore',{data:prior,preserveEntry:entry})
  assert.deepEqual(book,{...prior,entries:[entry]})
})

test('An untimed Todo gets an editable placeholder and keeps its Diary link through Done',()=>{
  const {book,fire,say}=setup()
  const {item,entry}=say('I need to make a pie.')
  const [ghost]=book.blocks
  assert.deepEqual([ghost.ghost,day(ghost.start),ghost.end-ghost.start],[true,tomorrow,30*60000])
  assert.deepEqual([item.minutes,item.plannedDay,item.plannedTime],[null,null,null])
  const saved=fire('blocks:save',{block:{id:ghost.id,taskId:item.id,...interval(tomorrow,'16:00','17:00')}})
  assert.deepEqual([saved.id,saved.ghost,item.minutes,item.plannedTime],[ghost.id,undefined,60,'16:00'])
  const done=fire('todo:complete',{id:item.id})
  const index=fire('blocks:connections')
  assert.equal(index.itemFor(saved),done)
  assert.equal(index.sourceFor(done),entry)
})

test('A placeholder yields to a firm plan and completion clears only the suggestion',()=>{
  const {book,fire,say}=setup()
  const {item}=say('I must call Ada.')
  const [ghost]=book.blocks
  say('I will read tomorrow from 09:00 to 10:00.')
  assert.deepEqual([clock(ghost.start),day(ghost.start),item.minutes],['10:00',tomorrow,null])
  fire('todo:complete',{id:item.id})
  assert.equal(book.blocks.length,1)
  assert.equal(book.blocks[0].text,'Read')
})

test('A duration follow-up can reuse the only available gap',()=>{
  const {book,say}=setup()
  say('I will read tomorrow from 10:00 to 21:00.')
  const {item}=say('I need to make a pie tomorrow.')
  assert.equal(say('It will take an hour.').item,item)
  const slots=book.blocks.filter(b=>b.taskId===item.id)
  assert.equal(slots.length,1)
  assert.deepEqual([clock(slots[0].start),clock(slots[0].end),item.minutes],['09:00','10:00',60])
})

