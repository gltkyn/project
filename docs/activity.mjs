// Only foreground intervals have duration. A browser visit is a point in time.
import {segments} from './librarian.mjs'

function instant(value) {
  if (typeof value==='number' && Number.isSafeInteger(value) && value>=1e11 && value<1e13) return value
  if (typeof value==='string' && /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(value)) return Date.parse(value)
  return NaN
}

export function observations(data, from, until) {
  const visits=data?.browser ?? data?.['Browser History'] ?? []
  const apps=data?.apps ?? []
  if (!Array.isArray(visits) || !Array.isArray(apps) || !(visits.length+apps.length))
    throw Error('Expected browser or apps records.')
  const result=new Map()
  function add(device,label,start,end=null) {
    if (typeof device!=='string' || !device.trim() || typeof label!=='string' || !label.trim() ||
        !Number.isFinite(start) || (end!==null && !(end>start)))
      throw Error('Check device, activity and timestamps.')
    if (start>=until || (end===null ? start<from : end<=from)) return
    const key=JSON.stringify([device,label,start,end])
    result.set(key,{device,label,start:Math.max(from,start),end:end===null?null:Math.min(until,end)})
  }
  for (const v of visits) {
    const url=new URL(v.url)
    if (!['http:','https:'].includes(url.protocol)) continue
    add(v.device ?? 'Browser',url.hostname,instant(v.time_usec==null?v.at:Math.floor(v.time_usec/1000)))
  }
  for (const a of apps) add(a.device,a.app,instant(a.start),instant(a.end))
  return [...result.values()].sort((a,b)=>a.start-b.start)
}

export function assess(rows,blocks) {
  const actual=blocks.flatMap(b=>b.session?.confirmed
    ? segments(b.session).filter(p=>!p.rest).map(p=>({...p,text:b.text})) : [])
  return rows.map(r=>({...r,answer:'unknown',context:actual.filter(p=>
    p.start<(r.end ?? r.start+1) && p.end>r.start).map(p=>p.text)}))
}

export function summary(rows) {
  let total=0, last=-Infinity, visits=0
  const apps=new Set(), sites=new Set()
  for (const r of rows.filter(r=>r.answer==='mine').sort((a,b)=>a.start-b.start)) {
    if (r.end===null) { visits++; sites.add(r.label); continue }
    apps.add(r.label)
    total+=Math.max(0,r.end-Math.max(last,r.start))
    last=Math.max(last,r.end)
  }
  return {total,visits,apps:[...apps],sites:[...sites]}
}
