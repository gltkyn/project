import {functions} from './functions.mjs'
import {compileProtocols} from './protocol-engine.mjs'
import {workflows,events} from './protocols.mjs'
import {triggers} from './triggers.mjs'
export {access as refresh,history,clearLog} from "./storage.mjs"
import {access,advance,connect,enqueue} from "./storage.mjs"
import {suggest} from "./answers.mjs"
import {reconsider} from "./blocks.mjs"

export function createCoordinator({now,trace,configuration={workflows,events,triggers}}={}) {
  return compileProtocols(configuration,functions(now),trace)
}
export const coordinator=createCoordinator()
function execute(book,event,payload,at,trace) {
  const result=createCoordinator({now:()=>at,trace}).dispatch(event,book,payload)
  if (event==='session:review' && payload.answer) reconsider(book,at)
  if (event!=='library:restore') {
    for (const t of [...book.tasks].reverse()) {
      if (t.waitingSlot && t.status==='Open' && !book.blocks.some(b=>b.taskId===t.id))
        suggest(book,t,at)
    }
  }
  return result
}
export async function openBook() {
  await connect()
  let recovered, failure
  while ((recovered=await advance(execute))) failure ||= recovered.error
  return {...await access(),failure}
}

let lane=Promise.resolve()
export function submit(current,event,payload={}) {
  const job={id:crypto.randomUUID(),at:Date.now(),event,payload:structuredClone(payload)}
  const queued=enqueue(current,job)
  queued.catch(()=>{}) // A prior submission may still be running.
  const run=lane.then(async()=>{
    await queued
    const outcome=await advance(execute)
    if (outcome?.id!==job.id) throw Error('Another window recovered this change. Refresh to see it.')
    if (outcome.error) throw Error(outcome.error)
    return outcome
  })
  lane=run.catch(()=>{})
  return run
}
