import assert from 'node:assert/strict'
import {createJiti} from 'jiti'
const j=createJiti(import.meta.url)
const {happening}=await j.import('../app/moment.ts')
const {init,parse,update}=await j.import('../app/store.ts')
const a={day:0,time:'09:00',endTime:'10:00'}
const now=Date.parse('2027-01-14T00:00:00Z')
assert(happening(a,now))
assert(!happening(a,now-1))
assert(!happening(a,now+3600000))
assert(!happening({...a,endTime:''},now))
assert(happening({day:0,time:'23:30',endTime:'00:30',endsNextDay:true},Date.parse('2027-01-14T15:10Z')))
const s=init(),id=()=>'u'+crypto.randomUUID()
const save=rows=>update(s,1,3,parse.parse({op:crypto.randomUUID(),rows}))
const x={kind:'idea',id:id(),day:0,title:'測試景點',state:'待討論',favorite:true,cat:'景點',v:0}
assert.equal(save([x]),200)
const add=[{...x,v:1,day:3,done:true},{id:id(),kind:'event',title:x.title,day:3,state:'已定案',cat:'景點',v:0,parent:x.id}]
assert.equal(save(add),200)
assert.equal(save(add),409)
assert.equal(s.rows.filter(r=>r.parent===x.id).length,1)
console.log('JST and favorite tests PASS')
const {swipeDay}=await j.import('../app/moment.ts')
assert.deepEqual([[0,90,0],[7,-90,0],[1,90,0],[1,-90,0],[3,100,120],[5,10,3]].map(args=>swipeDay(...args)),[0,7,0,2,3,5])
console.log('swipe PASS')
