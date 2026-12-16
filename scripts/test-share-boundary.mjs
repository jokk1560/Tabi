// Exercise the app's route handler using synthetic identities and an in-memory journal.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import {createJiti} from 'jiti'
const jiti=createJiti(import.meta.url,{fsCache:false})
const store=await jiti.import('../app/store.ts'),san=await jiti.import('../app/sanitize.ts'),model=await jiti.import('../app/model.ts')
const roster=await jiti.import('../app/api/trip/roster.ts')
assert.equal(await roster.onRoster('outsider@example.invalid'),false)
let rev=2
const initial=store.init()
initial.users=['','test1','']
initial.rows.push(model.row('expense','cost','hidden',0,{amount:48193,twd:12587,rate:'0.26',cur:'JPY'}),model.row('event','spot','散步 ¥48931',1,{place:'新宿',note:'hidden',backup:'hidden',amount:32851}),model.row('comment','c','hidden',1),model.row('event','stay','Villa Example',1,{cat:'住宿',place:'hidden',lat:32,lng:140}))
let content=JSON.stringify(initial)
const DB={prepare:()=>({first:async()=>({content,rev}),bind:(newContent,last)=>({run:async()=>{assert.equal(last,rev);content=newContent;rev++;return {meta:{changes:1}}}})})}
const code=ts.transpileModule(readFileSync('app/api/trip/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const api={}
new Function('require','exports','process',code)(name=>({'cloudflare:workers':{env:{DB}},'../../store':store,'../../model':model,'../../sanitize':san,'./roster':{onRoster:async email=>/^test[012]@example.invalid$/.test(email)}})[name],api,{env:{NODE_ENV:'production'}})
async function request(person,body,query='',status=200){
 const method=body?'POST':'GET',headers={'content-type':'application/json'}
 if(person){headers['oai-authenticated-user-id']=person;headers['oai-authenticated-user-email']=person+'@example.invalid'}
 const res=await api[method](new Request('https://example.invalid/api/trip'+query,{method,headers,body:body?JSON.stringify(body):undefined}))
 assert.equal(res.status,status);return res.json()
}
await request(null,null,'',401)
await request('stranger',{claim:0},'',403)
await request('stranger',null,'',403)
assert.equal(rev,2)
for(const i of [0,2])assert.equal((await request('test'+i,{claim:i})).me,i)
for(const i of [0,1,2]){
 const item=model.row('vote','vote_p0_'+i,'vote',1,{member:i,parent:'p0',state:'想去',done:true})
 const res=await request('test'+i,{op:crypto.randomUUID(),rows:[item]})
 assert.equal(res.me,i);assert(res.rows.some(x=>x.id===item.id&&x.v===1))
}
const manage=shareAction=>({shareAction,op:crypto.randomUUID()})
const view=await request('test1',manage('rotate'))
const link='?share='+view.shareToken
assert(view.rows.some(x=>x.amount===48193))
const before=rev
for(const user of [null,'test2','stranger']){
 const data=await request(user,null,link)
 assert.equal(data.me,-1);assert(data.readOnly&&data.shareMode)
 assert(data.rows.some(x=>x.place==='新宿'))
 assert(!/48193|12587|48931|32851|hidden|Villa Example|"amount"|"twd"|"rate"|"cur"|shareToken|"lat"|"lng"/.test(JSON.stringify(data)))
 await request(user,manage('rotate'),link,user?403:401)
}
await request(null,null,'?share=',403)
await request(null,null,link+'&share=second',403)
assert.equal(before,rev)
const newLink='?share='+(await request('test1',manage('rotate'))).shareToken
await request(null,null,link,403)
await request(null,null,newLink)
await request('test1',manage('revoke'))
await request(null,null,newLink+'&since='+rev,403)
assert(JSON.parse(content).rows.some(x=>x.amount===48193))
console.log('PASS: three synthetic members, claim, write, private ledger, outsider denied, public redaction, read-only, rotation, revocation')
