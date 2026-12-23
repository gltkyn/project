// Personal knowledge is data. No user-supplied expressions are executed.
const clean=s=>s.trim().replaceAll('’',"'").replace(/\s+/g,' ')
const key=s=>clean(s).toLowerCase()
const slot=/^\{([\p{L}][\p{L}\p{N}_-]*)\}$/u
const literal=/^[\p{L}\p{M}\p{N}'-]+$/u
function lines(text,label,limit,read) {
  if (typeof text!=='string' || text.length>64000) throw Error('Invalid or oversized '+label+' list.')
  let count=0
  text.split('\n').forEach((line,i)=>{
    if (!line.trim()) return
    const fail=why=>{throw Error(label+' line '+(i+1)+' · '+why)}
    if (++count>limit || line.length>240) fail('Use up to '+limit+' lines and 240 characters per line.')
    read(clean(line),fail)
  })
}
export function compileKnowledge({words,patterns}) {
  const tags=new Map(), groups=new Set(), rules=[], seen=new Set()
  lines(words,'Words',1000,(line,fail)=>{
    const pair=key(line).split('=').map(clean)
    const [word,group]=pair
    if (pair.length!==2 || !word.split(' ').every(w=>literal.test(w)) || !slot.test('{'+group+'}'))
      fail('Use word = category, for example mosque = place.')
    if (!tags.has(word)) tags.set(word,new Set())
    if (tags.get(word).has(group)) fail('This word already has that category.')
    tags.get(word).add(group)
    groups.add(group)
  })
  lines(patterns,'Patterns',200,(line,fail)=>{
    const pair=line.split('=>').map(clean)
    const [pattern,output]=pair
    const match=output?.match(/^(todo|done|location|activity) (.+)$/i)
    if (pair.length!==2 || !match) fail('Use sentence => todo, done, location or activity followed by text.')
    const input=key(pattern).split(' '), names=new Set()
    for (const part of input) {
      if (literal.test(part)) continue
      const name=part.match(slot)?.[1]
      if (!name || !groups.has(name)) fail('Define '+part+' in Words first.')
      if (names.has(name)) fail('Use each category once per pattern.')
      names.add(name)
    }
    if (seen.has(key(pattern))) fail('Duplicate sentence pattern.')
    seen.add(key(pattern))
    const template=match[2].split(' ')
    for (const part of template)
      if (!literal.test(part) && !names.has(key(part).match(slot)?.[1]))
        fail('Use words or a category from the left side in the result.')
    rules.push({input,template,type:match[1].toLowerCase(),pattern})
  })
  const maxWords=Math.max(1,...Array.from(tags.keys(),word=>word.split(' ').length))
  return {tags,rules,maxWords}
}
export function saveKnowledge(book,{words,patterns}) {
  compileKnowledge({words,patterns})
  book.knowledge={words,patterns}
}

// Match the entire clause. Retain at most two paths per position, enough
// to detect ambiguity without enumerating every possible phrase split.
export function personalMatch({tags,rules,maxWords},text) {
  const words=clean(text).split(' '), hits=[]
  for (const rule of rules) {
    if (rule.input.length>words.length) continue
    let paths=new Map([[0,[new Map()]]])
    for (const part of rule.input) {
      const name=part.match(slot)?.[1], next=new Map()
      for (const [start,variants] of paths) {
        for (let end=start+1;end<=Math.min(words.length,start+(name?maxWords:1));end++) {
          const value=words.slice(start,end).join(' ')
          if (value.length>240) break
          if (name ? !tags.get(key(value))?.has(name) : key(value)!==part) continue
          if (!next.has(end)) next.set(end,[])
          const found=next.get(end)
          for (const v of variants) if (found.length<2)
            found.push(name?new Map(v).set(name,value):v)
        }
      }
      paths=next
      if (!paths.size) break
    }
    for (const values of paths.get(words.length)||[]) {
      if (hits.length) return {ambiguous:true}
      const title=rule.template.map(t=>values.get(key(t).match(slot)?.[1])??t).join(' ')
      hits.push({type:rule.type,title,place:values.get('place'),pattern:rule.pattern})
    }
  }
  return hits[0]
}
