// World coordinates belong to the moving strip. A swipe transforms the
// records and their edges together, including the native CSS settling phase.
const ns='http://www.w3.org/2000/svg'
export function threads(strip,sky,showBlock) {
  const layer=document.createElementNS(ns,'svg')
  layer.id='threads'
  layer.setAttribute('aria-hidden','true')
  strip.append(layer)
  const views=['journal','tasks','hours','dones'].map(id=>document.getElementById(id))
  let active,frame,timer,enabled=false,records=new Map(),edges=[]
  function refresh() {
    if (!frame) frame=requestAnimationFrame(draw)
  }
  function index(on) {
    enabled=on
    records=new Map()
    edges=[]
    if (enabled) {
      views.forEach((view,page)=>{
        for (const el of view.querySelectorAll('[data-record]')) {
          const id=el.dataset.record
          records.set(id,{id,el,page})
        }
      })
      for (const [a,b] of sky.edges()) {
        const u=records.get(a),v=records.get(b)
        if (u && v) edges.push(u.page<v.page?[u,v]:[v,u])
      }
    }
    if (!records.has(active)) active=null
    refresh()
  }
  function measure(item,origin,clips) {
    const box=item.el.getBoundingClientRect(),clip=clips[item.page]
    const top=Math.max(box.top,clip.top),bottom=Math.min(box.bottom,clip.bottom)
    const visible=bottom-top>5
    const y=visible ? bottom-5 : Math.max(clip.top,Math.min(box.bottom,clip.bottom))
    return {x:box.left-origin.left+box.width*.5,y:y-origin.top,visible}
  }
  function draw() {
    frame=null
    if (!enabled) return layer.replaceChildren()
    const origin=strip.getBoundingClientRect(),width=strip.clientWidth
    const clips=views.map(view=>{const {top,bottom}=view.getBoundingClientRect();return {top,bottom}})
    const header=document.querySelector('#history header').getBoundingClientRect()
    clips[0].top=Math.max(clips[0].top,header.bottom)
    clips[0].bottom-=55
    const points=new Map()
    const group=sky.group(active)
    const output=document.createDocumentFragment()
    function point(record) {
      if (!points.has(record)) points.set(record,measure(record,origin,clips))
      return points.get(record)
    }
    for (const [u,v] of edges) {
      const a=point(u), b=point(v)
      const lit=group===sky.group(u.id)
      if (!a.visible && !b.visible) continue
      const path=document.createElementNS(ns,'path')
      const seam=width*(u.page+1)
      // Stop at the fold when a record is vertically outside its page.
      // In particular, no lines should cross the empty Diary writing area.
      const route=v.page===u.page+1
        ? [[seam-15,a.y],[seam+15,b.y]]
        : [[seam-15,a.y],[seam+8,14],[v.page*width-8,14],[v.page*width+15,b.y]]
      if (a.visible) route.unshift([a.x,a.y])
      else route[0]=[seam,b.y]
      if (b.visible) route.push([b.x,b.y])
      else route[route.length-1]=[v.page*width,a.y]
      path.setAttribute('d','M'+route.join(' L'))
      path.dataset.from=u.id
      path.dataset.to=v.id
      if (lit) path.classList.add('bright')
      if (u.el.matches('.suggestion') || v.el.matches('.suggestion')) path.setAttribute('stroke-dasharray','4 5')
      output.append(path)
    }
    for (const [item,p] of points) {
      if (!p.visible) continue
      const star=document.createElementNS(ns,'circle')
      star.setAttribute('cx',p.x)
      star.setAttribute('cy',p.y)
      star.setAttribute('r',group===sky.group(item.id)?3:2)
      star.setAttribute('fill',['#fff2cf','#c1b3ff','#91d9ff','#92f2cb'][item.page])
      output.append(star)
    }
    layer.replaceChildren(output)
  }
  function nearest(page) {
    const bounds=views[page].getBoundingClientRect()
    const body=document.body.getBoundingClientRect(),middle=(body.top+body.bottom)/2
    let best=Infinity,id
    for (const item of records.values()) {
      if (item.page!==page) continue
      const rect=item.el.getBoundingClientRect()
      if (rect.bottom<=bounds.top || rect.top>=bounds.bottom) continue
      const d=Math.max(0,rect.top-middle,middle-rect.bottom)
      if (d<best) {best=d;id=item.id}
    }
    return id
  }
  function reveal(item) {
    if (!item) return
    const view=views[item.page],bounds=view.getBoundingClientRect(),box=item.el.getBoundingClientRect()
    const target=view.scrollTop+(box.top+box.bottom-bounds.top-bounds.bottom)/2
    view.scrollTop=item.page===0 ? Math.max(document.getElementById('greeting').offsetHeight,target) : target
  }
  function fade() {
    clearTimeout(timer)
    if (active) timer=setTimeout(()=>{active=null;refresh()},3500)
  }
  function follow(id,source) {
    if (!enabled || !id) return
    const group=sky.group(id)
    if (!group.length) return
    const visited=new Set([source])
    // Begin at the chosen record, so a multi-action Diary entry cannot
    // redirect a swipe from one Todo to a sibling's block.
    const queue=[sky.node(id)],seen=new Set([id])
    for (const n of queue) {
      const page=['entries','tasks','blocks','dones'].indexOf(n.kind)
      if (!visited.has(page)) {
        visited.add(page)
        if (page===2) showBlock(n.record)
        else reveal(records.get(n.record.id))
      }
      for (const next of n.links) if (!seen.has(next)) {
        seen.add(next)
        queue.push(sky.node(next))
      }
    }
    active=id
    clearTimeout(timer)
    if (source!==2) fade()
    sky.highlight(id)
    refresh()
  }
  for (const view of views) view.addEventListener('scroll',refresh,{passive:true})
  const resize=new ResizeObserver(refresh)
  for (const view of [...views,strip,document.querySelector('#entries')]) resize.observe(view)
  return {index,follow,refresh,fade,
    start(page,id) {follow(id || (records.get(active)?.page===page?active:nearest(page)),page)},
    center(id) {clearTimeout(timer);active=id;refresh()}
  }
}
