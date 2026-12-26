import {kinds} from './lists.mjs'

export function differences(before,after) {
  const changes=[]
  for (const kind of kinds) {
    const prior=new Map((before[kind]||[]).map(x=>[x.id,x]))
    const next=new Map((after[kind]||[]).map(x=>[x.id,x]))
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
export function recordEvents(before,after,origin,jobId,wave=0) {
  if (typeof jobId!=='string' || !jobId || typeof origin!=='string' || !origin ||
      !Number.isSafeInteger(wave) || wave<0)
    throw Error('A durable origin is required for derived events.')
  return differences(before,after).map(change=>({
    event:'record:changed',
    payload:{
      ...structuredClone(change),
      operation:change.before===null?'create':change.after===null?'remove':'update',
      origin,wave,
      eventId:JSON.stringify([jobId,wave,'record:changed',change.kind,change.id])
    }
  }))
}

// Each wave reads a stable post-action snapshot, plans its whole batch, then
// executes. Further changes join the next wave, never a recursive call stack.
// Limits apply per durable job; exceeding a limit fails the enclosing transaction.
export const cascadeLimits=Object.freeze({waves:16,events:2048,actions:256})
export function drainRecordEvents(before,book,origin,jobId,dispatch,validate) {
  let eventCount=0,actionCount=0
  const seenEvents=new Set()
  for (let wave=0;;wave++) {
    validate(book)
    const batch=recordEvents(before,book,origin,jobId,wave)
    if (!batch.length) return {eventCount,actionCount}
    eventCount+=batch.length
    if (eventCount>cascadeLimits.events) throw Error('Trigger event limit exceeded.')
    for (const {payload} of batch) {
      if (seenEvents.has(payload.eventId)) throw Error('Duplicate derived event.')
      seenEvents.add(payload.eventId)
    }
    before=structuredClone(book)
    // At the terminal wave, allow inspection of an inert batch but no actions.
    const remaining=wave<cascadeLimits.waves ? cascadeLimits.actions-actionCount : 0
    const count=dispatch(batch,remaining)
    if (!Number.isSafeInteger(count) || count<0 || count>remaining)
      throw Error('Invalid trigger action count.')
    if (!count) return {eventCount,actionCount}
    actionCount+=count
  }
}
