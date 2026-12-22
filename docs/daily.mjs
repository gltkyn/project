import {day,write,find} from './model.mjs'
import {normalizeTags} from './tags.mjs'
import {add,makeRecord,id} from './primitives.mjs'
import {suggest} from './answers.mjs'

export function due(routine,now) {
  return !routine.paused && routine.lastDay<day(now) &&
    routine.weekdays.includes(new Date(now).getDay())
}

// Keep the date on the template. Removing or completing a copy must never
// reissue it, even if the clock moves back across midnight.
export function generate(book,now) {
  const copies=[]
  for (const r of book.routines) {
    if (!due(r,now)) continue
    const task=write(book,'tasks',r.text)
    Object.assign(task,{created:now,plannedDay:day(now),routineId:r.id,tags:[...r.tags]})
    if (r.minutes) task.minutes=r.minutes
    if (r.location) task.location=r.location
    suggest(book,task,now)
    r.lastDay=task.plannedDay
    copies.push(task)
  }
  return copies
}

export function repeatAfter(book,task,now) {
  const dates=[day(now),task.plannedDay || '']
  for (const b of book.blocks) if (b.taskId===task.id) dates.push(day(b.start))
  return dates.sort().at(-1)
}

export function saveRoutine(book,input,now) {
  const text=input.text.trim()
  const {minutes,weekdays,paused}=input
  if (!text) throw Error('Give the routine a name.')
  if (!Array.isArray(weekdays) || !weekdays.length ||
      !weekdays.every(n=>Number.isInteger(n) && n>=0 && n<7))
    throw Error('Choose at least one day.')
  if (minutes!=null && !(Number.isInteger(minutes) && minutes>0 && minutes<1440))
    throw Error('Choose a duration from 1 to 1439 minutes.')
  const fields={text,weekdays:[...new Set(weekdays)],minutes:minutes??null,location:input.location?.trim()||'',
    tags:normalizeTags(input.tags??[]),paused:paused===true}
  if (input.id) Object.assign(find(book,'routines',input.id),fields)
  else {
    const source=input.sourceId && find(book,'tasks',input.sourceId)
    if (source && (source.routineId || source.status!=='Open' || source.trip))
      throw Error('Reopen the Todo to check its routine.')
    const lastDay=source ? repeatAfter(book,source,now) : ''
    const routine=add(book.routines,makeRecord(text,{...fields,lastDay},id(),now))
    if (source) source.routineId=routine.id
  }
  return generate(book,now)
}
