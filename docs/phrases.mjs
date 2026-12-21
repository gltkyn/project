import {reading} from './lexical.mjs'
import {lookupVerb} from './english.mjs'

const patterns=[
  ['tasks',/^(?:i (?:ought to|better|had better|really (?:need|have) to|mean to|aim to|am supposed to|am meant to)|i'm (?:supposed|meant) to|i'd better|it slipped my mind to|note to self[:,]?|i keep forgetting to)\s+/i],
  ['tasks',/^(?:i (?:should|must|will|might|could)(?: probably)? get around to |i need to get around to |i'm thinking of |i plan on |i'm planning on |i feel like )(?=[a-z]+ing\b)/i],
  ['tasks',/^i (?:should|must|will|might|could) (?:probably|really|finally) /i],
  ['dones',/^(?:i )?(?:finally |already |just )?(?:managed to|got around to|ended up) /i],
  ['dones',/^(?:i )?spent (?:the (?:whole |entire )?|all )(?:day|morning|afternoon|evening|night) (?=[a-z]+ing\b)/i]
]
export function phrase(text) {
  for (const [kind,pattern] of patterns) {
    const cue=text.match(pattern)?.[0]
    if (!cue) continue
    let action=text.slice(cue.length)
    const word=action.split(' ')[0].toLowerCase()
    const verb=lookupVerb(word) || reading(word)
    if (verb?.form==='ongoing') action=verb.lemma+action.slice(word.length)
    return {kind,cue:cue.trim(),action,review:true}
  }
}
export function pastAction(text) {
  const m=text.match(/^(i(?: have|'ve)?(?: just| finally| already)? )?([a-z]+)(\b.*)$/i)
  if (!m) return
  const [,subject,word,rest]=m
  const lower=word.toLowerCase()
  const v=lookupVerb(lower) || reading(lower)
  if (v?.form!=='past' && !(v?.form==='participle' && /have|'ve/i.test(subject||''))) return
  if (/^(be|have|need|want|plan|think|try|start|begin|hope|remember|keep|say|tell|wish|intend|expect|decide|promise|consider|prefer|seem|forget|mean|attempt|pretend|stop|avoid|fail|finish|complete)$/.test(v.lemma)) return
  if (!subject && (!rest.trim() || /^(?:that|it|out|up)$/i.test(rest.trim()))) return
  return {kind:'dones',cue:(subject||'')+word,action:v.lemma+rest,review:true}
}

// A shared intention can govern several verb phrases. Keep the original
// wording of each phrase so its own clock, duration and place travel with it.
export function planParts(action) {
  const head=action.match(/^[a-z]+\b/i)?.[0]
  if (!head || lookupVerb(head)?.form!=='base') return [action]
  const parts=[]
  let from=0
  const join=/,?\s+(?:and(?: then)?|then)\s+(?:to )?(?=([a-z]+)\b)/gi
  for (const match of action.matchAll(join)) {
    if (lookupVerb(match[1])?.form!=='base') continue
    const left=action.slice(from,match.index), right=action.slice(match.index+match[0].length)
    // "Go to the library and work there" describes one located activity.
    if (/^go to /i.test(left) && /^[^,]*?\bthere\b/i.test(right)) continue
    // Protect incomplete predicates and nouns with a second verb reading,
    // e.g. "try and call", "buy soap and bath towels", "buy bread and water".
    if (/^(?:try|go|come|stop|pick|take|give|buy|wash|clean|cut|make|bring|put|send|call|write to|go to)$/i.test(left)) continue
    if (/^(?:bath|shower)\s+(?!for\b|at\b|from\b|in\b|and\b|then\b|today\b|tomorrow\b)/i.test(right)) continue
    if (!/then/i.test(match[0]) && /^(?:buy|get|order|bring|pack|pick up|purchase)\b/i.test(left) &&
        /^(?:bath|shower|water|drink|book|dress|brush|watch|paint|milk|cleaning|paper)\b/i.test(right)) continue
    parts.push(left)
    from=match.index+match[0].length
  }
  parts.push(action.slice(from))
  return parts
}
