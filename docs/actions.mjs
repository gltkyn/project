import {ready} from './readiness.mjs'
import {activityKey,percentReport,remainingMinutes} from './progress.mjs'
import {createDiaryRoutine} from './daily.mjs'
import {suggest,clarification} from './answers.mjs'
import {freeSlot,suggestSlot,propose,conflicts,placeBlock} from './blocks.mjs'
export {freeSlot,suggestSlot} from './blocks.mjs'
import {links,day,clock,stamp,interval,write,linked,complete,find,rename} from './model.mjs'
import {del} from './primitives.mjs'
import {followUpMinutes} from './when.mjs'
import {interpret} from './interpreter.mjs'
import {compileProtocols} from './protocol-engine.mjs'
import {draftWorkflow} from './protocols.mjs'

const key = text => text.trim().toLowerCase().replace(/[.!]+$/,'').replace(/\s+/g,' ')
// Resolve "it" only for a single, untouched Todo in the previous entry.
// The second Diary entry supplies time to the existing bullet.
function durationAction(book,previous,raw,created,entryId) {
  const minutes=followUpMinutes(raw,created)
  if (!minutes || !previous || previous.created>created || day(previous.created)!==day(created)) return
  const items=links(book,previous.id), task=items[0]
  if (items.length!==1 || task.status!=='Open') return
  const used=entryId && task.durationEntryId===entryId
  if (!used && (!task.diaryManaged || task.minutes || task.durationEntryId ||
      book.blocks.some(b=>b.taskId===task.id && !b.ghost))) return
  const {plannedDay:date,plannedTime:start,location,text}=task
  if (date && date<day(created)) return
  let end=null
  if (start) {
    const begin=stamp(date,start), stop=begin+minutes*60000
    if (begin<created || day(stop)!==date) return
    end=clock(stop)
  }
  return {raw,kind:'tasks',durationFor:task.id,text,location,date,start,end,minutes,warnings:[],
    evidence:['Previous diary Todo → '+text,raw+' → '+minutes+' min']}
}

// A duration follow-up replaces the placeholder, so its own slot is free.
function withoutPlaceholder(book,taskId) {
  if (!taskId) return book
  return {...book,blocks:book.blocks.filter(b=>b.taskId!==taskId || !b.ghost)}
}

export function prepare(book,raw,created,entryId=null,now=created) {
  const {tokens,proposals,notes}=interpret(raw,created,book.knowledge)
  const progress=percentReport(raw)
  if (progress) {
    const matches=book.tasks.filter(t=>(t.status==='Open' || entryId && t.progressReports?.some(r=>r.entryId===entryId)) && activityKey(t.text)===activityKey(progress.name) &&
      (!t.routineId || (t.routineDay||t.plannedDay)<=day(created)))
    if (matches.length!==1) return {tokens,drafts:[],notes:[{reason:'Progress saved in Diary; no unique open Todo.'}],automatic:false}
    const task=matches[0], used=!!entryId && linked(book,entryId,null)
    const draft={kind:'tasks',text:task.text,progressFor:task.id,percent:progress.percent,part:0,raw,used,
      warnings:[],evidence:[raw+' → '+progress.percent+'% reported'],clear:!used,bookTime:false,matchIds:[],matchId:null,now}
    return {tokens,drafts:[draft],notes:[],automatic:!entryId}
  }
  // Use only the preceding diary entry, including when reopening an old note.
  const index=entryId ? book.entries.findIndex(e=>e.id===entryId) : -1
  const previous=book.entries[index+1]
  if (!proposals.length && (!entryId || index>=0)) {
    const duration=durationAction(book,previous,raw,created,entryId)
    if (duration) {
      proposals.push(duration)
      notes.length=0
    }
  }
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
  for (const p of [...proposals]) {
    if (p.journey) proposals.push({...p,journey:null,trip:true,text:'Go to '+p.journey,
      minutes:null,start:null,end:null,location:null})
  }
  const drafts=proposals.map((p,part)=>{
    if (p.kind==='routines') {
      const used=!!entryId && linked(book,entryId,part)
      const warnings=[...p.warnings]
      if (book.routines.some(r=>key(r.text)===key(p.text))) warnings.push('A Daily with this name already exists.')
      return {...p,part,used,now,warnings,clear:!used && !warnings.length,bookTime:false,proposed:false,matchIds:[],matchId:null}
    }
    const matches=book.tasks.filter(t=>t.id!==p.durationFor && t.status==='Open' && (key(t.text)===key(p.text) || p.kind==='dones' && t.progressReports?.length && activityKey(t.text)===activityKey(p.text)) &&
      (p.kind!=='dones' || !t.routineId || (t.plannedDay || t.routineDay || day(t.created))<=(p.date || day(created))))
    const match=matches.length===1 && p.kind==='dones' ? matches[0] : null
    const warnings=[...p.warnings]
    const used=!!entryId && linked(book,entryId,part)
    // Intent and availability are independent. A busy day does not make
    // an otherwise unambiguous Todo uncertain.
    const explicitFinish=/^i(?: have|'ve)?(?: just)? (?:finished|completed) /i.test(p.raw)
    const closesProgress=explicitFinish && match?.progressReports?.length && !remainingMinutes(book,match) && ready(book,match)
    const clear=!p.warnings.length && (!matches.length || closesProgress) && !used
    if (match && !ready(book,match)) warnings.push('Preparation Todos are still open.')
    if (match?.requiredMinutes && remainingMinutes(book,match))
      warnings.push('The promised time is not yet fulfilled.')
    const conflict=!!(p.date && p.start && p.end && conflicts(book,interval(p.date,p.start,p.end)))
    if (p.kind==='tasks' && p.start && !p.end) warnings.push('Choose an end time to add a block.')
    let alternative=null
    if (conflict) {
      warnings.push('The original time is occupied. Choose another interval or leave Timeline off.')
      if (p.kind==='tasks' && p.minutes) {
        const later=freeSlot(book,p.date,p.minutes,Math.max(now,stamp(p.date,p.start)))
        if (later) alternative={start:clock(later.start),end:clock(later.end)}
      }
    }
    const matchIds=p.kind==='dones' ? matches.map(t=>t.id) : []
    if (matchIds.length>1) warnings.push('Choose which Todo to complete or log a separate Done.')
    else if (matches.length && !match) warnings.push('A similar Todo is already open.')
    let suggested=null
    if (p.minutes && !p.start && p.kind==='tasks' && !p.warnings.length) {
      const available=withoutPlaceholder(book,p.durationFor)
      suggested=suggestSlot(available,p.date,p.minutes,now)
      if (!suggested) warnings.push('No free daytime slot fits. You can choose a time.')
    }
    const start=suggested?clock(suggested.start):p.start
    const end=suggested?clock(suggested.end):p.end
    return {...p,text:match && match.progressReports?.length ? match.text:p.text,warnings,clear,conflict,part,used,start,end,alternative,suggestedDay:suggested?day(suggested.start):null,proposed:!!suggested,matchIds,matchId:match?.id||null,
      bookTime:!!(start && end && !conflict)}
  })
  const only=drafts.length===1 && drafts[0]
  const distinct=new Set(drafts.map(d=>key(d.text))).size===drafts.length
  const tasks=distinct && drafts.length>0 && drafts.every(d=>(d.kind==='tasks' || d.kind==='routines') && d.clear)
  const done=only && only.kind==='dones' && only.clear && !only.warnings.length &&
    (!only.minutes || only.bookTime)
  return {tokens,drafts,notes,question:!drafts.length && clarification(raw,created),automatic:!!(!entryId && (tasks || done))}
}

export function automaticDrafts(analysis,now) {
  if (analysis?.automatic) return analysis.drafts.map(d=>({...d,now,ghost:!d.progressFor && (d.proposed || (d.kind==='tasks' && !d.trip && !d.start))}))
}

// Domain operations for the reusable diary-to-record protocol.
function checkDraft(book,entryId,draft) {
  find(book,'entries',entryId)
  if (linked(book,entryId,draft.part)) throw Error('Already linked to this action.')
}
function draftItem(book,entryId,draft) {
  const {part,kind,text,matchId,durationFor}=draft
  if (kind==='routines') return createDiaryRoutine(book,entryId,draft)
  if (draft.progressFor) {
    const task=find(book,'tasks',draft.progressFor), report=percentReport(find(book,'entries',entryId).text)
    if (task.status!=='Open' || !report || report.percent!==draft.percent || activityKey(task.text)!==activityKey(report.name))
      throw Error('Check the Todo and progress report.')
    task.progressReports??=[]
    task.progressReports.push({entryId,percent:report.percent})
    task.progressReports.sort((a,b)=>find(book,'entries',a.entryId).created-find(book,'entries',b.entryId).created)
    delete task.diaryManaged
    if (task.progressReports.at(-1).percent===100 && !remainingMinutes(book,task) && ready(book,task)) {
      const done=complete(book,task.id,find(book,'entries',entryId).created)
      return done
    }
    return task
  }
  if (durationFor) {
    const task=find(book,'tasks',durationFor)
    if (kind!=='tasks' || !task.diaryManaged || task.text!==text || task.minutes || task.durationEntryId)
      throw Error('This Todo has changed. Reopen it to schedule.')
    book.blocks=withoutPlaceholder(book,task.id).blocks
    task.durationEntryId=entryId
    delete task.diaryManaged
    return task
  }
  if (matchId && kind==='dones') {
    const task=find(book,'tasks',matchId)
    if (key(task.text)!==key(text)) throw Error('The matching Todo changed. Check its title.')
    const item=complete(book,matchId,find(book,'entries',entryId).created)
    Object.assign(item,{reportId:entryId,part})
    return item
  }
  const item=write(book,kind,text,entryId,part)
  // The shared list operation prepends. A later clause belongs after its
  // earlier siblings, even when review or time placement runs out of order.
  if (kind==='tasks' && part>0) {
    const prior=book.tasks.findLastIndex(t=>t.entryId===entryId && t.part<part)
    if (prior>0) {
      book.tasks.shift()
      book.tasks.splice(prior,0,item)
    }
  }
  return item
}
function draftDetails(item,draft) {
  if (draft.kind==='routines' || draft.progressFor) return null
  const {bookTime,start,end,location}=draft
  if (draft.kind==='tasks') {
    if (draft.requiredMinutes) item.requiredMinutes=draft.requiredMinutes
    else delete item.requiredMinutes
  }
  delete item.waitingSlot
  if (draft.trip) item.trip=true
  if (draft.kind==='tasks' && draft.conflict && !bookTime && draft.start && draft.date && draft.minutes) item.conflict=true
  else delete item.conflict
  const date=draft.date ?? (bookTime ? draft.suggestedDay : null)
  const range=bookTime ? interval(date,start,end) : null
  const minutes=range && !draft.ghost ? (range.end-range.start)/60000 : draft.minutes
  if (minutes && minutes>=1440) throw Error('Choose an interval shorter than a day.')
  Object.assign(item,{plannedDay:draft.ghost ? draft.date : date||null,plannedTime:!bookTime && !draft.proposed && start || null,minutes,location})
  return range
}
function draftSchedule(book,item,{kind,ghost,now,locationGhost},range,id) {
  const taskId=kind==='tasks'?item.id:item.taskId
  const block=placeBlock(book,{id,taskId,text:item.text,...range},now ?? Date.now(),ghost)
  if (ghost && locationGhost) block.locationGhost=locationGhost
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

function positionGhost(book,draft) {
  const span=propose(book,{...draft,plannedDay:draft.date},draft.now)
  draft.locationGhost=span?.locationGhost
  draft.bookTime=!!span
  if (span) Object.assign(draft,{proposed:true,start:clock(span.start),end:clock(span.end),suggestedDay:day(span.start)})
}

// Use the same draft workflow for each clause. Place stated intervals first.
// Check again against earlier clauses, including any ghosts they displaced.
export function captureDrafts(book,entryId,drafts) {
  const items=[]
  // Place known durations before placeholders, preserving order within each group.
  const priority=d=>!d.ghost ? 0 : d.minutes ? 1 : 2
  for (const draft of [...drafts].sort((a,b)=>priority(a)-priority(b))) {
    if (draft.progressFor) {items[draft.part]=applyDraft(book,entryId,draft);continue}
    if (draft.ghost) {
      positionGhost(withoutPlaceholder(book,draft.durationFor),draft)
    } else if (draft.bookTime && conflicts(book,interval(draft.date,draft.start,draft.end))) {
      draft.bookTime=false
      draft.conflict=true
    }
    const item=applyDraft(book,entryId,draft)
    if (draft.conflict && draft.kind==='tasks' && draft.minutes) {
      suggest(book,item,draft.now)
    }
    if (draft.ghost && !draft.bookTime) item.waitingSlot=true
    if (!draft.durationFor) item.created=draft.now
    if (draft.kind==='tasks' && !draft.durationFor && drafts.length===1) item.diaryManaged=true
    items[draft.part]=item
  }
  return items
}

// Only an untouched, single automatic plan can follow a wording change.
// Never replay a session, overwrite a manual correction or guess a new match.
export function revise(book,kind,id,text,now) {
  if (kind!=='entries') return
  const entry=find(book,'entries',id)
  if (text===entry.text) return
  const items=links(book,id)
  if (!items.length) return
  const task=items[0], blocks=book.blocks.filter(b=>b.taskId===task.id)
  if (items.length!==1 || !task.diaryManaged || task.status!=='Open' ||
      blocks.length>1 || blocks[0]?.session || blocks[0]?.end<=now) return 'kept'
  const rest={...book,tasks:book.tasks.filter(t=>t!==task),blocks:book.blocks.filter(b=>b.taskId!==task.id)}
  let analysis
  try { analysis=prepare(rest,text,entry.created,null,now) } catch { return 'kept' }
  if (!analysis.automatic || analysis.drafts.length!==1 || analysis.drafts[0].kind!=='tasks' || analysis.drafts[0].durationFor) return 'kept'
  const [draft]=automaticDrafts(analysis,now)
  if (draft.ghost) positionGhost(rest,draft)
  rename(book,'tasks',task.id,draft.text)
  task.diaryManaged=true
  const range=draftDetails(task,draft)
  if (range) draftSchedule(book,task,draft,range,blocks[0]?.id)
  else {
    if (blocks.length) del(book.blocks,'id',blocks[0].id)
    if (draft.ghost || task.conflict) task.waitingSlot=true
  }
  return range ? 'scheduled' : 'updated'
}

