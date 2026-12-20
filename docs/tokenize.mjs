import binary from './engine.mjs'

const encoder = new TextEncoder(), decoder = new TextDecoder()
const kinds = ['word','number','punctuation','symbol']
let engine
try {
  const bytes = Uint8Array.from(atob(binary),c => c.charCodeAt(0))
  engine = (await WebAssembly.instantiate(bytes)).instance.exports
} catch { /* Some hosts disallow WebAssembly. Keep Diary available. */ }
export const tokenizerName = engine ? 'Rust' : 'JavaScript'

// Offline fallback for browsers that block WASM compilation.
export function fallback(text) {
  const result = []
  let cursor = 0, end = 0
  for (const m of text.matchAll(/\p{Alphabetic}(?:[\p{Alphabetic}\u0300-\u036f]|['’](?=\p{Alphabetic}))*|[0-9]+|[^\p{White_Space}]/gu)) {
    const raw = m[0]
    const start = end + encoder.encode(text.slice(cursor,m.index)).length
    end = start + encoder.encode(raw).length
    const kind = /^\p{Alphabetic}/u.test(raw) ? 'word' : /^\d/.test(raw) ? 'number'
      : ".,:;?!'\"()[]{}-/‘’“”–—…".includes(raw) ? 'punctuation' : 'symbol'
    result.push({raw,kind,start,end})
    cursor = m.index + raw.length
  }
  return result
}
export function tokenize(text) {
  if (!engine) return fallback(text)
  const bytes = encoder.encode(text)
  const address = engine.input(bytes.length)
  new Uint8Array(engine.memory.buffer,address,bytes.length).set(bytes)
  const length = engine.scan()
  const triples = new Uint32Array(engine.memory.buffer,engine.output(),length)
  const result = []
  for (let i=0;i<length;i+=3) {
    const start = triples[i], end = triples[i+1]
    result.push({raw:decoder.decode(bytes.subarray(start,end)),kind:kinds[triples[i+2]],start,end})
  }
  return result
}
