import {reading} from './lexical.mjs'
// Small, inspectable English vocabulary. Unknown words stay literal.
const lexicon = new Map()
function add(tag,words) {
  for (const word of words.split(' ')) lexicon.set(word,{tag,lemma:word})
}
add('pronoun','i you he she it we they me him her us them myself someone everyone')
add('possessive','my your his our their its')
add('article','a an the')
add('conjunction','and or but then because when while so')
add('condition','if unless whether assuming suppose supposing')
add('preposition','at from to for in by until on into of with after before about around during through over')
add('auxiliary',"am is are was were be been have has had do did must will shall should can could would may might i'm i'll i've i'd")
add('negation',"not no never cannot can't don't won't didn't shouldn't wouldn't couldn't haven't hasn't hadn't isn't wasn't aren't ain't neither nor")
add('uncertainty','perhaps maybe possibly probably hopefully')
add('time','noon midnight am pm morning afternoon evening tonight later now ago')
add('day','today tomorrow yesterday monday tuesday wednesday thursday friday saturday sunday')
add('unit','min mins minute minutes h hr hrs hour hours day days week weeks')
add('place','library home office school work gym park hospital pharmacy bank kitchen cafe café shop store lab market airport station campus university supermarket garden class clinic museum restaurant beach there here')
add('noun','milk groceries lunch breakfast dinner coffee water mail email letter report book meeting bus train doctor dentist appointment homework exam car rent bills medicine dog presentation project phone room tickets laundry')
export const numbers = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ').map((s,i)=>[s,i]))
Object.assign(numbers,{thirty:30,forty:40,fifty:50,sixty:60,ninety:90})
add('number',Object.keys(numbers).join(' '))

const verbs = new Map()
function verb(base,past,progressive,participle) {
  for (const [word,form] of [[past,'past'],[participle,'participle'],[progressive,'ongoing'],[base,'base']]) {
    if (word && !(form==='participle' && word===past)) verbs.set(word,{tag:'verb',lemma:base,form})
  }
}
const irregular = [
  'be was being been','go went going gone','buy bought buying','bring brought bringing','get got getting gotten',
  'eat ate eating eaten','write wrote writing written','read read reading','meet met meeting','pay paid paying',
  'send sent sending','leave left leaving','do did doing done','have had having',
  'drive drove driving driven','ride rode riding ridden','run ran running','swim swam swimming swum',
  'wake woke waking woken','make made making made','take took taking taken','see saw seeing seen',
  'build built building','give gave giving given','sleep slept sleeping','drink drank drinking drunk',
  'feed fed feeding','find found finding','spend spent spending','speak spoke speaking spoken',
  'begin began beginning begun','sit sat sitting','teach taught teaching','learn learnt learning',
  'forget forgot forgetting forgotten','catch caught catching','choose chose choosing chosen',
  'draw drew drawing drawn','fly flew flying flown','keep kept keeping','put put putting',
  'shop shopped shopping','plan planned planning','stop stopped stopping','submit submitted submitting',
  'cut cut cutting','set set setting','drop dropped dropping','call called calling','check checked checking',
  'visit visited visiting','travel travelled travelling','log logged logging','think thought thinking',
  'wear wore wearing worn','back backed backing','sell sold selling','tell told telling','say said saying',
  'hit hit hitting','stand stood standing','hold held holding','sing sang singing','come came coming'
]
const irregularBases = new Set(irregular.map(row=>row.split(' ')[0]))
for (const base of ('accept add answer apply arrange arrive attend bake bathe book call cancel celebrate change charge check clean clear close collect complete confirm cook copy create dance deliver discuss download edit email exercise file fill finish fix fold follow help install join learn listen look message move need open order organize organise pack paint park pay phone pick plan practice practise prepare print purchase read record register remember renew repair reply research rest return review save schedule send share shop sign start stay stop study submit take talk text tidy train travel try turn update use visit wait walk want wash watch water work design play test deploy code develop meditate stretch shower relax brush post search sort scan export import backup upload reserve polish enjoy remind').split(' ')) {
  if (irregularBases.has(base)) continue
  const stem = base.replace(/e$/,'')
  verb(base,/[^aeiou]y$/.test(base)?base.slice(0,-1)+'ied':stem+'ed',stem+'ing')
}
// "Bath" can be a standalone action. "Bathed" and "bathing" belong to bathe.
verb('bath')
for (const row of irregular) verb(...row.split(' '))
export const lookupVerb = word => verbs.get(word.toLowerCase())
export function tagTokens(tokens) {
  return tokens.map((t,i) => {
    const word = t.raw.toLowerCase().replaceAll('’',"'")
    const prev = tokens[i-1]?.raw.toLowerCase()
    const next = tokens[i+1]?.raw.toLowerCase()
    let entry = lexicon.get(word)
    const v = lookupVerb(word)
    if (word === 'to' && next && lookupVerb(next)?.form==='base' &&
        !['go','going','went','drive','walk'].includes(prev)) entry={tag:'infinitive',lemma:word}
    else if (word==='am' && prev==='i') entry={tag:'auxiliary',lemma:'be'}
    else if (v && (!entry || (!['article','possessive','preposition'].includes(lexicon.get(prev)?.tag) &&
      !['have','do','did','was','had'].includes(word)) || prev==='to' && !['go','went','going'].includes(tokens[i-2]?.raw.toLowerCase()))) entry=v
    else if (t.kind==='word' && !entry) entry=reading(word)
    if (t.kind==='word' && !entry && /(?:ly)$/.test(word)) entry={tag:'possible adverb',lemma:word}
    return {...t,word,...(entry || {tag:t.kind==='word'?'unknown':t.kind,lemma:word})}
  })
}
