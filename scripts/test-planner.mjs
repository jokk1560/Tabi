import assert from 'node:assert/strict'
import {createJiti} from 'jiti'
const j=createJiti(import.meta.url)
const {suggest,finish,stay,segments}=await j.import('../app/plannerCore.ts')
const {legKey}=await j.import('../app/legs.ts')
const stops=Array.from({length:12},(_,i)=>({id:'s'+i,day:0,kind:'event',title:'景點'+i,cat:'景點',lat:35,lng:139+i/100}))
const [a,b,c,d]=stops
const r=suggest([a,c,b,d])
assert.deepEqual(r.list,[a,b,c,d]);assert(r.after<r.before)
for(const patch of [{time:'10:00'},{state:'已訂位'},{state:'已定案'},{kind:'meal'},{state:'已訂待核'},{cat:'交通'},{cat:'住宿'},{lat:undefined},{legFrom:legKey(a,c),legMin:32}]){
 const list=[a,{...c,...patch},b,{...d,time:'12:30'}]
 assert.deepEqual(suggest(list).list,list)
}
assert(!suggest([]).changed)
assert.deepEqual(segments(stops).map(x=>[x.start,x.end]),[[0,4],[4,8],[8,11]])
assert.equal(segments([a]).length,1)
assert.equal(segments([]).length,0)
assert.equal(new URL(segments(stops)[0].url).searchParams.get('waypoints').split('|').length,3)
assert.deepEqual(finish('23:40',45),{endTime:'00:25',endsNextDay:true})
assert.equal(stay({...a,title:'美術館'})[1],90)
assert.equal(stay({...b,cat:'交通'}),null)
console.log('planner tests passed')
