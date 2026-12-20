import {empty,validate} from './model.mjs'

let db
export function openBook() {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('daybook-local',1)
    request.onupgradeneeded = () => request.result.createObjectStore('library')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      db = request.result
      db.onversionchange = () => db.close()
      resolve(access())
    }
  })
}
// Compare revisions inside the transaction so stale tabs never overwrite newer work.
export function access(current, change) {
  return new Promise((resolve,reject) => {
    const tx = db.transaction('library',change ? 'readwrite' : 'readonly')
    let next, error
    const store = tx.objectStore('library')
    const request = store.get('book')
    request.onsuccess = () => {
      try {
        next = request.result || {book:empty(),revision:0}
        if (change) {
          if (next.revision !== current.revision) throw Error('Changed in another window. Reopen the app to refresh.')
          change(next.book)
          next.revision++
          store.put(next,'book')
        }
        validate(next.book)
      } catch(e) {
        error = e
        tx.abort()
      }
    }
    tx.onabort = () => reject(error || tx.error)
    tx.oncomplete = () => resolve(next)
  })
}
