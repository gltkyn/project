import {cue,observe,pending,running,segments,reviewSession} from './librarian.mjs'
import {atHome,hasHome,rememberHome,forgetHome} from './home.mjs'
import {prepare,applyDraft,suggestSlot} from './actions.mjs'
import {tokenizerName} from './tokenize.mjs'
import {links} from './model.mjs'
import {pad,day,clock,shift,stamp,interval,write,find,complete,reopen,rename,remove,schedule,validate} from './model.mjs'
import {openBook,access} from './storage.mjs'
import {icon} from './icons.mjs'

const $ = s => document.querySelector(s)
const pages = $('#pages'), journal = $('#journal'), writing = $('#writing')
const pageNames = Array.from(pages.children, el => el.getAttribute('aria-label'))
const sheet = $('#sheet'), form = $('#details'), notice = $('#notice')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const countLabel = (n, label, plural=label+'s') => n+' '+(n===1?label:plural)
const names = {literal:'Diary only',entries:'Diary entry',tasks:'Todo',dones:'Done',blocks:'Time block'}
let current, busy = false, page = 1, mode = 'entries', date = day(), toastTimer, historyOpen = false
let lastDay = date, storageError = false
const live = () => current.book
const node = (tag,cls,text) => {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text != null) n.textContent = text
  return n
}
const action = (label, glyph, fn, cls) => {
  const btn = node('button',cls)
  btn.type = 'button'
  btn.setAttribute('aria-label',label)
  if (glyph) btn.innerHTML = icon(glyph)
  else btn.textContent = label
  btn.onclick = fn
  return btn
}
document.querySelectorAll('[data-icon]').forEach(btn => btn.innerHTML = icon(btn.dataset.icon))
const niceDate = key => new Date(key+'T12:00').toLocaleDateString('en-GB',{
  day:'numeric',month:'short',year:key.slice(0,4) === day().slice(0,4) ? undefined : 'numeric',weekday:'short'
})
function relative(key) {
  if (key === day()) return 'Today'
  if (key === shift(day(),-1)) return 'Yesterday'
  if (key === shift(day(),1)) return 'Tomorrow'
  return niceDate(key)
}
function toast(text,label,fn,ms=5000) {
  clearTimeout(toastTimer)
  notice.hidden = false
  $('#notice span').textContent = text
  const btn = $('#notice button')
  btn.hidden = !fn
  btn.textContent = label || ''
  btn.onclick = () => { notice.hidden = true; fn?.() }
  if (ms) toastTimer = setTimeout(() => notice.hidden = true,ms)
}
function report(e) {
  const message = e.name === 'Error' ? e.message : 'Could not save on this device. Check available storage and try again.'
  if (sheet.open) {
    let error = form.querySelector('.error')
    if (!error) {
      error = node('p','error')
      error.setAttribute('role','alert')
      form.append(error)
    }
    error.textContent = message
    error.scrollIntoView({block:'nearest'})
  } else toast(message,'Dismiss',() => {},0)
}
async function change(mutate,message,after,keep) {
  if (busy) return
  if (!current) return toast('Storage unavailable. Your text has not been saved.',null,null,0)
  busy = true
  const before = current
  try {
    current = await access(current,mutate)
  } catch(e) {
    report(e)
    return
  } finally {busy = false}
  if (sheet.open) sheet.close()
  render()
  if (message) {
    const revision = current.revision
    toast(message,'Undo',() => {
      if (current.revision !== revision) return toast('A newer change was saved.')
      change(book => {
        Object.assign(book,before.book)
        keep?.(book)
      },'',() => toast(keep?'Undone · Diary kept':'Undone'))
    })
  }
  after?.()
}

// Navigation. Lock the gesture axis after the first intentional movement.
// The browser keeps native vertical scrolling and selection inside text fields.
function sections() {
  historyOpen = page === 1 && journal.scrollTop > journal.clientHeight * .55
  document.body.classList.toggle('inside',page !== 1 || historyOpen)
  $('#footNav').hidden = page === 1 && !historyOpen
  for (const nav of document.querySelectorAll('nav')) {
    Array.from(nav.children).forEach((btn,i) => {
      if (i === page) btn.setAttribute('aria-current','page')
      else btn.removeAttribute('aria-current')
    })
  }
}
function go(target,instant=false) {
  page = Math.max(0,Math.min(3,target))
  if (page !== 1) writing.blur()
  if (page === 1 && !instant && !historyOpen && journal.scrollTop < journal.clientHeight*.5) journal.scrollTop = 0
  pages.style.transition = instant || reduce.matches ? 'none' : 'transform .31s cubic-bezier(.22,.72,.22,1)'
  pages.style.transform = 'translate3d('+(-page*100)+'%,0,0)'
  Array.from(pages.children).forEach((el,i) => el.inert = i !== page)
  sections()
}
function diaryScroll(history) {
  go(1)
  journal.scrollTo({top:history ? $('#greeting').offsetHeight : 0,behavior:reduce.matches?'instant':'smooth'})
}
for (const nav of document.querySelectorAll('nav')) {
  pageNames.forEach((name,i) => {
    const btn = action(name,null,() => i === 1 ? diaryScroll(false) : go(i))
    btn.replaceChildren(node('i'))
    nav.append(btn)
  })
}
journal.onscroll = sections
$('#backToWrite').onclick = () => diaryScroll(false)
let drag
pages.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button || e.target.closest('input,textarea,select') || sheet.open) return
  drag = {id:e.pointerId,x:e.clientX,y:e.clientY,at:e.timeStamp}
})
pages.addEventListener('pointermove', e => {
  if (e.pointerId !== drag?.id) return
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y
  if (!drag.active) {
    if (Math.max(Math.abs(dx),Math.abs(dy)) < 9) return
    if (Math.abs(dx) < Math.abs(dy)*1.2) {drag = null; return}
    drag.active = true
    pages.setPointerCapture(e.pointerId)
    pages.style.transition = 'none'
  }
  const delta = (!page && dx>0) || (page===3 && dx<0) ? dx*.18 : dx
  pages.style.transform = 'translate3d(calc('+(-page*100)+'% + '+delta+'px),0,0)'
})
function release(e) {
  if (drag?.id !== e.pointerId) return
  const gesture = drag
  drag = null
  if (!gesture.active) return
  const dx = e.clientX-gesture.x
  const threshold = Math.min(105,pages.clientWidth*.21)
  const pass = Math.abs(dx)>threshold || (Math.abs(dx)>35 && e.timeStamp-gesture.at<280)
  go(e.type === 'pointerup' && pass ? page-Math.sign(dx) : page)
}
pages.addEventListener('pointerup',release)
pages.addEventListener('pointercancel',release)
document.addEventListener('keydown',e => {
  if (sheet.open || e.target.closest('input,textarea,select') || e.altKey || e.metaKey || e.ctrlKey) return
  if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
    e.preventDefault()
    go(page + (e.key==='ArrowLeft' ? -1 : 1))
  }
})
let wheelLock = 0
pages.addEventListener('wheel',e => {
  if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.ctrlKey || !e.deltaX) return
  e.preventDefault()
  if (Date.now()-wheelLock > 350 && Math.abs(e.deltaX)>8) go(page+Math.sign(e.deltaX))
  wheelLock = Date.now()
},{passive:false})
go(1,true)

// Diary is always persisted verbatim. Undoing an automatic action keeps its source.
function saveDiary(raw) {
  const created=Date.now()
  let analysis,entry,observed
  const event=cue(raw)
  try { if (!event) analysis=prepare(live(),raw,created) } catch { /* Keep writing available on a parser error. */ }
  const auto=analysis?.automatic && analysis.drafts[0]
  const message=auto ? (auto.kind==='tasks'?'Todo':'Done')+(auto.bookTime?' + Timeline':'')+' · '+auto.text : ''
  change(book=>{
    entry=write(book,'entries',raw)
    entry.created=created
    if (event) observed=observe(book,entry)
    else if (auto) applyDraft(book,entry.id,auto)
  },message,()=>{
    if (writing.value===raw) clearWriting()
    if (event) {
      if (!observed) return toast('Saved to Diary · Timeline unchanged')
      notice.hidden=true
      if (event==='start') locateSession(observed)
      refreshSessions()
      return
    }
    if (auto) return
    if (analysis?.drafts.length) {
      writing.blur()
      return review(entry,analysis)
    }
    toast(analysis?'Saved to Diary':'Saved without interpretation','View',()=>{writing.blur();diaryScroll(true)})
  },book=>book.entries.unshift(entry))
}
function inspect(entry) {
  try {
    const analysis=prepare(live(),entry.text,entry.created,entry.id,Date.now())
    const index=analysis.drafts.findIndex(d=>!d.used)
    review(entry,analysis,Math.max(index,0),true)
  } catch(e) { report(e) }
}
function evidence(entry,analysis,draft,expanded) {
  const details=node('details','evidence')
  details.open=expanded
  details.append(node('summary','', 'How it was read'))
  details.append(node('blockquote','',entry.text))
  if (draft) for (const rule of draft.evidence) details.append(node('p','',rule))
  for (const note of analysis.notes) details.append(node('p','',note.reason+(note.raw?' · '+note.raw:'')))
  const {tokens}=analysis
  if (tokens.length) {
    details.append(node('h3','',countLabel(tokens.length,'token')+' · '+tokenizerName+' · offline'))
    const words=node('div','words')
    let shown=0
    const load=action('More words',null,()=>{
      for (const t of tokens.slice(shown,shown+80)) {
        const tag=node('div')
        tag.append(node('b','',t.raw),node('span','',t.tag+(t.form?' · '+t.form:'')+(t.lemma!==t.word?' → '+t.lemma:'')))
        words.append(tag)
        shown++
      }
      load.hidden=shown>=tokens.length
    },'ghost')
    details.append(words,load)
    load.click()
  }
  form.append(details)
}
function toggle(label,checked) {
  const wrap=node('label','toggle',label)
  const box=node('input')
  box.type='checkbox'
  box.checked=checked
  wrap.prepend(box)
  form.append(wrap)
  return box
}
const durationText = n => [n>=60?Math.floor(n/60)+'h':'',n%60?n%60+'m':''].filter(Boolean).join(' ')
function review(entry,analysis,index=0,inspecting=false) {
  const drafts=analysis.drafts,d=drafts[index]
  show(!d?'Diary only':d.used?'Linked action':d.kind==='tasks'?'Review Todo':'Review Done')
  if (drafts.length>1) {
    const choices=node('div','choices')
    drafts.forEach((item,i)=>{
      const btn=action('Action '+(i+1),null,()=>review(entry,analysis,i,inspecting),i===index?'primary':'ghost')
      btn.textContent=(item.used?'✓ ':'')+(i+1)
      choices.append(btn)
    })
    form.append(choices,node('p','',d.raw))
  }
  if (!d || d.used) {
    form.append(node('p','',d?'This part of the entry is already linked.':'Your words are saved. No action was detected.'))
    evidence(entry,analysis,d,true)
    form.append(action('Close',null,()=>sheet.close(),'primary'))
    return
  }
  const title=field(d.kind==='tasks'?'Task':'Accomplishment','text',d.text)
  title.rows=1
  const match=d.matchId && toggle('Complete the matching Todo',true)
  if (match) {
    title.readOnly=true
    match.onchange=()=>{title.readOnly=match.checked;if (match.checked) title.value=d.text}
  }
  const dateInput=field('Date','date',d.date||d.suggestedDay||'')
  dateInput.required=false
  const addBlock=toggle('Add to Timeline'+(d.minutes?' · '+durationText(d.minutes):''),d.bookTime)
  const times=node('div','dual')
  const first=field('Starts','time',d.start||'')
  const last=field('Ends','time',d.end||'')
  times.append(first.parentElement,last.parentElement)
  form.append(times)
  const tip=node('p','slot')
  form.append(tip)
  if (d.warnings.length) form.append(node('p','caution',d.warnings.join(' ')))
  const offer=d.alternative
  const later=offer && action('Use '+offer.start+'–'+offer.end,null,()=>{
    first.value=offer.start
    last.value=offer.end
    addBlock.checked=true
    proposed=true
    update()
  },'ghost')
  if (later) form.append(later)
  const bar=node('div','bar')
  const save=node('button','primary')
  save.type='submit'
  bar.append(action('Diary only',null,()=>{sheet.close();toast('Kept in Diary')}),save)
  form.append(bar)
  let proposed=d.proposed
  function update() {
    const on=addBlock.checked
    if (later) later.hidden=dateInput.value!==d.date || (on && proposed)
    let duration=d.minutes
    if (on && dateInput.value && first.value && last.value) {
      try {
        const range=interval(dateInput.value,first.value,last.value)
        duration=(range.end-range.start)/60000
      } catch {}
    }
    addBlock.parentElement.lastChild.textContent='Add to Timeline'+(duration?' · '+durationText(duration):'')
    times.hidden=!on
    first.disabled=last.disabled=!on
    dateInput.required=on
    save.textContent=on?'Add both':match?.checked?'Complete Todo':d.kind==='tasks'?'Add Todo':'Log Done'
    tip.textContent=on && proposed?'Suggested free time. Change it or turn off Timeline.':
      on && first.value && last.value && last.value<first.value?'Ends the following day.':''
    tip.hidden=!tip.textContent
  }
  let suggestedDate=!d.date && d.suggestedDay
  addBlock.onchange=()=>{
    if (suggestedDate) dateInput.value=addBlock.checked?suggestedDate:''
    if (addBlock.checked && !dateInput.value) dateInput.value=day()
    update()
  }
  dateInput.oninput=()=>{suggestedDate=null;proposed=false;update()}
  last.oninput=()=>{proposed=false;update()}
  first.oninput=()=>{
    proposed=false
    if (first.value && d.minutes && dateInput.value) {
      try { last.value=clock(stamp(dateInput.value,first.value)+d.minutes*60000) } catch {}
    }
    update()
  }
  if (match) match.addEventListener('change',update)
  update()
  evidence(entry,analysis,d,inspecting)
  form.onsubmit=e=>{
    e.preventDefault()
    const choice={...d,text:title.value,date:dateInput.value||null,
      start:!addBlock.checked && offer && proposed?d.start:first.value,end:last.value,
      bookTime:addBlock.checked,matchId:match?.checked?d.matchId:null}
    const label=choice.kind==='tasks'?'Todo':'Done'
    change(book=>applyDraft(book,entry.id,choice),label+(choice.bookTime?' + Timeline':'')+' saved',()=>{
      if (drafts.length>index+1) {
        const next=prepare(live(),entry.text,entry.created,entry.id,Date.now())
        const i=next.drafts.findIndex((part,j)=>j>index && !part.used)
        if (i!==-1) return review(entry,next,i)
      }
      if (choice.bookTime) {go(0);setDate(choice.date,choice.start)}
    })
  }
}

// A narrow strip on Diary and the same intervals painted vertically on Timeline.
function paintSession(el,s,from,to,now,vertical=false) {
  for (const part of segments(s,now)) {
    const a=Math.max(from,part.start), b=Math.min(to,part.end)
    if (a>=b) continue
    const mark=node('i',part.rest?'pause':'work')
    mark.style[vertical?'top':'left']=100*(a-from)/(to-from)+'%'
    mark.style[vertical?'height':'width']=100*(b-a)/(to-from)+'%'
    el.append(mark)
  }
}
const elapsed = ms => ms<60000 ? '<1m' : durationText(Math.round(ms/60000))
function sessionLabel(s) {
  const dates=day(s.start)===day(s.end) ? '' : ' → '+relative(day(s.end))
  return clock(s.start)+'–'+clock(s.end)+dates
}
function sessionButton(b,now) {
  const s=b.session, due=now>=s.end
  const pause=s.breaks.at(-1)
  const label=due?'Review':pause?.end===null?'Break':'In progress'
  const button=action(label+' · '+b.text,null,()=>sessionSheet(b),'session')
  const title=node('span','sessionTitle')
  title.append(node('b','',b.text+(s.location?' · '+s.location:'')),node('span','',label))
  const strip=node('span','paint')
  paintSession(strip,s,s.start,s.end,now)
  button.replaceChildren(title,strip)
  return button
}
const prompted=new Map()
let sessionTimer
function refreshSessions(prompt=true) {
  const now=Date.now(), active=running(live(),now), waiting=pending(live(),now)
  clearTimeout(sessionTimer)
  if (active) sessionTimer=setTimeout(tick,Math.min(2147483647,active.session.end-now))
  const area=$('#sessions')
  area.hidden=!active && !waiting.length
  area.replaceChildren()
  if (active) area.append(sessionButton(active,now))
  if (waiting.length) area.append(sessionButton(waiting[0],now))
  // Leave other editors and unfinished diary text alone. Closing defers review.
  if (!prompt || busy || document.hidden || sheet.open || writing.value.trim()) return
  const next=waiting.find(b=>prompted.get(b.id)!==b.session.start)
  if (next) sessionSheet(next)
}
function sessionSheet(b) {
  const s=b.session, now=Date.now(), due=!s.confirmed && now>=s.end
  if (due) prompted.set(b.id,s.start)
  show(due?'Is this what happened?':s.confirmed?'Confirmed time':'In progress')
  form.append(node('p','',b.text+' · '+relative(day(s.start))+(s.location?' · '+s.location:'')),
    node('p','slot','Planned '+sessionLabel(b)))
  let work=0
  for (const part of segments(s,now)) {
    const row=node('div','sessionRow')
    if (!part.rest) work+=part.end-part.start
    row.append(node('i',part.rest?'pause':'work'),node('span','',part.rest?'Break':b.text),
      node('time','',sessionLabel(part)),node('small','',elapsed(part.end-part.start)))
    form.append(row)
  }
  form.append(node('p','', 'Active time · '+(work?elapsed(work):'0m')))
  if (due) {
    if (b.taskId && find(live(),'tasks',b.taskId).status==='Open')
      form.append(node('p','slot','Confirming will complete the linked Todo.'))
    form.append(action('Edit times or location',null,()=>editSession(b),'ghost'))
    submit('Confirm',()=>answerSession(b,s),()=>answerSession(b,null),'Discard draft')
  } else if (!s.confirmed) {
    form.append(action('Discard draft',null,()=>answerSession(b,null),'ghost'))
  } else {
    form.append(action('Remove time block',null,()=>change(book=>remove(book,'blocks',b.id),'Block removed'),'ghost'))
  }
}
function answerSession(b,answer) {
  change(book=>reviewSession(book,b.id,Date.now(),answer),answer?'Timeline confirmed':'Plan kept')
}
function editSession(b) {
  show('Review session')
  const s=b.session
  const local=(label,t)=>{
    const original=day(t)+'T'+clock(t)
    const input=field(label,'datetime-local',original)
    return {input,read:()=>input.value===original ? t : stamp(...input.value.split('T'))}
  }
  const start=local('Started',s.start)
  const breaks=s.breaks.map((pause,i)=>{
    const keep=toggle('Break '+(i+1),true)
    const start=local('Paused',pause.start), end=local('Resumed or ended',pause.end??s.end)
    keep.onchange=()=>{
      for (const {input} of [start,end]) input.disabled=input.parentElement.hidden=!keep.checked
    }
    return ()=>keep.checked ? {start:start.read(),end:end.read()} : null
  })
  const end=local('Finished',s.end)
  const place=field('Location (optional)','text',s.location)
  place.required=false
  place.rows=1
  submit('Confirm changes',()=>answerSession(b,{
    start:start.read(),end:end.read(),breaks:breaks.map(read=>read()).filter(Boolean),location:place.value
  }),()=>sessionSheet(b),'Back')
}
function homeSettings() {
  show('Home location')
  form.append(node('p','','Save your current position as Home on this device. At session start a single location check can suggest Home within 150 m. Coordinates stay out of backups.'))
  if (hasHome()) form.append(action('Forget Home',null,()=>{
    forgetHome()
    sheet.close()
    toast('Home forgotten')
  },'ghost'))
  const save=action('Set current location as Home',null,async()=>{
    save.disabled=true
    try {
      await rememberHome()
      if (save.isConnected) sheet.close()
      toast('Home saved on this device')
    } catch(e) {report(e)}
    finally {save.disabled=false}
  },'primary')
  form.append(save)
}
async function locateSession(block) {
  // Saving the diary never waits for GPS. Skip stale or unavailable fixes.
  try {
    if (!await atHome() || busy || sheet.open) return
    const latest=live().blocks.find(b=>b.id===block.id)?.session
    if (!latest || latest.start!==block.session.start || latest.confirmed || latest.end<=Date.now()) return
    busy=true
    try {
      current=await access(current,book=>{find(book,'blocks',block.id).session.location='Home'})
      render()
    } finally {busy=false}
  } catch { /* A location is optional. */ }
}

function setMode(kind) {
  mode = kind
  const button = $('#mode')
  button.innerHTML = icon(kind === 'entries' ? 'feather' : kind==='literal'?'entries':kind)
  button.setAttribute('aria-label',names[kind]+', more ways to write and backups')
  writing.placeholder = {literal:'Write in Diary only…',entries:'Write anything…',tasks:'Add a todo…',dones:'What did you finish?',blocks:'Name a time block…'}[kind]
  $('#send').setAttribute('aria-label','Save '+names[kind].toLowerCase())
  if (sheet.open) sheet.close()
  writing.focus()
}
function resizeWriting() {
  writing.style.height = 'auto'
  writing.style.height = writing.scrollHeight+'px'
}
function clearWriting() {
  writing.value = ''
  resizeWriting()
  setMode('entries')
}
writing.oninput = resizeWriting
writing.onkeydown = e => {
  if (e.key==='Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    $('#compose').requestSubmit()
  }
}
$('#compose').onsubmit = e => {
  e.preventDefault()
  if (!writing.value.trim()) return writing.focus()
  const raw = writing.value, kind = mode
  if (kind === 'entries') return saveDiary(raw)
  if (kind === 'blocks') return editBlock(null,null,null,raw)
  change(book => {
    const entry = write(book,'entries',raw)
    if (kind !== 'literal') write(book,kind,raw,entry.id)
  },'',() => {
    if (writing.value === raw) clearWriting()
    const title = {literal:'Saved to Diary',tasks:'Added to Todo',dones:'Logged in Done'}[kind]
    toast(title,'View',() => {
      writing.blur()
      if (kind === 'literal') diaryScroll(true)
      else go(pageNames.indexOf(names[kind]))
    })
  })
}
function show(title) {
  if (!current) return
  notice.hidden = true
  $('#sheetTitle').textContent = title
  form.replaceChildren()
  form.onsubmit = e => e.preventDefault()
  if (!sheet.open) sheet.showModal()
  sheet.scrollTop = 0
}
$('#close').onclick = () => sheet.close()
sheet.onclick = e => {
  if (e.target !== sheet) return
  const r = sheet.getBoundingClientRect()
  if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) sheet.close()
}
function menu() {
  const list = node('div','menu')
  form.append(list)
  return (label,glyph,run,desc,selected) => {
    if (!label) return list.append(node('hr'))
    const btn = action(label,glyph,run,selected?'selected':'')
    const span = node('span','',label)
    if (desc) span.append(node('small','',desc))
    btn.append(span)
    list.append(btn)
  }
}
$('#mode').onclick = () => {
  show('Write in Diary')
  const item = menu()
  item('Interpret Diary','feather',() => setMode('entries'),'Recognise plans and finished tasks offline',mode==='entries')
  item('Diary only','entries',() => setMode('literal'),'Skip interpretation for this entry',mode==='literal')
  item('Also add to Todo','tasks',() => setMode('tasks'),null,mode==='tasks')
  item('Also log in Done','dones',() => setMode('dones'),null,mode==='dones')
  item('Also add to Timeline','blocks',() => setMode('blocks'),null,mode==='blocks')
  item()
  item('Diary history','entries',() => {
    sheet.close()
    if (live().entries.length) diaryScroll(true)
    else toast('No entries yet.')
  })
  item('Home location','blocks',homeSettings,hasHome()?'Enabled on this device':'Optional · off')
  item('Backup and restore','backup',backups)
}
function field(label,type,value='') {
  const wrap = node('label','',label)
  const input = node(type === 'text' ? 'textarea' : type === 'select' ? 'select' : 'input')
  if (type === 'text') input.rows=3
  else if (type === 'select') {
    wrap.className = 'picker'
    wrap.insertAdjacentHTML('beforeend',icon('down'))
  } else input.type=type
  input.value=value
  input.required=type!=='select'
  wrap.append(input)
  form.append(wrap)
  return input
}
function submit(label,fn,del,removeLabel='Remove') {
  const bar = node('div','bar')
  if (del) bar.append(action(removeLabel,null,del,'danger'))
  const save = node('button','primary',label)
  save.type = 'submit'
  bar.append(save)
  form.append(bar)
  form.onsubmit = e => {
    e.preventDefault()
    try { fn() } catch(err) { report(err) }
  }
}
function edit(kind,record) {
  const id = record?.id
  show((id?'Edit ':'New ')+names[kind].toLowerCase())
  const input = field(kind==='entries'?'Your words':kind==='dones'?'Accomplishment':'Task','text',record?.text)
  const linkedDone = kind==='dones' && record?.taskId
  if (id && kind==='entries') {
    const linkedItems=links(live(),id)
    for (const linked of linkedItems) form.append(node('p','', 'Linked to '+(linked.status==='Open'?'Todo':'Done')+' · '+linked.text))
    const item=menu()
    item('Inspect words and actions','feather',()=>{
      if (input.value!==record.text) return report(Error('Save your changes before inspecting this entry.'))
      inspect(record)
    })
    if (!linkedItems.length) {
      for (const dest of ['tasks','dones']) item('Add to '+ names[dest],dest,() => change(book => {
        rename(book,kind,id,input.value)
        write(book,dest,input.value,id)
      },'Added to '+names[dest]))
    }
  } else if (id && kind==='tasks') {
    form.append(action('Schedule on Timeline','calendar',() => editBlock(null,id,null,input.value),'ghost'))
    if (live().blocks.some(b => b.taskId===id)) form.append(node('p','','Removing this Todo keeps its blocks on the Timeline.'))
  }
  if (linkedDone) form.append(node('p','','Editing updates the linked Todo and its blocks. Reopening returns it to Todo.'))
  if (record?.reportId) form.append(node('p','','Finished · '+find(live(),'entries',record.reportId).text))
  if (record?.entryId) {
    const source = find(live(),'entries',record.entryId)
    form.append(node('p','','From Diary · '+source.text))
  }
  submit(id?'Save':'Add',() => change(book => {
    if (id) rename(book,kind,id,input.value)
    else write(book,kind,input.value)
  },id?'Changes saved':'Added to '+names[kind]),id && (() => change(book => remove(book,kind,id),linkedDone?'Reopened in Todo':'Removed')),linkedDone?'Reopen':'Remove')
  if (!id) input.focus()
}
$('#newTodo').onclick = () => edit('tasks')
$('#newDone').onclick = () => edit('dones')

function editBlock(record=null,taskId=null,hour=null,draft=null) {
  const id = record?.id, fromDiary = mode==='blocks' && draft!=null && !taskId && page===1
  const fromTask = !!taskId && !id
  const task=fromTask && find(live(),'tasks',taskId)
  const planned=task?.plannedDay
  const explicit=planned && task.plannedTime && stamp(planned,task.plannedTime)
  const slot=(planned || task?.minutes) && !explicit && suggestSlot(live(),planned,task.minutes||30,Date.now())
  const start = record?.start ?? (explicit || slot?.start) ?? (planned ? stamp(planned,'09:00') : hour !== null
    ? stamp(date,pad(hour)+':00')
    : page === 0 && date!==day() ? stamp(date,'09:00') : Math.ceil(Date.now()/900000)*900000)
  show(id?'Edit time block':'New time block')
  const title = field('Activity','text',record?.text ?? draft ?? '')
  if (record?.doneId) {
    title.readOnly=true
    form.append(node('p','','Edit the activity title in Done.'))
  }
  title.rows=2
  const link = field('Linked Todo','select')
  link.append(new Option('No linked Todo',''))
  for (const t of live().tasks) {
    if (t.status==='Open' || record?.taskId===t.id) link.append(new Option(t.text,t.id))
  }
  link.value = taskId || record?.taskId || ''
  link.disabled = fromTask || fromDiary || !!record?.doneId
  const initialTitle = title.value
  function syncTitle() {
    title.readOnly = !!record?.doneId || !!link.value && !fromTask
    if (link.value && title.readOnly) title.value = find(live(),'tasks',link.value).text
    else title.value = initialTitle
  }
  link.onchange=syncTitle
  syncTitle()
  const when = field('Date','date',day(start))
  const times = node('div','dual')
  const first = field('Starts','time',clock(start))
  const last = field('Ends','time',clock(record?.end ?? start+(task?.minutes||30)*60000))
  times.append(first.parentElement,last.parentElement)
  form.append(times)
  const tip = node('p')
  form.append(tip)
  function overnight() {
    tip.textContent = last.value<first.value ? 'Ends the following day.' : ''
    tip.hidden = !tip.textContent
  }
  last.oninput = first.oninput = overnight
  overnight()
  submit(id?'Save':'Add block',() => {
    const range = interval(when.value,first.value,last.value)
    change(book => {
      if (fromTask) rename(book,'tasks',taskId,title.value)
      if (fromDiary) write(book,'entries',draft)
      schedule(book,{id,taskId:link.value,text:title.value,...range})
    },id?'Block updated':'Block added',() => {
      if (fromDiary) { clearWriting(); writing.blur() }
      go(0)
      setDate(when.value,first.value)
    })
  },id && (() => change(book => remove(book,'blocks',id),'Block removed')))
  if (!title.value) title.focus()
}
function list(kind, records) {
  const el = $('#'+kind)
  const frag = document.createDocumentFragment()
  const tasks = kind==='tasks', dones = kind==='dones'
  if (!records.length && (tasks || dones)) {
    const empty = node('div','empty')
    empty.innerHTML = icon(kind)
    empty.append(node('p','',tasks?'No open todos':'Nothing logged yet'))
    empty.append(action(tasks?'Add a todo':'Log an accomplishment',null,() => edit(kind),'ghost'))
    frag.append(empty)
  }
  let last
  const ordered = tasks ? records : [...records].sort((a,b) =>
    (dones ? (b.plannedDay||day(b.created)).localeCompare(a.plannedDay||day(a.created)) : 0) || b.created-a.created)
  for (const r of ordered) {
    const key = dones && r.plannedDay || day(r.created)
    if (!tasks && last!==key) frag.append(node('h3','dayGroup',relative(key)))
    last=key
    const row = node('div','row')
    if (tasks) row.append(action('Complete '+r.text,'circle',() => change(book => complete(book,r.id),'Moved to Done'),'check'))
    if (dones && r.taskId) row.append(action('Reopen '+r.text,'dones',() => change(book => reopen(book,r.id),'Reopened in Todo'),'check checked'))
    const item = action('Edit '+r.text,null,() => edit(kind,r),'item')
    item.replaceChildren(node('span','',r.text))
    const meta = node('span','meta')
    if (!tasks) meta.textContent = dones && r.plannedDay ? 'Logged '+relative(day(r.created))+' '+clock(r.created) : clock(r.created)
    if (tasks || dones) {
      const blocks = live().blocks.filter(b => b.taskId && b.taskId===(tasks?r.id:r.taskId) || dones && b.doneId===r.id)
      blocks.sort((a,b)=>a.start-b.start)
      const b = blocks.find(b => b.end>Date.now()) || blocks.at(-1)
      if (dones && blocks.some(b=>b.session?.confirmed)) {
        for (const {session:s} of blocks.filter(b=>b.session?.confirmed)) {
          const ms=segments(s).reduce((sum,p)=>sum+(p.rest?0:p.end-p.start),0)
          meta.append(' · '+relative(day(s.start))+' '+sessionLabel(s)+' · '+elapsed(ms)+(s.location?' · '+s.location:''))
        }
      } else if (b) {
        if (dones) meta.append(' · ')
        meta.append(relative(day(b.start))+' '+clock(b.start)+'–'+clock(b.end))
        if (blocks.length>1) meta.append(' +'+(blocks.length-1))
      } else {
        const parts=[tasks && r.plannedDay && relative(r.plannedDay),r.plannedTime,r.minutes && durationText(r.minutes)].filter(Boolean)
        if (parts.length) meta.append((dones?' · ':'')+parts.join(' · '))
      }
    } else {
      const dest = [...new Set(links(live(),r.id).map(x=>x.status==='Open'?'Todo':'Done'))].join(' · ')
      if (dest) meta.append(' · '+dest)
    }
    if (meta.textContent) item.append(meta)
    row.append(item)
    if (tasks) row.append(action('Schedule '+r.text,'calendar',() => editBlock(null,r.id,null,r.text)))
    frag.append(row)
  }
  el.replaceChildren(frag)
}
const hours = $('#hours')
const pixels = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hour'))
const heightAt = time => (Number(time.slice(0,2))+Number(time.slice(3))/60)*pixels
function positionNow() {
  const marker = $('#present')
  if (!marker) return
  const time = clock(Date.now())
  marker.hidden = day()!==date
  marker.firstChild.textContent = time
  marker.style.top = heightAt(time)+'px'
}
function timeline() {
  const top = hours.scrollTop
  $('#date').value = date
  $('#dateCaption span').textContent = (day()===date?'Today · ':'')+niceDate(date)
  const grid = node('div')
  grid.id = 'grid'
  for (let hour=0;hour<24;hour++) {
    const time = pad(hour)+':00'
    const row = action('Add block at '+time,null,() => {
      try {editBlock(null,null,hour)} catch(e){report(e)}
    },'hour')
    row.replaceChildren(node('span','',time))
    grid.append(row)
  }
  const zero = new Date(date+'T00:00').getTime()
  const tomorrow = new Date(shift(date,1)+'T00:00').getTime()
  const now=Date.now()
  const ordered=[...live().blocks].sort((a,b)=>(a.session||a).start-(b.session||b).start)
  for (const b of ordered) {
    const span=b.session || b
    if (span.start>=tomorrow || span.end<=zero) continue
    const first = span.start < zero ? '00:00' : clock(span.start)
    const last = span.end >= tomorrow ? '24:00' : clock(span.end)
    const done = b.doneId || b.taskId && find(live(),'tasks',b.taskId).status==='Completed'
    const label = first+'–'+last
    const s=b.session
    let state=done?'✓ ':''
    if (s) {
      if (s.confirmed) state='✓ '
      else if (now>=s.end) state='Review · '
      else state=s.breaks.at(-1)?.end===null?'Break · ':'Now · '
    }
    const text=state+b.text+(s?.location?' · '+s.location:'')
    const btn = action((s?'':'Edit ')+text+' '+label,null,() => s?sessionSheet(b):editBlock(b),'block'+(done?' finished':''))
    btn.replaceChildren(node('span','',text),node('small','',label))
    if (s) {
      btn.classList.add('recording')
      paintSession(btn,s,Math.max(zero,s.start),Math.min(tomorrow,s.end),now,true)
    }
    btn.style.top = heightAt(first)+'px'
    btn.style.height = Math.max(23,heightAt(last)-heightAt(first)-2)+'px'
    grid.append(btn)
  }
  const marker = node('div')
  marker.id = 'present'
  marker.append(node('span'))
  grid.append(marker)
  hours.replaceChildren(grid)
  hours.scrollTop = top
  positionNow()
}
function setDate(key,time) {
  if (!key) return
  date = key
  timeline()
  if (time) hours.scrollTop = heightAt(time)-hours.clientHeight*.37
}
$('#newBlock').onclick = () => editBlock()
$('#date').onchange = e => setDate(e.target.value)
$('#previous').onclick = () => setDate(shift(date,-1))
$('#next').onclick = () => setDate(shift(date,1))
$('#now').onclick = () => setDate(day(),clock(Date.now()))
function render() {
  const book = live()
  $('#history').hidden = !book.entries.length
  list('entries',book.entries)
  list('tasks',book.tasks.filter(t => t.status==='Open'))
  list('dones',book.dones)
  timeline()
  refreshSessions(false)
}
function backups() {
  show('Backup and restore')
  form.append(node('p','','Entries live in this browser on this device. Clearing site data can erase them. Save a copy somewhere private. Backup files are unencrypted.'))
  const menuItem = menu()
  menuItem('Save backup','backup',() => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(live())],{type:'application/json'}))
    const a = node('a')
    a.href = url
    a.download = 'daybook-'+day()+'.json'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url),60000)
  })
  const upload = node('input')
  upload.type='file'
  upload.accept='application/json,.json'
  upload.hidden=true
  form.append(upload)
  menuItem('Restore from file','restore',() => upload.click())
  upload.onchange = async () => {
    const file = upload.files?.[0]
    if (!file) return
    try {
      const data = validate(JSON.parse(await file.text()))
      show('Replace local records?')
      form.append(node('p','','This backup has '+countLabel(data.entries.length,'diary entry','diary entries')+', '+countLabel(data.tasks.filter(t=>t.status==='Open').length,'open todo')+', '+countLabel(data.dones.length,'done record')+' and '+countLabel(data.blocks.length,'time block')+'. It will replace all current records on this device.'))
      submit('Replace and restore',() => change(book => Object.assign(book,data),'Backup restored'))
    } catch {
      report(Error('Cannot restore this file. Choose a valid Daybook backup.'))
      upload.value=''
    }
  }
  const status = node('p','','Checking offline availability…')
  form.append(status)
  status.textContent = navigator.serviceWorker?.controller ? 'Offline copy active.' : 'Offline copy not active. Open online and reload to check again.'
  form.append(node('p','','Daybook 0.3 · Offline interpreter · '+tokenizerName))
}
function tick() {
  if (!current) return
  if (lastDay!==day()) {
    if (date===lastDay) date=day()
    lastDay=day()
    render()
  }
  if (live().blocks.some(b=>b.session && !b.session.confirmed)) {
    if (!hours.contains(document.activeElement)) timeline()
    else positionNow()
    refreshSessions()
  } else positionNow()
}
setInterval(tick,15000)
document.addEventListener('visibilitychange',async () => {
  if (document.hidden || busy || sheet.open || !current) return
  try {
    const fresh = await access()
    if (!busy && fresh.revision>current.revision) {
      current=fresh
      notice.hidden=true
      render()
    }
  } catch (e) {report(e)}
  tick()
})
// iOS can shrink the visual viewport without resizing the layout viewport.
function fit() {
  const view = window.visualViewport
  if (!view || view.scale!==1) return
  document.body.style.height=view.height+'px'
  document.body.style.top=view.offsetTop+'px'
  document.documentElement.style.setProperty('--view',view.height+'px')
}
window.visualViewport?.addEventListener('resize',fit)
window.visualViewport?.addEventListener('scroll',fit)
fit()
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(() => {storageError=true})
}
pages.inert = true
try {
  current = await openBook()
  pages.inert = false
  render()
  setDate(date,clock(Date.now()))
  refreshSessions()
  if (storageError) toast('Offline loading unavailable. Keep a backup.')
} catch {
  toast('Unable to open local storage. Nothing will be saved.','Reload',() => location.reload(),0)
}
