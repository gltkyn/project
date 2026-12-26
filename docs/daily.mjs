import {workoutBathTag} from './suggestions.mjs'
import {day,shift,write,find,linked} from './model.mjs'
import {normalizeTags} from './tags.mjs'
import {add,makeRecord,id} from './primitives.mjs'
import {suggest} from './answers.mjs'

export const limits=Object.freeze({occurrences:7,horizonDays:14})
const elapsedDays=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000
const validDay=value=>typeof value==='string' && /^\d{4}-\d\d-\d\d$/.test(value) && day(new Date(value+'T12:00'))===value

export function upcoming(routine,now) {
  const today=day(now), dates=[]
  const interval=routine.everyDays
  for (let offset=0;offset<=limits.horizonDays && dates.length<limits.occurrences;offset++) {
    const date=shift(today,offset)
    if (routine.anchorDay && date<routine.anchorDay) continue
    if (interval ? elapsedDays(date,routine.anchorDay)%interval===0 :
        routine.weekdays.includes(new Date(date+'T12:00').getDay())) dates.push(date)
  }
  return dates
}

// The cursor is an issuance watermark, not the user's completion date.
// Deleted, completed or rescheduled copies cannot cause a duplicate.
export function plannedDates(book,routine,now) {
  if (routine.paused) return []
  const today=day(now)
  const issued=book.tasks.filter(t=>t.routineId===routine.id &&
    (t.routineDay || t.plannedDay || day(t.created))>=today)
  const capacity=Math.max(0,limits.occurrences-issued.length)
  return upcoming(routine,now).filter(date=>date>routine.lastDay).slice(0,capacity)
}
export function due(book,routine,now) {
  return plannedDates(book,routine,now).length>0
}

export function generate(book,now) {
  const copies=[]
  // Work in chronological order so nearer occurrences reserve slots first.
  const jobs=book.routines.flatMap(r=>plannedDates(book,r,now).map(date=>({r,date})))
  jobs.sort((a,b)=>a.date.localeCompare(b.date))
  for (const {r,date} of jobs) {
    const task=write(book,'tasks',r.text)
    Object.assign(task,{created:now,plannedDay:date,routineDay:date,routineId:r.id,tags:[...r.tags]})
    if (r.minutes) task.minutes=r.minutes
    if (r.location) task.location=r.location
    if (r.suggestTime!==false) suggest(book,task,now)
    r.lastDay=date
    copies.push(task)
  }
  return copies
}

export function repeatAfter(book,task,now) {
  const dates=[day(now),task.plannedDay || '']
  for (const b of book.blocks) if (b.taskId===task.id) dates.push(day(b.start))
  return dates.sort().at(-1)
}

function storeRoutine(book,input,now) {
  const text=input.text.trim()
  const {minutes,weekdays,paused,everyDays}=input
  if (!text) throw Error('Give the Daily a name.')
  if (!Array.isArray(weekdays) || !weekdays.length ||
      !weekdays.every(n=>Number.isInteger(n) && n>=0 && n<7))
    throw Error('Choose at least one day.')
  if (everyDays!=null && !(Number.isInteger(everyDays) && everyDays>=1 && everyDays<=3650))
    throw Error('Choose an interval from 1 to 3650 days.')
  if (minutes!=null && !(Number.isInteger(minutes) && minutes>0 && minutes<1440))
    throw Error('Choose a duration from 1 to 1439 minutes.')
  if (input.anchorDay!=null && !validDay(input.anchorDay)) throw Error('Choose a valid starting date.')
  if (input.suggestTime!=null && typeof input.suggestTime!=='boolean') throw Error('Invalid time suggestion option.')
  const previous=input.id && find(book,'routines',input.id)
  const source=input.sourceId && find(book,'tasks',input.sourceId)
  if (source && (source.routineId || source.status!=='Open' || source.trip))
    throw Error('Reopen the Todo to check its Daily.')
  const lastDay=source ? repeatAfter(book,source,now) : ''
  const fields={text,weekdays:[...new Set(weekdays)],minutes:minutes??null,location:input.location?.trim()||'',
    tags:normalizeTags(input.tags??[]),paused:paused===true,everyDays:everyDays??null,
    anchorDay:input.anchorDay || previous?.anchorDay || (source ? lastDay : day(now)),
    suggestTime:input.suggestTime??previous?.suggestTime??true}
  if (previous) return Object.assign(previous,fields)
  const routine=add(book.routines,makeRecord(text,{...fields,lastDay},id(),now))
  if (source) Object.assign(source,{routineId:routine.id,routineDay:lastDay})
  return routine
}
// Diary actions use the same validation and projection as the Daily editor.
export function createDiaryRoutine(book,entryId,draft) {
  const entry=find(book,'entries',entryId)
  if (linked(book,entryId,draft.part)) throw Error('Already linked to this action.')
  if (!draft.recurrence) throw Error('Choose a recurrence.')
  const now=draft.now ?? Date.now()
  const routine=storeRoutine(book,{...draft.recurrence,text:draft.text,minutes:draft.minutes,
    location:draft.location,suggestTime:draft.suggestTime,tags:draft.tags,paused:draft.paused},now)
  Object.assign(routine,{entryId:entry.id,part:draft.part})
  generate(book,now)
  return routine
}
export function saveRoutine(book,input,now) {
  storeRoutine(book,input,now)
  return generate(book,now)
}

export const starterRoutines=Object.freeze([
  ['fajr','Fajr prayer',1],['dhuhr','Dhuhr prayer',1],['asr','Asr prayer',1],
  ['maghrib','Maghrib prayer',1],['isha','Isha prayer',1],
  ['water','Drink 2 liters of water',1],['workout','Work out',3],
  ['clean','Clean the house',2],
  ['brush-am','Brush teeth (morning)',1],['brush-pm','Brush teeth (evening)',1]
].map(([key,text,everyDays])=>Object.freeze({key,text,everyDays})))
export function installStarter(book,now) {
  for (const preset of starterRoutines) {
    if (book.routines.some(r=>r.presetKey===preset.key || r.text.trim().toLowerCase()===preset.text.toLowerCase())) continue
    const r=storeRoutine(book,{...preset,weekdays:[0,1,2,3,4,5,6],suggestTime:false,tags:preset.key==='workout'?[workoutBathTag]:[]},now)
    r.presetKey=preset.key
  }
  return generate(book,now)
}
