import {progressLike} from './progress.mjs'
import {compileKnowledge,personalMatch} from './knowledge.mjs'
import {phrase,pastAction,planParts} from './phrases.mjs'
import {tokenize} from './tokenize.mjs'
import {tagTokens,lookupVerb} from './english.mjs'
import {day} from './model.mjs'
import {extractWhen,dateLead,clockLead,extractRecurrence} from './when.mjs'

const first = /^(?:i (?:promise to|need to|have to|must|plan to|intend to|am going to|will|shall|'?ve got to)|i'm going to|i've got to|i'll|remind me to|need to|have to|must|remember to)(?:\s+|$)/i
const tentative = /^(?:i (?:want to|hope to|would like to|might|may|could|should|can|am planning to)|i'd like to|i'm planning to|maybe i(?:'ll| will| should| could)?)\s+/i
const done = /^(?:i (?:have |just )?(?:finished|completed)(?: doing)?|i've (?:just )?(?:finished|completed))(?:\s+|$)/i
const negative = /\b(?:no|not|never|cannot|neither|nor|hardly|without|mustn't|won't|can't|don't|didn't|isn't|wasn't|aren't|shouldn't|couldn't|haven't|hadn't|wouldn't|wont|cant|dont|didnt|havent|forgot|failed|stopped|cancelled|canceled|avoided|skip(?:ped)?)\b/i
const conditional = /\b(?:if|unless|whether|suppose|supposing|assuming|wish|instead of|pretend|would have|should have|might have|could have|used to|whenever|quoted|said|says|told|thought|dreamt|dreamed)\b/i
const upper = s => s.charAt(0).toUpperCase()+s.slice(1)
const placeName = s => /^(?:library|park|gym|office|store|bank|market|airport|station|supermarket|pharmacy|museum|beach|hospital|lab|clinic|restaurant|kitchen|garden)$/i.test(s) ? 'the '+s.toLowerCase():s
function sentences(tokens,text) {
  const output=[]
  let current='', end=0
  const bytes=new TextEncoder().encode(text)
  function flush() {
    if (current.trim()) output.push(current.trim())
    current=''
  }
  for (const [i,t] of tokens.entries()) {
    const gap=bytes.subarray(end,t.start)
    if (gap.includes(10)) flush()
    if (current && gap.length) current+=' '
    current+=t.raw
    end=t.end
    const next=tokens[i+1]
    if (/[;?!…]/.test(t.raw) || t.raw==='.' && (
      !next || (next.start!==t.end && !/^(?:mr|mrs|dr|ms|prof|e\.g|i\.e|[ap]\.m)$/i.test(current.split(' ').at(-1).slice(0,-1)))
    )) flush()
  }
  flush()
  return output
}
function takeLeadingTimes(text) {
  const leading=[], sharedDays=[]
  for (let i=0;i<2;i++) {
    const date=text.match(dateLead)
    const m=date || text.match(clockLead)
    if (!m) break
    leading.push(m[1])
    if (date) sharedDays.push(m[1])
    text=text.slice(m[0].length)
  }
  return {leading,sharedDays,text}
}
function splitClauses(sentence,now,knowledge) {
  // Never detach something that may be inside a quote, question or condition.
  if (/[?"“”‘]/.test(sentence) || conditional.test(sentence)) return [sentence]
  sentence=sentence.replace(/\b(from|between) ([01]?\d|2[0-3])\.([0-5]\d) (to|and) ([01]?\d|2[0-3])\.([0-5]\d)\b/gi,'$1 $2:$3 $4 $5:$6')
  const frontRepeat=sentence.match(/^([^,]+),\s+(?=i\b)/i)
  if (frontRepeat && extractRecurrence(frontRepeat[1])?.text==='') sentence=frontRepeat[1]+' '+sentence.slice(frontRepeat[0].length)
  const {leading,text}=takeLeadingTimes(sentence)
  // A comma after a fronted modifier does not start a second action.
  const front=text.match(/^((?:at|in|for)\b[^,]*),\s+(?=i\b)/i)
  sentence=[...leading,text].join(' ')
  if (front) {
    const rest=extractWhen(front[1],now,false).text
    if (!rest || (/^(at|in) /i.test(rest) && knownPlace(rest.slice(3),knowledge)))
      sentence=[...leading,front[1],text.slice(front[0].length)].join(' ')
  }
  return sentence.split(/(?:,?\s+(?:and|but|then)(?:\s+then)?\s+|,\s+)(?=i(?:\s|['’]))/i)
}
function intent(text) {
  const label=text.match(/^(to-?do|done)\s*[:\-]\s*/i)
  if (label) return {kind:label[1].toLowerCase()==='done'?'dones':'tasks',cue:label[1],action:text.slice(label[0].length),review:false}
  const extended=phrase(text)
  if (extended) return extended
  for (const [pattern,kind,review] of [[first,'tasks',false],[tentative,'tasks',true],[done,'dones',false]]) {
    const cue=text.match(pattern)?.[0]
    if (!cue) continue
    let action=text.slice(cue.length).trim()
    if (/going to/i.test(cue) && /^(?:the |a |an |my |school\b|library\b|work\b$|gym\b|class\b|university\b)/i.test(action))
      action='go to '+action
    return {kind,cue:cue.trim(),action,review}
  }
  const match=text.match(/^(i(?: have|'ve)?(?: just)?)\s+([a-z]+)\b(.*)$/i)
  if (match) {
    const [,subject,word,rest]=match, verb=lookupVerb(word)
    if (verb && (['past','participle'].includes(verb.form) || ['read','cut','set','put','hit'].includes(verb.lemma)) &&
        !['be','have','need','want','plan','think','try','start','begin','hope','remember','learn to','keep','say','tell'].includes(verb.lemma)) {
      if (verb.form==='participle' && !/have|'ve/i.test(subject)) return
      return {kind:'dones',cue:subject+' '+word,action:verb.lemma+rest,review:verb.form==='base'&&!/have|'ve/i.test(subject) || ['leave','forget','feel','find','hear','see','get','think','keep'].includes(verb.lemma)}
    }
  }
  const ongoing=text.match(/^(i am|i'm) ([a-z]+)\b(.*)$/i)
  if (ongoing && lookupVerb(ongoing[2])?.form==='ongoing' && /\b(?:tomorrow|next|tonight|at \d|from \d)/i.test(text))
    return {kind:'tasks',cue:ongoing[1],action:lookupVerb(ongoing[2]).lemma+ongoing[3],review:true}
  return pastAction(text)
}
function knownPlace(name,knowledge) {
  const bare=name.toLowerCase().replace(/^the /,'')
  return knowledge?.tags.get(bare)?.has('place') || /^(home|school|work|university)$/i.test(bare) || placeName(bare)!==bare
}

// Keep verb arguments in order. Only move a bounded place phrase and
// recognized time modifiers within one predicate.
function flexibleClause(text,now,knowledge) {
  const timing=extractWhen(text,now,false)
  let core=timing.text.replace(/\s+,/g,',')
  if (/\b(?:and|then|or|but|while|because|before|after|until|though|who|that)\b/i.test(core)) return
  const original=core
  let suffix=''
  const m=core.match(/\b(at|in) ((?:the )?[\p{L}'-]+(?: [\p{L}'-]+)*)/iu)
  if (m) {
    const words=m[2].split(' ')
    for (let n=words.length;n>0;n--) {
      const name=words.slice(0,n).join(' ')
      if (!knownPlace(name,knowledge)) continue
      const phrase=m[1].toLowerCase()+' '+name
      const left=core.slice(0,m.index).trim(), right=core.slice(m.index+phrase.length).trim()
      if (right && (!left || /^(?:i(?:'ll| will| must| need to| have to| plan to| intend to| am going to)?)[,]?$/i.test(left))) {
        suffix=' '+phrase
        core=[left.replace(/,$/,''),right.replace(/^,\s*/,''),phrase].filter(Boolean).join(' ')
      }
      break
    }
  }
  if (suffix && /\b(?:at|in) /i.test(core.slice(0,-suffix.length))) return
  core=core.replace(/,+/g,',').replace(/^(i(?:'ll| will| must| need to| plan to)?),\s+/i,'$1 ')
  if (/^(can|could|why|when|do|did|who|how|what|where|should|would|will)\b/i.test(core)) return
  const variants=[core]
  const body=suffix?core.slice(0,-suffix.length):core
  const plan=body.match(/^(?:my (?:plan|intention) is to|i have plans to) (.+)$/i)
  const gerund=body.match(/^([a-z]+ing)(.*?) is (?:my plan|what i plan to do)$/i) ||
    body.match(/^i plan on ([a-z]+ing)(.*)$/i)
  const verb=gerund && lookupVerb(gerund[1])
  if (plan) variants.push('I will '+plan[1]+suffix)
  if (verb?.form==='ongoing') variants.push('I will '+verb.lemma+gerund[2]+suffix)
  const canonical=variants.at(-1)
  const recognized=intent(canonical)
  return {original,variants,canonical,recognized}
}
function inspectClause(raw,now,knowledge) {
  let text=raw.replaceAll('’',"'").trim().replace(/\s+/g,' ')
  const skip = reason => [{raw,reason}]
  if (text.includes('?') || /^(?:can|could|why|when|do|did|who|how|what|where|should|would|will)\b/i.test(text)) return skip('Question')
  if (/["“”‘]|(?:^|\s)'|'(?:\s|$)/.test(text)) return skip('Quoted text')
  if (progressLike(text) && !first.test(text) && !tentative.test(text)) return skip('Partial report; kept as progress evidence, not a completed action.')
  if (negative.test(text)) return skip('Negative or cancelled statement')
  if (conditional.test(text)) return skip('Conditional or reported statement')
  text=text.replace(/[.!;,…]+$/,'').trim()
  const recurrence=extractRecurrence(text)
  if (recurrence?.unsupported) return skip('Unsupported or ambiguous recurrence; kept in Diary.')
  if (recurrence) {
    const stripped=recurrence.text.replace(/\bstarting (?=today\b|tomorrow\b|\d{4}-\d\d?-\d\d?\b)/i,'')
    const parts=inspectClause(stripped,now,knowledge)
    if (!parts.some(p=>p.kind==='tasks')) return skip('No recurring plan detected; kept in Diary.')
    if (parts.some(p=>p.kind!=='tasks')) return skip('Check which action repeats.')
    return parts.map(p=>{
      const warnings=[...p.warnings]
      if (parts.length>1) warnings.push('Check which actions repeat.')
      if (p.start || p.end) warnings.push('Fixed recurring clock times are not supported. Review the Daily; its times are suggestions.')
      if (p.journey) warnings.push('Review recurring travel and activity as separate Dailies.')
      return {...p,raw,kind:'routines',journey:null,recurrence:{everyDays:recurrence.everyDays,weekdays:recurrence.weekdays,anchorDay:p.date||day(now)},
        evidence:[...p.evidence.map(e=>e.replace(/ → Todo$/,' → Daily')),recurrence.phrase+' → recurring Daily'],warnings}
    })
  }
  // Unrecognized recurring periods must not be mistaken for a one-off plan.
  if (/\bevery (?:\d+ |[a-z]+ )?(?:hours?|minutes?|months?|years?)\b|\b(?:twice|thrice|\d+ times) (?:a|per) (?:day|week)\b|\bmonthly\b|\byearly\b/i.test(text))
    return skip('Unsupported recurrence; kept in Diary.')
  const corrections=[]
  // Expand coordinated completions only when both verb forms are clear.
  const pair=text.match(/^I (did )?([a-z]+)([^,;]*?) and (?:then )?([a-z]+)$/i)
  if (pair && !/\band\b/i.test(pair[3])) {
    const a=lookupVerb(pair[2].toLowerCase()), b=lookupVerb(pair[4].toLowerCase())
    if (a?.form===(pair[1]?'base':'past') && b?.form==='past' &&
        ['go','work','study','walk','cook','clean','run'].includes(a.lemma) &&
        ['bathe','work','study','walk','cook','clean','run','shower'].includes(b.lemma)) {
      return [a.lemma+pair[3],b.lemma==='bathe'?'bath':b.lemma].flatMap(action=>
        inspectClause('Done: '+action,now,knowledge).map(part=>({...part,raw})))
    }
  }
  text=text.replace(/\bill (?=[a-z]+)/i,(word,index)=>{
    if (!/(?:^|\s)from \d{1,2}:\d\d to \d{1,2}:\d\d\s*$/i.test(text.slice(0,index))) return word
    corrections.push("ill → I'll")
    return "I'll "
  })
  text=text.replace(/\bther\s+e\b/gi,s=>{corrections.push(s+' → there');return 'there'})
    .replace(/\bfor an? (?=\d)/gi,s=>{corrections.push(s.trim()+' → for');return 'for '})
  const {leading,sharedDays,text:statement}=takeLeadingTimes(text)
  const flex=flexibleClause(statement,now,knowledge)
  if (knowledge?.rules.length) {
    let match=personalMatch(knowledge,statement)
    if (!match) {
      const stripped=extractWhen(statement,now,false)
      if (stripped.facts.length) match=personalMatch(knowledge,stripped.text)
    }
    if (!match && flex) {
      for (const variant of flex.variants) {
        match=personalMatch(knowledge,variant)
        if (match) break
      }
    }
    if (match?.ambiguous) return skip('Multiple personal patterns match. Check Words and patterns.')
    if (match) {
      const {type,title,pattern,place}=match
      const cue='Personal pattern · '+pattern
      if (type==='location' || type==='activity') return skip(cue+' → '+type+' · '+title)
      const kind=type==='todo'?'tasks':'dones'
      const when=extractWhen([statement,...leading].join(' '),now,kind==='dones')
      const proposal=inspectAction(raw,now,{kind,cue,personal:true},title,[],corrections,{...when,text:title})
      if (place) proposal.location=place
      return [proposal]
    }
  }
  const recognized=intent(statement)
  if (flex?.recognized?.action && (flex.canonical!==flex.original || !recognized)) {
    const r=flex.recognized
    const timing=extractWhen(text,now,r.kind==='dones')
    corrections.push('Read as → '+flex.canonical)
    const p=inspectAction(raw,now,r,r.action,[],corrections,{...timing,text:r.action},knowledge?.tags)
    if (p) return [p]
  }
  if (!recognized) return skip('No supported personal plan or completed action')
  if (!recognized.action) return skip('Missing action')
  const {action,kind}=recognized
  const parts=kind==='tasks' ? planParts(action) : [action]
  const proposals=parts.map((piece,i)=>{
    // A leading day covers the whole plan. A single clock cannot start
    // every action at once.
    const dates=i===0 ? leading : sharedDays
    return inspectAction(raw,now,recognized,piece,dates,corrections,null,knowledge?.tags)
  })
  if (proposals.some(p=>!p)) return skip('Missing action')
  if (parts.length>1) {
    const trailingDay=proposals.at(-1).date
    const shared=trailingDay && !proposals.at(-1).start && proposals.slice(0,-1).every(p=>!p.date)
    for (const [i,p] of proposals.entries()) {
      p.evidence.push('Action '+(i+1)+' of '+parts.length+' → '+parts[i])
      if (shared) {
        p.date=trailingDay
        p.warnings.push('Check which actions share the date.')
      }
    }
  }
  return proposals
}

function inspectAction(raw,now,{kind,cue,review,personal},action,leading,corrections,timing,tags) {
  const evidence=[cue+' → '+(kind==='dones'?'Done':'Todo'),...corrections]
  if (kind==='tasks') action=action.replace(/^go gome\b/i,()=>{
    evidence.push('go gome → go home')
    return 'go home'
  })
  const when=timing || extractWhen([action,...leading].join(' '),now,kind==='dones')
  const {date,start,end,minutes,facts,warnings}=when
  let title=when.text.replace(/[, ]+$/,'')
  if (!title) return
  if (review) warnings.push('Check the intention or tense.')
  evidence.push(...facts)
  let location=/^go home$/i.test(title)?'home':null
  // Resolve "there" only against a destination in this very clause.
  const travel=title.match(/^go to (.+?)\s*,?\s+(?:and(?: then)?|then)\s+(.+?)\s+there$/i)
  if (travel && !/\b(?:and|or|then)\b/i.test(travel[1])) {
    location=placeName(travel[1].replace(/,$/,''))
    title=travel[2]+' at '+location
    evidence.push('there → '+location)
  } else {
    const dest=title.match(/^(.*?\b(?:at|in|go to)) ((?:the )?[\p{L}'-]+)$/iu)
    if (dest) { location=placeName(dest[2]);title=dest[1]+' '+location }
    if (/\b(?:here|there|it|this|that|them)\b/i.test(title)) warnings.push('Check what the reference means.')
  }
  if (/\b(?:and|then|but|because|when|while|so|maybe|perhaps|possibly|might|probably|weekly|usually|always)\b|[,;:]/i.test(title))
    warnings.push('Check the full action.')
  if (/\b(?:not|never|almost|nearly|barely|usually|regret|doubt|often|tend|seem|pretend|used to)\b/i.test(title)) warnings.push('Check the intention.')
  if (/\b(?:tomorrow|yesterday|today|after|next|last|before)\b/i.test(title)) warnings.push('Check the date.')
  const word=title.match(/^[a-z]+/i)?.[0] || ''
  const v=lookupVerb(word)
  if (!personal && kind==='dones' && ['past','ongoing','participle'].includes(v?.form)) title=v.lemma+title.slice(word.length)
  if (kind==='dones' && /^(?:finished|completed)/i.test(cue.replace(/^i(?:'ve| have)? (?:just )?/i,'')) && !v)
    title=(/completed/i.test(cue)?'Complete ':'Finish ')+title
  let knownActivity=false
  if (tags?.size) {
    const lower=title.toLowerCase()
    for (const [word,groups] of tags) {
      if (groups.has('place') && (lower==='go to '+word || lower.endsWith(' at '+word) || lower.endsWith(' in '+word))) {
        location=title.slice(-word.length)
        evidence.push('Personal place → '+location)
      }
      if (groups.has('activity') && (lower===word || lower.startsWith(word+' '))) {
        evidence.push('Personal activity → '+word)
        knownActivity=true
      }
    }
  }
  if (!personal && !knownActivity && kind==='tasks' && (!v || v.form!=='base') && !/^to-?do/i.test(cue)) warnings.push('Check the action word.')
  if (kind==='dones' && /\b(?:every|often|usually|regularly|almost|nearly|trying)\b/i.test(action)) warnings.push('Check completion.')
  if (when.deadline) warnings.push('A deadline does not specify a start.')
  const requiredMinutes=kind==='tasks' && minutes && /^(?:i (?:will|promise to)|i'll)$/i.test(cue) && /\bfor\b/i.test(raw) ? minutes : undefined
  return {raw,kind,text:upper(title),...(requiredMinutes?{requiredMinutes}:{}),...(travel && location && kind==="tasks"?{journey:location}:{}),date,start,end,minutes,location,evidence,warnings:[...new Set(warnings)]}
}

// Safe default for unusual or oversized notes. Diary always saves the original.
export function interpret(text,now,source) {
  const result={tokens:[],proposals:[],notes:[]}
  if (text.length>16000) {
    result.notes.push({reason:'Long note kept in Diary without analysis.'})
    return result
  }
  const tokens=tagTokens(tokenize(text))
  const knowledge=source && compileKnowledge(source)
  if (knowledge) for (const token of tokens) {
    const tags=knowledge.tags.get(token.word)
    if (tags) token.tag=[...tags].join(' · ')
  }
  result.tokens=tokens
  // A multi-sentence quotation cannot safely be treated as personal intent.
  if (/["“”‘]/.test(text) || /(?:^|\s)'[^']+['’](?:[.,!?]|\s|$)/.test(text)) {
    result.notes.push({reason:'Quoted text'})
    return result
  }
  for (const sentence of sentences(tokens,text)) {
    for (const raw of splitClauses(sentence,now,knowledge)) {
      if (raw.length>1200) {result.notes.push({reason:'Long sentence kept in Diary.'});continue}
      for (const part of inspectClause(raw,now,knowledge)) {
        if (part.kind) result.proposals.push(part)
        else result.notes.push(part)
      }
    }
  }
  return result
}

