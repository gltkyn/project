import {addPreparation,removePreparation,reconcilePreparation} from './dependencies.mjs'
import {offer,answerSuggestion,enableWorkoutBath} from './suggestions.mjs'
import {fillGap} from './spaces.mjs'
import {saveKnowledge} from './knowledge.mjs'
// Second layer: bind registered functions to protocol steps once at startup.
import {searchIndex} from './search.mjs'
import {rememberReview,resolveReview,dismiss} from './reviews.mjs'
import {generate,saveRoutine,installStarter} from './daily.mjs'
import {answer} from './answers.mjs'
import * as primitives from './primitives.mjs'
import * as model from './model.mjs'
import * as session from './librarian.mjs'
import {recordTypes} from './record-types.mjs'
import {nextSuggestion,acceptSuggestion,connections,needsTodo,saveBlock,suggestSlot} from './blocks.mjs'
import {prepare,draftOperations,automaticDrafts,captureDrafts,revise} from './actions.mjs'
import {shelf} from './lists.mjs'
import {setTags,listTags} from './tags.mjs'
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
  if (s && !s.confirmed && s.start===start && (s.openEnded || s.end>primitives.now())) primitives.update(s,{location:place})
}
export function functions(now=primitives.now) {
  return {
    ...model.recordOperations,
    'dependency.add':op(3,addPreparation),
    'dependency.remove':op(3,removePreparation),
    'dependency.reconcile':op(3,reconcilePreparation),
    'suggestion.offer':op(3,offer),
    'suggestion.answer':op(3,answerSuggestion),
    'daily.workoutBath':op(1,enableWorkoutBath),
    'space.fill':op(3,fillGap),
    'knowledge.save':op(2,saveKnowledge),
    'daily.save':op(3,saveRoutine),
    'daily.generate':op(2,generate),
    'daily.starter':op(2,installStarter),
    'question.answer':op(3,answer),
    'question.ask':op(2,rememberReview),
    'review.dismiss':op(2,dismiss),
    'review.resolve':op(2,resolveReview),
    'clock.now':op(0,now),
    'list.move':op(4,primitives.move),
    'list.delete':op(3,primitives.del),
    'library.search':op(1,searchIndex),
    'library.shelf':op(2,shelf),
    'list.copy':op(1,primitives.copy),
    'tags.set':op(4,setTags),
    'tags.list':op(1,listTags),
    'list.find':op(3,primitives.find),
    'list.remove':op(3,primitives.remove),
    'record.update':op(2,primitives.update),
    'record.timestamp':op(2,(record,created)=>primitives.update(record,{created})),
    'record.rename':op(4,model.rename),
    'record.remove':op(4,model.remove),
    'record.isLinkedType':op(1,kind=>{
      if (kind==='literal') return false
      if (!Object.hasOwn(recordTypes,kind) || !recordTypes[kind].linked) throw Error('Unknown linked entry type.')
      return true
    }),
    'diary.analyze':op(3,analyze),
    'diary.prepare':op(5,prepare),
    'diary.automatic':op(2,automaticDrafts),
    'diary.revise':op(5,revise),
    'draft.capture':op(3,captureDrafts),
    'diary.result':op(6,(entry,cue,analysis,drafts,observed,items)=>({
      entry,event:cue,analysis,auto:drafts?.[0],observed,item:items?.[0],items
    })),
    ...draftOperations,
    'todo.complete':op(3,model.complete),
    'todo.reopen':op(2,model.reopen),
    'blocks.nextSuggestion':op(3,nextSuggestion),
    'blocks.acceptSuggestion':op(3,acceptSuggestion),
    'blocks.connections':op(1,connections),
    'blocks.needsTodo':op(1,needsTodo),
    'blocks.save':op(4,saveBlock),
    'blocks.freeSlot':op(4,suggestSlot),
    'session.cue':op(3,session.cue),
    'session.observe':op(2,(book,entry)=>{
      const block=session.observe(book,entry)
      if (block) entry.blockId=block.id
      return block
    }),
    'session.control':op(4,session.controlSession),
    'session.review':op(4,session.reviewSession),
    'session.location':op(4,location),
    'library.restore':op(3,restore)
  }
}

