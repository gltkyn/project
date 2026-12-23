import {skyGraph} from './spaces.mjs'

export const colours={Ink:'#0b0c14',Plum:'#1c1228',Dusk:'#111831',Moss:'#101e1d'}
function fraction(id) {
  let n=2166136261
  for (const ch of id) n=Math.imul(n^ch.charCodeAt(0),16777619)
  n=Math.imul(n^(n>>>16),0x45d9f3b)
  n=Math.imul(n^(n>>>16),0x45d9f3b)
  return (n>>>0)/4294967296
}
export function completedTags(book) {
  const tags=new Set(), open=new Set()
  for (const t of book.tasks) for (const tag of t.tags||[])
    (t.status==='Open'?open:tags).add(tag)
  for (const tag of open) tags.delete(tag)
  return tags
}

const tau=2*Math.PI
const siderealDay=86164091
// Mean lunar cycle anchored at a new moon in NASA's phase table (UTC).
// https://eclipse.gsfc.nasa.gov/phase/phases2001.html
export function moonlight(now) {
  const cycles=(now-Date.UTC(2026,0,18,19,52))/(29.530589*86400000)
  return (1-Math.cos(tau*cycles))/2
}

// The swipe graph includes plans. Only recorded history lights the sky.
export function historyStars(graph,now) {
  const stars=new Map()
  for (const n of graph.nodes.values()) {
    const r=n.record
    if (n.kind==='dones' && r.created<=now) stars.set(r.id,n)
    if (n.kind!=='blocks' || r.ghost) continue
    const span=r.session || r
    if (span.end>now) continue
    const done=n.links.find(id=>graph.nodes.get(id).kind==='dones')
    if (r.session?.confirmed || done) stars.set(r.id,n)
  }
  return stars
}

export function starPosition(id,w,h,now,still=false) {
  // A larger circular sky passes behind the rectangular viewport.
  const angle=tau*(fraction(id)+(still?0:(now/siderealDay)%1))
  const radius=.5*Math.hypot(w,h)*Math.sqrt(fraction('radius:'+id))
  return {x:w/2+radius*Math.cos(angle),y:h/2+radius*Math.sin(angle)}
}

function horizon(ctx,w,h,phase) {
  ctx.save()
  ctx.translate(w*.5,h*1.04)
  ctx.scale(Math.max(w*.59,h*.74)*(1+.08*phase),h*(.86+.11*phase))
  const light=ctx.createRadialGradient(0,0,0,0,0,1)
  light.addColorStop(0,'#6b61db')
  light.addColorStop(.48,'#524db3')
  light.addColorStop(1,'#49429c00')
  ctx.globalAlpha=.17+.045*phase
  ctx.fillStyle=light
  ctx.fillRect(-1,-1,2,1)
  ctx.restore()
}

// Only newly earned stars fade in. The first snapshot is existing history.
export function starBirths() {
  let known
  const births=new Map()
  return (stars,time,reduced=false)=>{
    for (const id of births.keys()) if (!stars.has(id) || reduced) births.delete(id)
    for (const [id,n] of stars) {
      if (known && !known.has(id) && !reduced) births.set(id,time)
      const start=births.get(id)
      const t=start===undefined ? 1 : Math.min(1,Math.max(0,(time-start)/8000))
      n.emergence=t*t*(3-2*t)
      if (t===1) births.delete(id)
    }
    known=stars
    return births.size>0
  }
}

export function sky(canvas,select) {
  const ctx=canvas.getContext('2d'), motion=matchMedia('(prefers-reduced-motion: reduce)')
  let graph, lines, focus, prefs={}, cloudGroups, visible=[], progress=0
  try {prefs=JSON.parse(localStorage.getItem('daybook.sky'))||{}} catch {}
  const emerge=starBirths()
  let selected, centered, timer, frame
  function flash(id) {
    clearTimeout(timer)
    selected=id
    if (id) timer=setTimeout(()=>{selected=null;paint()},3500)
    paint()
  }
  function paint() {
    clearTimeout(frame)
    if (!graph || document.hidden) return
    focus=graph.nodes.get(centered || selected)?.group
    const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio)
    if (canvas.width!==Math.floor(w*d)) canvas.width=w*d
    if (canvas.height!==Math.floor(h*d)) canvas.height=h*d
    ctx.setTransform(d,0,0,d,0,0)
    ctx.fillStyle=colours[prefs.base]||colours.Ink
    ctx.fillRect(0,0,w,h)
    if (prefs.target) {
      ctx.globalAlpha=progress/3
      ctx.fillStyle=colours[prefs.target]
      ctx.fillRect(0,0,w,h)
      ctx.globalAlpha=1
    }
    const now=Date.now()
    horizon(ctx,w,h,moonlight(now))
    const stars=historyStars(graph,now)
    const changing=emerge(stars,performance.now(),motion.matches)
    visible=[]
    const clouds=new Set()
    for (const [id,n] of stars) {
      const done=n.kind==='blocks' && n.links.find(key=>stars.get(key)?.kind==='dones')
      const pos=starPosition(done || id,w,h,now,motion.matches)
      if (done) {
        const a=tau*(fraction(id)+(motion.matches?0:(now/siderealDay)%1))
        const r=Math.min(w,h)*(.035+.065*fraction('offset:'+id))
        pos.x+=Math.cos(a)*r
        pos.y+=Math.sin(a)*r
      }
      n.x=pos.x
      n.y=pos.y
      if (n.x<0 || n.y<0 || n.x>=w || n.y>=h) continue
      visible.push(n)
      if (cloudGroups.has(n.group) && !clouds.has(n.group)) {
        clouds.add(n.group)
        const radius=Math.min(w,h)*.17
        const cloud=ctx.createRadialGradient(n.x,n.y,0,n.x,n.y,radius)
        cloud.addColorStop(0,'#9280fe22')
        cloud.addColorStop(.48,'#5366c813')
        cloud.addColorStop(1,'#5366c800')
        ctx.globalAlpha=n.emergence
        ctx.fillStyle=cloud
        ctx.fillRect(n.x-radius,n.y-radius,radius*2,radius*2)
        ctx.globalAlpha=1
      }
    }
    if (lines) for (const n of visible) {
      if (n.kind!=='blocks') continue
      for (const key of n.links) {
        const done=stars.get(key)
        if (done?.kind!=='dones') continue
        ctx.globalAlpha=Math.min(n.emergence,done.emergence)
        ctx.strokeStyle=n.group===focus?'#efebff98':'#b6b0ff21'
        ctx.lineWidth=.8
        ctx.beginPath();ctx.moveTo(n.x,n.y);ctx.lineTo(done.x,done.y);ctx.stroke()
      }
    }
    ctx.globalAlpha=1
    for (const n of visible) {
      const {x,y,record,emergence}=n, lit=n.group===focus
      const power=fraction('light:'+record.id)**3
      const radius=(lit?1.65:.48+.84*power)*(.32+.68*emergence)
      if (lit || power>.66) {
        const size=lit?9:5
        const halo=ctx.createRadialGradient(x,y,0,x,y,size)
        halo.addColorStop(0,'#bdaaff70')
        halo.addColorStop(1,'#8c7cff00')
        ctx.globalAlpha=emergence*emergence
        ctx.fillStyle=halo
        ctx.fillRect(x-size,y-size,size*2,size*2)
      }
      ctx.globalAlpha=emergence*(lit?1:.38+.56*power)
      ctx.fillStyle=n.kind==='dones'?'#e2dcff':'#b7c7ff'
      ctx.beginPath();ctx.arc(x,y,radius,0,tau);ctx.fill()
      ctx.globalAlpha=1
    }
    // Stop repainting once every new point has settled.
    if (changing) frame=setTimeout(paint,40)
  }
  new ResizeObserver(paint).observe(canvas)
  document.addEventListener('visibilitychange',paint)
  motion.addEventListener('change',paint)
  setInterval(paint,30000)
  return {
    update(book,enabled) {
      graph=skyGraph(book);lines=enabled
      const completed=completedTags(book)
      cloudGroups=new Set(graph.groups.filter(group=>group.some(n=>n.record.tags?.some(t=>completed.has(t)))))
      progress=prefs.target?Math.min(3,book.dones.filter(d=>d.created>prefs.at).length):0
      flash(null)
    },
    choose(name) {
      const base=progress===3?prefs.target:prefs.base
      prefs=base && name!==base?{base,target:name,at:Date.now()}:{base:name}
      progress=0
      try {localStorage.setItem('daybook.sky',JSON.stringify(prefs))} catch {}
      paint()
    },
    get palette(){return {...prefs,progress}},
    edges(){return graph.edges},
    node(id){return graph.nodes.get(id)},
    group(id){return graph.nodes.get(id)?.group||[]},
    highlight:flash,
    center(id) {
      if (centered===id) return
      centered=id
      paint()
    },
    tap(x,y) {
      let best=22, match
      for (const n of visible) {
        if (n.emergence<.1) continue
        const distance=Math.hypot(n.x-x,n.y-y)
        if (distance<best) {best=distance;match=n}
      }
      if (match) select(match.record.id)
    }
  }
}


// Match the visible block nearest the screen midpoint, including long sessions.
export function nearestBlock(rects,center,top,bottom) {
  let best=Infinity, result
  for (const rect of rects) {
    if (rect.bottom<=top || rect.top>=bottom) continue
    const distance=Math.max(0,rect.top-center,center-rect.bottom)
    if (distance<best) {best=distance;result=rect.id}
  }
  return result
}
