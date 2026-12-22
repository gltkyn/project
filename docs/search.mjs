import {kinds,shelf} from './lists.mjs'
import {day} from './model.mjs'

const fold=value=>value.normalize('NFC').toLowerCase().replaceAll('i\u0307','i')

// Build once for an open search sheet. Keep only derived strings and IDs.
// Match dates as displayed in each view. Overnight blocks cover both days.
export function searchIndex(book) {
  const rows=[]
  for (const kind of kinds) for (const r of shelf(book,kind)) {
    const start=r.session?.start??r.start??r.created
    const date=kind==='tasks' || kind==='dones' ? r.plannedDay||day(start) : day(start)
    const end=kind==='blocks'?day((r.session?.end??r.end)-1):date
    const tags=(r.tags??[]).map(fold)
    const text=fold([r.text,r.location,r.session?.location,r.locationGhost?.place,...tags].join(' '))
    rows.push({kind,id:r.id,date,end,start,text,tags})
  }
  rows.sort((a,b)=>b.date.localeCompare(a.date)||b.start-a.start)
  return ({query='',date='',kind=''})=>{
    const terms=fold(query).split(/\s+/).filter(Boolean)
    return rows.filter(row=>
      (!kind || row.kind===kind) && (!date || row.date<=date && row.end>=date) &&
      terms.every(t=>t.startsWith('#')?row.tags.includes(t.slice(1)):row.text.includes(t))
    ).map(({kind,id,date})=>({kind,id,date}))
  }
}
