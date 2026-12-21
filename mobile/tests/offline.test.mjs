import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import vm from 'node:vm'
import {prepare} from '../../docs/actions.mjs'
import {empty,stamp} from '../../docs/model.mjs'
import binary from '../../docs/engine.mjs'

const folder = new URL('../../docs/',import.meta.url)
const files = readdirSync(folder).filter(name=>name!=='sw.js' && !name.startsWith('.'))
const read = name => readFileSync(new URL(name,folder))
test('Service worker can serve all shipped assets from cache with network disabled', async()=>{
  const scope='https://example.invalid/phone/'
  const handlers={}, content=new Map()
  const cache={
    async addAll(requests) {
      for(const r of requests) {
        assert.ok(r.url.startsWith(scope))
        content.set(r.url,read(r.url.slice(scope.length)))
      }
    },
    async match(url){return content.get(url)}
  }
  let claimed=false, ready=false
  vm.runInNewContext(read('sw.js').toString(), {
    self:{registration:{scope},skipWaiting(){assert.equal(content.size,files.length);ready=true},clients:{claim(){claimed=true}},addEventListener:(k,fn)=>{handlers[k]=fn}},
    caches:{open:async()=>cache,keys:async()=>[]},URL,Request,
    fetch:()=>{throw Error('Unexpected network fallback')}
  })
  for (const k of ['install','activate']) {
    let job
    handlers[k]({waitUntil(p){job=p}})
    await job
  }
  assert.equal(ready,true)
  assert.equal(claimed,true)
  for (const name of ['',...files]) {
    let response
    handlers.fetch({request:new Request(scope+name+'?test=1'),respondWith(p){response=p}})
    assert.deepEqual(await response,read(name||'index.html'),name)
  }
})
test('Interpreter needs no network API and the WASM module has no host imports',()=>{
  const module = new WebAssembly.Module(Buffer.from(binary,'base64'))
  assert.deepEqual(WebAssembly.Module.imports(module),[])
  assert.match(read('index.html').toString(),/connect-src 'none'/)
  const before=globalThis.fetch
  try {
    globalThis.fetch=()=>{throw Error('Unexpected request')}
    const result=prepare(empty(),'I will walk tomorrow at 10 am for one hour.',stamp('2026-12-31','12:00'))
    assert.equal(result.automatic,true)
    assert.equal(result.drafts[0].end,'11:00')
  } finally { globalThis.fetch=before }
})
