// Configuration, not executable domain logic. All producers and targets
// are independently registered and allowlisted by the compiler.
import {workoutBathTag} from './suggestions.mjs'
const completion=[
  {ref:'payload.kind',op:'eq',value:'tasks'},
  {ref:'payload.before.status',op:'eq',value:'Open'},
  {ref:'payload.after.status',op:'eq',value:'Completed'}
]
export const triggers={
  sources:['record:changed'],
  targets:['suggestion.offer','dependency.reconcile'],
  definitions:[
    {id:'workout-bathing',on:'record:changed',run:'suggestion.offer',
      when:[...completion,{ref:'payload.after.tags',op:'contains',value:workoutBathTag}],
      payload:{ruleId:'workout-bathing',sourceKind:'tasks',sourceId:{ref:'payload.id'},text:'Bathe',requiredStatus:'Completed'}},
    {id:'preparation-completed',on:'record:changed',run:'dependency.reconcile',
      when:completion,payload:{sourceId:{ref:'payload.id'}}},
    {id:'preparation-reopened',on:'record:changed',run:'dependency.reconcile',
      when:[{ref:'payload.kind',op:'eq',value:'tasks'},{ref:'payload.before.status',op:'eq',value:'Completed'},
        {ref:'payload.after.status',op:'eq',value:'Open'}],payload:{sourceId:{ref:'payload.id'}}}
  ]
}
