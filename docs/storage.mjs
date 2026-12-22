import {kinds} from './lists.mjs'
import {empty,validate} from './model.mjs'

let db
export function connect() {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('daybook-local',1)
    request.onupgradeneeded = () => request.result.createObjectStore('library')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      db = request.result
      db.onversionchange = () => db.close()
      resolve()
    }
  })
}
// All durable state shares the original store, including on older phones.
function transaction(key,run,mode='readwrite') {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('library',mode), store=tx.objectStore('library')
    let value,error
    const read=store.get(key)
    read.onsuccess=()=>{
      try { value=run(read.result,store) }
      catch(e) {error=e;tx.abort()}
    }
    tx.oncomplete=()=>resolve(value)
    tx.onabort=()=>reject(error || tx.error)
  })
}
const snapshot=value=>value || {book:empty(),revision:0}
export function access() {
  return transaction('book',value=>{
    const {book,revision}=snapshot(value)
    validate(book)
    return {book,revision}
  },'readonly')
}

const writer=crypto.randomUUID()
export function enqueue(current,job) {
  return transaction('book',(value,store)=>{
    const state=snapshot(value)
    if (current.revision!==state.revision || state.queue?.some(j=>j.writer!==writer))
      throw Error('Changed in another window. Reopen the app to refresh.')
    state.queue??=[]
    state.queue.push({...job,writer})
    store.put(state,'book')
    store.put({id:job.id,event:job.event,at:job.at,status:'queued'},['log',job.id])
  })
}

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

// The protocol is one atomic step. A crash commits either all effects and
// dequeue together, or none. Waiting continuations live on the source records.
export function advance(dispatch) {
  return transaction('book',(value,store)=>{
    const state=snapshot(value)
    const job=state.queue?.shift()
    if (!job) return
    const {id,event,at,payload}=job
    let result,error
    const steps=[]
    const book=structuredClone(state.book)
    try {
      state.book.routines??=[]
      book.routines??=[]
      result=dispatch(book,event,payload,at,steps)
      validate(book)
    } catch(e) { error=e.message || 'Could not process event.' }
    if (!error) {
      const revision=++state.revision
      const changes=differences(state.book,book)
      store.add({id,event,at,revision,changes},['history',revision])
      state.book=book
    }
    store.put({id,event,at,finished:Date.now(),steps,status:error?'failed':'committed',error},['log',id])
    store.put(state,'book')
    return {id,result,error,current:{book:state.book,revision:state.revision}}
  })
}
const range=name=>IDBKeyRange.bound([name],[name,[]],false,true)
export function history(name='history') {
  return new Promise((resolve,reject)=>{
    const req=db.transaction('library').objectStore('library').getAll(range(name))
    req.onsuccess=()=>resolve(req.result.sort((a,b)=>b.at-a.at))
    req.onerror=()=>reject(req.error)
  })
}
export function clearLog() {
  return transaction('book',(_,store)=>{store.delete(range('log'))})
}
