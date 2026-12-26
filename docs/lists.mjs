// One descriptor per stored collection. Basic text insertion is opt-in.
const timing=['part','plannedDay','plannedTime','minutes','location']
export const lists = Object.freeze({
  entries:{module:'Diary',fields:['question','reviewParts'],links:{blockId:'blocks'},insert:{verbatim:true,linked:false,defaults:{}}},
  tasks:{module:'Todo',fields:['routineId','routineDay','status','diaryManaged','trip','waitingSlot','conflict','requiredMinutes','progressReports','prerequisiteIds',...timing],links:{routineId:'routines',entryId:'entries',durationEntryId:'entries',suggestionId:'suggestions'},
    insert:{verbatim:false,linked:true,defaults:{status:'Open'}}},
  dones:{module:'Done',fields:timing,links:{entryId:'entries',reportId:'entries',taskId:'tasks'},
    insert:{verbatim:false,linked:true,defaults:{taskId:null}}},
  routines:{module:'Daily',fields:['weekdays','everyDays','anchorDay','lastDay','paused','minutes','location','suggestTime','presetKey','part'],links:{entryId:'entries'}},
  suggestions:{module:'Trigger',fields:['ruleId','sourceKind','sourceId','sourceText','requiredStatus','state','acceptedTaskId'],links:{}},
  blocks:{module:'Blocks',fields:['start','end','ghost','locationGhost','session'],links:{taskId:'tasks',doneId:'dones'}}
})
export const sharedFields=['id','text','created','tags']
export const kinds=Object.freeze(Object.keys(lists))
export const newLists=()=>Object.fromEntries(kinds.map(name=>[name,[]]))
export function shelf(book,name) {
  if (!Object.hasOwn(lists,name) || !Object.hasOwn(book,name) || !Array.isArray(book[name]))
    throw Error('Unknown list.')
  return book[name]
}

