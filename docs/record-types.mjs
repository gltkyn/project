import {lists} from './lists.mjs'
export const recordTypes=Object.freeze(Object.fromEntries(
  Object.entries(lists).filter(([,spec])=>spec.insert).map(([name,spec])=>[name,spec.insert])
))
