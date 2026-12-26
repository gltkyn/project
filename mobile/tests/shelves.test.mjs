import test from 'node:test'
import assert from 'node:assert/strict'
import {coordinator} from '../../docs/coordinator.mjs'
import {empty,validate} from '../../docs/model.mjs'
import {kinds,shelf} from '../../docs/lists.mjs'
import {move,del} from '../../docs/primitives.mjs'

test('List retrieval rejects inherited names and returns isolated snapshots to readers',()=>{
  const book=empty()
  for (const name of kinds) assert.equal(shelf(book,name),book[name])
  for (const name of ['constructor','__proto__','format','other']) assert.throws(()=>shelf(book,name))
  const item=coordinator.dispatch('record:add',book,{kind:'tasks',text:'Test',tags:['reading']})
  const snapshot=coordinator.dispatch('list:read',book,{kind:'tasks'})
  snapshot[0].tags.pop()
  assert.deepEqual(item.tags,['reading'])
})

test('Move retains the original item and delete discards it',()=>{
  const item={key:1}, source=[item], target=[]
  assert.throws(()=>move(source,source,'key',1))
  assert.equal(move(source,target,'key',1),item)
  assert.deepEqual(source,[])
  assert.equal(target[0],item)
  assert.equal(del(target,'key',1),undefined)
  assert.deepEqual(target,[])
})

test('One tag index covers every module, survives backup, and follows undo and deletion',()=>{
  const book=empty(), fire=(event,payload)=>coordinator.dispatch(event,book,payload)
  const old=structuredClone(book)
  const entry=fire('record:add',{kind:'entries',text:'  Test  ',tags:[' #home ','home']})
  const task=fire('diary:link',{kind:'tasks',id:entry.id,text:entry.text})
  fire('tags:set',{kind:'tasks',id:task.id,tags:['home','study']})
  const block=fire('timeline:save',{block:{taskId:task.id,start:1,end:2},tags:['home']})
  const done=fire('todo:complete',{id:task.id})
  fire('record:edit',{kind:'dones',id:done.id,text:done.text,tags:['home']})
  fire('daily:save',{text:'Read',tags:['home'],weekdays:[1],paused:true})
  assert.equal(task.status,'Completed')
  assert.deepEqual(task.tags,['home','study'])
  assert.deepEqual(fire('tags:list')[0].items.map(x=>x.kind),kinds.filter(k=>k!=='suggestions'))
  assert.deepEqual(validate(JSON.parse(JSON.stringify(book))),book)
  fire('record:remove',{kind:'routines',id:book.routines[0].id})
  fire('todo:reopen',{id:done.id})
  fire('record:remove',{kind:'blocks',id:block.id})
  fire('tags:set',{kind:'tasks',id:task.id,tags:[]})
  assert.deepEqual(fire('tags:list'),[{tag:'home',items:[{kind:'entries',id:entry.id}]}])
  fire('library:restore',{data:old})
  assert.deepEqual(fire('tags:list'),[])
  validate(book)
})

test('Invalid tags fail validation and an untagged legacy book still loads',()=>{
  const book={format:'daybook/1',entries:[],tasks:[],dones:[],blocks:[]}
  const record=coordinator.dispatch('record:add',book,{kind:'tasks',text:'Old'})
  validate(book)
  for (const tags of [null,'tag',[1],[''],['#'],['a,b'],['a','a']]) {
    record.tags=tags
    assert.throws(()=>validate(book))
  }
})

import {tagField} from '../../docs/tag-field.mjs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

test('Tag control loads, edits, clears and preserves tags when a Todo is scheduled',()=>{
  const book=empty(), fire=(event,payload)=>coordinator.dispatch(event,book,payload)
  const task=fire('record:add',{kind:'tasks',text:'Study',tags:['home']})
  const input={}
  const read=tagField((label,type,value)=>Object.assign(input,{value}),task)
  assert.equal(input.required,false)
  assert.equal(input.value,'home')
  input.value=' #home, , study, home'
  const block=fire('timeline:save',{fromTask:true,taskId:task.id,text:task.text,taskTags:read(),
    block:{start:1,end:2,taskId:task.id},tags:['morning']})
  assert.deepEqual(task.tags,['home','study'])
  assert.deepEqual(block.tags,['morning'])
  input.value=''
  fire('record:edit',{kind:'tasks',id:task.id,text:task.text,tags:read()})
  assert.deepEqual(task.tags,[])
  validate(book)
})

test('Mobile catalogue matches the runtime and source files',()=>{
  execFileSync(process.execPath,[fileURLToPath(new URL('../catalogue.mjs',import.meta.url)),'--check'])
})
