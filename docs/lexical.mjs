// Spelling flags supply possible readings, never authority to change the book.
import groups from './vocabulary.mjs'
const roots = new Set(), forms = new Map()
for (const [flags,list] of Object.entries(groups)) {
  for (const word of list.split(' ')) {
    roots.add(word)
    const y = /[^aeiou]y$/.test(word)
    if (flags.includes('S')) {
      const plural = y ? word.slice(0,-1)+'ies' : word+(/[sxzh]$/.test(word)?'es':'s')
      forms.set(plural,[word,'plural or third person'])
    }
    if (flags.includes('D')) forms.set(y?word.slice(0,-1)+'ied':word+(/e$/.test(word)?'d':'ed'),[word,'past'])
    if (flags.includes('G')) forms.set(word.replace(/e$/,'')+'ing',[word,'ongoing'])
    if (flags.includes('D') || flags.includes('G')) forms.set(word,[word,'base'])
  }
}
for (const row of [
  'jog jogged jogging','chat chatted chatting','travel travelled travelling',
  'organise organised organising','practise practised practising','lie lay lying',
  'break broke breaking broken','throw threw throwing thrown','sweep swept sweeping',
  'lend lent lending','bring brought bringing','freeze froze freezing frozen',
  'sell sold selling','win won winning','hang hung hanging','dig dug digging',
  'wear wore wearing worn','fall fell falling fallen','grow grew growing grown'
]) {
  const [base,...other]=row.split(' ')
  forms.set(base,[base,'base'])
  other.forEach((word,i)=>forms.set(word,[base,['past','ongoing','participle'][i]]))
}
export function reading(word) {
  const pair=forms.get(word)
  if (pair) return {tag:'possible '+pair[1],lemma:pair[0],form:pair[1]}
  if (roots.has(word)) return {tag:'dictionary word',lemma:word}
}
