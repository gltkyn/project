import {find,write} from './model.mjs'
import {suggest} from './answers.mjs'
import {ready,reaches} from './readiness.mjs'

// Only proposals are removed. Confirmed work and explicitly booked time
// are protected; the start/completion gates explain the unresolved prep.
function reconcileTask(book,task,now) {
  if (task.status!=='Open') return
  if (!ready(book,task)) {
    book.blocks=book.blocks.filter(b=>b.taskId!==task.id || !b.ghost)
    delete task.waitingSlot
    return
  }
  if (task.minutes && !book.blocks.some(b=>b.taskId===task.id && !b.session?.confirmed && (b.session || b.end>now))) {
    suggest(book,task,now)
  }
}

export function addPreparation(book,{taskId,prerequisiteId,text},now) {
  const task=find(book,'tasks',taskId)
  if (task.status!=='Open') throw Error('Choose an open Todo.')
  if (book.blocks.some(b=>b.taskId===taskId && b.session && !b.session.confirmed))
    throw Error('Finish or review the current session before changing preparation.')
  if (prerequisiteId && text) throw Error('Choose one prerequisite.')
  let prep
  if (prerequisiteId) {
    prep=find(book,'tasks',prerequisiteId)
    if (reaches(book,prep.id,task.id)) throw Error('Preparation cannot depend on itself.')
  } else {
    if (typeof text!=='string' || !text.trim()) throw Error('Write the preparation Todo.')
    prep=write(book,'tasks',text)
    prep.created=now
  }
  if (task.prerequisiteIds?.includes(prep.id)) throw Error('This preparation is already linked.')
  task.prerequisiteIds=[...(task.prerequisiteIds||[]),prep.id]
  delete task.diaryManaged
  reconcileTask(book,task,now)
  return prep
}

export function removePreparation(book,{taskId,prerequisiteId},now) {
  const task=find(book,'tasks',taskId)
  if (!task.prerequisiteIds?.includes(prerequisiteId)) throw Error('Preparation changed.')
  task.prerequisiteIds=task.prerequisiteIds.filter(id=>id!==prerequisiteId)
  if (!task.prerequisiteIds.length) delete task.prerequisiteIds
  reconcileTask(book,task,now)
  return task
}

// Same operation handles both completion and reopening. Repeated invocations
// are harmless; the actual IDs and current eligibility are authoritative.
export function reconcilePreparation(book,{sourceId},now) {
  for (const task of book.tasks)
    if (task.prerequisiteIds?.includes(sourceId)) reconcileTask(book,task,now)
}
