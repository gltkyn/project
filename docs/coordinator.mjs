import {functions} from './functions.mjs'
import {compileProtocols} from './protocol-engine.mjs'
import {workflows,events} from './protocols.mjs'
export {openBook,access as refresh} from './storage.mjs'
import {access} from './storage.mjs'

export function createCoordinator({now,configuration={workflows,events}}={}) {
  return compileProtocols(configuration,functions(now))
}
export const coordinator=createCoordinator()
// One serialized IndexedDB transaction per submitted event. A failure aborts
// all changes in the sequence. Stale UI revisions are rejected by access().
export async function submit(current,event,payload={}) {
  let result
  const next=await access(current,book=>{result=coordinator.dispatch(event,book,payload)})
  return {current:next,result}
}
