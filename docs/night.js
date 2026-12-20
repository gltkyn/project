// A deterministic field of stars and etched hills. Draw only on size changes.
(() => {
 const canvas = document.querySelector('#night')
 function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  const ratio = Math.min(2,window.devicePixelRatio || 1)
  canvas.width = w * ratio
  canvas.height = h * ratio
  const ctx = canvas.getContext('2d')
  ctx.scale(ratio,ratio)
  let seed = 2409
  const rand = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296
  const tau = Math.PI * 2
  function glow(x,y,r,color) {
    const g = ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,'rgba(103,96,224,0)')
    ctx.fillStyle = g
    ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  glow(w*.48,h*1.03,Math.max(h*.87,w*.58),'rgba(95,87,210,.16)')
  for (let i=0;i<Math.min(440,w*h/3800);i++) {
    const x=rand()*w, y=rand()*h
    const v=rand()**4
    ctx.fillStyle='rgba(208,204,255,'+(.13+v*.53)+')'
    ctx.beginPath()
    ctx.arc(x,y,.42+.79*v,0,tau)
    ctx.fill()
    if (v>.91) glow(x,y,6,'rgba(166,152,255,.27)')
  }
  const depth = Math.min(h*.33,w*.41)
  const layers = [
    t => .57+.17*Math.cos(t*6.6+.27)+.08*Math.sin(t*11.5-2.3),
    t => .45+.29*Math.cos(t*5.3+1.1)+.11*Math.sin(t*9.5+.9),
    t => .32+.24*Math.cos(t*5.7-1)+.13*Math.cos(t*8.2+1.1)
  ]
  const lines = Math.ceil(depth/4.5)
  layers.forEach((shape,i) => {
    const xy = (t,p) => h-depth*(shape(t+(i===1?-.17:.19)*p)-p*.77+.04*Math.sin(p*6+t*10+i))
    const shade=ctx.createLinearGradient(0,h-depth,0,h)
    shade.addColorStop(0,['#28244d','#232043','#1d1b39'][i])
    shade.addColorStop(1,'#0b0c14')
    ctx.beginPath()
    ctx.moveTo(0,h)
    for (let x=0;x<=w+2;x+=2) ctx.lineTo(x,xy(x/w,0))
    ctx.lineTo(w,h)
    ctx.fillStyle=shade
    ctx.fill()
    for (let j=0;j<lines;j++) {
      const p=j/lines
      ctx.beginPath()
      for (let x=0;x<=w+2;x+=2) ctx.lineTo(x,xy(x/w,p))
      ctx.strokeStyle='rgba(156,146,250,'+((1-p)**1.7*(j===0?.62:.32))+')'
      ctx.lineWidth=.8
      ctx.stroke()
    }
  })
 }
 new ResizeObserver(draw).observe(canvas)
 draw()
})()
