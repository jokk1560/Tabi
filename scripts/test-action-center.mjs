import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createJiti} from 'jiti'
const j=createJiti(import.meta.url,{jsx:{runtime:'automatic'},fsCache:false})
const {tripStatus,undoChange,canUndo}=await j.import('../app/tripQueue.ts')
const {init,update,parse}=await j.import('../app/store.ts')
const {focusAt}=await j.import('../app/focus.ts')
const {tripSearch}=await j.import('../app/tripRail.ts')
const {getDepartureStatus}=await j.import('../app/fuji.ts')
const {TripStatus}=await j.import('../app/TripStatus.tsx')
const {DayFocus}=await j.import('../app/DayFocus.tsx')
const {Handle}=await j.import('../app/PlanTools.tsx')
const render=(c,p)=>renderToStaticMarkup(React.createElement(c,p))
const d=init()
const sample={id:'s',v:0,title:'參觀展覽',day:0,cat:'景點',state:'暫定',kind:'event',time:'09:30',endTime:'10:00'}
const next={...sample,id:'next',day:0,title:'東京駅',time:'11:00',endTime:'11:30'}
const cash={...sample,id:'bill',kind:'expense',cur:'JPY',amount:500}
const task={...sample,id:'task',kind:'task',cat:'行前準備'}
const rows=[{...sample,state:'已訂待核'},next,cash,task,{...task,id:'ok',done:true},{...cash,id:'free',amount:0},{...cash,id:'paid',twd:300},{...sample,id:'old',skipped:true},{...task,id:'gone',removed:true},{...sample,id:'ride',cat:'交通'}]
const list=tripStatus(rows)
assert.deepEqual(Object.values(list).map(xs=>xs.length),[1,1,1,1])
assert.match(render(TripStatus,{summary:list}),/全旅程待處理 · 3 項/)
assert.equal(render(TripStatus,{summary:tripStatus([])}),'')
for(const [stamp,index] of [['2027-01-13T14:59Z',-1],['2027-01-13T15:00Z',0],['2027-01-14T15:00Z',1],['2027-01-21T15:00Z',-1]]){
 assert.equal(getDepartureStatus(Date.parse(stamp)).tripDayIndex,index)
}
const gap=focusAt([sample,next],0,620)
assert.equal(gap.current.length,0)
assert.equal(gap.previous.id,sample.id)
assert.equal(focusAt([sample,next],0,490).previous,undefined)
const now=Date.parse('2027-01-14T10:20:00+09:00')
assert.equal(tripSearch(sample,next,0,now).time,'10:20')
assert.equal(tripSearch(sample,next,0).time,'10:00')
assert.equal(tripSearch({...sample,endTime:'10:40'},next,0,now).time,'10:40')
const night={...sample,time:'23:30',endTime:'00:30',endsNextDay:true}
const am={...next,day:1,time:'01:00'}
const overnight=focusAt([night,am],1,10)
assert.equal(overnight.previous.id,night.id)
const search=tripSearch(night,am,1,Date.parse('2027-01-14T15:10Z'))
assert.equal(search.date,'2027-01-15')
assert.equal(search.time,'00:30')
assert.equal(search.overnight,false)
assert.equal(search.target,Date.parse('2027-01-15T01:00Z')/60000)
assert.match(render(DayFocus,{rows:[sample,am],day:0,now,place:'東京'}),/明天首站/)
assert.match(render(Handle,{index:0,rows:[sample,next]}),/下移 參觀展覽/)
for(const action of ['skip','delay','order']){
 const state=init()
 state.rows.push(sample,next)
 const change={...sample,...(action==='skip'?{skipped:true}:action==='delay'?{time:'09:45'}:{rank:1})}
 const cmd=(r,baseRev,purpose)=>parse.parse({rows:r,op:crypto.randomUUID(),baseRev,purpose})
 assert.equal(update(state,0,1,cmd([change],1,action==='order'?action:undefined)),200)
 const undo=undoChange([sample,next],[change],state.rows,2,0,action)
 assert.ok(canUndo(undo,2,0,state.rows))
 assert.equal(canUndo(undo,3,0,state.rows),false)
 assert.equal(canUndo(undo,2,1,state.rows),false)
 const restore=cmd(undo.rows,undo.rev,'restore')
 assert.equal(update(state,0,3,restore),409)
 assert.equal(update(state,1,2,restore),409)
 assert.equal(update(state,0,2,restore),200)
 const restored=state.rows.find(x=>x.id===sample.id)
 assert.equal(restored.rank,undefined)
 assert.equal(!!restored.skipped,false)
 assert.equal(restored.time,sample.time)
}
console.log('PASS summary, zero state, dedup, JST boundaries, metro gap and midnight, tomorrow, accessible reorder, undo and version conflicts')
