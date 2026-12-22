import activities from './activities.mjs'
import {day,stamp,shift,ghostMinutes} from './model.mjs'

const clean=s=>s?.toLowerCase().trim().replace(/^the /,'').replaceAll('_',' ')
const hints=new Map(Object.values(activities).flatMap(a=>a.phrases.map(p=>[p,a.usual_place])))
export function placeFor(task) {
  if (!task || task.trip) return
  const place=clean(task.location || hints.get(clean(task.text)))
  if (place && place!=='any') return place
}

// A location is a parallel interval. Use independent confirmed days at the
// same local hour and weekday. Never promote a prediction to an observation.
function regularities(book) {
  const hours=new Map()
  for (const {session:s} of book.blocks) {
    if (!s?.confirmed || !s.location.trim()) continue
    for (let t=s.start;t<s.end;) {
      const d=new Date(t), key=d.getDay()*24+d.getHours()
      if (!hours.has(key)) hours.set(key,new Map())
      hours.get(key).set(day(t),clean(s.location))
      t+=(60-d.getMinutes())*60000-d.getSeconds()*1000-d.getMilliseconds()
    }
  }
  if (!hours.size) return null
  return t=>{
    const d=new Date(t)
    const days=hours.get(d.getDay()*24+d.getHours())
    if (!days || days.size<2) return
    const counts=new Map()
    for (const p of days.values()) counts.set(p,(counts.get(p)||0)+1)
    return [...counts].find(([,n])=>n>days.size/2)?.[0]
  }
}

export function locatedSlot(book,task,now,search) {
  const fallback=search(book,task.plannedDay,task.minutes,now)
  const place=placeFor(task)
  if (!place || !fallback) return fallback
  const predict=regularities(book)
  if (!predict) return {...fallback,locationGhost:{place,provisional:true}}
  let provisional
  const size=(task.minutes??ghostMinutes)*60000
  for(let i=0;i<(task.plannedDay?1:7);i++) {
    const date=shift(day(fallback.start),i)
    if (!task.plannedDay && date>shift(day(now),6)) break
    const limit=stamp(date,'21:00')
    for(let t=i?stamp(date,'09:00'):fallback.start;t+size<=limit;t+=900000) {
      const slot=search(book,date,task.minutes,t)
      if (!slot) break
      t=slot.start
      const places=[]
      for(let at=t;at<slot.end;at+=(60-new Date(at).getMinutes())*60000) places.push(predict(at))
      if (places.some(p=>p && p!==place)) continue
      const uncertain=places.includes(undefined)
      const candidate={...slot,locationGhost:{place,provisional:uncertain}}
      if (!uncertain) return candidate
      provisional??=candidate
    }
  }
  return provisional || null
}
