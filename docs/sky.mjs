import {skyGraph} from './spaces.mjs'

export const colours={Ink:'#050509',Plum:'#1c1228',Dusk:'#111831',Moss:'#101e1d'}
const tones={entries:'#fffbef',tasks:'#beb1ff',blocks:'#84cafa',dones:'#91edc7'}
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
export function sky(canvas,select) {
  const ctx=canvas.getContext('2d'), motion=matchMedia('(prefers-reduced-motion: reduce)')
  let graph, lines, focus, prefs={}, completed, progress=0
  try {prefs=JSON.parse(localStorage.getItem('daybook.sky'))||{}} catch {}
  let selected, centered, timer
  function flash(id) {
    clearTimeout(timer)
    selected=id
    if (id) timer=setTimeout(()=>{selected=null;paint()},3500)
    paint()
  }
  const tau=Math.PI*2
  function paint() {
    if (!graph || document.hidden) return
    focus=graph.nodes.get(centered || selected)?.group
    const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio)
    canvas.width=w*d;canvas.height=h*d
    ctx.scale(d,d)
    ctx.fillStyle=colours[prefs.base]||colours.Ink
    ctx.fillRect(0,0,w,h)
    if (prefs.target) {
      ctx.globalAlpha=progress/3
      ctx.fillStyle=colours[prefs.target]
      ctx.fillRect(0,0,w,h)
      ctx.globalAlpha=1
    }
    const now=Date.now(), angle=motion.matches?0:tau*(now/86400000%1)
    const size=Math.min(w,h*.79)
    function halo(x,y,r,tone,alpha) {
      const gradient=ctx.createRadialGradient(x,y,0,x,y,r)
      gradient.addColorStop(0,tone)
      gradient.addColorStop(1,tone+'00')
      ctx.fillStyle=gradient
      ctx.globalAlpha=alpha
      ctx.fillRect(x-r,y-r,r*2,r*2)
      ctx.globalAlpha=1
    }
    halo(w*.45,h*.55,h*.72,'#6256b2',.12)
    for (let i=0;i<65;i++) {
      ctx.fillStyle='#d8defc42'
      ctx.fillRect(w*fraction('x'+i),h*fraction('y'+i),1,1)
    }
    for (const group of graph.groups) {
      const root=group[0].record
      const phase=angle+tau*fraction(root.id)
      const radius=size*(.1+.19*fraction('r'+root.id))
      const x=w/2+Math.cos(phase)*radius,y=h*.42+Math.sin(phase)*radius
      const cloud=group.some(n=>n.record.tags?.some(t=>completed.has(t)))
      group.forEach((n,i)=>{
        const a=phase+i*2.4, r=i?size*Math.min(.19,.115*Math.sqrt(i)):0
        n.x=x+Math.cos(a)*r;n.y=y+Math.sin(a)*r
        if (cloud) halo(n.x,n.y,75,i%2?'#317bae':'#915abc',.17)
      })
    }
    if (lines) for (const [a,b] of graph.edges) {
      const u=graph.nodes.get(a),v=graph.nodes.get(b)
      ctx.lineWidth=u.group===focus?1.8:1
      ctx.strokeStyle=u.group===focus?'#fff6dc':'#c8c1ff35'
      ctx.setLineDash(u.record.ghost||v.record.ghost?[3,4]:[])
      ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(v.x,v.y);ctx.stroke()
    }
    ctx.setLineDash([])
    for (const n of graph.nodes.values()) {
      const {x,y,kind}=n, tone=tones[kind], lit=n.group===focus
      if (x< -24||x>w+24||y< -24||y>h+24) continue
      halo(x,y,lit?24:13,tone,lit?.6:.33)
      ctx.fillStyle=tone
      ctx.beginPath();ctx.arc(x,y,lit?3:kind==='entries'?2.4:1.8,0,tau);ctx.fill()
      if (kind==='entries') {
        ctx.fillRect(x-.35,y-6,.7,12);ctx.fillRect(x-5,y-.35,10,.7)
      }
    }
  }
  new ResizeObserver(paint).observe(canvas)
  document.addEventListener('visibilitychange',paint)
  motion.addEventListener('change',paint)
  setInterval(()=>{if (!motion.matches) paint()},30000)
  return {
    update(book,enabled) {
      const previous=graph
      graph=skyGraph(book);lines=enabled
      const fresh=previous && [...graph.nodes.values()].find(n=>n.links.length && !previous.nodes.has(n.record.id))
      completed=completedTags(book)
      progress=prefs.target?Math.min(3,book.dones.filter(d=>d.created>prefs.at).length):0
      flash(fresh?.record.id)
    },
    choose(name) {
      const base=progress===3?prefs.target:prefs.base
      prefs=base && name!==base?{base,target:name,at:Date.now()}:{base:name}
      progress=0
      try {localStorage.setItem('daybook.sky',JSON.stringify(prefs))} catch {}
      paint()
    },
    get palette(){return {...prefs,progress}},
    group(id){return graph.nodes.get(id)?.group||[]},
    highlight:flash,
    center(id) {
      if (centered===id) return
      centered=id
      paint()
    },
    tap(x,y) {
      let best=22, match
      for (const n of graph.nodes.values()) {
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

// The small drawing uses the same edges and colours as the full sky.
export function trace(group,blockId) {
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('viewBox','0 0 72 24')
  svg.classList.add('trace')
  const points=new Map()
  group.forEach(({record},i)=>{
    points.set(record.id,[5+62*i/(group.length-1),[15,5,18,8][i%4]])
  })
  for (const {record,links} of group) for (const id of links) {
    if (record.id>=id) continue
    const line=document.createElementNS(ns,'line')
    for (const [i,key] of [[1,record.id],[2,id]]) {
      const [x,y]=points.get(key)
      line.setAttribute('x'+i,x)
      line.setAttribute('y'+i,y)
    }
    svg.append(line)
  }
  for (const {kind,record} of group) {
    const circle=document.createElementNS(ns,'circle')
    const [x,y]=points.get(record.id)
    circle.setAttribute('cx',x)
    circle.setAttribute('cy',y)
    circle.setAttribute('r',record.id===blockId?3.6:2.4)
    circle.setAttribute('fill',tones[kind])
    svg.append(circle)
  }
  return svg
}
