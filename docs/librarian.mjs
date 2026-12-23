// Mobile Librarian. The plan lives on the block. Its session is a separate
// account of elapsed time. A running clock never has to write to storage.
import {complete, find, write, validSession, occupied, stopSession} from './model.mjs'

const activityName=text=>text.toLowerCase().trim()
  .replace(/^(?:bath|bathe|bathing|taking a bath|take a bath|have a bath)$/,'bathe')
  .replace(/^(work|read|cook|walk|study|clean|writ|bak)ing( |$)/,(_,v,end)=>v+(['writ','bak'].includes(v)?'e':'')+end)
const early = 15 * 60000
const cues = new Map([
  ['i started','start'], ['started','start'],
  ['a break','pause'], ['break','pause'],
  ['over','resume'], ['break over','resume'], ['i resumed','resume'],
  ['i finished','finish'], ['finished','finish']
])
export function cue(text) {
  if (/^i started [^.!?]+[.!]?$/i.test(text.trim())) return 'start'
  return cues.get(text.trim().toLowerCase().replace(/[.!]+$/,'').replace(/\s+/g,' '))
}

export function pending(book,now) {
  return book.blocks.filter(b=>b.session && !b.session.confirmed && b.session.end<=now)
    .sort((a,b)=>a.session.end-b.session.end)
}

export function running(book,now) {
  return book.blocks.find(b=>b.session && !b.session.confirmed &&
    b.session.start<=now && now<b.session.end)
}

// Called in the same transaction as the verbatim entry. Invalid transitions
// leave the diary intact and never become standalone tasks or accomplishments.
export function observe(book,entry,selectedId=null) {
  const at=entry.created, event=cue(entry.text)
  if (!event) return
  const active=running(book,at)
  if (event==='start') {
    if (active) return
    const name=entry.text.trim().toLowerCase().replace(/[.!]+$/,'').replace(/^(?:i )?started\s*/,'')
    const candidates=book.blocks.filter(b=>(!selectedId || b.id===selectedId) && !b.session && !b.doneId &&
      b.end>at && (name ? activityName(b.text)===activityName(name) && b.start<=at+86400000 : b.start<=at+early) && (!b.taskId || find(book,'tasks',b.taskId).status==='Open'))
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
  if (event==='pause' && !paused) s.breaks.push({start:at,end:null})
  else if (event==='resume' && paused) last.end=at
  else if (event==='finish') stopSession(s,at)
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
  if (!s || s.confirmed || (answer && s.end>now)) throw Error('This session is not awaiting review.')
  if (!answer) {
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
  if (block.taskId) {
    if (find(book,'tasks',block.taskId).status==='Open') complete(book,block.taskId)
  } else block.doneId=write(book,'dones',block.text).id
  confirmed.location=location.trim()
  block.session=confirmed
}

