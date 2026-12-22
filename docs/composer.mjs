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
    form.requestSubmit()
  }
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
