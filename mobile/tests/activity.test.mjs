import test from 'node:test'
import assert from 'node:assert/strict'
import {observations,assess,summary} from '../../docs/activity.mjs'

const start=Date.parse('2026-12-21T12:00Z'), minute=60000
const game={device:'Phone',app:'Game',start,end:start+30*minute}
const visit={url:'https://example.org/private?secret',time_usec:start*1000}
const read=data=>observations(data,start,start+60*minute)

test('a shared phone and unknown visits contribute nothing',()=>{
  const rows=assess(read({apps:[game],'Browser History':[visit]}),[])
  for (const answer of ['unknown','away','other']) {
    rows.find(r=>r.end).answer=answer
    assert.deepEqual(summary(rows),{total:0,visits:0,apps:[],sites:[]})
  }
  rows.find(r=>!r.end).answer='mine'
  assert.deepEqual(summary(rows),{total:0,visits:1,apps:[],sites:['example.org']})
  assert.ok(!JSON.stringify(rows).includes('private'))
})
test('only confirmed sessions outside breaks provide context',()=>{
  const session={confirmed:true,start,end:game.end,breaks:[{start,end:start+minute}]}
  const rows=assess(read({apps:[game],browser:[visit]}),[
    {text:'Study',session},{text:'Plan',session:{...session,confirmed:false}},{ghost:true}])
  assert.deepEqual(rows.find(r=>r.end).context,['Study'])
  assert.deepEqual(rows.find(r=>!r.end).context,[])
  assert.equal(summary(rows).total,0)
})
test('clip to day, deduplicate and merge overlapping confirmed intervals',()=>{
  const rows=read({apps:[game,game,{...game,start:start-minute,end:start+10*minute},
    {...game,device:'PC',start:start+20*minute,end:start+90*minute}]})
  assert.equal(rows.length,3)
  assert.equal(summary(rows.map(r=>({...r,answer:'mine'}))).total,60*minute)
})
test('reject invalid intervals',()=>assert.throws(()=>read({apps:[{...game,end:start}]})))
