import {day,shift,stamp,occupied,write} from './model.mjs'
import {placeBlock} from './blocks.mjs'

// Local midnights can be 23 or 25 hours apart. Suggestions are movable.
export function gaps(book,date,now) {
  let cursor=stamp(date,'00:00')
  const limit=Math.min(stamp(shift(date,1),'00:00'),Math.floor(now/60000)*60000)
  const result=[]
  function offer(end) {
    const start=Math.ceil(cursor/60000)*60000
    end=Math.floor(Math.min(end,limit)/60000)*60000
    if (end>start) result.push({start,end})
  }
  const spans=book.blocks.filter(b=>!b.ghost).map(occupied).sort((a,b)=>a.start-b.start)
  for (const span of spans) {
    if (cursor>=limit) break
    if (span.end<=cursor) continue
    offer(span.start)
    cursor=span.end
  }
  offer(limit)
  return result
}

export function fillGap(book,{text,start,end},now) {
  if (![start,end].every(t=>Number.isSafeInteger(t) && t%60000===0) || start>=end ||
      !gaps(book,day(start),now).some(g=>g.start<=start && end<=g.end))
    throw Error('Choose elapsed time within one open space.')
  const entry=write(book,'entries',text)
  entry.created=now
  const done=write(book,'dones',text,entry.id)
  Object.assign(done,{created:now,plannedDay:day(start)})
  const block=placeBlock(book,{text,start,end,taskId:null},now)
  block.doneId=done.id
  return entry
}

// Build a graph from live references. A shared title never creates an edge.
export function skyGraph(book) {
  const nodes=new Map(), edges=[]
  for (const kind of ['entries','tasks','blocks','dones'])
    for (const record of book[kind]) nodes.set(record.id,{kind,record,links:[]})
  function join(a,b) {
    if (!nodes.has(a) || !nodes.has(b)) return
    nodes.get(a).links.push(b)
    nodes.get(b).links.push(a)
    edges.push([a,b])
  }
  const completed=new Map()
  for (const t of book.tasks) {
    join(t.entryId,t.id)
    join(t.durationEntryId,t.id)
    for (const report of t.progressReports||[]) join(report.entryId,t.id)
  }
  for (const d of book.dones) {
    if (d.taskId) completed.set(d.taskId,d.id)
    else join(d.entryId,d.id)
    join(d.reportId,d.id)
  }
  const scheduled=new Set()
  for (const b of book.blocks) {
    join(b.taskId,b.id)
    join(b.id,b.doneId || completed.get(b.taskId))
    scheduled.add(b.taskId)
  }
  for (const [task,done] of completed) if (!scheduled.has(task)) join(task,done)
  for (const e of book.entries) join(e.id,e.blockId)
  const groups=[]
  for (const n of nodes.values()) {
    if (n.group) continue
    const group=[n]
    groups.push(group)
    n.group=group
    for (const member of group) for (const id of member.links) {
      const next=nodes.get(id)
      if (!next.group) {next.group=group;group.push(next)}
    }
  }
  return {nodes,edges,groups}
}
