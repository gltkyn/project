import {ready,reaches} from './readiness.mjs'
import {remainingMinutes} from './progress.mjs'
import {compileKnowledge} from './knowledge.mjs'
import {kinds,newLists,shelf} from './lists.mjs'
import {normalizeTags} from './tags.mjs'
import * as primitive from './primitives.mjs'
import {recordTypes} from './record-types.mjs'
import {compileProtocols} from './protocol-engine.mjs'
import {recordWorkflow} from './protocols.mjs'
// All views read one local book. Mutations run inside one IndexedDB transaction.
export const ghostMinutes = 30
export const empty = () => ({ format: 'daybook/1', knowledge:{words:'',patterns:''}, ...newLists() })
export const pad = n => String(n).padStart(2, '0')
export function day(ms = Date.now()) {
  const d = new Date(ms)
  return [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join('-')
}
export function clock(ms) {
  const d = new Date(ms)
  return pad(d.getHours()) + ':' + pad(d.getMinutes())
}
export function shift(date, offset) {
  const d = new Date(date + 'T12:00')
  d.setDate(d.getDate()+offset)
  return day(d)
}
export function stamp(date, time) {
  const ms = new Date(date + 'T' + time).getTime()
  if (!Number.isFinite(ms) || day(ms) !== date || clock(ms) !== time)
    throw Error('Choose a valid local date and time.')
  return ms
}
export function interval(date, start, end) {
  if (start === end) throw Error('Choose different start and end times.')
  return { start: stamp(date, start), end: stamp(end < start ? shift(date,1) : date, end) }
}
export function find(book, kind, id) {
  return primitive.find(shelf(book,kind), 'id', id)
}
function add(book, kind, text, fields = {}) {
  return primitive.add(shelf(book,kind), primitive.record(text, fields))
}
// A manually linked entry owns the whole text. Interpreted actions own a clause.
export function links(book,id) {
  return [
    ...book.routines.filter(r=>r.entryId===id),
    ...book.tasks.filter(t=>t.entryId===id || t.durationEntryId===id || t.progressReports?.some(r=>r.entryId===id)),
    ...book.dones.filter(d=>d.reportId===id || (!d.taskId && d.entryId===id))
  ]
}
export function linked(book,entryId,part) {
  return links(book,entryId).some(x => x.progressReports?.some(r=>r.entryId===entryId) || part==null || x.part==null || x.part===part)
}
function describeWrite(book, kind, text, entryId, part) {
  if (entryId) {
    find(book, 'entries', entryId)
    if (linked(book,entryId,part))
      throw Error('This entry is already linked.')
  }
  if (!Object.hasOwn(recordTypes,kind)) throw Error('Unknown entry type.')
  const type=recordTypes[kind]
  const fields=type.linked ? {entryId:entryId ?? null,part,...type.defaults} : {...type.defaults}
  return {list:shelf(book,kind),text:type.verbatim ? text : text.trim(),fields}
}
export const recordOperations = {
  'record.describe':{arity:5,run:describeWrite},
  'clock.now':{arity:0,run:primitive.now},
  'record.id':{arity:0,run:primitive.id},
  'record.make':{arity:4,run:primitive.makeRecord},
  'list.add':{arity:2,run:primitive.add}
}
const recordEngine=compileProtocols({workflows:{'record.insert':recordWorkflow},events:{}},recordOperations)
export function write(book, kind, text, entryId = null, part = null) {
  return recordEngine.run('record.insert',book,kind,text,entryId,part)
}
// Explicit evidence ends the draft reservation immediately. The original
// block remains available for comparison and safe discard during review.
export function stopSession(s,at) {
  if (!s || s.confirmed || at<=s.start || at>=s.end) return false
  const last=s.breaks.at(-1)
  if (last && at<=(last.end ?? last.start)) return false
  s.end=at
  s.reservedUntil=at
  return true
}
export function complete(book, id, at) {
  const task = find(book,'tasks',id)
  if (task.status !== 'Open') throw Error('Already completed.')
  if (!ready(book,task)) throw Error('Complete the preparation Todos first.')
  if (remainingMinutes(book,task)) throw Error('The promised duration is not yet fulfilled.')
  if (Number.isSafeInteger(at)) {
    for (const block of book.blocks)
      if (block.taskId===id) stopSession(block.session,at)
  }
  task.status = 'Completed'
  delete task.diaryManaged
  book.blocks=book.blocks.filter(b=>b.taskId!==id || !b.ghost)
  return add(book,'dones',task.text,{ taskId:id, entryId:task.entryId })
}
export function reopen(book, id) {
  const done = find(book,'dones',id)
  if (!done.taskId) throw Error('This accomplishment has no Todo.')
  find(book,'tasks',done.taskId).status = 'Open'
  primitive.del(book.dones,'id',id)
}
export function rename(book, kind, id, text) {
  if (!text.trim()) throw Error('Please write something first.')
  const record = find(book,kind,id)
  if (kind==='tasks' && text.trim()!==record.text) delete record.diaryManaged
  if (kind==='entries' && text!==record.text) {
    delete record.question
    delete record.reviewParts
  }
  record.text = kind === 'entries' ? text : text.trim()
  if (kind==='dones') for (const block of book.blocks) {
    if (block.doneId===id) block.text=record.text
  }
  const taskId = kind === 'tasks' ? id : record.taskId
  if (taskId) {
    find(book,'tasks',taskId).text = record.text
    for (const x of [...book.blocks,...book.dones]) if (x.taskId === taskId) x.text = record.text
  }
}
export function remove(book,kind,id,now=Date.now()) {
  const item = find(book,kind,id)
  if (kind==='suggestions') throw Error('Resolve suggestions with Accept or Dismiss.')
  if (kind === 'dones' && item.taskId) return reopen(book,id)
  if (kind==='routines') for (const task of book.tasks)
    if (task.routineId===id) {delete task.routineId;delete task.routineDay}
  if (kind === 'tasks') {
    if (book.tasks.some(t=>t.prerequisiteIds?.includes(id))) throw Error('Unlink this preparation Todo before removing it.')
    if (item.status !== 'Open') throw Error('Reopen this Todo first.')
    // Preserve existing history and sessions, release future plans.
    book.blocks=book.blocks.filter(b=>b.taskId!==id || b.session || (!b.ghost && b.end<=now))
    for (const b of book.blocks) if (b.taskId===id) b.taskId=null
  }
  if (kind==='blocks') for (const entry of book.entries)
    if (entry.blockId===id) delete entry.blockId
  if (kind==='blocks' && item.taskId) {
    const task=find(book,'tasks',item.taskId)
    delete task.diaryManaged
    if (!item.session && task.status==='Open' && !task.conflict) task.plannedTime=null
  }
  if (kind === 'dones') for (const b of book.blocks) if (b.doneId===id) b.doneId=null
  if (kind === 'entries') {
    for (const r of book.routines) if (r.entryId===id) {delete r.entryId;delete r.part}
    for (const t of book.tasks) {
      if (t.entryId===id) delete t.diaryManaged
      if (t.durationEntryId===id) delete t.durationEntryId
      if (t.progressReports) t.progressReports=t.progressReports.filter(r=>r.entryId!==id)
    }
    for (const d of book.dones) if (d.reportId===id) d.reportId=null
    for (const x of [...book.tasks,...book.dones]) if (x.entryId === id) x.entryId = null
  }
  primitive.del(shelf(book,kind),'id',id)
}
// A draft reserves through its current finish. Older drafts may lack reservedUntil.
export function occupied(block) {
  const s=block.session
  if (!s) return block
  return s.confirmed ? s : {start:Math.min(block.start,s.start),end:s.reservedUntil ?? Math.max(block.end,s.end)}
}
export function schedule(book,{ id, text, taskId, start, end }) {
  if (!(end > start)) throw Error('Check the block times.')
  if (id && find(book,'blocks',id).session) throw Error('This block has a recorded session.')
  if (book.blocks.some(b => b.id !== id && occupied(b).start < end && occupied(b).end > start))
    throw Error('Another block occupies this time. Choose a free slot.')
  if (taskId) text = find(book,'tasks',taskId).text
  if (!text.trim()) throw Error('Give this block a title.')
  const fields = {start, end, taskId: taskId || null}
  if (id) return Object.assign(find(book,'blocks',id),fields,{text:text.trim()})
  return add(book,'blocks',text.trim(),fields)
}
// Only import the known shape. Never display imported content as markup.
const validTime = t => Number.isSafeInteger(t) && t >= 0 && t < 253402300800000
export function validate(book) {
  const check = ok => { if (!ok) throw Error('Invalid or incompatible Daybook backup.') }
  const seen = new Set()
  check(book?.format === 'daybook/1')
  if (book.routines===undefined) book.routines=[]
  if (book.suggestions===undefined) book.suggestions=[]
  if (book.knowledge===undefined) book.knowledge={words:'',patterns:''}
  compileKnowledge(book.knowledge)
  for (const name of kinds) {
    check(Array.isArray(book[name]))
    for (const x of book[name]) {
      check(x && typeof x.text === 'string' && x.text.trim() && validTime(x.created))
      check(typeof x.id === 'string' && /^[a-f0-9-]{36}$/.test(x.id) && !seen.has(x.id))
      if (x.tags!==undefined) {
        const tags=normalizeTags(x.tags)
        check(tags.length===x.tags.length && tags.every((tag,i)=>tag===x.tags[i]))
      }
      seen.add(x.id)
    }
  }
  for (const e of book.entries) if (e.question!==undefined)
    check(Number.isInteger(e.question?.minutes) && e.question.minutes>0 && e.question.minutes<1440 && typeof e.question.subject==='string')
  for (const e of book.entries) if (e.reviewParts!==undefined)
    check(Array.isArray(e.reviewParts) && e.reviewParts.length && !e.question &&
      e.reviewParts.every((n,i)=>Number.isSafeInteger(n) && n>=0 && (!i || n>e.reviewParts[i-1])))
  const validDate=value=>typeof value==='string' && /^\d{4}-\d\d-\d\d$/.test(value) && day(new Date(value+'T12:00'))===value
  const entryIds=new Set(book.entries.map(e=>e.id))
  const routines=new Set()
  for (const r of book.routines) {
    check(Array.isArray(r.tags) && typeof r.paused==='boolean' && typeof r.location==='string')
    check(r.minutes==null || Number.isInteger(r.minutes) && r.minutes>0 && r.minutes<1440)
    check(Array.isArray(r.weekdays) && r.weekdays.length && new Set(r.weekdays).size===r.weekdays.length &&
      r.weekdays.every(n=>Number.isInteger(n) && n>=0 && n<7))
    check(r.lastDay==='' || typeof r.lastDay==='string' && /^\d{4}-\d\d-\d\d$/.test(r.lastDay) &&
      day(new Date(r.lastDay+'T12:00'))===r.lastDay)
    check(r.everyDays==null || Number.isInteger(r.everyDays) && r.everyDays>=1 && r.everyDays<=3650 && validDate(r.anchorDay))
    check(r.anchorDay===undefined || validDate(r.anchorDay))
    check(r.suggestTime===undefined || typeof r.suggestTime==='boolean')
    check(r.entryId===undefined || entryIds.has(r.entryId))
    check(r.part===undefined || r.entryId && Number.isSafeInteger(r.part) && r.part>=0)
    check(r.presetKey===undefined || typeof r.presetKey==='string')
    routines.add(r.id)
  }
  const tasks = new Map(book.tasks.map(t => [t.id,t]))
  const entries = new Set(book.entries.map(e => e.id))
  const completed = new Set()
  const priorOffers=new Set()
  for (const s of book.suggestions) {
    check(typeof s.ruleId==='string' && s.ruleId && kinds.includes(s.sourceKind) &&
      typeof s.sourceId==='string' && /^[a-f0-9-]{36}$/.test(s.sourceId) &&
      typeof s.sourceText==='string' && ['Pending','Accepted','Dismissed'].includes(s.state) &&
      (s.requiredStatus===null || typeof s.requiredStatus==='string'))
    const key=JSON.stringify([s.ruleId,s.sourceKind,s.sourceId])
    check(!priorOffers.has(key));priorOffers.add(key)
    check(s.state==='Accepted' ? typeof s.acceptedTaskId==='string' && /^[a-f0-9-]{36}$/.test(s.acceptedTaskId) : s.acceptedTaskId===undefined)
    if (tasks.has(s.acceptedTaskId)) check(tasks.get(s.acceptedTaskId).suggestionId===s.id)
  }
  for (const x of [...book.tasks,...book.dones]) {
    check(x.entryId === null || entries.has(x.entryId))
    check(x.part==null || Number.isSafeInteger(x.part) && x.part>=0)
    check(x.reportId==null || entries.has(x.reportId))
    check(x.plannedDay==null || typeof x.plannedDay==='string' && /^\d{4}-\d\d-\d\d$/.test(x.plannedDay) && day(new Date(x.plannedDay+'T12:00'))===x.plannedDay)
    check(x.plannedTime==null || typeof x.plannedTime==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.plannedTime))
    check(x.minutes==null || Number.isSafeInteger(x.minutes) && x.minutes>0 && x.minutes<1440)
    check(x.location==null || typeof x.location==='string')
  }
  const dones = new Map(book.dones.map(d=>[d.id,d]))
  for (const d of book.dones) if (d.taskId !== null) {
    const task = tasks.get(d.taskId)
    check(task && !completed.has(task.id) && d.text === task.text && d.entryId === task.entryId)
    completed.add(task.id)
  }
  for (const task of book.tasks) {
    if (task.prerequisiteIds!==undefined) {
      check(Array.isArray(task.prerequisiteIds) && new Set(task.prerequisiteIds).size===task.prerequisiteIds.length &&
        task.prerequisiteIds.every(id=>tasks.has(id) && !reaches(book,id,task.id)))
    }
    if (task.suggestionId!==undefined)
      check(book.suggestions.some(s=>s.id===task.suggestionId && s.state==='Accepted' && s.acceptedTaskId===task.id))
    check(task.requiredMinutes===undefined || Number.isSafeInteger(task.requiredMinutes) && task.requiredMinutes>0 && task.requiredMinutes<1440)
    if (task.progressReports!==undefined) {
      check(Array.isArray(task.progressReports) && new Set(task.progressReports.map(r=>r.entryId)).size===task.progressReports.length)
      for (const r of task.progressReports) check(entries.has(r.entryId) && Number.isFinite(r.percent) && r.percent>=0 && r.percent<=100)
    }
    check(task.routineId===undefined || routines.has(task.routineId))
    check(task.routineDay===undefined || routines.has(task.routineId) && validDate(task.routineDay))
    check(task.status === (completed.has(task.id) ? 'Completed' : 'Open'))
    for (const key of ['trip','waitingSlot','conflict']) check(task[key]===undefined || typeof task[key]==='boolean')
    if (task.conflict) check(task.plannedDay && task.plannedTime && task.minutes)
    if (task.durationEntryId!==undefined)
      check(entries.has(task.durationEntryId) && task.entryId!==task.durationEntryId && task.minutes && !task.diaryManaged)
    if (task.diaryManaged!==undefined) check(task.diaryManaged===true && task.entryId && task.status==='Open')
  }
  check(book.blocks.filter(b=>b.session?.openEnded).length<=1)
  const sessions=new Set(book.blocks.filter(b=>b.session).map(b=>b.id))
  for (const e of book.entries) if (e.blockId!==undefined) check(sessions.has(e.blockId))
  const suggestions=new Set()
  for (const b of book.blocks) {
    if (b.locationGhost!==undefined) check(b.ghost && typeof b.locationGhost?.place==='string' && typeof b.locationGhost.provisional==='boolean')
    if (b.ghost!==undefined) {
      const task=tasks.get(b.taskId)
      check(b.ghost===true && task?.status==='Open' && !b.session && !b.doneId &&
        (task.minutes ?? ghostMinutes)*60000===b.end-b.start && !suggestions.has(b.taskId))
      suggestions.add(b.taskId)
    }
    if (b.session!==undefined) {
      check(validSession(b.session))
      if (b.session.openEnded) check(!b.taskId && !b.doneId && b.start===b.session.start && b.end===b.session.end && b.session.reservedUntil===b.end)
      if (b.session.reservedUntil!==undefined)
        check(validTime(b.session.reservedUntil) && b.session.reservedUntil>=b.session.end && b.session.reservedUntil<=b.end)
      if (!b.session.confirmed) check(!b.doneId && b.session.start<b.end && b.session.end<=b.end)
    }
  }
  let end = 0
  for (const b of [...book.blocks].sort((a,b) => occupied(a).start-occupied(b).start)) {
    check(validTime(b.start) && validTime(b.end) && b.end > b.start && occupied(b).start >= end)
    check(b.taskId === null || tasks.get(b.taskId)?.text === b.text)
    check(b.doneId==null || !b.taskId && dones.get(b.doneId)?.text===b.text)
    end = occupied(b).end
  }
  return book
}

export function validSession(s) {
  if (!s || !validTime(s.start) || !validTime(s.end) || s.end<=s.start ||
      typeof s.confirmed!=='boolean' || typeof s.location!=='string' || !Array.isArray(s.breaks)) return false
  if (s.openEnded!==undefined && (s.openEnded!==true || s.confirmed)) return false
  let cursor=s.start
  for (const b of s.breaks) {
    if (!b || !validTime(b.start) || b.start<=cursor || b.start>=s.end ||
        (b.end!==null && (!validTime(b.end) || b.end<=b.start || b.end>s.end))) return false
    cursor=b.end ?? s.end
  }
  return true
}

