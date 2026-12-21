// Second layer: bind registered functions to protocol steps once at startup.
import * as primitives from './primitives.mjs'
import * as model from './model.mjs'
import * as session from './librarian.mjs'
import {recordTypes} from './record-types.mjs'
import {prepare,suggestSlot,draftOperations} from './actions.mjs'
import {compileProtocols} from './protocol-engine.mjs'
import {workflows,events} from './protocols.mjs'
import {access} from './storage.mjs'

const op=(arity,run)=>({arity,run})
function analyze(book,text,created) {
  try { return prepare(book,text,created) } catch { return undefined }
}
function restore(book,data,preserveEntry) {
  model.validate(data)
  primitives.update(book,structuredClone(data))
  if (preserveEntry) primitives.add(book.entries,structuredClone(preserveEntry))
}
function location(book,id,start,place) {
  const s=model.find(book,'blocks',id).session
  if (s && !s.confirmed && s.start===start && s.end>primitives.now()) primitives.update(s,{location:place})
}
export function createCoordinator({now=primitives.now,configuration={workflows,events}}={}) {
  const operations={
    ...model.recordOperations,
    'clock.now':op(0,now),
    'list.add':op(2,primitives.add),
    'list.find':op(3,primitives.find),
    'list.remove':op(3,primitives.remove),
    'record.update':op(2,primitives.update),
    'record.timestamp':op(2,(record,created)=>primitives.update(record,{created})),
    'record.rename':op(4,model.rename),
    'record.remove':op(3,model.remove),
    'record.isLinkedType':op(1,kind=>{
      if (kind==='literal') return false
      if (!Object.hasOwn(recordTypes,kind) || !recordTypes[kind].linked) throw Error('Unknown linked entry type.')
      return true
    }),
    'diary.analyze':op(3,analyze),
    'diary.prepare':op(5,prepare),
    'diary.automatic':op(1,analysis=>analysis?.automatic ? analysis.drafts[0] : undefined),
    'diary.result':op(6,(entry,cue,analysis,automatic,observed,item)=>({entry,event:cue,analysis,auto:automatic,observed,item})),
    ...draftOperations,
    'todo.complete':op(2,model.complete),
    'todo.reopen':op(2,model.reopen),
    'timeline.schedule':op(2,model.schedule),
    'timeline.freeSlot':op(4,suggestSlot),
    'session.cue':op(1,session.cue),
    'session.observe':op(2,session.observe),
    'session.review':op(4,session.reviewSession),
    'session.location':op(4,location),
    'library.restore':op(3,restore)
  }
  return compileProtocols(configuration,operations)
}
export const coordinator=createCoordinator()
// One serialized IndexedDB transaction per submitted event. A failure aborts
// all changes in the sequence. Stale UI revisions are rejected by access().
export async function submit(current,event,payload={}) {
  let result
  const next=await access(current,book=>{result=coordinator.dispatch(event,book,payload)})
  return {current:next,result}
}
