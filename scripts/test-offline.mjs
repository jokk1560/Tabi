import assert from 'node:assert/strict'
import {createJiti} from 'jiti'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const j=createJiti(import.meta.url,{jsx:{runtime:'automatic'},fsCache:false})
const {readBox,identity,canStage,stage,preview,confirm,markIssue}=await j.import('../app/outbox.ts')
const {init,parse,update}=await j.import('../app/store.ts')
const {ledger,validParts}=await j.import('../app/model.ts')
class Memory extends Map {
 get length(){return this.size}
 key(i){return [...this.keys()][i]??null}
 setItem(k,v){this.set(k,v)}
 getItem(k){return this.get(k)??null}
 removeItem(k){this.delete(k)}
}
const db=init(),b={me:0,actor:'tester',rev:2,rows:db.rows}
const s=new Memory(),id=identity(b),user2=identity({...b,me:1,actor:'else'})
const uid=()=>crypto.randomUUID(),op=(...rows)=>({op:uid(),rows})
const task=db.rows.find(x=>x.kind==='task')
const bill={kind:'expense',id:'u'+uid(),v:0,title:'lunch',cat:'餐飲',date:'2027-01-14',member:0,cur:'JPY',amount:10000,rate:'0.21',twd:2100,shares:[0,2],parts:[1000,0,1100],day:0}
const act=op(bill),next=op({...bill,id:'u'+uid()})
assert.ok(canStage(act,db.rows))
for(const flag of [{unclaimed:true},{shareMode:true},{readOnly:true},{actor:''},{me:-1},{rev:0}]){
 assert.equal(identity({...b,...flag}),'')
}
for(const r of [{...bill,removed:true},{...bill,kind:'transfer'},{...bill,kind:'event',cat:'住宿'},{...task,removed:true}])assert.ok(!canStage(op(r),db.rows))
assert.ok(!canStage({...act,baseRev:4},db.rows))
assert.ok(!canStage(act,[bill]))
assert.throws(()=>stage(s,'',act))
const one=stage(s,id,act,200),two=stage(s,id,next,100)
assert.deepEqual(readBox(new Memory(s),id),[one,two])
assert.deepEqual(readBox(s,user2),[])
assert.equal(stage(s,id,act).op,one.op)
assert.throws(()=>confirm(s,one,{...b,actor:'other',ack:act.op}))
assert.throws(()=>confirm(s,one,{...b,ack:next.op}))
assert.equal(s.size,2)
const push=(q,u=0)=>update(db,u,db.log.length+1,parse.parse(q))
assert.equal(push(one),200)
assert.equal(push(one),200)
assert.equal(db.log.length,1)
assert.equal(preview(db.rows,readBox(s,id)).filter(x=>x.id===bill.id).length,1)
confirm(s,one,{...b,ack:one.op})
assert.equal(push(two),200)
confirm(s,two,{...b,ack:two.op})
assert.deepEqual(ledger(db.rows.filter(x=>x.kind==='expense'&&x.title==='lunch')).cost,[2000,0,2200])
for(const parts of [[1,0,1],[1100,1,999],[1000,-1,1101],[1,3],[.5,0,2099.5]]){
 const x={...bill,id:'u'+uid(),parts}
 assert.ok(!validParts(x))
 const input=parse.safeParse(op(x))
 assert.ok(!input.success||push(input.data)===400)
}
const a=stage(s,id,op({...task,done:true})),orig=preview(db.rows,[a]).find(x=>x.id===task.id)
const undo=stage(s,id,op({...orig,done:false}))
assert.deepEqual(undo.requires,[a.op])
assert.equal(push(op({...task,title:'other edit'}),1),200)
assert.equal(push(a),409)
markIssue(s,a,'conflict')
assert.equal(push(undo),409)
markIssue(s,undo,'dependency')
assert.equal(readBox(s,id).filter(x=>x.issue).length,2)
assert.equal(preview(db.rows,readBox(s,id)).find(x=>x.id===task.id).title,'other edit')
assert.equal(push(op({...bill,id:'u'+uid()})),200)
assert.throws(()=>stage(new class extends Memory{setItem(){throw Error('quota')}}(),id,act))
console.log('PASS queue persistence, re-send, isolation, stale/dependent changes, quota, custom amounts and cost conservation')
// Run the real worker with test CacheStorage and a simulated network transition.
const origin='https://preview.test',events={},cached=new Map()
const urlOf=v=>new URL(v.url||v,origin).href
const cache={put:async(k,v)=>cached.set(urlOf(k),v.clone()),match:async k=>cached.get(urlOf(k))?.clone()}
const caches={open:async()=>cache,match:cache.match,keys:async()=>[]}
const location=new URL(origin)
let online=true
const fetch=async req=>{
 if(!online)throw Error('offline')
 const path=new URL(urlOf(req)).pathname
 const html=path==='/'
 return new Response(html?'<title>旅伴手帳</title><link href="/_next/static/app.css"><script src="/_next/static/app.js"></script>':path==='/tokyo-rail.html'?'<div id="subway">':path,{headers:{'content-type':html?'text/html':'text/plain'}})
}
const self={location,addEventListener:(k,v)=>events[k]=v,skipWaiting(){},clients:{claim(){}}}
runInNewContext(readFileSync('public/tabi-sw.js','utf8'),{self,fetch,URL,Response,caches,location})
let work
events.install({waitUntil:p=>work=p})
await work
events.message({data:{type:'tabi-warm',assets:[origin+'/api/trip',origin+'/_next/static/e.js','https://example.org/assets/test.js']},waitUntil:p=>work=p})
await work
assert.equal(cached.size,5)
online=false
function visit(path,mode='navigate',method='GET'){
 let response
 events.fetch({request:{url:urlOf(path),mode,method},respondWith:r=>response=r})
 return response
}
assert.match(await (await visit('/')).text(),/旅伴手帳/)
assert.match(await (await visit('/_next/static/e.js','cors')).text(),/e.js/)
assert.equal(visit('/api/trip'),undefined)
assert.equal(visit('/api/trip','cors','POST'),undefined)
assert.ok(![...cached.keys()].some(k=>/api|share|example/.test(k)))
console.log('PASS simulated service worker install, cached offline root/assets, no cached API, no external requests')
