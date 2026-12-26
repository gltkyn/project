import {compileTriggers} from './trigger-engine.mjs'
// Compile the data once, then dispatch directly to established sequences.
// No eval, dynamic imports, or lookup of executable code from user data.
const own = (object, key) => object != null && Object.hasOwn(object,key)
const safe = key => typeof key === 'string' && key && !['__proto__','prototype','constructor'].includes(key)
function reference(path, known) {
  if (typeof path !== 'string') throw Error('Protocol reference must be a string.')
  const parts = path.split('.')
  if (!parts.every(safe) || !known.has(parts[0])) throw Error('Unknown protocol reference: '+path)
  return scope => parts.reduce((value,key) => own(value,key) ? value[key] : undefined,scope)
}
function valueReader(spec, known) {
  if (spec && typeof spec === 'object' && !Array.isArray(spec) && Object.hasOwn(spec,'ref')) {
    if (Object.keys(spec).length!==1) throw Error('Invalid reference.')
    return reference(spec.ref,known)
  }
  // Literal and reference are the only argument types; copy structured literals on each call.
  return () => spec && typeof spec === 'object' ? structuredClone(spec) : spec
}
export function compileProtocols({workflows,events,triggers,derivedSources=[]}, operations, trace) {
  const compiled = new Map(), compiling = new Set()
  function compile(name) {
    if (compiled.has(name)) return compiled.get(name)
    if (!own(workflows,name) || !safe(name)) throw Error('Unknown workflow: '+name)
    if (compiling.has(name)) throw Error('Recursive workflow: '+name)
    compiling.add(name)
    const {inputs,steps,result} = workflows[name]
    if (!Array.isArray(inputs) || !inputs.every(safe) || new Set(inputs).size!==inputs.length ||
        !Array.isArray(steps)) throw Error('Invalid workflow: '+name)
    const known = new Set(inputs)
    const calls = steps.map(step => {
      if (!!step.op === !!step.call || !Array.isArray(step.args)) throw Error('Invalid step in '+name)
      let fn, arity
      if (step.op) {
        if (!own(operations,step.op) || typeof operations[step.op].run!=='function')
          throw Error('Unknown operation: '+step.op)
        ;({run:fn,arity}=operations[step.op])
      } else {
        fn=compile(step.call)
        arity=workflows[step.call].inputs.length
      }
      if (arity!==step.args.length) throw Error('Wrong argument count in '+name+': '+(step.op||step.call))
      const args=step.args.map(arg=>valueReader(arg,known))
      const when=step.when!==undefined ? reference(step.when,known) : ()=>true
      const unless=step.unless!==undefined ? reference(step.unless,known) : ()=>false
      const outputName=step.as
      if (outputName!==undefined) {
        if (!safe(outputName) || known.has(outputName)) throw Error('Duplicate or invalid result: '+outputName)
        known.add(outputName)
      }
      return scope => {
        const enabled=when(scope) && !unless(scope)
        if (enabled) trace?.push(step.op || step.call)
        const output=enabled ? fn(...args.map(read=>read(scope))) : undefined
        if (output && typeof output.then==='function') throw Error('Protocol operations must be synchronous.')
        if (outputName!==undefined) scope[outputName]=output
      }
    })
    const readResult=result===undefined ? ()=>undefined : valueReader(result,known)
    const run=(...args)=>{
      if (args.length!==inputs.length) throw Error('Wrong input count: '+name)
      const scope=Object.create(null)
      inputs.forEach((key,i)=>scope[key]=args[i])
      for (const call of calls) call(scope)
      return readResult(scope)
    }
    compiling.delete(name)
    compiled.set(name,run)
    return run
  }
  for (const name of Object.keys(workflows)) compile(name)
  const routes=new Map()
  for (const [event,name] of Object.entries(events)) {
    if (!safe(event) || !own(workflows,name) ||
        workflows[name].inputs.join(',')!=='book,payload') throw Error('Invalid event route: '+event)
    routes.set(event,compile(name))
  }
  const eventWorkflows=new Set(Object.keys(workflows).filter(name=>workflows[name].inputs.join(',')==='book,payload'))
  if (!Array.isArray(derivedSources) || !derivedSources.every(name=>safe(name)&&!routes.has(name)) ||
      new Set(derivedSources).size!==derivedSources.length) throw Error('Invalid derived trigger sources.')
  const derived=new Set(derivedSources)
  const planTriggers=compileTriggers(triggers, new Set([...routes.keys(),...derived]),eventWorkflows)
  function executePlans(book,plans) {
    for (const action of plans) {
      trace?.push('trigger:'+action.id)
      compiled.get(action.run)(book,action.payload)
    }
  }
  return Object.freeze({
    run(name,...args) {
      if (!compiled.has(name)) throw Error('Unknown workflow: '+name)
      return compiled.get(name)(...args)
    },
    dispatch(event,book,payload={}) {
      const run=routes.get(event)
      if (!run) throw Error('Unknown event: '+event)
      const result=run(book,payload)
      executePlans(book,planTriggers(event,book,payload,result))
      return result
    },
    hasDerivedTriggers:(triggers?.definitions??[]).some(spec=>derived.has(spec.on)),
    // Called only by the Librarian in its mutation transaction. Plan the
    // whole batch from one post-primary state, then execute. The caller may
    // derive the next wave; the protocol engine never recurses.
    dispatchDerived(book,batch,remaining=256) {
      const plans=[], invocations=new Set()
      if (!Number.isSafeInteger(remaining) || remaining<0) throw Error('Invalid trigger action limit.')
      for (const {event,payload} of batch) {
        if (!derived.has(event)) throw Error('Unknown derived event: '+event)
        const matches=planTriggers(event,book,payload,undefined)
        if (matches.length) trace?.push('derived:'+event+':'+payload.eventId)
        for (const match of matches) {
          const invocation=JSON.stringify([payload.eventId,match.id])
          if (invocations.has(invocation)) throw Error('Duplicate trigger invocation.')
          invocations.add(invocation)
          plans.push(match)
        }
      }
      if (plans.length>remaining) throw Error('Trigger cascade action limit exceeded.')
      executePlans(book,plans)
      return plans.length
    }
  })
}

