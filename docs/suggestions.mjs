import {find,write} from './model.mjs'
import {shelf} from './lists.mjs'
import {add,makeRecord,id} from './primitives.mjs'
import {normalizeTags} from './tags.mjs'

// Per-rule, per-source identity persists across restarts and reopen/recomplete.
// A recorded suggestion is neither a plan nor a Done.
export const workoutBathTag='after-workout-bathe'
export function available(book,suggestion) {
  const source=book[suggestion.sourceKind]?.find(r=>r.id===suggestion.sourceId)
  return suggestion.state==='Pending' && !!source &&
    (suggestion.requiredStatus==null || source.status===suggestion.requiredStatus)
}
export function pendingSuggestions(book) {
  return book.suggestions.filter(s=>available(book,s))
}
export function offer(book,{ruleId,sourceKind,sourceId,text,requiredStatus},now) {
  const source=find(book,sourceKind,sourceId)
  if (requiredStatus!=null && source.status!==requiredStatus) return
  const previous=book.suggestions.find(s=>s.ruleId===ruleId && s.sourceKind===sourceKind && s.sourceId===sourceId)
  if (previous) return previous
  return add(shelf(book,'suggestions'),makeRecord(text,{
    ruleId,sourceKind,sourceId,sourceText:source.text,requiredStatus:requiredStatus??null,state:'Pending'
  },id(),now))
}

export function answerSuggestion(book,{id:identifier,accept},now) {
  const suggestion=find(book,'suggestions',identifier)
  if (!available(book,suggestion)) throw Error('This suggestion is no longer available.')
  if (typeof accept!=='boolean') throw Error('Choose Accept or Dismiss.')
  if (!accept) {suggestion.state='Dismissed';return suggestion}
  const task=write(book,'tasks',suggestion.text)
  task.created=now
  task.suggestionId=suggestion.id
  suggestion.acceptedTaskId=task.id
  suggestion.state='Accepted'
  return suggestion
}

// Explicit migration only. Stop the independent starter's recurrence, retain
// existing copies and completed history, and opt in open workout occurrences.
export function enableWorkoutBath(book) {
  const workout=book.routines.find(r=>r.presetKey==='workout')
  if (!workout) throw Error('Install the workout starter first.')
  workout.tags=normalizeTags([...(workout.tags||[]),workoutBathTag])
  for (const task of book.tasks)
    if (task.routineId===workout.id && task.status==='Open') task.tags=normalizeTags([...(task.tags||[]),workoutBathTag])
  const bath=book.routines.find(r=>r.presetKey==='bath')
  if (bath) bath.paused=true
  return workout
}
