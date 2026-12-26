// Declarative, one-hop dispatch. This module has no knowledge of domain records.
const own=(obj,key)=>obj!=null && Object.hasOwn(obj,key)
const safe=key=>typeof key==='string' && !!key && !['__proto__','prototype','constructor'].includes(key)
const plain=obj=>obj!==null && typeof obj==='object' && !Array.isArray(obj) && Object.getPrototypeOf(obj)===Object.prototype
const roots=new Set(['event','payload','result','book'])
function readReference(path) {
  const parts=typeof path==='string'?path.split('.'):[]
  if (!parts.length || !roots.has(parts[0]) || !parts.every(safe)) throw Error('Invalid trigger reference: '+path)
  return scope=>parts.reduce((value,key)=>own(value,key)?value[key]:undefined,scope)
}
function literal(value) {
  if (value===null || typeof value==='boolean' || typeof value==='string' || Number.isFinite(value)) return value
  if (Array.isArray(value)) return value.map(literal)
  if (plain(value) && Object.keys(value).every(safe))
    return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,literal(v)]))
  throw Error('Trigger literal must be JSON data.')
}
function binding(spec) {
  if (plain(spec) && own(spec,'ref')) {
    if (Object.keys(spec).length!==1) throw Error('Invalid trigger binding.')
    const read=readReference(spec.ref)
    return scope=>{
      const value=read(scope)
      if (value===undefined) throw Error('Missing trigger argument: '+spec.ref)
      return structuredClone(value)
    }
  }
  const value=literal(spec)
  return ()=>structuredClone(value)
}
function condition(spec) {
  if (!plain(spec) || !own(spec,'ref') || !own(spec,'op')) throw Error('Invalid trigger condition.')
  const read=readReference(spec.ref)
  const op=spec.op
  if (op==='exists') {
    if (Object.keys(spec).length!==2) throw Error('Invalid exists condition.')
    return scope=>read(scope)!==undefined
  }
  if (!own(spec,'value') || Object.keys(spec).length!==3 ||
      !['eq','contains','lt','lte','gt','gte'].includes(op))
    throw Error('Invalid trigger comparison.')
  const expected=literal(spec.value)
  if (expected!==null && typeof expected==='object') throw Error('Trigger comparison expects a scalar.')
  if (['lt','lte','gt','gte'].includes(op) && !Number.isFinite(expected))
    throw Error('Numeric trigger comparison expects a number.')
  return scope=>{
    const actual=read(scope)
    // Missing facts never satisfy a comparison; do not coerce values.
    if (actual===undefined) return false
    if (op==='eq') return actual===expected
    if (op==='contains') return Array.isArray(actual) && actual.includes(expected)
    if (!Number.isFinite(actual)) return false
    if (op==='lt') return actual<expected
    if (op==='lte') return actual<=expected
    if (op==='gt') return actual>expected
    return actual>=expected
  }
}
function allowlist(list,registered,label) {
  if (!Array.isArray(list) || !list.every(name=>safe(name)&&registered.has(name)) ||
      new Set(list).size!==list.length) throw Error('Invalid trigger '+label+' allowlist.')
  return new Set(list)
}

// Explicit allowlists keep read-only queries, restore, and unapproved workflows
// out of the automation surface. Empty configuration is inert.
export function compileTriggers({sources=[],targets=[],definitions=[]}={},registeredEvents,registeredWorkflows) {
  const allowedSources=allowlist(sources,registeredEvents,'source')
  const allowedTargets=allowlist(targets,registeredWorkflows,'target')
  if (!Array.isArray(definitions)) throw Error('Invalid trigger definitions.')
  const byEvent=new Map(), ids=new Set()
  for (const spec of definitions) {
    if (!plain(spec) || Object.keys(spec).some(k=>!['id','on','run','when','payload'].includes(k)) ||
        !safe(spec.id) || ids.has(spec.id) || !allowedSources.has(spec.on) || !allowedTargets.has(spec.run))
      throw Error('Invalid or duplicate trigger: '+spec?.id)
    ids.add(spec.id)
    const conditions=own(spec,'when')?spec.when:[]
    const args=own(spec,'payload')?spec.payload:{}
    if (!Array.isArray(conditions) || !plain(args) || !Object.keys(args).every(safe))
      throw Error('Invalid trigger arguments: '+spec.id)
    const checks=conditions.map(condition)
    const readers=Object.entries(args).map(([key,value])=>[key,binding(value)])
    const {id,run}=spec
    const entry={id,run,checks,readers}
    if (!byEvent.has(spec.on)) byEvent.set(spec.on,[])
    byEvent.get(spec.on).push(entry)
  }
  return (event,book,payload,result)=>{
    const scope={event,book,payload,result}
    // All matches and bindings are planned from the same post-primary state.
    // Later triggered actions cannot change whether earlier siblings match.
    const plans=[]
    for (const {id,run,checks,readers} of byEvent.get(event)??[]) {
      if (checks.every(check=>check(scope)))
        plans.push({id,run,payload:Object.fromEntries(readers.map(([key,read])=>[key,read(scope)]))})
    }
    return plans
  }
}
