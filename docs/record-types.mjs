// Record-specific knowledge belongs here, outside the generic list functions.
// Fields are defaults. The same list functions work for any additional type.
export const recordTypes = Object.freeze({
  entries: {verbatim:true, linked:false, defaults:{}},
  tasks: {verbatim:false, linked:true, defaults:{status:'Open'}},
  dones: {verbatim:false, linked:true, defaults:{taskId:null}}
})
