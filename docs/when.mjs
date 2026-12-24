import {day,clock,shift,stamp,interval,pad} from './model.mjs'
import {numbers} from './english.mjs'

const weekdays = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ')
const tens={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90}
const tensWord='(?:'+Object.keys(tens).join('|')+')'
const unitsWord='(?:one|two|three|four|five|six|seven|eight|nine)'
const numberPhrase=tensWord+'(?:[- ]'+unitsWord+')?'
const compoundNumber=new RegExp('\\b'+numberPhrase+'(?=\\s+(?:hours?|hrs?|minutes?|mins?|days?|weeks?)\\b)','gi')
const countWord = '(?:\\d+|a|'+numberPhrase+'|'+Object.keys(numbers).join('|')+')'
// Calendar recurrence is separate from a one-off date, delay or duration.
export function extractRecurrence(text) {
  const pattern=new RegExp('\\b(?:every (?:other day|day|week|weekday|weekend|'+weekdays.join('|')+'|'+countWord+' (?:days?|weeks?))|daily|weekly)\\b','gi')
  const found=[...text.matchAll(pattern)].filter(m=>{
    // Adjectives such as "the daily newspaper" are not recurrences.
    if (!/^(daily|weekly)$/i.test(m[0])) return true
    const before=text.slice(0,m.index).trim(),after=text.slice(m.index+m[0].length).trim()
    return !/\b(?:the|a|an|my|your|our|their)\s*$/i.test(before) &&
      (!before || !after || /^(?:[,;.!]|for\b|at\b|in\b|from\b|starting\b|today\b|tomorrow\b)/i.test(after))
  })
  if (found.length!==1) return found.length ? {unsupported:true} : null
  const match=found[0], phrase=match[0].toLowerCase()
  if (/^\s+of\b/i.test(text.slice(match.index+match[0].length))) return null
  const remaining=(text.slice(0,match.index)+' '+text.slice(match.index+match[0].length)).replace(/\s+/g,' ').trim().replace(/^,\s*|\s+,/g,' ').trim()
  if (/\b(?:every|except|until|twice|thrice|times a day)\b/i.test(remaining) || new RegExp('\\b(?:and|or) (?:'+weekdays.join('|')+')\\b','i').test(remaining)) return {unsupported:true}
  let everyDays=null,days=[0,1,2,3,4,5,6]
  if (phrase==='daily' || phrase==='every day') everyDays=1
  else if (phrase==='weekly' || phrase==='every week') everyDays=7
  else if (phrase==='every other day') everyDays=2
  else if (phrase==='every weekday') days=[1,2,3,4,5]
  else if (phrase==='every weekend') days=[0,6]
  else if (weekdays.includes(phrase.slice(6))) days=[weekdays.indexOf(phrase.slice(6))]
  else {
    const amount=phrase.slice(6).replace(/ (days?|weeks?)$/,'')
    const [ten,unit]=amount.split(/[- ]/)
    const count=amount==='a'?1:numbers[amount]??(tens[ten] && unit?tens[ten]+numbers[unit]:Number(amount))
    everyDays=count*(/weeks?$/.test(phrase)?7:1)
    if (!Number.isInteger(everyDays) || everyDays<1 || everyDays>3650) return {unsupported:true}
  }
  return {text:remaining,phrase,everyDays,weekdays:days}
}
const span = countWord+' (?:days?|weeks?)'
const dayPhrase = [
  'the day after tomorrow','the day before yesterday','today','tomorrow','tonight','yesterday',
  '(?:(?:next|last|this) )?(?:'+weekdays.join('|')+')',
  '\\d{4}-\\d\\d?-\\d\\d?', 'in '+span, span+' ago'
].join('|')
const dayPattern = new RegExp('\\b(?:(?:on|by)\\s+)?('+dayPhrase+')\\b','gi')
function dateFor(phrase,now,isPast) {
  const today = day(now)
  if (phrase.startsWith('in ') || phrase.endsWith(' ago')) {
    const [count,unit]=phrase.replace(/^in /,'').split(' ')
    const n=count==='a'?1:numbers[count]??Number(count)
    const days=n*(unit.startsWith('week')?7:1)
    return days>0 && days<=3650 ? shift(today,phrase.endsWith(' ago')?-days:days) : null
  }
  if (/^\d/.test(phrase)) {
    const [year,m,d] = phrase.split('-')
    const date = [year,pad(m),pad(d)].join('-')
    return Number(year)>=1970 && day(new Date(date+'T12:00'))===date ? date : null
  }
  const relative = {today:0,tomorrow:1,tonight:0,yesterday:-1,'the day after tomorrow':2,'the day before yesterday':-2}
  if (phrase in relative) return shift(today,relative[phrase])
  const [prefix,name] = phrase.includes(' ') ? phrase.split(' ') : ['',phrase]
  const delta = weekdays.indexOf(name) - new Date(now).getDay()
  const past = prefix==='last' || (!prefix && isPast)
  if (past) return shift(today,delta<0?delta:delta-7)
  return shift(today,delta>0 || (prefix!=='next' && delta===0) ? delta : delta+7)
}
const amount = '(?:[0-9]+(?:\\.[0-9]+)?|'+Object.keys(numbers).join('|')+'|an?|half(?: an)?|a quarter of an)'
const unit = '(?:hours?|hrs?|h|minutes?|mins?)'
// Consume compound quantities as a unit before deciding delay vs duration.
const quantity = new RegExp(
  '\\b(?:(in|for)\\s+)?('+amount+')\\s*('+unit+')\\b'+
  '(?:\\s+(?:and\\s+)?('+amount+')\\s*(minutes?|mins?)\\b|\\s+and\\s+a\\s+(half|quarter)\\b)?'+
  '(\\s+ago)?\\b','gi')
function minuteCount(value,unit) {
  value=value.toLowerCase()
  const n = /^an?$/.test(value)?1:value.startsWith('half')?.5:value.includes('quarter')?.25:numbers[value]??Number(value)
  return n * (/^h/i.test(unit)?60:1)
}
const mixed = new RegExp('\\b('+amount+')\\s+and\\s+a\\s+half\\s+hours?\\b','gi')
const time = '(?:noon|midnight|\\d{1,2}(?::\\d{2})?(?:\\s*[ap]m)?)'
const clockRange = '(?:from\\s+|between\\s+|at\\s+)?('+time+')\\s*(to|until|till|through|and|[-–—])\\s*('+time+')'
const range = new RegExp('\\b'+clockRange+'\\b','gi')
export const dateLead = new RegExp('^((?:(?:on|by) )?(?:'+dayPhrase+'))[, ]+(?=.)','i')
export const clockLead = new RegExp('^('+clockRange+'|at '+time+')[, ]+(?=.)','i')
const single = new RegExp('\\b(at|by|around|starting at|from)\\s+('+time+')\\b','gi')
function parseClock(raw) {
  const value = raw.toLowerCase()
  if (value==='noon') return '12:00'
  if (value==='midnight') return '00:00'
  const [,h,m,ampm] = value.match(/^(\d+)(?::(\d+))?\s*([ap]m)?$/)
  if (+h>23 || +m>59 || (ampm && (+h>12 || +h===0))) return null
  if (!ampm && !m && +h>=1 && +h<=12 && h[0]!=='0') return null
  const hour = ampm ? +h%12+(ampm==='pm'?12:0) : +h
  return pad(hour)+':'+(m||'00')
}

// Only one endpoint supplied AM/PM. Preview the closest ordered pair
// and require review even when the other endpoint contains a colon.
function rangeClocks(a,b,warnings) {
  const clocks=[parseClock(a),parseClock(b)]
  const marked=[a,b].map(t=>/[ap]m$/i.test(t))
  if (marked[0]===marked[1]) return clocks
  const missing=marked[0]?1:0
  const value=missing?b:a
  const fixed=clocks[1-missing]
  if (!fixed || !/^(?:0?[1-9]|1[0-2])(?::[0-5]\d)?$/.test(value)) return clocks
  const am=parseClock(value+'am'), pm=parseClock(value+'pm')
  if (fixed===am || fixed===pm) { warnings.push('Check the repeated hour.'); return clocks }
  // ISO clock strings sort chronologically. Wrap at midnight.
  const between=am<fixed && fixed<pm
  clocks[missing]=missing ? (between?pm:am) : (between?am:pm)
  warnings.push('Confirm the inferred AM or PM.')
  return clocks
}

// Return the unconsumed action text too. Keep missing facts null.
export function extractWhen(text,now,isPast) {
  const facts=[], warnings=[]
  let date=null, start=null, end=null, minutes=null, deadline=false, seenTime=false, seenDay=false
  const uncertain = value => { warnings.push('Check “'+value+'”.') }
  text=text.replace(compoundNumber,raw=>{
    const [ten,unit]=raw.toLowerCase().split(/[- ]/)
    const value=tens[ten]+(unit?numbers[unit]:0)
    facts.push(raw+' → '+value)
    return String(value)
  })
  text=text.replace(/\b([ap])\.m\.?/gi,'$1m').replace(dayPattern,(raw,phrase)=>{
    const name=phrase.toLowerCase()
    const resolved=dateFor(name,now,isPast)
    if (seenDay || !resolved) { uncertain(raw); return raw }
    seenDay=true
    date=resolved
    if (/^by /i.test(raw)) deadline=true
    facts.push(raw+' → '+date)
    if (name==='tonight') warnings.push('Choose an evening time.')
    if (/^next |^this /.test(name)) warnings.push('Check the weekday.')
    return ' '
  })
  text=text.replace(mixed,(_,n)=>String(minuteCount(n,'hours')/60+.5)+' hours')
    .replace(/\b(\d+)h\s*(\d{1,2})m(?:in(?:ute)?s?)?\b/gi,'$1 hours $2 minutes')
  text=text.replace(quantity,(raw,lead,n,u,extra,extraUnit,fraction,ago)=>{
    const delay=lead?.toLowerCase()==='in'
    if ((extra || fraction) && !/^h/i.test(u) || (ago && lead)) { uncertain(raw);return raw }
    const tail=extra?minuteCount(extra,extraUnit):fraction?(/^half$/i.test(fraction)?30:15):0
    const total=minuteCount(n,u)+tail
    if (!Number.isInteger(total) || total<=0) { uncertain(raw);return raw }
    if (delay || ago) {
      if (seenDay || seenTime || total>20160 || !!ago!==isPast) {uncertain(raw);return raw}
      const moment=now+(ago?-1:1)*total*60000
      date=day(moment)
      start=clock(moment)
      seenTime=seenDay=true
      facts.push(raw+' → '+date+' '+start)
      return ' '
    }
    if (minutes || total>=1440) { uncertain(raw); return raw }
    minutes=total
    facts.push(raw+' → '+minutes+' min')
    return ' '
  })
  text=text.replace(range,(raw,a,separator,b)=>{
    if (separator.toLowerCase()==='and' && !/^between /i.test(raw)) return raw
    if (seenTime || (!/^(?:from|between|at) /i.test(raw) && !/[:ap]|noon|midnight/i.test(raw))) { uncertain(raw);return raw }
    seenTime=true
    const [first,last]=rangeClocks(a,b,warnings)
    if (!first || !last || first===last) { uncertain(raw);return raw }
    start=first
    end=last
    facts.push(raw+' → '+start+'–'+end)
    return ' '
  })
  text=text.replace(/\b(at|by|around|from)\s+(\d{1,2})(:\d\d)?\s+in the (morning|afternoon|evening)\b/gi,(raw,prep,h,m,period)=>{
    if (+h<1 || +h>12 || +h===12 && period.toLowerCase()==='morning') return raw
    const resolved=h+(m||'')+(period.toLowerCase()==='morning'?'am':'pm')
    facts.push(raw+' → '+resolved)
    warnings.push('Check the time of day.')
    return prep+' '+resolved
  })
  text=text.replace(single,(raw,prep,t)=>{
    if (seenTime) { uncertain(raw);return raw }
    seenTime=true
    const at=parseClock(t)
    if (!at) { warnings.push('Choose AM or PM and check “'+raw+'”.'); return raw }
    if (prep.toLowerCase()==='by') {deadline=true;return raw}
    if (prep.toLowerCase()==='around') uncertain(raw)
    start=at
    facts.push(raw+' → '+start)
    return ' '
  })
  if (/\b(?:morning|afternoon|evening|later|ago|days?|weeks?|months?|years?|after|before|until|every|weekend|someday|instead|except|either|or|about|roughly|around|sometimes|daily|weekly|usually)\b|\b(?:\d{1,2}:\d{2}|\d+\s*[ap]m)\b/i.test(text))
    warnings.push('Check the timing or alternatives.')
  if (isPast && date && date>day(now) || !isPast && date && date<day(now)) warnings.push('Check the day and tense.')
  if (start) {
    if (!date) { date=day(now); warnings.push('Confirm the date.') }
    try {
      const begin=stamp(date,start)
      if (end) {
        const elapsed=(interval(date,start,end).end-begin)/60000
        if (minutes && minutes!==elapsed) warnings.push('The duration differs from this interval.')
        minutes=elapsed
        if (end<start) warnings.push('Ends the next day.')
      } else if (minutes) {
        const stop=begin+minutes*60000
        end=clock(stop)
        if (day(stop)!==date) warnings.push('Ends the next day.')
      } else if (isPast) warnings.push('Choose an end time.')
      if (isPast ? begin+(minutes||0)*60000>now : begin<now) warnings.push('Check this time against the entry time.')
    } catch { warnings.push('Choose a valid local time.');start=end=null }
  }
  if (minutes && minutes>=1440) {warnings.push('Check this long interval.');minutes=null;end=null}
  return {text:text.trim().replace(/\s+/g,' ').replace(/^,\s*|,\s*$/g,''),date,start,end,minutes,deadline,facts,warnings}
}

// A duration-only continuation must account for the entire line. Leave
// any extra context, condition, uncertainty or second quantity untouched.
export function followUpMinutes(raw,now) {
  if (raw.length>160) return null
  const match=raw.trim().match(/^(?:it|that) (?:will take|takes) (.+?)[.!]?$/i)
  if (!match) return null
  const when=extractWhen(match[1],now,false)
  return !when.text && !when.warnings.length && !when.date && !when.start ? when.minutes : null
}
