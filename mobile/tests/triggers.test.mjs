import test from 'node:test'
import assert from 'node:assert/strict'
import {compileProtocols} from '../../docs/protocol-engine.mjs'

const ref=ref=>({ref})
const primary={inputs:['book','payload'],steps:[{op:'source',args:[ref('book'),ref('payload')],as:'result'}],result:ref('result')}
const target={inputs:['book','payload'],steps:[{op:'destination',args:[ref('book'),ref('payload')]}]}
const ops={
  source:{arity:2,run:(book,payload)=>{book.records.push(payload.value);return {value:payload.value,tags:payload.tags}}},
  destination:{arity:2,run:(book,payload)=>book.effects.push(payload)}
}
const workflows={primary,target}
const events={'external:input':'primary','target:event':'target','query:read':'primary'}
const definition={id:'one',on:'external:input',run:'target',when:[{ref:'result.tags',op:'contains',value:'ready'},{ref:'result.value',op:'gte',value:2}],payload:{value:ref('result.value'),label:'example'}}
const config=(definitions=[definition])=>({sources:['external:input'],targets:['target'],definitions})
const setup=(triggers=config(),trace=[])=>{
  const engine=compileProtocols({workflows,events,triggers},ops,trace)
  const book={records:[],effects:[]}
  return {engine,book,trace}
}
test('Arbitrary registered producer invokes a permitted independent workflow; primary result is preserved',()=>{
  const {engine,book,trace}=setup()
  assert.deepEqual(engine.dispatch('external:input',book,{value:2,tags:['ready']}),{value:2,tags:['ready']})
  assert.deepEqual(book,{records:[2],effects:[{value:2,label:'example'}]})
  assert.deepEqual(trace,['source','trigger:one','destination'])
})
test('Unknown facts, failing numeric conditions, and unlisted events never trigger',()=>{
  const {engine,book}=setup()
  for (const payload of [{value:2},{value:1,tags:['ready']},{value:'3',tags:['ready']},{value:3,tags:[]}])
    engine.dispatch('external:input',book,payload)
  engine.dispatch('query:read',book,{value:9,tags:['ready']})
  assert.deepEqual(book.effects,[])
})
test('Configuration rejects unsafe references, unknown sources or targets, and duplicate identifiers',()=>{
  for (const triggers of [
    config([{...definition,on:'query:read'}]),
    config([{...definition,run:'primary'}]),
    config([{...definition,when:[{ref:'book.constructor',op:'exists'}]}]),
    config([{...definition,payload:{value:ref('unknown.value')}}]),
    config([definition,definition]),
    {...config(),sources:['unregistered']},
    {...config(),targets:['unregistered']}
  ]) assert.throws(()=>setup(triggers))
})
test('Triggers run once each in declaration order, with bindings captured before sibling writes',()=>{
  const a={...definition,payload:{value:1}}
  const b={...definition,id:'two',payload:{effects:ref('book.effects'),value:2}}
  const {engine,book}=setup(config([a,b]))
  engine.dispatch('external:input',book,{value:2,tags:['ready']})
  assert.deepEqual(book.effects,[{value:1},{effects:[],value:2}])
})
test('Triggered actions are one-hop; invoking a workflow is not itself an event dispatch',()=>{
  const triggers={sources:['external:input','target:event'],targets:['target'],definitions:[
    definition,{...definition,id:'secondary',on:'target:event',when:[],payload:{value:99}}
  ]}
  const {engine,book}=setup(triggers)
  engine.dispatch('external:input',book,{value:2,tags:['ready']})
  assert.equal(book.effects.length,1)
})
test('Missing bound argument fails before any triggered action; empty config preserves old behavior',()=>{
  const {engine,book}=setup(config([{...definition,payload:{value:ref('result.missing')}}]))
  assert.throws(()=>engine.dispatch('external:input',book,{value:2,tags:['ready']}),/Missing trigger argument/)
  assert.deepEqual(book.effects,[])
  const clean=setup({})
  clean.engine.dispatch('external:input',clean.book,{value:2,tags:['ready']})
  assert.deepEqual(clean.book.effects,[])
})
