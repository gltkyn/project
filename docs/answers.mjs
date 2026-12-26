import {ready} from './readiness.mjs'
import {find,stamp,day,occupied} from './model.mjs'
import {propose,placeBlock,conflicts} from './blocks.mjs'
import {followUpMinutes} from './when.mjs'

export function waiting(book) {
  return book.tasks.filter(t=>t.status==='Open' && !t.minutes &&
    !book.blocks.some(b=>b.taskId===t.id && !b.ghost))
}
export function clarification(text,now) {
  const named=text.trim().match(/^(.+?) (will take|takes) (.+)$/i)
  if (!named) return
  const minutes=followUpMinutes('It takes '+named[3],now)
  if (minutes) return {minutes,subject:named[1]}
}
export function matches(text,task) {
  const words=s=>s.toLowerCase().match(/[\p{L}\d]+/gu)?.filter(w=>!['the','a','an','that','it','to','i','will','need'].includes(w)) || []
  const title=words(task.text)
  return words(text).some(w=>title.includes(w))
}

export function suggest(book,t,now) {
  if (!ready(book,t)) return
  let slot
  if (t.trip && t.entryId) {
    const work=book.tasks.find(x=>x.entryId===t.entryId && !x.trip && x.location && t.text==='Go to '+x.location && x.status==='Open')
    const b=work && book.blocks.find(x=>x.taskId===work.id)
    if (b && t.minutes) {
      const range={start:b.start-t.minutes*60000,end:b.start}
      if (range.start>=now && day(range.start)===day(range.end) &&
          !book.blocks.some(x=>occupied(x).start<range.end && occupied(x).end>range.start)) slot=range
    }
  } else if (!t.trip) slot=propose(book,t,now)
  if (!slot) {t.waitingSlot=true;return}
  delete t.waitingSlot
  const b=placeBlock(book,{taskId:t.id,text:t.text,...slot},now,true)
  if (slot.locationGhost) b.locationGhost=slot.locationGhost
  return b
}

export function answer(book,{id,entryId,minutes},now) {
  const task=waiting(book).find(t=>t.id===id)
  if (!task) throw Error('This Todo no longer needs a duration.')
  if (entryId) {
    const entry=find(book,'entries',entryId)
    if (!entry.question || entry.id===task.entryId) throw Error('This question has changed.')
    minutes=entry.question.minutes
    delete entry.question
    task.durationEntryId=entryId
  }
  if (!Number.isInteger(minutes) || minutes<1 || minutes>=1440) throw Error('Choose 1–1439 minutes.')
  delete task.diaryManaged
  task.minutes=minutes
  delete task.waitingSlot
  const prior=book.blocks.find(b=>b.taskId===id && b.ghost)
  if (prior) book.blocks=book.blocks.filter(b=>b!==prior)
  if (task.plannedDay && task.plannedTime) {
    const start=stamp(task.plannedDay,task.plannedTime),end=start+minutes*60000
    if (start>=now && day(start)===day(end) && !conflicts(book,{start,end}))
      return placeBlock(book,{taskId:id,text:task.text,start,end},now)
    task.conflict=conflicts(book,{start,end})
  }
  return suggest(book,task,now)
}
