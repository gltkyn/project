import {kinds} from './lists.mjs'

export function differences(before,after) {
  const changes=[]
  for (const kind of kinds) {
    const prior=new Map(before[kind].map(x=>[x.id,x]))
    const next=new Map(after[kind].map(x=>[x.id,x]))
    for (const id of new Set([...prior.keys(),...next.keys()])) {
      const a=prior.get(id),b=next.get(id)
      if (JSON.stringify(a)!==JSON.stringify(b))
        changes.push({kind,id,before:a??null,after:b??null})
    }
    // Keep positions only for changed records. Prepending a Diary line
    // shouldn't append the entire list of historical IDs to the journal.
    for (const change of changes.filter(c=>c.kind===kind)) {
      if (change.before) change.from=before[kind].findIndex(x=>x.id===change.id)
      if (change.after) change.to=after[kind].findIndex(x=>x.id===change.id)
    }
  }
  return changes
}

// One generic change event per changed record. The event identity is stable
// within a durable submission, and callers never generate these for restore.
export const changeEvents=Object.freeze(['record:changed'])
export function recordEvents(before,after,origin,jobId) {
  if (typeof jobId!=='string' || !jobId || typeof origin!=='string' || !origin)
    throw Error('A durable origin is required for derived events.')
  return differences(before,after).map(change=>({
    event:'record:changed',
    payload:{
      ...structuredClone(change),
      operation:change.before===null?'create':change.after===null?'remove':'update',
      origin,
      eventId:JSON.stringify([jobId,'record:changed',change.kind,change.id])
    }
  }))
}
