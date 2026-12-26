import {ready} from './readiness.mjs'
import {placeBlock,propose,conflicts} from './blocks.mjs'
import {activityKey,remainingMinutes} from './progress.mjs'
import {suggest} from './answers.mjs'
// Mobile Librarian. The plan lives on the block. Its session is a separate
// account of elapsed time. A running clock never has to write to storage.
import {complete, find, write, remove, validSession, occupied, stopSession} from './model.mjs'

const activityName=text=>activityKey(text).replace(/^(?:bath|bathe|bathing|taking a bath|take a bath|have a bath)$/,'bathe')
const early = 15 * 60000
const cues = new Map([
  ['i started','start'], ['started','start'],
  ['a break','pause'], ['break','pause'],
  ['over','resume'], ['break over','resume'], ['i resumed','resume'],
  ['i finished','finish'], ['finished','finish'], ['i am done','finish'], ["i'm done",'finish'], ['i am finished','finish']
])
const clean = text=>text.trim().replace(/[.!]+$/,'').replace(/\s+/g,' ')
const namedStart = text=>clean(text).match(/^(?:i (?:just )?)?started (.+)$/i)?.[1]
const whileName = text=>clean(text).match(/^(?:i am|i'm) (?:still )?([a-z]+ing(?: .+)?)$/i)?.[1]
function sameActivity(a,b) {
  const left=activityName(a), right=activityName(b)
  // Allow a general description to acquire a more specific object, but do
  // not treat two different explicit objects as the same activity.
  return left===right || left.startsWith(right+' ') || right.startsWith(left+' ')
}
export function cue(text,book,at) {
  if (/[?;,"“”]/.test(text) || /[.!].+/.test(clean(text)) ||
      /\b(?:not|never|if|unless|maybe|probably|tomorrow|yesterday|last night|next week|ago|will|would|might)\b/i.test(text)) return
  if (namedStart(text)) return 'start'
  const exact=cues.get(clean(text).toLowerCase())
  if (exact) return exact
  const name=whileName(text)
  // A progressive statement is evidence *during* a matching active
  // activity, not evidence for a start or for an unknown earlier duration.
  const active=book && running(book,at)
  if (name && active && sameActivity(name,active.text)) return 'while'
  const finish=clean(text).match(/^i (?:just |have )?(?:finished|completed) (.+)$/i)?.[1]
  if (finish && active && sameActivity(finish,active.text)) return 'finish'
}

export function pending(book,now) {
  return book.blocks.filter(b=>b.session && !b.session.confirmed && !b.session.openEnded && b.session.end<=now)
    .sort((a,b)=>a.session.end-b.session.end)
}

export function running(book,now) {
  return book.blocks.find(b=>b.session && !b.session.confirmed &&
    b.session.start<=now && (b.session.openEnded || now<b.session.end))
}

// Called in the same transaction as the verbatim entry. Invalid transitions
// leave the diary intact and never become standalone tasks or accomplishments.
export function observe(book,entry,selectedId=null) {
  const at=entry.created, event=cue(entry.text,book,entry.created)
  if (!event) return
  const active=running(book,at)
  if (event==='start') {
    if (active) return
    const name=namedStart(entry.text) || ''
    const candidates=book.blocks.filter(b=>(!selectedId || b.id===selectedId) && !b.session && !b.doneId &&
      b.end>at && (name ? activityName(b.text)===activityName(name) && b.start<=at+86400000 : b.start<=at+early) && (!b.taskId || (find(book,'tasks',b.taskId).status==='Open' && ready(book,find(book,'tasks',b.taskId)))))
    if (!candidates.length && name && !selectedId) {
      if (conflicts(book,{start:at,end:at+1})) return
      const block=placeBlock(book,{text:name,start:at,end:at+1,taskId:null},at)
      block.session={start:at,end:at+1,reservedUntil:at+1,breaks:[],location:'',confirmed:false,openEnded:true}
      return block
    }
    if (candidates.length!==1) return
    const block=candidates[0]
    const end=block.end-Math.max(0,block.start-at)
    if (book.blocks.some(b=>b!==block && occupied(b).start<end && occupied(b).end>at)) return
    // Starting work accepts this interval. A running session cannot wander.
    delete block.ghost
    delete block.locationGhost
    if (block.taskId) {
      const task=find(book,'tasks',block.taskId)
      delete task.diaryManaged
      delete task.conflict
    }
    block.session={start:at,end,reservedUntil:end,breaks:[],location:'',confirmed:false}
    return block
  }
  if (!active) return
  const s=active.session, last=s.breaks.at(-1)
  const paused=last && last.end===null
  if (at<=(last?.end ?? last?.start ?? s.start)) return
  if (s.openEnded) {
    if (at<s.end || (event==='while' && paused) ||
        (event==='pause' && paused) || (event==='resume' && !paused)) return
    if (!['while','pause','resume','finish'].includes(event)) return
    const end=event==='finish'?at:at+1
    const overlaps=b=>b!==active && occupied(b).start<end && occupied(b).end>s.start
    // A ghost is a suggestion, not reality. A confirmed or planned interval
    // is protected: do not invent a resolution when two accounts collide.
    if (book.blocks.some(b=>!b.ghost && overlaps(b))) return
    const displaced=book.blocks.filter(b=>b.ghost && overlaps(b))
    book.blocks=book.blocks.filter(b=>!displaced.includes(b))
    active.end=s.end=s.reservedUntil=end
    for (const b of displaced) {
      const task=find(book,'tasks',b.taskId)
      const slot=!task.trip && propose(book,task,at)
      if (slot) {delete b.locationGhost;book.blocks.push(Object.assign(b,slot))}
      else task.waitingSlot=true
    }
    if (event==='pause') s.breaks.push({start:at,end:null})
    if (event==='resume') last.end=at
    if (event==='finish') {
      delete s.openEnded
      // Both boundaries have been supplied directly by the user.
      reviewSession(book,active.id,at,s)
    }
    return active
  }
  if (event==='while' && !paused) return active
  if (event==='pause' && !paused) s.breaks.push({start:at,end:null})
  else if (event==='resume' && paused) last.end=at
  else if (event==='finish') {
    if (!stopSession(s,at)) return
    // A named, explicit finish supplies task completion evidence independently
    // of the amount of time confirmed. Generic finish merely ends the session.
    if (entry.id && active.taskId && /^i (?:just |have )?(?:finished|completed) /i.test(clean(entry.text))) {
      const task=find(book,'tasks',active.taskId)
      if (task.progressReports?.length) task.progressReports.push({entryId:entry.id,percent:100})
    }
  }
  else return
  return active
}

// Buttons use the same transitions as Diary, without writing synthetic entries.
export function controlSession(book,id,command,at) {
  if (!id || !['start','finish'].includes(command)) throw Error('Choose a session.')
  if (command==='finish' && running(book,at)?.id!==id) throw Error('This session is no longer running.')
  const block=observe(book,{text:command==='start'?'I started':'I finished',created:at},id)
  if (!block) throw Error('Check the time and other active blocks.')
  return block
}

// Half-open intervals. In particular, a break still open at review runs
// through the end, without inventing a return to work.
export function segments(s,until=s.end) {
  const end=Math.min(until,s.end), parts=[]
  let cursor=s.start
  function add(to,rest) {
    const stop=Math.min(to,end)
    if (stop>cursor) parts.push({start:cursor,end:stop,rest})
    cursor=stop
  }
  for (const pause of s.breaks) {
    add(pause.start,false)
    add(pause.end ?? end,true)
  }
  add(end,false)
  return parts
}

export function reviewSession(book,id,now,answer) {
  const block=find(book,'blocks',id)
  const s=block.session
  if (!s || s.confirmed || (answer && (s.openEnded || s.end>now))) throw Error('This session is not awaiting review.')
  if (!answer) {
    if (s.openEnded) return remove(book,'blocks',id,now)
    if (book.blocks.some(b=>b!==block && occupied(b).start<block.end && occupied(b).end>block.start))
      throw Error('The old plan is occupied. Move the other block before discarding.')
    for (const entry of book.entries) if (entry.blockId===id) delete entry.blockId
    delete block.session
    return
  }
  const {start,end,breaks,location}=answer
  const confirmed={start,end,breaks,location,confirmed:true}
  if (end>now || !validSession(confirmed))
    throw Error('Check the session and break times. Use elapsed time only.')
  if (book.blocks.some(b=>b!==block && occupied(b).start<end && occupied(b).end>start))
    throw Error('Another block occupies this time. Adjust the times first.')
  confirmed.location=location.trim()
  block.session=confirmed
  if (block.taskId) {
    const task=find(book,'tasks',block.taskId)
    if (task.status==='Open') {
      const remaining=remainingMinutes(book,task)
      if (remaining) {
        // Keep the original commitment separately, and schedule only the remainder.
        task.minutes=remaining
        task.plannedDay=null
        task.plannedTime=null
        book.blocks=book.blocks.filter(b=>b.taskId!==task.id || !b.ghost)
        delete task.conflict
        suggest(book,task,now)
      } else if (ready(book,task) && (!task.progressReports?.length || task.progressReports.at(-1).percent===100)) complete(book,task.id)
    }
  } else block.doneId=write(book,'dones',block.text).id
}

