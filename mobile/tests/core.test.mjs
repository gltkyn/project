import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,stamp,clock,validate,schedule,occupied} from '../../docs/model.mjs'
import {createCoordinator,executeEvent,openBook,submit,history,clearLog} from '../../docs/coordinator.mjs'
import {enqueue,advance} from '../../docs/storage.mjs'
import {events,workflows} from '../../docs/protocols.mjs'
import {reconsider} from '../../docs/blocks.mjs'
import activities from '../../docs/activities.mjs'
const date='2026-12-22'
const at=time=>stamp(date,time)
function setup() {
  const book=empty()
  let now=at('08:00')
  const engine=createCoordinator({now:()=>now})
  const send=(event,payload)=>{
    const result=engine.dispatch(event,book,payload)
    validate(book)
    return result
  }
  return {book,send,say:text=>send('diary:submit',{text}),time:t=>{now=at(t)}}
}

test('Trip and work have separate completion and duration, with no invented travel time',()=>{
  const {book,say,send}=setup()
  const {items:[work,trip],entry}=say('I need to go to the library tomorrow and work there for 4 hours.')
  assert.deepEqual([work.minutes,trip.minutes,trip.text],[240,null,'Go to the library'])
  assert.equal(trip.entryId,entry.id)
  assert.equal(book.blocks.length,1)
  const b=send('question:answer',{id:trip.id,minutes:25})
  assert.equal(b.end,book.blocks.find(x=>x.taskId===work.id).start)
  send('todo:complete',{id:trip.id})
  assert.equal(work.status,'Open')
  assert.equal(book.blocks.length,1)
})
test('Follow-up survives interruption, updates only the selected task and cannot replay',()=>{
  const {book,send,say}=setup()
  const a=say('I need to make a pie tomorrow.').item
  const b=say('I must read tomorrow.').item
  say('Nice weather.')
  const {entry}=say('The pie will take 45 minutes.')
  assert.equal(entry.question.minutes,45)
  Object.assign(book,validate(JSON.parse(JSON.stringify(book))))
  const payload={id:a.id,entryId:entry.id}
  send('question:answer',payload)
  assert.equal(book.tasks.find(t=>t.id===a.id).minutes,45)
  assert.equal(book.tasks.find(t=>t.id===b.id).minutes,null)
  assert.equal(book.blocks.filter(t=>t.taskId===a.id).length,1)
  assert.throws(()=>send('question:answer',{...payload,id:b.id}))
})
test('Overlapping requests keep the stated time and offer a movable ghost',()=>{
  const {book,send,say}=setup()
  say('I will read today from 14:00 to 16:00.')
  const {item}=say('I will walk today from 15:00 to 16:00.')
  assert.equal(item.plannedTime,'15:00')
  assert.ok(item.conflict)
  const b=book.blocks.find(x=>x.ghost)
  assert.equal(b.taskId,item.id)
  send('blocks:save',{block:{...b,start:at('17:00'),end:at('18:00')}})
  assert.equal(item.conflict,undefined)
  assert.equal(item.plannedTime,'17:00')
  assert.equal(book.blocks.find(x=>x!==b).start,at('14:00'))
})
test('Confirmed weekday routines change a provisional location while preserving the ghost ID',()=>{
  assert.equal(Object.keys(activities).length,100)
  const {book,say}=setup()
  say('I need to make a pie today for 30 minutes.')
  const [ghost]=book.blocks
  assert.equal(ghost.locationGhost.provisional,true)
  for (const d of ['2026-12-08','2026-12-15']) {
    for (const [time,endTime,location] of [['09:00','10:00','Library'],['10:00','11:00','Home']]) {
      const start=stamp(d,time),end=stamp(d,endTime)
      const b=schedule(book,{text:'History',start,end})
      b.session={start,end,location,breaks:[],confirmed:true}
    }
  }
  reconsider(book,at('08:00'))
  validate(book)
  assert.equal(clock(ghost.start),'10:00')
  assert.deepEqual(ghost.locationGhost,{place:'home',provisional:false})
})
test('Named start six hours early frees the original reservation and keeps duration',()=>{
  const {book,say,time}=setup()
  say('I will work today from 18:00 to 20:00.')
  time('12:00')
  assert.equal(say('I started').observed,undefined)
  const b=say('I started working.').observed
  assert.equal(b.session.end,at('14:00'))
  assert.equal(occupied(b).end,at('14:00'))
  schedule(book,{text:'Other',start:at('18:00'),end:at('20:00')})
  validate(book)
})

// Small transaction double for the storage boundary. Commit only when the
// read callback finishes. Browser integration still requires IndexedDB.
function memoryStore() {
  const data=new Map()
  globalThis.IDBKeyRange={bound:([name])=>name}
  globalThis.indexedDB={open(){
    const req={result:{transaction(){
      const copy=structuredClone(data)
      const tx={abort(){tx.aborted=true},objectStore(){return store}}
      const store={
        get(key){
          const r={result:copy.get(JSON.stringify(key))}
          queueMicrotask(()=>{
            r.onsuccess()
            if (tx.aborted) return tx.onabort()
            data.clear()
            copy.forEach((v,k)=>data.set(k,structuredClone(v)))
            tx.oncomplete()
          })
          return r
        },
        add(v,k){assert.ok(!copy.has(JSON.stringify(k)));store.put(v,k)},
        put(v,k){copy.set(JSON.stringify(k),structuredClone(v))},
        getAll(name){
          const r={result:[...copy].filter(([k])=>JSON.parse(k)[0]===name).map(([,v])=>v)}
          queueMicrotask(()=>r.onsuccess())
          return r
        },
        delete(name){for(const k of copy.keys()) if(JSON.parse(k)[0]===name) copy.delete(k)}
      }
      return tx
    }}}
    queueMicrotask(()=>req.onsuccess())
    return req
  }}
}
test('FIFO recovery, waiting dependencies, stale tabs, failed writes and independent logs',async()=>{
  memoryStore()
  const before=await openBook()
  for(const [id,text] of ['I will work today from 09:00 to 21:00.','I must read today for 30 minutes.','I need to bake a pie tomorrow.','I need to walk tomorrow.'].entries())
    await enqueue(before,{event:'diary:submit',payload:{text},at:at('08:00')+id,id:String(id)})
  const recovered=await openBook()
  assert.equal(recovered.revision,4)
  assert.equal(recovered.book.tasks[0].text,'Walk')
  assert.equal(recovered.book.tasks.find(t=>t.text==='Read').waitingSlot,true)
  assert.equal((await openBook()).revision,4)
  await assert.rejects(submit(before,'diary:submit',{text:'stale'}))
  await assert.rejects(submit(recovered,'question:answer',{id:'missing',minutes:5}))
  const walk=recovered.book.tasks[0]
  const {current}=await submit(recovered,'question:answer',{id:walk.id,minutes:25})
  assert.equal(current.book.tasks[0].minutes,25)
  const changes=await history()
  assert.equal(changes.length,5)
  assert.ok(changes.some(r=>r.changes.some(c=>c.id===walk.id && c.after?.minutes===25)))
  assert.equal((await history('log')).length,6)
  await clearLog()
  assert.equal((await history('log')).length,0)
  assert.deepEqual(await history(),changes)
})

test('A day and clock range before the intent schedule one linked study block',()=>{
  for (const text of [
    'tomorrow from 14:00 to 16:00 I will study',
    'Tomorrow, from 14:00 to 16:00, I will study.',
    'Between 2 pm and 4 pm tomorrow, I will study.',
    'I will study tomorrow from 14:00 to 16:00'
  ]) {
    const {book,say}=setup()
    const {entry}=say(text)
    assert.equal(book.tasks.length,1,text)
    const [task]=book.tasks
    assert.equal(task.entryId,entry.id)
    assert.equal(task.text,'Study')
    assert.equal(book.blocks.length,1)
    const [block]=book.blocks
    assert.equal(block.taskId,task.id)
    assert.equal(block.start,stamp('2026-12-23','14:00'))
    assert.equal(block.end,stamp('2026-12-23','16:00'))
  }
})


test('Derived trigger actions share the durable transaction, including failure and recovery',async()=>{
  memoryStore()
  const initial=await openBook()
  const task=(await submit(initial,'record:add',{kind:'tasks',text:'Read'}))
  const schema={
    sources:['record:changed'],targets:['record.add'],
    definitions:[{
      id:'followup',on:'record:changed',run:'record.add',
      when:[{ref:'payload.before.status',op:'eq',value:'Open'},{ref:'payload.after.status',op:'eq',value:'Completed'}],
      payload:{kind:'tasks',text:'Follow-up'}
    }]
  }
  const invalid={...schema,definitions:[...schema.definitions,{
    ...schema.definitions[0],id:'failing',payload:{kind:'not-a-shelf',text:'x'}
  }]}
  const execute=triggers=>(book,event,payload,at,trace,id)=>executeEvent(book,event,payload,at,trace,id,{workflows,events,triggers})
  const job={event:'todo:complete',payload:{id:task.result.id},at:at('12:00')}
  await enqueue(task.current,{...job,id:'failure'})
  const failure=await advance(execute(invalid))
  assert.ok(failure.error)
  assert.equal(failure.current.revision,task.current.revision)
  assert.equal(failure.current.book.tasks.length,1)
  assert.equal(failure.current.book.tasks[0].status,'Open')
  assert.equal(failure.current.book.dones.length,0)
  await enqueue(failure.current,{...job,id:'success'})
  const success=await advance(execute(schema))
  assert.equal(success.error,undefined)
  assert.equal(success.current.book.tasks.filter(t=>t.text==='Follow-up').length,1)
  assert.equal(success.current.book.dones.length,1)
  assert.equal(await advance(execute(schema)),undefined)
  assert.equal((await openBook()).book.tasks.filter(t=>t.text==='Follow-up').length,1)
  const log=await history('log')
  assert.ok(log.find(x=>x.id==='success').steps.includes('trigger:followup'))
  assert.equal(log.find(x=>x.id==='failure').status,'failed')
})

test('A cyclic trigger configuration hits a bounded limit and commits no partial cascade',async()=>{
  memoryStore()
  const initial=await openBook()
  const triggers={
    sources:['record:changed'],targets:['record.add'],
    definitions:[{id:'cycle',on:'record:changed',run:'record.add',
      when:[{ref:'payload.kind',op:'eq',value:'tasks'},{ref:'payload.operation',op:'eq',value:'create'}],
      payload:{kind:'tasks',text:'Cycle'}}]
  }
  await enqueue(initial,{id:'cycle-job',event:'record:add',at:at('08:00'),payload:{kind:'tasks',text:'Start'}})
  const failure=await advance((book,event,payload,at,trace,id)=>
    executeEvent(book,event,payload,at,trace,id,{workflows,events,triggers}))
  assert.match(failure.error,/Trigger cascade action limit/)
  assert.equal(failure.current.book.tasks.length,0)
  assert.equal(failure.current.revision,initial.revision)
  assert.equal((await openBook()).book.tasks.length,0)
  assert.equal((await history('log')).find(rec=>rec.id==='cycle-job').status,'failed')
})

test('Active workout and preparation triggers commit together through the durable queue and survive restart',async()=>{
  memoryStore()
  const initial=await openBook()
  const work=await submit(initial,'record:add',{kind:'tasks',text:'Work out',tags:['after-workout-bathe']})
  const task=await submit(work.current,'record:add',{kind:'tasks',text:'Stretch'})
  const linked=await submit(task.current,'dependency:add',{taskId:task.result.id,prerequisiteId:work.result.id})
  await enqueue(linked.current,{id:'active-triggers',event:'todo:complete',at:at('10:00'),payload:{id:work.result.id}})
  const recovered=await openBook()
  assert.equal(recovered.book.suggestions.length,1)
  assert.equal(recovered.book.suggestions[0].sourceId,work.result.id)
  assert.equal(recovered.book.tasks.find(t=>t.id===work.result.id).status,'Completed')
  assert.equal((await openBook()).book.suggestions.length,1)
  const recorded=(await history('log')).find(x=>x.id==='active-triggers')
  assert.ok(recorded.steps.includes('trigger:workout-bathing'))
  assert.ok(recorded.steps.includes('trigger:preparation-completed'))
  const accepted=await submit(recovered,'suggestion:answer',{id:recovered.book.suggestions[0].id,accept:true})
  assert.equal(accepted.current.book.tasks.filter(t=>t.text==='Bathe').length,1)
  validate(accepted.current.book)
})
