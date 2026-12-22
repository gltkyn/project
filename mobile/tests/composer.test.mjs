import test from 'node:test'
import assert from 'node:assert/strict'
import {bindSend} from '../../docs/composer.mjs'

function setup() {
  const writing=new EventTarget(),button=new EventTarget()
  writing.ownerDocument={activeElement:writing}
  let submits=0
  bindSend(writing,button,{requestSubmit(){submits++}})
  const fire=(type,fields={},target=writing,cancelable=true)=>
    !target.dispatchEvent(Object.assign(new Event(type,{cancelable}),fields))
  return {writing,button,fire,count:()=>submits}
}

test('Send keeps editor focus only on a primary press while writing',()=>{
  const {writing,button,fire,count}=setup()
  for (const type of ['pointerdown','mousedown']) {
    assert.equal(fire(type,{button:0},button),true)
    assert.equal(fire(type,{button:2},button),false)
  }
  writing.ownerDocument.activeElement=null
  assert.equal(fire('pointerdown',{button:0},button),false)
  assert.equal(count(),0)
})
test('Keyboard Send works through either event path and ignores composition and key repeats',()=>{
  const {fire,count,writing}=setup()
  const key='Enter',inputType='insertLineBreak'
  assert.equal(fire('keydown',{key,isComposing:true}),false)
  assert.equal(fire('keydown',{key,keyCode:229}),false)
  assert.equal(fire('beforeinput',{inputType,isComposing:true}),false)
  assert.equal(fire('beforeinput',{inputType},writing,false),false)
  assert.equal(fire('keydown',{key,repeat:true}),true)
  assert.equal(count(),0)
  assert.equal(fire('keydown',{key}),true)
  assert.equal(fire('beforeinput',{inputType}),true)
  assert.equal(fire('beforeinput',{inputType:'insertParagraph'}),true)
  assert.equal(count(),3)
})
test('Shift+Enter allows a new line until release or blur',()=>{
  const {fire,count}=setup()
  for (const reset of ['keyup','blur']) {
    assert.equal(fire('keydown',{key:'Enter',shiftKey:true}),false)
    assert.equal(fire('beforeinput',{inputType:'insertLineBreak'}),false)
    fire(reset)
    assert.equal(fire('beforeinput',{inputType:'insertLineBreak'}),true)
  }
  assert.equal(count(),2)
})
