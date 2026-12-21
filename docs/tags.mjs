import {kinds,shelf} from './lists.mjs'
import {find} from './primitives.mjs'

// A tag is stored once per record. Rebuild the reverse list on demand so
// removing a record, undo and restoring old books cannot leave dangling IDs.
export function normalizeTags(values) {
  if (!Array.isArray(values)) throw Error('Expected a list of tags.')
  const unique=new Set()
  for (const value of values) {
    if (typeof value!=='string' || /[,\r\n]/.test(value)) throw Error('Invalid tag.')
    const tag=value.trim().replace(/^[#\s]+/,'').trim().normalize('NFC')
    if (!tag) throw Error('Empty tag.')
    unique.add(tag)
  }
  return [...unique]
}
export function setTags(book,kind,id,values) {
  const item=find(shelf(book,kind),'id',id)
  if (values!==undefined) item.tags=normalizeTags(values)
  return item
}
export function listTags(book) {
  const index=new Map()
  for (const kind of kinds) for (const item of shelf(book,kind)) {
    for (const tag of item.tags??[]) {
      if (!index.has(tag)) index.set(tag,[])
      index.get(tag).push({kind,id:item.id})
    }
  }
  return Array.from(index,([tag,items])=>({tag,items}))
}
