// Progress is a user report, not an inferred accomplishment. Normalize only
// exact activity phrases (including a leading gerund), never fuzzy matches.
import {lookupVerb} from './english.mjs'
export function activityKey(text) {
  text=text.trim().toLowerCase().replace(/^(?:the )/,'').replace(/[.!]+$/,'').replace(/\s+/g,' ')
  const word=text.match(/^[a-z]+\b/)?.[0], verb=word && lookupVerb(word)
  return verb?.form==='ongoing' ? verb.lemma+text.slice(word.length) : text
}
export function percentReport(text) {
  const match=text.trim().replaceAll('’',"'").match(/^i (?:have |just )?(?:did|completed|finished) (\d{1,3}(?:\.\d+)?)\s*(?:%|percent) (?:of )?(.+?)[.!]?$/i)
  if (!match || /[?!;,"“”]|\b(?:and|or|but|if|not|maybe|probably|almost|nearly)\b/i.test(match[2])) return null
  const percent=Number(match[1])
  if (!(percent>=0 && percent<=100)) return null
  return {percent,name:match[2]}
}
export function progressLike(text) {
  return /\b(?:\d+(?:\.\d+)?\s*(?:%|percent\b)|half of|part of|some of)\b|\d\s*%/i.test(text)
}
export function workedMs(book,taskId) {
  return book.blocks.filter(b=>b.taskId===taskId && b.session?.confirmed).reduce((sum,{session:s})=>
    sum+s.end-s.start-s.breaks.reduce((ms,b)=>ms+(b.end??s.end)-b.start,0),0)
}
export function remainingMinutes(book,task) {
  return task.requiredMinutes ? Math.max(0,Math.ceil((task.requiredMinutes*60000-workedMs(book,task.id))/60000)) : 0
}
