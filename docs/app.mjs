import {ready,unfinishedPrerequisites,reaches} from './readiness.mjs'
import {pendingSuggestions,available,workoutBathTag} from './suggestions.mjs'
import {remainingMinutes,workedMs} from './progress.mjs'
import {threads} from './threads.mjs'
import {sky,colours,nearestBlock} from './sky.mjs'
import {gaps} from './spaces.mjs'
import {compileKnowledge} from './knowledge.mjs'
import {bindSend} from './composer.mjs'
import {due,repeatAfter,starterRoutines} from './daily.mjs'
import {matches,waiting} from './answers.mjs'
import {history as readHistory,clearLog} from './coordinator.mjs'
import {observations,assess,summary} from './activity.mjs'
import {tagField} from './tag-field.mjs'
import {pending,running,segments,cue} from './librarian.mjs'
import {atHome,hasHome,rememberHome,forgetHome} from './home.mjs'
import {openBook,refresh,coordinator,submit as submitEvent} from './coordinator.mjs'
import {tokenizerName} from './tokenize.mjs'
import {pad,day,clock,shift,stamp,interval,find,validate} from './model.mjs'
import {icon} from './icons.mjs'

const $ = s => document.querySelector(s)
const pages = $('#pages'), journal = $('#journal'), writing = $('#writing')
const panels=Array.from(pages.children)
const pageNames = panels.map(el => el.getAttribute('aria-label'))
const diaryPage=pageNames.indexOf('Diary'), timelinePage=pageNames.indexOf('Timeline'), dailyPage=pageNames.indexOf('Daily')
const sheet = $('#sheet'), form = $('#details'), notice = $('#notice')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const countLabel = (n, label, plural=label+'s') => n+' '+(n===1?label:plural)
const names = {suggestions:'Suggestion',routines:'Daily',literal:'Diary only',entries:'Diary entry',tasks:'Todo',dones:'Done',blocks:'Time block'}
let current, index, busy = false, page = diaryPage, mode = 'entries', date = day(), toastTimer, historyOpen = false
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
  notice.classList.remove('quiet')
  notice.hidden = false
  $('#notice span').textContent = text
  $('#noticeLink').hidden=true
  const btn = $('#noticeAction')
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
async function change(event,payload,message,after,keepDiary=false) {
  if (busy) return
  if (!current) return toast('Storage unavailable. Your text has not been saved.',null,null,0)
  busy = true
  const before = current
  let result
  try {
    const response = await submitEvent(current,event,payload)
    current=response.current
    result=response.result
  } catch(e) {
    report(e)
    return
  } finally {busy = false}
  if (sheet.open) sheet.close()
  render()
  if (typeof message==='function') message=message(result)
  if (message) {
    const revision = current.revision
    toast(message,'Undo',() => {
      if (current.revision !== revision) return toast('A newer change was saved.')
      change('library:restore',{data:before.book,preserveEntry:keepDiary?result.entry:null},'',() => toast(keepDiary?'Undone · Diary kept':'Undone'))
    })
  }
  after?.(result)
  if (event!=='diary:submit') {
    const clash=live().tasks.find(t=>t.conflict && t.status==='Open' && !before.book.tasks.some(x=>x.id===t.id && x.conflict))
    if (clash) toast('Time conflict · '+clash.text,'Timeline',()=>{go(timelinePage);setDate(clash.plannedDay,clash.plannedTime)})
  }
}

// Navigation. Lock the gesture axis after the first intentional movement.
// The browser keeps native vertical scrolling and selection inside text fields.
function sections() {
  historyOpen = page === diaryPage && journal.scrollTop > journal.clientHeight * .55
  document.body.classList.toggle('inside',page !== diaryPage || historyOpen)
  const area=page===diaryPage && !historyOpen ? $('.writeArea') : document.body
  if (notice.parentElement!==area) area.append(notice)
  for (const nav of document.querySelectorAll('nav')) {
    Array.from(nav.children).forEach((btn,i) => {
      if (i === page) btn.setAttribute('aria-current','page')
      else btn.removeAttribute('aria-current')
    })
  }
}
function go(target,instant=false) {
  page = Math.max(0,Math.min(panels.length-1,target))
  if (current) {
    if (page!==timelinePage) thread.fade()
    queueCenter()
  }
  if (page !== diaryPage) writing.blur()
  if (page === diaryPage && !instant && !historyOpen && journal.scrollTop < journal.clientHeight*.5) journal.scrollTop = 0
  pages.style.transition = instant || reduce.matches ? 'none' : 'transform .19s cubic-bezier(.22,.72,.22,1)'
  pages.style.transform = 'translate3d('+(-page*100)+'%,0,0)'
  panels.forEach((el,i) => el.inert = i !== page)
  sections()
}
function diaryScroll(history) {
  go(diaryPage)
  journal.scrollTo({top:history ? $('#greeting').offsetHeight : 0,behavior:reduce.matches?'instant':'smooth'})
}
for (const nav of document.querySelectorAll('nav')) {
  pageNames.forEach((name,i) => {
    const btn = action(name,null,() => i === diaryPage ? diaryScroll(false) : go(i))
    btn.replaceChildren(node('i'))
    nav.append(btn)
  })
}
journal.onscroll = sections
$('#backToWrite').onclick = () => diaryScroll(false)
let drag
pages.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button || e.target.closest('input,textarea,select,#compose') || sheet.open) return
  drag = {record:e.target.closest('[data-record]')?.dataset.record,id:e.pointerId,x:e.clientX,y:e.clientY,at:e.timeStamp}
})
pages.addEventListener('pointermove', e => {
  if (e.pointerId !== drag?.id) return
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y
  if (!drag.active) {
    if (Math.max(Math.abs(dx),Math.abs(dy)) < 9) return
    if (Math.abs(dx) < Math.abs(dy)*1.2) {drag = null; return}
    drag.active = true
    if (current && page!==dailyPage && (page!==diaryPage || historyOpen)) thread.start(page,drag.record)
    pages.setPointerCapture(e.pointerId)
    pages.style.transition = 'none'
  }
  const delta = (!page && dx>0) || (page===panels.length-1 && dx<0) ? dx*.18 : dx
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
go(diaryPage,true)

// Diary is always persisted verbatim. Undoing an automatic action keeps its source.
function blockLabel(block) {
  const span=block.session || block
  return (block.ghost?'Ghost · ':'')+relative(day(span.start))+' '+sessionLabel(span)
}
function revealBlock(block) {
  const span=block.session || block
  setDate(day(span.start))
  const duration=(span.end-span.start)/3600000*pixels
  hours.scrollTop=heightAt(clock(span.start))-Math.max(24,(hours.clientHeight-duration)/2)
}
function jumpBlock(block) {
  if (sheet.open) sheet.close()
  go(timelinePage)
  $('#noticeLink').hidden=true
  revealBlock(block)
  document.getElementById('block-'+block.id)?.focus({preventScroll:true})
}
function captureMessage({auto,items}) {
  if (items?.some(t=>t.conflict)) return 'Time conflict · Review on Timeline'
  if (!auto) return ''
  const dailyCount=items.filter(t=>t.weekdays).length
  if (dailyCount) {
    const todos=items.length-dailyCount
    return countLabel(dailyCount,'Daily','Dailies')+' added'+(todos?' · '+countLabel(todos,'Todo')+' added':'')
  }
  if (auto.kind==='tasks') {
    if (auto.progressFor) return 'Progress saved · '+auto.percent+'%'
    if (auto.durationFor) return 'Todo updated'
    return items.length===1?'Todo added':countLabel(items.length,'Todo')+' added'
  }
  const block=index.blocksFor(items[0])[0]
  return 'Done · '+(block?blockLabel(block):auto.text)
}
function quietNotice() {
  notice.classList.add('quiet')
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>notice.hidden=true,3500)
}
function saveDiary(raw) {
  change('diary:submit',{text:raw},captureMessage,
    ({entry,event,analysis,auto,observed,items})=>{
      if (writing.value===raw) clearWriting()
      if (event) {
        if (!observed) return toast('Saved to Diary · Timeline unchanged')
        notice.hidden=true
        if (event==='start') locateSession(observed)
        refreshSessions()
        return
      }
      if (entry.question) {
        toast('Which Todo? · '+entry.question.minutes+' min','Choose',()=>questions(entry))
        return
      }
      const conflict=items?.find(t=>t.conflict)
      if (conflict) {
        const link=$('#noticeLink')
        link.hidden=false
        link.textContent='Timeline'
        link.onclick=()=>{
          notice.hidden=true
          go(timelinePage)
          setDate(conflict.plannedDay,conflict.plannedTime)
        }
        return
      }
      if (auto) {
        const block=items.flatMap(index.blocksFor)[0]
        // A swipe to Timeline should land on the new time even after Undo fades.
        if (block) revealBlock(block)
        const link=$('#noticeLink')
        link.hidden=false
        if (items.some(t=>t.weekdays)) {
          quietNotice()
          link.textContent='Manage Daily'
          link.onclick=()=>{notice.hidden=true;go(dailyPage)}
        } else if (auto.kind==='tasks') {
          quietNotice()
          link.textContent='Manage todos'
          link.onclick=()=>{
            notice.hidden=true
            go(pageNames.indexOf('Todo'))
            $('#tasks').scrollTop=0
          }
        } else {
          link.textContent=block?'Timeline':'Done'
          link.onclick=()=>block?jumpBlock(block):edit(auto.kind,items[0])
        }
        return
      }
      if (analysis?.drafts.length) {
        toast('Saved to Diary','Review',()=>inspect(entry))
        return quietNotice()
      }
      toast(analysis?'Saved to Diary':'Saved without interpretation','Edit',()=>edit('entries',entry))
    },true)
}
function preview(entry) {
  return coordinator.dispatch('diary:preview',live(),{text:entry.text,created:entry.created,entryId:entry.id,now:Date.now()})
}
function inspect(entry) {
  try {
    const analysis=preview(entry)
    const index=analysis.drafts.findIndex(d=>!d.used && (!entry.reviewParts || entry.reviewParts.includes(d.part)))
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
  if (d?.kind==='routines' && !d.used) return reviewDaily(entry,analysis,index,inspecting)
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
  if (d.progressFor) {
    form.append(node('p','',d.text+' · '+d.percent+'% reported'))
    evidence(entry,analysis,d,inspecting)
    submit('Link progress',()=>change('diary:approve',{entryId:entry.id,draft:d},'Progress saved'))
    return
  }
  const title=field(d.kind==='tasks'?'Task':'Accomplishment','text',d.text)
  title.rows=1
  const match=d.matchIds.length ? field('Complete a Todo','select') : null
  if (match) {
    if (d.matchIds.length>1) {
      match.append(new Option('Choose a Todo or separate Done',''))
      match.required=true
    }
    for (const id of d.matchIds) {
      const task=find(live(),'tasks',id)
      const when=task.plannedDay || day(task.created)
      const time=task.plannedTime || (!task.plannedDay && clock(task.created))
      const detail=[when,time,task.location,task.minutes && durationText(task.minutes)].filter(Boolean).join(' · ')
      match.append(new Option(task.text+' · '+detail,id))
    }
    match.append(new Option('Log a separate Done','separate'))
    match.value=d.matchId || ''
    title.readOnly=true
    match.onchange=()=>{
      title.readOnly=match.value!=='separate'
      if (title.readOnly) title.value=d.text
    }
  }
  const selectedTodo=()=>match?.value && match.value!=='separate' ? match.value : null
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
  const keep=()=> {
    if (entry.reviewParts?.includes(d.part))
      return change('review:dismiss',{entryId:entry.id,part:d.part},'Kept in Diary')
    sheet.close()
    toast('Kept in Diary')
  }
  bar.append(action('Diary only',null,keep),save)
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
    save.textContent=on?'Add both':selectedTodo()?'Complete Todo':d.kind==='tasks'?'Add Todo':'Log Done'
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
      bookTime:addBlock.checked,matchId:selectedTodo()}
    const label=choice.kind==='tasks'?'Todo':'Done'
    change('diary:approve',{entryId:entry.id,draft:choice},label+(choice.bookTime?' + Timeline':'')+' saved',()=>{
      if (drafts.length>index+1) {
        const fresh=find(live(),'entries',entry.id)
        const next=preview(fresh)
        const i=next.drafts.findIndex((part,j)=>j>index && !part.used &&
          (!entry.reviewParts || fresh.reviewParts?.includes(part.part)))
        if (i!==-1) return review(fresh,next,i)
      }
      if (choice.bookTime) {go(timelinePage);setDate(choice.date,choice.start)}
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
  return clock(s.start)+'–'+(s.openEnded?'…':clock(s.end)+dates)
}
function sessionButton(b,now) {
  const s=b.session, due=!s.openEnded && now>=s.end
  const pause=s.breaks.at(-1)
  const label=due?'Review':pause?.end===null?'Break':'In progress'
  const button=action(label+' · '+b.text,null,()=>sessionSheet(b),'session')
  const title=node('span','sessionTitle')
  title.append(node('b','',b.text+(s.location?' · '+s.location:'')),node('span','',label))
  const strip=node('span','paint')
  if (!s.openEnded || s.end-s.start>=60000) paintSession(strip,s,s.start,s.end,now)
  button.replaceChildren(title,strip)
  return button
}
const prompted=new Map()
let sessionTimer
function refreshSessions(prompt=true) {
  const now=Date.now(), active=running(live(),now), waiting=pending(live(),now)
  clearTimeout(sessionTimer)
  if (active && !active.session.openEnded) sessionTimer=setTimeout(tick,Math.min(2147483647,active.session.end-now))
  const area=$('#sessions')
  const due=!active && live().blocks.find(b=>b.ghost && b.start<=now && now<b.end)
  area.hidden=!active && !waiting.length && !due
  area.replaceChildren()
  if (active) area.append(sessionButton(active,now))
  if (due) area.append(action('Suggested now · '+due.text,null,()=>edit('tasks',index.itemFor(due)),'ghost'))
  if (waiting.length) area.append(sessionButton(waiting[0],now))
  // Leave other editors and unfinished diary text alone. Closing defers review.
  if (!prompt || busy || document.hidden || sheet.open || writing.value.trim()) return
  const next=waiting.find(b=>prompted.get(b.id)!==b.session.start)
  if (next) sessionSheet(next)
}
function sessionSheet(b) {
  const s=b.session, now=Date.now(), due=!s.confirmed && !s.openEnded && now>=s.end
  if (due) prompted.set(b.id,s.start)
  show(due?'Is this what happened?':s.confirmed?'Confirmed time':'In progress')
  form.append(node('p','',b.text+' · '+relative(day(s.start))+(s.location?' · '+s.location:'')),
    node('p','slot',s.openEnded?'Started '+clock(s.start):s.confirmed && !b.taskId?'Recorded '+sessionLabel(s):'Planned '+sessionLabel(b)))
  let work=0
  for (const part of segments(s,now)) {
    const row=node('div','sessionRow')
    if (!part.rest) work+=part.end-part.start
    row.append(node('i',part.rest?'pause':'work'),node('span','',part.rest?'Break':b.text),
      node('time','',sessionLabel(part)),node('small','',elapsed(part.end-part.start)))
    form.append(row)
  }
  if (!s.openEnded || work>=60000) form.append(node('p','', (s.openEnded?'Recorded so far · ':'Active time · ')+(work?elapsed(work):'0m')))
  if ((due || s.confirmed) && s.end<b.end)
    form.append(node('p','slot','Finished '+elapsed(b.end-s.end)+' before the planned end · '+clock(s.end)))
  blockSources(b)
  if (due) {
    if (b.taskId && find(live(),'tasks',b.taskId).status==='Open') {
      const task=find(live(),'tasks',b.taskId)
      const remaining=Math.max(0,(task.requiredMinutes||0)*60000-workedMs(live(),task.id)-work)
      const partial=task.progressReports?.length && task.progressReports.at(-1).percent<100
      form.append(node('p','slot',remaining?'Confirming records this session · '+durationText(Math.ceil(remaining/60000))+' of promised time remains.':
        partial?'Confirming records this session; your Todo remains open.':'Confirming will complete the linked Todo.'))
    }
    form.append(action('Edit times or location',null,()=>editSession(b),'ghost'))
    submit('Confirm',()=>answerSession(b,s),()=>answerSession(b,null),'Discard draft')
  } else if (!s.confirmed) {
    form.append(action('Finish now',null,()=>change('session:control',{id:b.id,command:'finish'},'',sessionSheet),'primary'))
    form.append(action('Discard draft',null,()=>answerSession(b,null),'ghost'))
  } else {
    form.append(action('Remove time block',null,()=>change('record:remove',{kind:'blocks',id:b.id},'Block removed'),'ghost'))
  }
}
function answerSession(b,answer) {
  change('session:review',{id:b.id,answer},answer?'Timeline confirmed':'Plan kept')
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
    if (!latest || latest.start!==block.session.start || latest.confirmed || (!latest.openEnded && latest.end<=Date.now())) return
    busy=true
    try {
      current=(await submitEvent(current,'session:location',{id:block.id,start:block.session.start,location:'Home'})).current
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
  strands.replaceChildren()
  resizeWriting()
  setMode('entries')
}
const strands=node('div','strands')
$('#compose').before(strands)
let showLinks=true
try {showLinks=localStorage.getItem('daybook.links')!=='off'} catch {}
const heavens=sky($('#night'),id=>{
  const n=heavens.node(id)
  if (n.kind==='blocks') return jumpBlock(n.record)
  if (!showLinks) return edit(n.kind,n.record)
  const target={entries:diaryPage,tasks:pageNames.indexOf('Todo'),dones:pageNames.indexOf('Done')}[n.kind]
  go(target)
  thread.follow(id,-1)
})
const thread=threads(pages,heavens,revealBlock)
const invitation=action('Review today’s spaces',null,()=>reviewSpaces(),'invitation')
$('#compose').before(invitation)
$('#greeting').addEventListener('click',e=>{
  if (e.target!==$('#greeting')) return
  const bounds=$('#night').getBoundingClientRect()
  heavens.tap(e.clientX-bounds.left,e.clientY-bounds.top)
})
function palette() {
  show('Space')
  const {base,target,progress}=heavens.palette
  form.append(node('p','',!base?'Choose your first sky. Later changes blend in over three accomplishments.':
    target && progress<3?target+' · '+progress+' of 3 accomplishments':'Choose a new colour. It will appear over your next three accomplishments.'))
  const choices=node('div','swatches')
  for (const [name,tone] of Object.entries(colours)) {
    const button=action(name,null,()=>{heavens.choose(name);sheet.close();nightly()})
    button.style.background=tone
    button.setAttribute('aria-pressed',name===(target||base))
    choices.append(button)
  }
  form.append(choices,node('p','','Done records and recorded blocks light the sky. Tap a star to follow its connections. Finish all Todos with the same tag to reveal a nebula.'))
  const links=menu()
  links('Review spaces','calendar',()=>reviewSpaces())
  if (live().entries.length) links('Diary history','entries',()=>{sheet.close();diaryScroll(true)})
}
function nightly() {
  const now=new Date()
  let reviewed=false
  try {reviewed=localStorage.getItem('daybook.reviewed')===day()} catch {}
  invitation.hidden=now.getHours()<21 || reviewed || !gaps(live(),day(),+now).length
}
function reviewSpaces(key=day()) {
  show('Review spaces')
  if (key===day()) {
    try {localStorage.setItem('daybook.reviewed',key)} catch {}
    invitation.hidden=true
  }
  const dateField=field('Day','date',key)
  dateField.max=day()
  dateField.onchange=()=>{if (dateField.value && dateField.validity.valid) reviewSpaces(dateField.value)}
  const open=gaps(live(),key,Date.now())
  form.append(node('p','',open.length?'Choose a space to write about. You can shorten it or leave it blank. Ghost suggestions can move.':'No elapsed spaces on this day.'))
  const links=menu()
  for (const gap of open) {
    const label=clock(gap.start)+'–'+(day(gap.end)===key?clock(gap.end):'24:00')
    links(label,'feather',()=>{
      show('Write in Diary')
      form.append(node('p','',relative(key)+' · '+label))
      const text=field('What happened?','text')
      const start=field('From','time',clock(gap.start)),end=field('Until','time',clock(gap.end))
      form.append(node('p','','Saves your words in Diary and logs this time in Done and Timeline.'))
      submit('Save this space',()=>{
        const wholeDay=start.value==='00:00' && end.value==='00:00' &&
          day(gap.end)!==key && clock(gap.start)==='00:00'
        const range=wholeDay ? gap : interval(key,start.value,end.value)
        if (range.start<gap.start || range.end>gap.end) throw Error('Stay inside '+label+'.')
        change('space:fill',{text:text.value,...range},'Space recorded')
      })
      text.focus()
    },durationText((gap.end-gap.start)/60000))
  }
}

function strandsFor(container,text,tasks) {
  container.replaceChildren()
  if (!showLinks) return
  for (const task of tasks) {
    const b=index.blocksFor(task)[0]
    const words=text.split(/\s+/)
    const hits=words.map((w,i)=>matches(w,task)?i:-1).filter(i=>i>=0)
    const first=hits[0]
    const phrase=hits.length ? words.slice(/^(the|a|an)$/i.test(words[first-1])?first-1:first,hits.at(-1)+1).join(' ') : task.text
    const row=node('div','strand')
    row.onpointerdown=()=>row.classList.add('lit')
    const highlight=()=>row.classList.add('lit')
    row.append(action(phrase,null,highlight),node('i'),action(task.text,null,()=>edit(task.status==='Open'?'tasks':'dones',task)))
    if (b) row.append(node('i'),action(blockLabel(b),null,()=>jumpBlock(b)))
    container.append(row)
  }
}
function previewLinks() {
  if (!current) return
  const text=writing.value
  const tasks=live().tasks.filter(t=>t.status==='Open' && matches(text,t)).slice(0,4)
  strandsFor(strands,text,tasks)
}
writing.oninput = ()=>{resizeWriting();previewLinks()}
bindSend(writing,$('#send'),$('#compose'))
$('#compose').onsubmit = e => {
  e.preventDefault()
  if (!writing.value.trim()) return writing.focus()
  if (busy) return toast("Still saving. Your text is here. Tap Send again.")
  const raw = writing.value, kind = mode
  if (kind === 'entries') return saveDiary(raw)
  if (kind === 'blocks') return editBlock(null,null,null,raw)
  change('diary:explicit',{kind,text:raw},'',() => {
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
function knowledgeEditor() {
  show('Words and patterns')
  form.append(node('p','','One line per word or pattern. Edit or delete lines here. Saved rules apply offline and are included in backups.'))
  const words=field('Words · word = category','text',live().knowledge?.words)
  words.placeholder='mosque = place\npraying = activity'
  const patterns=field('Patterns · sentence => result','text',live().knowledge?.patterns)
  patterns.placeholder='I am at {place} => location {place}\nI am {activity} => activity {activity}'
  form.append(node('p','','Use {category} to match a word or phrase. Todo and Done follow normal Diary rules and may save automatically. Location and activity appear in Inspect words and actions.'))
  const sample=field('Try a sentence · no records saved','text')
  sample.rows=1
  sample.placeholder='Add a visit to mosque tomorrow'
  const result=node('p','')
  result.setAttribute('role','status')
  const data=()=>({words:words.value,patterns:patterns.value})
  const test=()=>{
    try {
      const knowledge=data()
      compileKnowledge(knowledge)
      const text=sample.value.trim()
      if (!text) { result.textContent='Rules are valid.'; return }
      if (cue(text,live(),Date.now())) { result.textContent='This is a built-in session command.'; return }
      const now=Date.now()
      const {drafts,notes,automatic}=coordinator.dispatch('diary:preview',{...live(),knowledge},{text,created:now,now})
      result.textContent=[
        ...drafts.map(d=>[automatic?'Automatic':'Review',names[d.kind],d.text,d.date,d.start,d.evidence[0],...d.warnings].filter(Boolean).join(' · ')),
        ...notes.map(n=>n.reason)
      ].join(' / ') || 'No action detected.'
    } catch(e) { result.textContent=e.message }
  }
  for (const input of [words,patterns,sample]) {
    input.required=false
    input.autocapitalize='off'
    input.spellcheck=false
    input.setAttribute('autocorrect','off')
  }
  const example=action('Try example',null,()=>{
    words.value=words.placeholder
    patterns.value=patterns.placeholder+'\nAdd a visit to {place} => todo Visit {place}'
    sample.value=sample.placeholder
    example.hidden=true
    test()
  },'ghost')
  const update=()=>{example.hidden=!!(words.value || patterns.value || sample.value); result.textContent=''}
  for (const input of [words,patterns,sample]) input.oninput=update
  update()
  form.append(example,action('Test sentence',null,test,'ghost'),result)
  submit('Save knowledge',()=>{
    try { compileKnowledge(data()) } catch(e) { result.textContent=e.message; return }
    change('knowledge:save',data(),'Words and patterns saved')
  })
}
function menu(container=null) {
  const list = container || node('div','menu')
  if (container) list.className='menu'
  else form.append(list)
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
  if (mode!=="entries") item("Back to Diary","feather",() => setMode("entries"))
  item('Diary only','entries',() => setMode('literal'),'Skip interpretation for this entry',mode==='literal')
  item('Also add to Todo','tasks',() => setMode('tasks'),null,mode==='tasks')
  item('Also log in Done','dones',() => setMode('dones'),null,mode==='dones')
  item('Also add to Timeline','blocks',() => setMode('blocks'),'Create a Todo with a time block',mode==='blocks')
  item()
  item('Review spaces','calendar',()=>reviewSpaces(),'Write about gaps in your day')
  item('Space','entries',palette,'Sky colour and constellations')
  item('Search','entries',searchSheet,'Words, tags, places and dates')
  item('Diary history','entries',() => {
    sheet.close()
    if (live().entries.length) diaryScroll(true)
    else toast('No entries yet.')
  })
  item('Daily','calendar',()=>{sheet.close();go(dailyPage)},'Recurring Todos')
  item('Suggestions','tasks',suggestionsSheet,countLabel(pendingSuggestions(live()).length,'available suggestion'))
  item('Tags','entries',browseTags,'Browse tagged records')
  const missed=index.ordered.filter(b=>b.ghost && b.end<=Date.now())
  if (missed.length) item('Past suggestions','calendar',()=>{
    show('Past suggestions')
    form.append(node('p','','These times passed without confirmation. Open a Todo to mark it done, move its ghost or remove the suggestion.'))
    const select=menu()
    for (const b of missed.reverse()) select(b.text,'tasks',()=>edit('tasks',index.itemFor(b)),blockLabel(b))
  },countLabel(missed.length,'open Todo'))
  const requests=live().entries.filter(e=>e.question || e.reviewParts).length
  item('Pending questions','tasks',()=>questions(),countLabel(requests,'Diary entry','Diary entries')+' · '+countLabel(waiting(live()).length,'Todo')+' without duration')
  item('Words and patterns','entries',knowledgeEditor,'Teach the offline interpreter')
  item('Connection lines','entries',()=>{
    showLinks=!showLinks
    try {localStorage.setItem('daybook.links',showLinks?'on':'off')} catch {}
    sheet.close()
    render()
  },showLinks?'On · Tap to hide':'Off · Tap to show',showLinks)
  item('Machine history','blocks',()=>machineHistory(),'Changes and execution log · local only')
  item('Review activity','blocks',reviewActivity,'Compare browser and app history with confirmed sessions')
  item('Home location','blocks',homeSettings,hasHome()?'Enabled on this device':'Optional · off')
  item('Backup and restore','backup',backups)
}
const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
function dailyLabel(r) {
  return r.everyDays ? (r.everyDays===1?'Every day':'Every '+r.everyDays+' days') :
    r.weekdays.length===7?'Every day':r.weekdays.map(i=>weekdays[i]).join(', ')
}
function routines() {
  const panel=$('#dailyList'), book=live(), today=day()
  panel.replaceChildren()
  for (const r of [...book.routines].reverse()) {
    const row=node('div','row')
    const button=action('Edit '+r.text,null,()=>routineEditor(r),'item')
    button.replaceChildren(node('span','',r.text))
    const copies=book.tasks.filter(t=>t.routineId===r.id && (t.routineDay||t.plannedDay||day(t.created))>=today)
    const open=copies.filter(t=>t.status==='Open').length
    const meta=[r.paused?'Paused':dailyLabel(r),r.minutes && durationText(r.minutes),r.location]
    if (!r.paused) meta.push(open+' upcoming',r.lastDay>=today && 'Generated through '+niceDate(r.lastDay))
    button.append(node('span','meta',meta.filter(Boolean).join(' · ')))
    row.append(button)
    panel.append(row)
  }
  if (!book.routines.length) {
    const empty=node('div','empty')
    empty.append(node('p','','No Dailies yet.'))
    empty.append(action('Add a Daily',null,()=>routineEditor(),'ghost'))
    panel.append(empty)
  }
  const workout=book.routines.find(r=>r.presetKey==='workout')
  if (workout && (!workout.tags?.includes(workoutBathTag) || book.routines.some(r=>r.presetKey==='bath' && !r.paused))) {
    panel.append(action('Link bathing to workouts',null,()=>{
      show('Bathing after workouts')
      form.append(node('p','','Suggest bathing after a workout is completed. Pause the independent starter bathing routine; existing Todos and history remain.'))
      submit('Enable',()=>change('daily:workoutBath',{},'Workout dependency enabled'))
    },'ghost'))
  }
  if (starterRoutines.some(p=>!book.routines.some(r=>r.presetKey===p.key || r.text.trim().toLowerCase()===p.text.toLowerCase()))) {
    const button=action('Starter routines',null,starterSheet,'ghost starterDaily')
    panel.append(button)
  }
}
function starterSheet() {
  show('Starter routines')
  form.append(node('p','','Add the following editable Dailies, starting today. No fixed times will be assumed.'))
  for (const preset of starterRoutines)
    form.append(node('p','slot',preset.text+' · '+(preset.everyDays===1?'Every day':'Every '+preset.everyDays+' days')))
  form.append(node('p','','Bathing is suggested after a completed workout, not on a separate interval.'))
  submit('Add starter routines',()=>change('daily:starter',{},'Starter Dailies added',()=>go(dailyPage)))
}
$('#newDaily').onclick=()=>routineEditor()
function reviewDaily(entry,analysis,index,inspecting) {
  const draft=analysis.drafts[index]
  const defaults={...draft.recurrence,text:draft.text,minutes:draft.minutes,location:draft.location}
  routineEditor(defaults,null,{entry,analysis,index,inspecting})
}
function routineEditor(r,source,reviewing) {
  const defaults=r || source
  show(reviewing?'Review Daily':r?'Edit Daily':'New Daily')
  const title=field('Task','text',defaults?.text)
  title.rows=1
  const repeat=field('Repeat','select')
  repeat.append(new Option('Selected weekdays','weekdays'),new Option('Every N days','interval'))
  repeat.value=r?.everyDays?'interval':'weekdays'
  const every=field('Every (days)','number',r?.everyDays??1)
  every.min=1
  every.max=3650
  every.step=1
  const anchor=field('Starting date','date',r?.anchorDay ?? (source?repeatAfter(live(),source,Date.now()):day()))
  const days=node('fieldset','week')
  days.append(node('legend','','Repeat on'))
  const choices=[1,2,3,4,5,6,0].map(i=>{
    const box=toggle(weekdays[i],r?.weekdays.includes(i)??true)
    days.append(box.parentElement)
    return {i,box}
  })
  form.append(days)
  function recurrenceFields() {
    const interval=repeat.value==='interval'
    every.parentElement.hidden=!interval
    every.disabled=!interval
    days.hidden=interval
    for (const {box} of choices) box.disabled=interval
  }
  repeat.onchange=recurrenceFields
  recurrenceFields()
  const minutes=field('Minutes (optional)','number',defaults?.minutes??'')
  minutes.required=false
  minutes.min=1
  minutes.max=1439
  const place=field('Place (optional)','text',defaults?.location)
  place.required=false
  place.rows=1
  const tags=tagField(field,defaults)
  const suggestTime=toggle('Suggest ghost blocks',r?.suggestTime??true)
  const paused=toggle('Paused',r?.paused??false)
  const hint=reviewing ? 'The recurrence creates a Daily, not a one-off Todo. Times remain suggestions.' : source ? 'Keep this Todo. New copies start after '+repeatAfter(live(),source,Date.now())+'.' :
    r?'Changes and removal leave existing Todos and their times alone.':'Up to seven occurrences within the next fourteen days. Times remain suggestions.'
  form.append(node('p','slot',hint))
  const payload=()=>({
    id:r?.id,sourceId:source?.id,text:title.value,
    weekdays:repeat.value==='interval'?[0,1,2,3,4,5,6]:choices.filter(c=>c.box.checked).map(c=>c.i),
    everyDays:repeat.value==='interval'?Number(every.value):null,anchorDay:anchor.value,
    minutes:minutes.value?Number(minutes.value):null,location:place.value,tags:tags(),paused:paused.checked,suggestTime:suggestTime.checked
  })
  if (reviewing) {
    const {entry,analysis,index,inspecting}=reviewing, d=analysis.drafts[index]
    if (analysis.drafts.length>1) {
      const choices=node('div','choices')
      analysis.drafts.forEach((part,i)=>choices.append(action((part.used?'✓ ':'')+'Action '+(i+1),null,()=>review(entry,analysis,i,inspecting),i===index?'primary':'ghost')))
      form.prepend(choices)
    }
    if (d.warnings.length) form.append(node('p','caution',d.warnings.join(' ')))
    evidence(entry,analysis,d,inspecting)
    submit('Add Daily',()=>{
      const values=payload()
      const draft={...d,...values,now:Date.now(),recurrence:{everyDays:values.everyDays,weekdays:values.weekdays,anchorDay:values.anchorDay}}
      change('diary:approve',{entryId:entry.id,draft},'Daily added',()=>{
        const fresh=find(live(),'entries',entry.id), next=preview(fresh)
        const i=next.drafts.findIndex((part,j)=>j>index && !part.used && (!fresh.reviewParts || fresh.reviewParts.includes(part.part)))
        if (i!==-1) review(fresh,next,i)
      })
    },()=>entry.reviewParts?.includes(d.part)?change('review:dismiss',{entryId:entry.id,part:d.part},'Kept in Diary'):sheet.close(),'Diary only')
    return
  }
  if (r?.entryId) sourceLink(r)
  submit('Save',()=>change('daily:save',payload(),copies=>copies.length?'Daily saved · '+countLabel(copies.length,'Todo')+' added':'Daily saved'),
    r && (()=>change('record:remove',{kind:'routines',id:r.id},'Daily removed')))
}

function recordLink(link,kind,id,date) {
  const record=find(live(),kind,id)
  const detail=[names[kind],record.status,record.ghost && 'Ghost',relative(date || day(record.start??record.created))]
  const label=record.text.length>160?record.text.slice(0,157)+'…':record.text
  link(label,kind==='routines'?'calendar':kind==='suggestions'?'tasks':kind,()=>{
    if (kind==='suggestions') return suggestionSheet(record)
    if (kind==='routines') return routineEditor(record)
    if (kind==='blocks') return record.session ? sessionSheet(record) : editBlock(record)
    edit(kind,record)
  },detail.filter(Boolean).join(' · '))
}

function searchSheet() {
  show('Search')
  const search=coordinator.dispatch('library:search',live())
  const input=field('Words, place or #tag','search')
  input.required=false
  input.autocomplete='off'
  const filters=node('div','dual')
  const type=field('Show','select')
  type.append(new Option('All records',''))
  for (const k of ['entries','tasks','dones','routines','blocks','suggestions']) type.append(new Option(names[k],k))
  const date=field('Date','date')
  date.required=false
  filters.append(type.parentElement,date.parentElement)
  const count=node('p','slot')
  count.setAttribute('aria-live','polite')
  const results=node('div')
  form.append(filters,count,results)
  const item=menu(results)
  function update() {
    const found=search({query:input.value,date:date.value,kind:type.value})
    count.textContent=countLabel(found.length,'result')
    results.replaceChildren()
    let offset=0
    function more() {
      const end=Math.min(offset+30,found.length)
      while (offset<end) {
        const {kind,id,date}=found[offset++]
        recordLink(item,kind,id,date)
      }
      if (offset<found.length) {
        const button=action('Show more',null,()=>{button.remove();more()},'ghost')
        results.append(button)
      }
    }
    more()
  }
  input.oninput=date.oninput=type.onchange=update
  form.onsubmit=e=>{e.preventDefault();input.blur()}
  update()
  input.focus()
}

function browseTags() {
  show('Tags')
  const groups=coordinator.dispatch('tags:list',live()).sort((a,b)=>a.tag.localeCompare(b.tag))
  if (!groups.length) form.append(node('p','','Add tags when editing a record to find it here.'))
  const item=menu()
  for (const {tag,items} of groups) item('#'+tag,'entries',()=>{
    show('#'+tag)
    const link=menu()
    link('All tags','left',browseTags)
    for (const {kind,id} of items) recordLink(link,kind,id)
  },countLabel(items.length,'record'))
}

async function runDaily() {
  if (!live().routines.some(r=>due(live(),r,Date.now()))) return
  await change('daily:generate',{},'')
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
function actionLinks(item,showItem=true) {
  const dest=menu()
  if (item.weekdays) return dest('Open Daily','calendar',()=>routineEditor(item),item.text)
  if (showItem) {
    const kind=item.status==='Open'?'tasks':'dones'
    dest('Open '+names[kind],kind,()=>edit(kind,item),item.text)
  }
  for (const b of index.blocksFor(item))
    if (b.ghost && !showItem) dest('Edit suggested time','calendar',()=>editBlock(b),blockLabel(b))
    else dest('Show on Timeline','calendar',()=>jumpBlock(b),blockLabel(b))
}
function sourceLink(item) {
  const entry=index.sourceFor(item)
  if (entry) menu()('From Diary','feather',()=>edit('entries',entry),entry.text)
  const duration=index.durationSourceFor(item)
  if (duration) menu()('Duration from Diary','feather',()=>edit('entries',duration),duration.text)
}
function blockSources(block) {
  const item=index.itemFor(block)
  if (item) {
    const kind=item.status==='Open'?'tasks':'dones'
    menu()('Open '+names[kind],kind,()=>edit(kind,item),item.text)
    sourceLink(item)
  }
  for (const entry of live().entries.filter(e=>e.blockId===block.id))
    menu()(clock(entry.created)+' · Diary','feather',()=>edit('entries',entry),entry.text)
}
function suggestTime(taskId,existing) {
  const editor=form.querySelectorAll('input,textarea,select')
  const initial=Array.from(editor,input=>input.value)
  const slot=coordinator.dispatch('ghost:preview',live(),{taskId})
  if (!slot) return
  const time=relative(day(slot.start))+' '+sessionLabel(slot)
  menu()(existing?'Move ghost later':'Suggest time','calendar',()=>{
    if (initial.some((value,i)=>value!==editor[i].value))
      return report(Error('Save or revert your edits before changing the suggestion.'))
    change('ghost:move',{taskId,start:slot.start,end:slot.end},
      existing?'Ghost moved':'Ghost added',jumpBlock)
  },time+' · Stays tentative')
}

function suggestionsSheet() {
  show('Suggestions')
  const records=pendingSuggestions(live())
  if (!records.length) form.append(node('p','','No suggestions waiting.'))
  const item=menu()
  for (const suggestion of records) item(suggestion.text,'tasks',()=>suggestionSheet(suggestion),suggestion.sourceText)
}
function suggestionSheet(record) {
  show('Suggestion')
  form.append(node('p','',record.text))
  form.append(node('p','slot','Source: '+record.sourceText))
  if (live()[record.sourceKind]?.some(r=>r.id===record.sourceId))
    recordLink(menu(),record.sourceKind,record.sourceId)
  if (record.acceptedTaskId && live().tasks.some(t=>t.id===record.acceptedTaskId))
    recordLink(menu(),'tasks',record.acceptedTaskId)
  if (available(live(),record)) submit('Add to Todo',()=>change('suggestion:answer',{id:record.id,accept:true},'Added to Todo',suggestionsSheet),
    ()=>change('suggestion:answer',{id:record.id,accept:false},'Dismissed',suggestionsSheet),'Dismiss')
  else form.append(node('p','slot',record.state==='Pending'?'Waiting for source':record.state))
}
function preparationSheet(task) {
  show('Preparation')
  form.append(node('p','',task.text))
  for (const id of task.prerequisiteIds||[]) {
    const prep=find(live(),'tasks',id)
    recordLink(menu(),'tasks',id)
    form.append(action('Unlink '+prep.text,null,()=>change('dependency:remove',{taskId:task.id,prerequisiteId:id},'Preparation unlinked',()=>preparationSheet(find(live(),'tasks',task.id))),'ghost'))
  }
  const input=field('New preparation Todo','text')
  input.rows=1
  const existing=field('Or link an existing Todo','select')
  existing.append(new Option('Choose Todo',''))
  for (const prep of live().tasks.filter(t=>!task.prerequisiteIds?.includes(t.id) && !reaches(live(),t.id,task.id)))
    existing.append(new Option(prep.text,prep.id))
  input.required=false
  submit('Link preparation',()=>change('dependency:add',{taskId:task.id,prerequisiteId:existing.value||undefined,text:input.value.trim()||undefined},'Preparation linked',()=>preparationSheet(find(live(),'tasks',task.id))))
}

function edit(kind,record) {
  const id = record?.id
  show((id?'Edit ':'New ')+names[kind].toLowerCase())
  const input = field(kind==='entries'?'Your words':kind==='dones'?'Accomplishment':'Task','text',record?.text)
  const tags=tagField(field,record)
  const linkedDone = kind==='dones' && record?.taskId
  if (id && kind==='entries') {
    if (record.question) menu()('Choose Todo','tasks',()=>questions(record))
    const linkedItems=index.itemsFor(record)
    if (linkedItems.length===1 && linkedItems[0].diaryManaged)
      form.append(node('p','slot','A clear change to this plan updates the linked Todo and its time.'))
    for (const linked of linkedItems) actionLinks(linked)
    if (record.blockId) {
      const b=live().blocks.find(b=>b.id===record.blockId)
      if (b) menu()('Show on Timeline','calendar',()=>jumpBlock(b),blockLabel(b))
    }
    const item=menu()
    item('Inspect words and actions','feather',()=>{
      if (input.value!==record.text) return report(Error('Save your changes before inspecting this entry.'))
      inspect(record)
    })
    if (!linkedItems.length) {
      for (const dest of ['tasks','dones']) item('Add to '+ names[dest],dest,() => change('diary:link',{kind:dest,id,text:input.value,tags:tags()},'Added to '+names[dest]))
    }
  } else if (id) {
    const blocks=index.blocksFor(record)
    if (blocks.length) actionLinks(record,false)
    if (kind==='tasks' && record.status==='Completed') {
      const done=live().dones.find(d=>d.taskId===id)
      menu()('Open Done','dones',()=>edit('dones',done),'Reopen this Todo from Done')
    } else if (kind==='tasks') {
      const unmet=unfinishedPrerequisites(live(),record).length
      menu()('Preparation','tasks',()=>preparationSheet(record),unmet?countLabel(unmet,'unfinished prerequisite'):countLabel(record.prerequisiteIds?.length||0,'linked Todo'))
      if (record.suggestionId) recordLink(menu(),'suggestions',record.suggestionId)
      if (!unmet) suggestTime(record.id,blocks.some(b=>b.ghost))
      if (record.routineId) menu()('Edit routine','calendar',()=>routineEditor(find(live(),'routines',record.routineId)))
      else if (!record.trip) menu()('Repeat this Todo','calendar',()=>{
        if (input.value!==record.text || JSON.stringify(tags())!==JSON.stringify(record.tags??[]))
          return report(Error('Save your edits before repeating this Todo.'))
        routineEditor(null,record)
      })
      if (!unmet && blocks.some(b=>b.ghost && b.start<=Date.now())) menu()('Mark done','dones',()=>change('todo:complete',{id},'Moved to Done'))
      if (waiting(live()).includes(record)) menu()('Set duration','calendar',()=>durationSheet(record))
      if (!unmet && !blocks.some(b=>b.ghost))
        menu()(blocks.length?'Add another time':'Schedule on Timeline','calendar',() => editBlock(null,id,null,input.value,tags()))
      if (blocks.some(b=>!b.session && (b.ghost || b.end>Date.now())))
        form.append(node('p','','Removing this Todo also removes its upcoming blocks.'))
    }
    if (linkedDone) form.append(node('p','','Editing updates the linked Todo and its blocks. Reopening returns it to Todo.'))
    if (kind==='tasks' && record.progressReports?.length) {
      for (const report of record.progressReports) {
        const entry=find(live(),'entries',report.entryId)
        menu()(report.percent+'% reported','feather',()=>edit('entries',entry),entry.text)
      }
    }
    if (record.reportId) {
      const report=find(live(),'entries',record.reportId)
      menu()('Finished in Diary','feather',()=>edit('entries',report),report.text)
    }
    sourceLink(record)
  }
  const saved=result=>({kept:'Diary saved · Linked records unchanged',updated:'Diary + Todo updated',
    scheduled:'Diary + Todo + Timeline updated'}[result] || 'Changes saved')
  const save=()=>change(id?'record:edit':'record:add',{kind,id,text:input.value,tags:tags()},
    id?saved:'Added to '+names[kind],result=>{
      if (result==='scheduled') revealBlock(index.blocksFor(index.itemsFor(record)[0])[0])
    })
  const remove=()=>change('record:remove',{kind,id},linkedDone?'Reopened in Todo':'Removed')
  submit(id?'Save':'Add',save,id && record.status!=='Completed' && remove,linkedDone?'Reopen':'Remove')
  if (!id) input.focus()
}
$('#newTodo').onclick = () => edit('tasks')
$('#newDone').onclick = () => edit('dones')

function editBlock(record=null,taskId=null,hour=null,draft=null,taskTags) {
  const id = record?.id, fromDiary = mode==='blocks' && draft!=null && !taskId && page===diaryPage
  const fromTask = !!taskId && !id
  const task=fromTask && find(live(),'tasks',taskId)
  const planned=task?.plannedDay
  const explicit=planned && task.plannedTime && stamp(planned,task.plannedTime)
  const slot=(planned || task?.minutes) && !explicit && coordinator.dispatch('blocks:free-slot',live(),{date:planned,minutes:task.minutes||30,now:Date.now()})
  const start = record?.start ?? (explicit || slot?.start) ?? (planned ? stamp(planned,'09:00') : hour !== null
    ? stamp(date,pad(hour)+':00')
    : page === timelinePage && date!==day() ? stamp(date,'09:00') : Math.ceil(Date.now()/900000)*900000)
  show(record?.ghost?'Ghost block':id?'Edit time block':'New time block')
  if (record && !record.doneId && record.start<=Date.now()+900000 && record.end>Date.now() &&
      (!record.taskId || index.itemFor(record)?.status==='Open') && !running(live(),Date.now()))
    form.append(action('Start now',null,()=>change('session:control',{id,command:'start'},'Started',locateSession),'ghost'))
  if (record?.locationGhost) form.append(node('p','slot',placeLabel(record)))
  if (record?.ghost) form.append(node('p','slot','Suggested free time. Confirm it, change it or remove just the time.'))
  const title = field('Activity','text',record?.text ?? draft ?? '')
  if (record?.doneId) {
    title.readOnly=true
    form.append(node('p','','Edit the activity title in Done.'))
  }
  title.rows=2
  const tags=tagField(field,record)
  const link = field('Linked Todo','select')
  link.append(new Option(id?'No linked Todo':'Create a new Todo',''))
  for (const t of live().tasks) {
    if (t.status==='Open' || record?.taskId===t.id) link.append(new Option(t.text,t.id))
  }
  link.value = taskId || record?.taskId || ''
  link.disabled = fromTask || fromDiary || !!record?.doneId || !!record?.taskId
  if (id && link.disabled) link.parentElement.hidden=true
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
  if (record?.ghost) suggestTime(record.taskId,true)
  if (id) blockSources(record)
  if (explicit && task.minutes && !id) {
    const later=coordinator.dispatch('blocks:free-slot',live(),{
      date:planned,minutes:task.minutes,now:Math.max(explicit,Date.now())})
    if (later && later.start>explicit) form.append(action('Use free time · '+sessionLabel(later),null,()=>{
      when.value=planned
      first.value=clock(later.start)
      last.value=clock(later.end)
      overnight()
    },'ghost'))
  }
  submit(record?.ghost?'Confirm time':id?'Save':'Add block',() => {
    const range = interval(when.value,first.value,last.value)
    change('blocks:save',{fromTask,fromDiary,taskId,taskTags,tags:tags(),text:title.value,diaryText:draft,
      block:{id,taskId:link.value,text:title.value,...range}},record?.ghost?'Time confirmed':id?'Block updated':link.value?'Block added':'Todo + block added',() => {
      if (fromDiary) { clearWriting(); writing.blur() }
      go(timelinePage)
      setDate(when.value,first.value)
    })
  },id && (() => change('record:remove',{kind:'blocks',id},record.taskId?'Block removed · Todo kept':'Block removed')),record?.ghost?'Remove time':'Remove')
  if (!title.value) title.focus()
}
function list(kind, records) {
  const el = $('#'+kind)
  const frag = document.createDocumentFragment()
  const tasks = kind==='tasks', dones = kind==='dones'
  if (tasks && pendingSuggestions(live()).length)
    frag.append(action(countLabel(pendingSuggestions(live()).length,'suggestion'),null,suggestionsSheet,'ghost'))
  if (!records.length && (tasks || dones)) {
    const empty = node('div','empty')
    empty.innerHTML = icon(kind)
    empty.append(node('p','',tasks?'No open todos':'Nothing logged yet'))
    empty.append(action(tasks?'Add a todo':'Log an accomplishment',null,() => edit(kind),'ghost'))
    frag.append(empty)
  }
  let last, dailyGroup
  const ordered = tasks ? records : [...records].sort((a,b) =>
    (dones ? (b.plannedDay||day(b.created)).localeCompare(a.plannedDay||day(a.created)) : 0) || b.created-a.created)
  for (const r of ordered) {
    const key = (dones || tasks && r.routineId) && r.plannedDay || day(r.created)
    if (!tasks && last!==key) frag.append(node('h3','dayGroup',relative(key)))
    last=key
    if (tasks && r.routineId && r.status==='Open' && key!==dailyGroup) {
      frag.append(node('h3','dayGroup',relative(key)+' · Daily'))
      dailyGroup=key
    }
    const row = node('div','row')
    if (tasks && r.status==='Completed') {
      if (!frag.querySelector('.completedTitle')) frag.append(node('h3','dayGroup completedTitle','Completed'))
      row.append(node('span','completedMark','✓'))
    } else if (tasks && ready(live(),r)) row.append(action('Complete '+r.text,'circle',() => change('todo:complete',{id:r.id},'Moved to Done'),'check'))
    if (dones && r.taskId) row.append(action('Reopen '+r.text,'dones',() => change('todo:reopen',{id:r.id},'Reopened in Todo'),'check checked'))
    const item = action('Edit '+r.text,null,() => edit(kind,r),'item')
    item.replaceChildren(node('span','',r.text))
    const meta = node('span','meta')
    if (!tasks) meta.textContent = dones && r.plannedDay ? 'Logged '+relative(day(r.created))+' '+clock(r.created) : clock(r.created)
    const linked=tasks || dones ? [r] : index.itemsFor(r)
    const blocks=linked.flatMap(index.blocksFor)
    const b=blocks.find(b=>(b.session || b).end>Date.now()) || blocks.at(-1)
    if (tasks || dones) {
      if (dones && blocks.some(b=>b.session?.confirmed)) {
        for (const {session:s} of blocks.filter(b=>b.session?.confirmed)) {
          const ms=segments(s).reduce((sum,p)=>sum+(p.rest?0:p.end-p.start),0)
          meta.append(' · '+relative(day(s.start))+' '+sessionLabel(s)+' · '+elapsed(ms)+(s.location?' · '+s.location:''))
        }
      } else if (b) {
        if (dones) meta.append(' · ')
        meta.append(blockLabel(b))
        if (blocks.length>1) meta.append(' +'+(blocks.length-1))
      } else {
        const parts=[tasks && r.plannedDay && relative(r.plannedDay),r.plannedTime,r.minutes && durationText(r.minutes)].filter(Boolean)
        if (parts.length) meta.append((dones?' · ':'')+parts.join(' · '))
      }
    } else {
      const dest = [...new Set(linked.map(x=>x.weekdays?'Daily':x.status==='Open'?'Todo':'Done'))].join(' · ')
      if (dest) meta.append(' · '+dest)
      if (b) meta.append(' · '+blockLabel(b)+(blocks.length>1?' +'+(blocks.length-1):''))
    }
    if (!tasks && !dones && r.blockId) {
      const block=live().blocks.find(b=>b.id===r.blockId)
      if (block && !blocks.includes(block)) meta.append(' · '+blockLabel(block))
    }
    if (tasks && r.status==='Open' && r.progressReports?.length) meta.append((meta.textContent?' · ':'')+r.progressReports.at(-1).percent+'% reported')
    if (tasks && r.requiredMinutes) {
      const remaining=remainingMinutes(live(),r)
      meta.append((meta.textContent?' · ':'')+(remaining?durationText(remaining)+' promised time remaining':'Promised time fulfilled'))
    }
    if (tasks && r.status==='Open' && !ready(live(),r)) meta.append((meta.textContent?' · ':'')+'Waiting for '+unfinishedPrerequisites(live(),r).map(id=>find(live(),'tasks',id).text).join(', '))
    if (tasks && r.routineId) meta.append((meta.textContent?' · ':'')+'Daily')
    if (r.question) meta.append(' · Choose Todo')
    if (r.reviewParts) meta.append(' · Review')
    if (tasks && r.conflict) meta.append(' · Conflict at '+r.plannedTime)
    if (tasks && b?.locationGhost) meta.append(' · '+placeLabel(b))
    if (r.tags?.length) meta.append((meta.textContent?' · ':'')+r.tags.map(tag=>'#'+tag).join(' '))
    if (meta.textContent) item.append(meta)
    row.append(item)
    if (showLinks && heavens.group(r.id).length>1) {
      row.dataset.record=r.id
      const star=action('Follow connections for '+r.text,null,()=>thread.follow(r.id,page),'starLink')
      star.textContent='✧'
      row.append(star)
    }
    if (tasks && b?.ghost) row.append(action('Edit suggested time for '+r.text,'calendar',()=>editBlock(b),'jump'))
    else if (b) row.append(action('Show '+b.text+' on Timeline','calendar',()=>jumpBlock(b),'jump'))
    else if (tasks && r.status==='Open' && ready(live(),r)) row.append(action('Schedule '+r.text,'calendar',() => editBlock(null,r.id,null,r.text)))
    frag.append(row)

  }
  el.replaceChildren(frag)
}
const hours = $('#hours')
const pixels = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hour'))
const heightAt = time => (Number(time.slice(0,2))+Number(time.slice(3))/60)*pixels
let centerFrame, centeredButton
function queueCenter() {
  if (centerFrame) return
  centerFrame=requestAnimationFrame(()=>{
    centerFrame=null
    let next
    if (page===timelinePage && showLinks) {
      const bounds=hours.getBoundingClientRect()
      const view=document.body.getBoundingClientRect()
      const rects=Array.from(hours.querySelectorAll('.block[id]'),button=>{
        const {top,bottom}=button.getBoundingClientRect()
        return {top,bottom,id:button}
      })
      next=nearestBlock(rects,(view.top+view.bottom)/2,bounds.top,bounds.bottom)
    }
    if (centeredButton!==next) {
      centeredButton?.classList.remove('centered')
      centeredButton=next
      next?.classList.add('centered')
    }
    if (page===timelinePage) thread.center(next?.dataset.record)
    heavens.center(next?.id.slice(6))
  })
}
hours.addEventListener('scroll',queueCenter,{passive:true})
new ResizeObserver(queueCenter).observe(hours)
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
  for (const b of index.ordered) {
    const span=b.session || b
    if (span.start>=tomorrow || span.end<=zero) continue
    const first = span.start < zero ? '00:00' : clock(span.start)
    const last = span.end >= tomorrow ? '24:00' : clock(span.end)
    const done = b.doneId || b.taskId && index.itemFor(b)?.status!=='Open'
    const label = first+'–'+(b.session?.openEnded?'…':last)
    const s=b.session
    let state=done?'✓ ':b.ghost?'Ghost · ':''
    if (s) {
      if (s.confirmed) state='✓ '
      else if (!s.openEnded && now>=s.end) state='Review · '
      else state=s.breaks.at(-1)?.end===null?'Break · ':'Now · '
    }
    const text=state+b.text+(s?.location?' · '+s.location:'')
    const btn = action((s?'':'Edit ')+text+' '+label,null,() => s?sessionSheet(b):editBlock(b),'block'+(done?' finished':''))
    btn.id='block-'+b.id
    if (b.ghost) btn.classList.add('suggestion')
    const roomy=heightAt(last)-heightAt(first)>=80
    if (roomy) btn.classList.add('roomy')
    const title=roomy && b.ghost ? b.text : text
    const detail=roomy && b.ghost ? 'Ghost · '+label : label
    btn.replaceChildren(node('span','',title),node('small','',detail))
    if (s) {
      btn.classList.add('recording')
      if (heightAt(last)>heightAt(first)) paintSession(btn,s,Math.max(zero,s.start),Math.min(tomorrow,s.end),now,true)
    }
    btn.style.top = heightAt(first)+'px'
    btn.style.height = Math.max(23,heightAt(last)-heightAt(first)-2)+'px'
    if (b.ghost) {
      enableDrag(btn,b)
      if (b.locationGhost) btn.append(node('small','place',placeLabel(b)))
    }
    const group=heavens.group(b.id)
    if (showLinks && group.length>1) {
      btn.dataset.record=b.id
    }
    grid.append(btn)
  }
  for (const t of live().tasks.filter(t=>t.status==='Open' && t.conflict && t.plannedDay===date)) {
    const conflict=action('Overlap · '+t.plannedTime+' '+t.text,null,()=>{
      const alt=index.blocksFor(t).find(b=>b.ghost)
      editBlock(alt || null,t.id,null,t.text,t.tags)
    },'block collision')
    conflict.style.top=heightAt(t.plannedTime)+'px'
    grid.append(conflict)
  }
  const marker = node('div')
  marker.id = 'present'
  marker.append(node('span'))
  grid.append(marker)
  hours.replaceChildren(grid)
  queueCenter()
  hours.scrollTop = top
  thread.index(showLinks)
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
  heavens.update(book,showLinks)
  nightly()
  index=coordinator.dispatch('blocks:connections',book)
  previewLinks()
  $('#history').hidden = !book.entries.length
  list('entries',book.entries)
  const todoRows=book.tasks.filter(t=>t.status==='Open' && !t.routineId)
  todoRows.push(...book.tasks.filter(t=>t.status==='Open' && t.routineId).sort((a,b)=>(a.plannedDay||day(a.created)).localeCompare(b.plannedDay||day(b.created))))
  if (showLinks) todoRows.push(...book.tasks.filter(t=>t.status==='Completed' && (t.entryId || index.blocksFor(t).length)))
  list('tasks',todoRows)
  list('dones',book.dones)
  routines()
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
      form.append(node('p','','This backup has '+countLabel(data.entries.length,'diary entry','diary entries')+', '+countLabel(data.tasks.filter(t=>t.status==='Open').length,'open todo')+', '+countLabel(data.dones.length,'done record')+', '+countLabel(data.routines.length,'routine')+' and '+countLabel(data.blocks.length,'time block')+'. It will replace all current records on this device.'))
      submit('Replace and restore',() => change('library:restore',{data},'Backup restored'))
    } catch {
      report(Error('Cannot restore this file. Choose a valid Daybook backup.'))
      upload.value=''
    }
  }
  const status = node('p','','Checking offline availability…')
  form.append(status)
  status.textContent = navigator.serviceWorker?.controller ? 'Offline copy active.' : 'Offline copy not active. Open online and reload to check again.'
  form.append(node('p','','Daybook 0.13.0 · Triggers & Preparation · Offline interpreter · '+tokenizerName))
}
function tick() {
  if (!current) return
  nightly()
  if (!document.hidden && !busy && !sheet.open && notice.hidden && !writing.value && document.activeElement!==writing)
    runDaily()
  if (lastDay!==day()) {
    if (date===lastDay) date=day()
    lastDay=day()
    render()
  }
  if (live().blocks.some(b=>b.session && !b.session.confirmed)) {
    if (!hours.contains(document.activeElement)) timeline()
    else positionNow()
    refreshSessions()
  } else {positionNow();refreshSessions(false)}
}
setInterval(tick,15000)
document.addEventListener('visibilitychange',async () => {
  if (document.hidden || busy || sheet.open || !current) return
  try {
    const fresh = await refresh()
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
  if (!current.failure) await runDaily()
  pages.inert = false
  render()
  setDate(date,clock(Date.now()))
  refreshSessions()
  if (current.failure) toast(current.failure)
  if (storageError) toast('Offline loading unavailable. Keep a backup.')
} catch {
  toast('Unable to open local storage. Nothing will be saved.','Reload',() => location.reload(),0)
}

function reviewActivity() {
  show('Review activity')
  form.append(node('p','','Choose local JSON files with browser visits or foreground app sessions. Closing this review clears the files and answers.'))
  const when=field('Day','date',day())
  when.max=day()
  const files=field('Activity files','file')
  files.multiple=true
  files.accept='.json,application/json'
  const report=node('p','slot'), results=node('div')
  report.setAttribute('role','status')
  form.append(report,results)
  let version=0
  sheet.addEventListener('close',()=>{
    version++
    files.value=''
    results.replaceChildren()
    report.textContent=''
  },{once:true})
  files.onchange=when.onchange=async()=>{
    const request=++version
    results.replaceChildren()
    report.textContent=''
    if (!files.files.length || !when.value) return
    try {
      const data={browser:[],apps:[]}
      for (const file of files.files) {
        const input=JSON.parse(await file.text())
        if (request!==version) return
        const visits=input?.browser ?? input?.['Browser History'] ?? []
        const apps=input?.apps ?? []
        if (!Array.isArray(visits) || !Array.isArray(apps) || !visits.length && !apps.length)
          throw Error()
        data.browser=data.browser.concat(visits)
        data.apps=data.apps.concat(apps)
      }
      const from=stamp(when.value,'00:00'), until=stamp(shift(when.value,1),'00:00')
      const rows=assess(observations(data,from,Math.min(until,Date.now())),live().blocks)
      if (!rows.length) { report.textContent='No records for this day.'; return }
      const update=()=>{
        const s=summary(rows)
        report.textContent=['Your confirmed use',s.total?elapsed(s.total)+' in '+s.apps.join(', '):'0m in apps',
          s.visits?countLabel(s.visits,'visit')+' · '+s.sites.join(', '):'0 visits',
          rows.filter(r=>r.answer==='unknown').length+' uncertain'].join(' · ')
      }
      for (const r of rows) {
        const time=clock(r.start)+(r.end?' – '+(r.end===until?'24:00':clock(r.end)):'')
        results.append(node('p','',time+' · '+r.device+' · '+r.label))
        if (r.context.length) results.append(node('p','caution','At the same time · '+r.context.join(', ')))
        const question=node('label','','Was this you?')
        const choice=node('select')
        for (const [value,label] of [['unknown','Unsure'],['mine','Yes'],['other','Someone else'],['away','Device left behind']])
          choice.add(new Option(label,value))
        choice.onchange=()=>{ r.answer=choice.value; update() }
        question.append(choice)
        results.append(question,node('hr'))
      }
      update()
    } catch {
      if (request===version) report.textContent='Check the JSON format, device names and timestamps.'
    }
  }
}


function placeLabel(b) {
  const {place,provisional}=b.locationGhost
  return (provisional?'Possible · ':'Usual · ')+place
}
function durationSheet(task) {
  show(task.text)
  const minutes=field('Duration in minutes','number')
  minutes.min=1
  minutes.max=1439
  submit('Save duration',()=>change('question:answer',{id:task.id,minutes:Number(minutes.value)},'Duration saved'))
}
function pendingReview(entry) {
  show('Review Diary entry')
  form.append(node('p','',entry.text))
  const item=menu()
  item('Review actions','tasks',()=>inspect(entry))
  item('Keep remaining actions in Diary only','entries',()=>
    change('review:dismiss',{entryId:entry.id},'Kept in Diary'))
}
function questions(entry) {
  show(entry?'Choose Todo · '+entry.question.minutes+' min':'Pending questions')
  const item=menu()
  if (entry) item('Keep in Diary only','entries',()=>change('review:dismiss',{entryId:entry.id},'Question dismissed'))
  else for (const e of live().entries) {
    if (e.question) item(e.text,'entries',()=>questions(e),'Choose a Todo · '+durationText(e.question.minutes))
    if (e.reviewParts) item(e.text,'entries',()=>pendingReview(e),
      relative(day(e.created))+' · '+countLabel(e.reviewParts.length,'action')+' to review')
  }
  const tasks=waiting(live())
  if (entry) tasks.sort((a,b)=>Number(matches(entry.question.subject,b))-Number(matches(entry.question.subject,a)))
  if (!tasks.length) form.append(node('p','','No open Todos need a duration.'))
  for (const task of tasks) {
    const source=index.sourceFor(task)
    item(task.text,'tasks',()=>entry?
      change('question:answer',{id:task.id,entryId:entry.id},'Todo updated'):durationSheet(task),
      [task.plannedDay,task.plannedTime,source?.text || clock(task.created)].filter(Boolean).join(' · '))
  }
}
async function machineHistory(log=false) {
  show(log?'Execution log':'Machine history')
  const container=node('div','machine')
  form.append(action(log?'Data changes':'Execution log',null,()=>machineHistory(!log),'ghost'))
  if (log) form.append(action('Clear execution log',null,async()=>{
    await clearLog()
    machineHistory(true)
  },'ghost'))
  else form.append(node('p','','Includes earlier values of edited and removed records. Stored on this device separately from backups.'))
  form.append(container)
  const rows=await readHistory(log?'log':'history')
  if (!rows.length) container.append(node('p','','No events yet.'))
  for (const row of rows) {
    const details=node('details')
    details.append(node('summary','',new Date(row.at).toLocaleString()+' · '+row.event+' · '+(row.status || '#'+row.revision)))
    details.ontoggle=()=>{
      if (details.open && !details.querySelector('pre')) details.append(node('pre','',JSON.stringify(row,null,2)))
    }
    container.append(details)
  }
}
function enableDrag(btn,b) {
  let origin,delta
  btn.onpointerdown=e=>{
    if (!e.isPrimary) return
    btn.setPointerCapture(e.pointerId)
    origin=e.clientY
    delta=0
  }
  btn.onpointermove=e=>{
    if (origin==null) return
    if (drag?.active) {btn.onpointercancel();return}
    delta=Math.round((e.clientY-origin)*4/pixels)*15
    btn.style.transform='translateY('+delta*pixels/60+'px)'
    thread.refresh()
  }
  btn.onpointercancel=()=>{origin=null;btn.style.transform='';thread.refresh()}
  btn.onlostpointercapture=btn.onpointercancel
  btn.onpointerup=e=>{
    if (origin==null) return
    btn.onpointercancel()
    if (!delta) return
    btn.addEventListener('click',event=>event.stopImmediatePropagation(),{capture:true,once:true})
    const start=b.start+delta*60000,end=b.end+delta*60000
    if (day(start)!==day(b.start) || day(end)!==day(b.end)) return toast('Use Edit to change the day.')
    change('blocks:save',{block:{...b,start,end},tags:b.tags},'Time confirmed')
  }
}
