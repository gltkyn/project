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

test('A touch release inside Send saves once and a cancelled gesture never saves',()=>{
  const {button,fire,count}=setup()
  button.getBoundingClientRect=()=>({left:0,right:50,top:0,bottom:50})
  const finger={identifier:1,clientX:20,clientY:20}
  const start=()=>fire('touchstart',{touches:[finger]},button)
  const end=()=>fire('touchend',{changedTouches:[finger],touches:[]},button)
  start();fire('touchcancel',{},button);end()
  start();finger.clientX=60;end()
  assert.equal(count(),0)
  start();finger.clientX=20;assert.equal(end(),true)
  assert.equal(count(),1)
  fire('click',{},button)
  assert.equal(count(),2)
})
import {interpret} from '../../docs/interpreter.mjs'
test('Phone diary wording preserves action names and dotted ranges',()=>{
  const proposals=s=>interpret(s,new Date(2026,11,23,7)).proposals
  const names=s=>proposals(s).map(x=>x.text)
  const done='I did go home and bathed.'
  assert.deepEqual(names(done),['Go home','Bath'])
  assert.deepEqual(names(done),names('I need to go home and bath.'))
  assert.ok(proposals(done).every(x=>x.kind==='dones'))
  assert.deepEqual(names('I did not go home and bathed.'),[])
  assert.deepEqual(names('I am ill today.'),[])
  const [p]=proposals('Tomorrow from 14.00 to 16.00 ill study.')
  assert.deepEqual([p.text,p.date,p.start,p.end],['Study','2026-12-24','14:00','16:00'])
})
