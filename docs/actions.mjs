import {links,shift,day,clock,stamp,interval,write,linked,schedule,complete,find,occupied} from './model.mjs'
import {interpret} from './interpreter.mjs'
import {compileProtocols} from './protocol-engine.mjs'
import {draftWorkflow} from './protocols.mjs'

const key = text => text.trim().toLowerCase().replace(/[.!]+$/,'').replace(/\s+/g,' ')
const overlaps = (book,{start,end}) => book.blocks.some(b=>occupied(b).start<end && occupied(b).end>start)

// Suggest only within daytime and never before now. This is a preview, not a booking.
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
export function suggestSlot(book,date,minutes,now) {
  if (date) return freeSlot(book,date,minutes,now)
  const today=day(now)
  for (let i=0;i<7;i++) {
    const slot=freeSlot(book,shift(today,i),minutes,now)
    if (slot) return slot
  }
  return null
}

export function prepare(book,raw,created,entryId=null,now=created) {
  const {tokens,proposals,notes}=interpret(raw,created)
  // Use only the preceding diary entry, including when reopening an old note.
  const index=entryId ? book.entries.findIndex(e=>e.id===entryId) : -1
  const previous=book.entries[index+1]
  if ((!entryId || index>=0) && previous && previous.created<=created &&
      day(previous.created)===day(created) && proposals.length===1 &&
      /^i(?: have|'ve)?(?: just)? (?:finished|completed) (?:it|that)[.!]*$/i.test(raw.trim().replaceAll('’',"'"))) {
    const items=links(book,previous.id)
    const p=proposals[0]
    if (p.kind==='dones' && items.length===1 && items[0].status==='Open') {
      p.text=items[0].text
      p.evidence.push('Previous diary Todo → '+p.text)
      p.warnings.push('Confirm the Todo from the previous entry.')
    }
  }
  const drafts=proposals.map((p,part)=>{
    const matches=book.tasks.filter(t=>t.status==='Open' && key(t.text)===key(p.text))
    const match=matches.length===1 && p.kind==='dones' ? matches[0] : null
    const warnings=[...p.warnings]
    const used=!!entryId && linked(book,entryId,part)
    const conflict=p.date && p.start && p.end && overlaps(book,interval(p.date,p.start,p.end))
    let alternative=null
    if (conflict) {
      warnings.push('The original time is occupied. Choose another interval or leave Timeline off.')
      if (p.kind==='tasks' && p.minutes) {
        const later=freeSlot(book,p.date,p.minutes,Math.max(now,stamp(p.date,p.start)))
        if (later) alternative={start:clock(later.start),end:clock(later.end)}
      }
    }
    if (matches.length && !match) warnings.push('A similar Todo is already open.')
    let suggested=null
    if (p.minutes && !p.start && p.kind==='tasks' && !p.warnings.length) {
      suggested=suggestSlot(book,p.date,p.minutes,now)
      if (!suggested) warnings.push('No free daytime slot fits. You can choose a time.')
    }
    const start=suggested?clock(suggested.start):p.start
    const end=suggested?clock(suggested.end):p.end
    return {...p,warnings,part,used,start,end,alternative,suggestedDay:suggested?day(suggested.start):null,proposed:!!suggested,matchId:match?.id||null,
      bookTime:!!(start && end && !conflict)}
  })
  const only=drafts.length===1 && drafts[0]
  const automatic=!!(only && !entryId && !only.warnings.length && !only.proposed && !only.matchId &&
    (!only.minutes || only.bookTime) && !only.used)
  return {tokens,drafts,notes,automatic}
}

// Domain operations for the reusable diary-to-record protocol.
function checkDraft(book,entryId,draft) {
  find(book,'entries',entryId)
  if (linked(book,entryId,draft.part)) throw Error('Already linked to this action.')
}
function draftItem(book,entryId,{part,kind,text,matchId}) {
  if (matchId && kind==='dones') {
    const task=find(book,'tasks',matchId)
    if (key(task.text)!==key(text)) throw Error('The matching Todo changed. Check its title.')
    const item=complete(book,matchId)
    Object.assign(item,{reportId:entryId,part})
    return item
  }
  return write(book,kind,text,entryId,part)
}
function draftDetails(item,draft) {
  const {bookTime,start,end,location}=draft
  const date=draft.date ?? (bookTime ? draft.suggestedDay : null)
  const range=bookTime ? interval(date,start,end) : null
  const minutes=range ? (range.end-range.start)/60000 : draft.minutes
  if (minutes && minutes>=1440) throw Error('Choose an interval shorter than a day.')
  Object.assign(item,{plannedDay:date||null,plannedTime:!bookTime && !draft.proposed && start || null,minutes,location})
  return range
}
function draftSchedule(book,item,{kind},range) {
  const taskId=kind==='tasks'?item.id:item.taskId
  const block=schedule(book,{taskId,text:item.text,...range})
  if (!taskId) block.doneId=item.id
  return block
}
export const draftOperations = {
  'draft.check':{arity:3,run:checkDraft},
  'draft.item':{arity:3,run:draftItem},
  'draft.details':{arity:2,run:draftDetails},
  'draft.schedule':{arity:4,run:draftSchedule}
}
// Compatibility API for existing callers; uses the very same protocol.
const draftEngine=compileProtocols({workflows:{'draft.apply':draftWorkflow},events:{}},draftOperations)
export function applyDraft(book,entryId,draft) {
  return draftEngine.run('draft.apply',book,entryId,draft)
}
