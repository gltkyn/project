// Declarative configuration only. No application functions run in this file.
// ref("payload.x") reads a previous input/output. Event routes are independent
// of workflow names: a second event can reuse an already established sequence.
const ref = path => ({ref:path})
const step = (op,args,as,condition={}) => ({op,args,...(as?{as}:{}),...condition})
const call = (name,args,as,condition={}) => ({call:name,args,...(as?{as}:{}),...condition})
const event = (steps,result) => ({inputs:['book','payload'],steps,...(result?{result:ref(result)}:{})})
const book=ref('book'), payload=ref('payload'), p=key=>ref('payload.'+key)

// The same insertion workflow serves Diary, Todo and Done. The description
// selects a list and its fields, while add sees only a list and a value.
export const recordWorkflow = {
  inputs:['book','kind','text','entryId','part'],
  steps:[
    step('record.describe',[book,ref('kind'),ref('text'),ref('entryId'),ref('part')],'spec'),
    step('clock.now',[],'created'),
    step('record.id',[],'id'),
    step('record.make',[ref('spec.text'),ref('spec.fields'),ref('id'),ref('created')],'record'),
    step('list.add',[ref('spec.list'),ref('record')],'inserted')
  ],
  result:ref('inserted')
}
export const draftWorkflow = {
  inputs:['book','entryId','draft'],
  steps:[
    step('draft.check',[book,ref('entryId'),ref('draft')]),
    step('draft.item',[book,ref('entryId'),ref('draft')],'item'),
    step('draft.details',[ref('item'),ref('draft')],'range'),
    step('draft.schedule',[book,ref('item'),ref('draft'),ref('range')],null,{when:'range'})
  ],
  result:ref('item')
}
export const workflows = {
  'record.insert':recordWorkflow,
  'draft.apply':draftWorkflow,
  'review.dismiss':event([step('review.dismiss',[book,payload])]),
  'question.answer':event([
    step('clock.now',[],'now'),
    step('question.answer',[book,payload,ref('now')],'block')
  ],'block'),
  'diary.capture':event([
    step('clock.now',[],'created'),
    step('session.cue',[p('text')],'cue'),
    step('diary.analyze',[book,p('text'),ref('created')],'analysis',{unless:'cue'}),
    step('diary.automatic',[ref('analysis'),ref('created')],'automatic'),
    call('record.insert',[book,'entries',p('text'),null,null],'entry'),
    step('record.timestamp',[ref('entry'),ref('created')]),
    step('question.ask',[ref('entry'),ref('analysis')]),
    step('session.observe',[book,ref('entry')],'observed',{when:'cue'}),
    step('draft.capture',[book,ref('entry.id'),ref('automatic')],'items',{when:'automatic'}),
    step('diary.result',[ref('entry'),ref('cue'),ref('analysis'),ref('automatic'),ref('observed'),ref('items')],'result')
  ],'result'),
  'diary.explicit':event([
    call('record.insert',[book,'entries',p('text'),null,null],'entry'),
    step('record.isLinkedType',[p('kind')],'linked'),
    call('record.insert',[book,p('kind'),p('text'),ref('entry.id'),null],'item',{when:'linked'})
  ],'entry'),
  'diary.preview':event([
    step('diary.prepare',[book,p('text'),p('created'),p('entryId'),p('now')],'analysis')
  ],'analysis'),
  'draft.accept':event([
    call('draft.apply',[book,p('entryId'),p('draft')],'item'),
    step('list.find',[ref('book.entries'),'id',p('entryId')],'source'),
    step('review.resolve',[ref('source'),p('draft.part')])
  ],'item'),
  'record.add':event([
    call('record.insert',[book,p('kind'),p('text'),null,null],'record'),
    step('tags.set',[book,p('kind'),ref('record.id'),p('tags')])
  ],'record'),
  'record.edit':event([
    step('clock.now',[],'now'),
    step('diary.revise',[book,p('kind'),p('id'),p('text'),ref('now')],'revision'),
    step('record.rename',[book,p('kind'),p('id'),p('text')]),
    step('tags.set',[book,p('kind'),p('id'),p('tags')])
  ],'revision'),
  'tags.set':event([step('tags.set',[book,p('kind'),p('id'),p('tags')],'item')],'item'),
  'tags.list':event([step('tags.list',[book],'tags')],'tags'),
  'daily.save':event([
    step('clock.now',[],'now'),
    step('daily.save',[book,payload,ref('now')],'copies')
  ],'copies'),
  'daily.generate':event([
    step('clock.now',[],'now'),
    step('daily.generate',[book,ref('now')],'copies')
  ],'copies'),
  'library.search':event([step('library.search',[book],'search')],'search'),
  'list.read':event([
    step('library.shelf',[book,p('kind')],'list'),
    step('list.copy',[ref('list')],'items')
  ],'items'),
  'record.delete':event([
    step('clock.now',[],'now'),
    step('record.remove',[book,p('kind'),p('id'),ref('now')])
  ]),
  'diary.link':event([
    step('record.rename',[book,'entries',p('id'),p('text')]),
    step('tags.set',[book,'entries',p('id'),p('tags')]),
    call('record.insert',[book,p('kind'),p('text'),p('id'),null],'item'),
    step('list.find',[ref('book.entries'),'id',p('id')],'source'),
    step('review.resolve',[ref('source'),null])
  ],'item'),
  'todo.complete':event([step('todo.complete',[book,p('id')],'done')],'done'),
  'todo.reopen':event([step('todo.reopen',[book,p('id')])]),
  'blocks.nextSuggestion':event([
    step('clock.now',[],'now'),
    step('blocks.nextSuggestion',[book,p('taskId'),ref('now')],'slot')
  ],'slot'),
  'blocks.acceptSuggestion':event([
    step('clock.now',[],'now'),
    step('blocks.acceptSuggestion',[book,payload,ref('now')],'block')
  ],'block'),
  'blocks.connections':event([step('blocks.connections',[book],'index')],'index'),
  'blocks.save':event([
    step('clock.now',[],'now'),
    step('record.rename',[book,'tasks',p('taskId'),p('text')],null,{when:'payload.fromTask'}),
    call('record.insert',[book,'entries',p('diaryText'),null,null],'entry',{when:'payload.fromDiary'}),
    step('tags.set',[book,'tasks',p('taskId'),p('taskTags')],null,{when:'payload.fromTask'}),
    step('blocks.needsTodo',[p('block')],'create'),
    call('record.insert',[book,'tasks',p('block.text'),ref('entry.id'),null],'task',{when:'create'}),
    step('blocks.save',[book,p('block'),ref('task'),ref('now')],'block'),
    step('tags.set',[book,'blocks',ref('block.id'),p('tags')])
  ],'block'),
  'blocks.freeSlot':event([
    step('blocks.freeSlot',[book,p('date'),p('minutes'),p('now')],'slot')
  ],'slot'),
  'session.review':event([
    step('clock.now',[],'now'),
    step('session.review',[book,p('id'),ref('now'),p('answer')])
  ]),
  'session.location':event([
    step('session.location',[book,p('id'),p('start'),p('location')])
  ]),
  'library.restore':event([
    step('library.restore',[book,p('data'),p('preserveEntry')])
  ])
}
export const events = {
  'daily:save':'daily.save',
  'daily:generate':'daily.generate',
  'review:dismiss':'review.dismiss',
  'question:answer':'question.answer',
  'diary:submit':'diary.capture',
  'diary:explicit':'diary.explicit',
  'diary:preview':'diary.preview',
  'diary:approve':'draft.accept',
  'tags:set':'tags.set',
  'tags:list':'tags.list',
  'library:search':'library.search',
  'list:read':'list.read',
  'record:add':'record.add',
  'record:edit':'record.edit',
  'record:remove':'record.delete',
  'diary:link':'diary.link',
  'todo:complete':'todo.complete',
  'todo:reopen':'todo.reopen',
  'ghost:preview':'blocks.nextSuggestion',
  'ghost:move':'blocks.acceptSuggestion',
  'blocks:connections':'blocks.connections',
  'blocks:save':'blocks.save',
  'blocks:free-slot':'blocks.freeSlot',
  'timeline:save':'blocks.save',
  'timeline:free-slot':'blocks.freeSlot',
  'session:review':'session.review',
  'session:location':'session.location',
  'library:restore':'library.restore'
}

