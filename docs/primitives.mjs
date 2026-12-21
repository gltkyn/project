// The bottom layer. These functions know nothing about Daybook or its lists.
export const now = () => Date.now()
export const id = () => crypto.randomUUID()
export function copy(list) {
  return structuredClone(list)
}
export function add(list, value) {
  list.unshift(value)
  return value
}
export function find(list, key, value) {
  const item = list.find(record => record[key] === value)
  if (!item) throw Error('This item has changed. Please reopen it.')
  return item
}
export function update(record, fields) {
  return Object.assign(record, fields)
}
export function remove(list, key, value) {
  const index = list.findIndex(record => record[key] === value)
  if (index < 0) throw Error('This item has changed. Please reopen it.')
  return list.splice(index, 1)[0]
}
export function makeRecord(text, fields, identifier, created) {
  if (typeof text !== 'string' || !text.trim()) throw Error('Please write something first.')
  return {...fields, id:identifier, text, created}
}

export function record(text, fields = {}) {
  return makeRecord(text,fields,id(),now())
}

// rm can hand the detached value to another list. del discards it.
export function move(source,destination,key,value) {
  if (!Array.isArray(destination) || source===destination || !Object.isExtensible(destination))
    throw Error('Choose a writable destination list.')
  return add(destination,remove(source,key,value))
}
export function del(list,key,value) {
  remove(list,key,value)
}
