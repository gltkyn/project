import {ready} from './readiness.mjs'
import {locatedSlot} from './places.mjs'
import {ghostMinutes,day,shift,stamp,clock,find,occupied,schedule} from './model.mjs'

function intersects(block,{start,end}) {
  const span=occupied(block)
  return span.start<end && span.end>start
}
export function conflicts(book,range) {
  return book.blocks.some(b=>!b.ghost && intersects(b,range))
}

// A read-only search shared by previews, automatic plans and displaced ghosts.
export function freeSlot(book,date,minutes,now) {
  if (!date || !minutes || date<day(now)) return null
  const size=minutes*60000, quarter=15*60000
  let start=Math.max(stamp(date,'09:00'),Math.ceil(now/quarter)*quarter)
  const limit=stamp(date,'21:00')
  for (const block of book.blocks.map(occupied).sort((a,b)=>a.start-b.start)) {
    if (block.end<=start) continue
    if (block.start>=start+size) break
    start=Math.ceil(block.end/quarter)*quarter
  }
  return start+size<=limit ? {start,end:start+size} : null
}
// An explicit day is a constraint. Otherwise try today and six more local days.
export function suggestSlot(book,date,minutes,now,firstDay=0) {
  if (date) return freeSlot(book,date,minutes,now)
  const today=day(now)
  for (let i=firstDay;i<7;i++) {
    const slot=freeSlot(book,shift(today,i),minutes,now)
    if (slot) return slot
  }
  return null
}

// A placeholder belongs to the ghost alone. Leave the Todo duration unknown.
export function ghostSlot(book,date,minutes,now) {
  return suggestSlot(book,date,minutes ?? ghostMinutes,now,minutes ? 0 : 1)
}

// A firm interval takes precedence over suggestions. Validate it against a
// working list before removing anything. Keep the same IDs when ghosts move.
export function propose(book,task,now) {
  if (!ready(book,task)) return null
  return locatedSlot(book,task,now,ghostSlot)
}

export function reconsider(book,now) {
  for (const b of book.blocks.filter(b=>b.ghost && b.locationGhost && b.start>now)) {
    const task=find(book,'tasks',b.taskId)
    const rest={...book,blocks:book.blocks.filter(x=>x!==b)}
    const slot=propose(rest,task,now)
    if (slot) Object.assign(b,slot)
    else {book.blocks=rest.blocks;task.waitingSlot=true}
  }
}
export function placeBlock(book,fields,now,ghost=false) {
  const displaced=book.blocks.filter(b=>b.id!==fields.id && b.ghost && intersects(b,fields))
  if (ghost && displaced.length) throw Error('The suggested time has changed.')
  const moving=new Set(displaced)
  const remaining=book.blocks.filter(b=>!moving.has(b))
  const block=schedule({...book,blocks:remaining},fields)
  if (!fields.id) block.created=now
  if (ghost) block.ghost=true
  else {delete block.ghost; delete block.locationGhost}
  for (const b of displaced.sort((a,b)=>a.start-b.start)) {
    const task=find(book,'tasks',b.taskId)
    const slot=!task.trip && propose({...book,blocks:remaining},task,now)
    if (slot) remaining.push(Object.assign(b,slot))
    else task.waitingSlot=true
  }
  book.blocks=remaining
  return block
}

export function needsTodo(fields) {
  return !fields.id && !fields.taskId
}

// Manual edits and ghost approval use the same placement rules as Diary.
// A legacy untethered block or a past Done can still be edited in place.
export function saveBlock(book,fields,newTask,now) {
  const taskId=newTask?.id || fields.taskId || null
  const prior=fields.id && find(book,'blocks',fields.id)
  if (prior?.taskId && prior.taskId!==taskId) throw Error('This block belongs to another Todo.')
  const task=taskId && find(book,'tasks',taskId)
  const suggestion=task && book.blocks.find(b=>b.taskId===taskId && b.ghost)
  const id=fields.id || suggestion?.id
  const block=placeBlock(book,{...fields,id,taskId},now)
  if (task?.entryId && task.location) {
    for (const trip of book.tasks.filter(t=>t.trip && t.entryId===task.entryId && t.text==='Go to '+task.location)) {
      const priorTrip=book.blocks.find(b=>b.ghost && b.taskId===trip.id)
      if (priorTrip) {
        book.blocks=book.blocks.filter(b=>b!==priorTrip)
        trip.waitingSlot=true
      }
    }
  }
  if (task) {
    delete task.diaryManaged
    delete task.conflict
    delete task.waitingSlot
    const minutes=(block.end-block.start)/60000
    if (Number.isInteger(minutes) && minutes>0 && minutes<1440 &&
        !book.blocks.some(b=>b!==block && b.taskId===taskId)) {
      Object.assign(task,{plannedDay:day(block.start),plannedTime:clock(block.start),minutes})
    }
  }
  return block
}

// Build both directions once per snapshot. No text matching, no extra
// persistent indexes. Completed Todos keep their original Diary source.
export function connections(book) {
  const entries=new Map(book.entries.map(e=>[e.id,e]))
  const tasks=new Map(book.tasks.map(t=>[t.id,t]))
  const dones=new Map(book.dones.map(d=>[d.id,d]))
  const completions=new Map(book.dones.filter(d=>d.taskId).map(d=>[d.taskId,d]))
  const byEntry=new Map(), byItem=new Map()
  function append(map,key,value) {
    if (!key) return
    if (!map.has(key)) map.set(key,[])
    map.get(key).push(value)
  }
  for (const routine of book.routines) append(byEntry,routine.entryId,routine)
  for (const task of book.tasks) {
    const item=completions.get(task.id) || task
    append(byEntry,task.entryId,item)
    append(byEntry,task.durationEntryId,item)
    for (const report of task.progressReports||[]) append(byEntry,report.entryId,item)
  }
  for (const done of book.dones) {
    if (!done.taskId) append(byEntry,done.entryId,done)
    if (done.reportId!==done.entryId) append(byEntry,done.reportId,done)
  }
  const ordered=[...book.blocks].sort((a,b)=>(a.session||a).start-(b.session||b).start)
  for (const block of ordered) append(byItem,block.taskId || block.doneId,block)
  const blocksFor=item=>byItem.get(item.taskId || item.id) || []
  const itemsFor=entry=>byEntry.get(entry.id) || []
  const itemFor=block=>completions.get(block.taskId) || tasks.get(block.taskId) || dones.get(block.doneId)
  const sourceFor=item=>entries.get(item.entryId)
  const durationSourceFor=item=>entries.get((tasks.get(item.taskId) || item).durationEntryId)
  return {ordered,itemsFor,blocksFor,itemFor,sourceFor,durationSourceFor}
}


// Find a different suggestion without reserving it. Keep the existing ghost
// occupied during the search so a later slot cannot overlap the original.
export function nextSuggestion(book,taskId,now) {
  const task=find(book,'tasks',taskId)
  if (task.status!=='Open' || !ready(book,task) || task.trip || task.plannedTime) return null
  const own=book.blocks.filter(b=>b.taskId===taskId && !b.session?.confirmed)
  if (own.some(b=>!b.ghost)) return null
  // A trip immediately before the activity needs to move with it. Until
  // both can be previewed together, leave these paired plans to the editor.
  if (task.entryId && book.tasks.some(t=>t.trip && t.entryId===task.entryId && t.status==='Open')) return null
  const ghost=own[0]
  if (!ghost) return propose(book,task,now)
  const earliest=Math.max(now,ghost.end)
  if (!task.plannedDay && day(earliest)>shift(day(now),6)) return null
  // A placeholder already exists. Moving it later need not skip another day.
  const slot=locatedSlot(book,task,earliest,(b,date,minutes,at)=>
    suggestSlot(b,date,minutes??ghostMinutes,at))
  if (slot && !task.plannedDay && day(slot.start)>shift(day(now),6)) return null
  return slot
}

export function acceptSuggestion(book,{taskId,start,end},now) {
  const slot=nextSuggestion(book,taskId,now)
  if (!slot || slot.start!==start || slot.end!==end)
    throw Error('The free time changed. Reopen the Todo for a new suggestion.')
  const task=find(book,'tasks',taskId)
  const prior=book.blocks.find(b=>b.taskId===taskId && b.ghost)
  const block=placeBlock(book,{id:prior?.id,taskId,text:task.text,start,end},now,true)
  delete block.locationGhost
  if (slot.locationGhost) block.locationGhost=slot.locationGhost
  delete task.waitingSlot
  delete task.diaryManaged
  return block
}
