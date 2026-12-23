// Both the on-screen keyboard and a physical keyboard use the form's submit
// path. Leave Shift+Enter and IME candidate selection to the editor.
export function bindSend(writing,button,form) {
  function keepWritingFocus(e) {
    if (e.button===0 && writing.ownerDocument.activeElement===writing) e.preventDefault()
  }
  button.addEventListener('pointerdown',keepWritingFocus)
  button.addEventListener('mousedown',keepWritingFocus)
  function send(e) {
    e.preventDefault()
    if (form.requestSubmit) form.requestSubmit()
    else form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))
  }
  // Touch release can arrive without a synthesized click. Cancel the
  // compatibility click only for a tap ending inside the Send control.
  let touch=null
  button.addEventListener('touchstart',e=>{
    touch=e.touches.length===1 ? e.touches[0].identifier : null
  },{passive:true})
  button.addEventListener('touchcancel',()=>{touch=null})
  button.addEventListener('touchend',e=>{
    const finger=e.changedTouches[0], id=touch
    touch=null
    if (!e.cancelable || e.touches.length || finger?.identifier!==id) return
    const r=button.getBoundingClientRect()
    if (finger.clientX>=r.left && finger.clientX<=r.right &&
        finger.clientY>=r.top && finger.clientY<=r.bottom) send(e)
  },{passive:false})
  button.addEventListener('click',send)
  let multiline=false
  writing.addEventListener('keydown',e=>{
    multiline=e.key==='Enter' && e.shiftKey
    if (e.key==='Enter' && !multiline && !e.isComposing && e.keyCode!==229) {
      if (e.repeat) e.preventDefault()
      else send(e)
    }
  })
  const reset=()=>{multiline=false}
  writing.addEventListener('keyup',reset)
  writing.addEventListener('blur',reset)
  writing.addEventListener('beforeinput',e=>{
    if (multiline || e.isComposing || !e.cancelable) return
    if (e.inputType==='insertLineBreak' || e.inputType==='insertParagraph') send(e)
  })
}
