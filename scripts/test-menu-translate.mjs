// 菜單翻譯 route 測試：mock Gemini 與 D1，驗證權限、503、上限、格式轉換。
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import ts from 'typescript'
const sql=new DatabaseSync(':memory:')
sql.exec(`create table journal(id integer,content text); insert into journal values(1,'{"users":["a","b","c"]}')`)
sql.exec(readFileSync('drizzle/0001_translate_usage.sql','utf8'))
const DB={prepare(q){const s=sql.prepare(q);let args=[];return {bind(...a){args=a;return this},first(){return s.get(...args)},all(){return {results:s.all(...args)}},run(){return {meta:s.run(...args)}}}}}
let env={DB,GEMINI_API_KEY:'test-key-not-real'}
let fetchCalls=[]
globalThis.fetch=async(url,opts)=>{
 fetchCalls.push({url,opts})
 assert.equal(opts.headers['x-goog-api-key'],'test-key-not-real')
 const body=JSON.parse(opts.body)
 if(url.includes('/gemini-flash-latest:'))assert.equal(body.generationConfig.thinkingConfig.thinkingBudget,0)
 assert.equal(body.generationConfig.maxOutputTokens,4096)
 assert.equal(body.generationConfig.response_mime_type,'application/json')
 assert.ok(body.contents[0].parts[1].inline_data.data.length>0)
 return new Response(JSON.stringify({
  candidates:[{content:{parts:[{text:JSON.stringify([
   {kind:'course',jp:'"うしごろ"コース',zh:'「Ushigoro」套餐',box:[80,180,120,380],vertical:false,uncertain:false},
   {kind:'price',jp:'5,500円',zh:'5,500円',box:[130,240,160,320],vertical:false,uncertain:false},
   {kind:'dish',jp:'やみつきキムチ',zh:'上癮泡菜',box:[200,220,230,340],vertical:false,uncertain:false},
   {kind:'dish',jp:'',zh:'',box:[0,0,0,0]},
   {kind:'weird',jp:'デザート',zh:'甜點',box:[-5,900,2000,1200],vertical:false,uncertain:true}
  ])}]}}],
  usageMetadata:{promptTokenCount:1000,candidatesTokenCount:200}
 }),{status:200,headers:{'content-type':'application/json'}})
}
const route={}
const delays=[]
const testDelay=(resolve,ms)=>{delays.push(ms);resolve()}
new Function('exports','require','setTimeout',ts.transpile(readFileSync('app/api/translate/route.ts','utf8').replace('PRIMARY_TIMEOUT_MS=15_000','PRIMARY_TIMEOUT_MS=50'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(route,()=>({env}),testDelay)
const img=new Uint8Array([0xff,0xd8,0xff,0xe0,1,2,3])
function call(user,{path='',type='image/jpeg',body=img}={}){
 const headers={'content-type':type}
 if(user)headers['oai-authenticated-user-id']=user
 return route.POST(new Request('https://test.local/api/translate'+path,{method:'POST',headers,body}))
}
// 未登入 / 公開連結 / 非席位 → 403，且不呼叫 Gemini
assert.equal((await call(null)).status,403)
assert.equal((await call('a',{path:'?share=token'})).status,403)
assert.equal((await call('stranger')).status,403)
assert.equal(fetchCalls.length,0)
// 型別錯誤 → 415
assert.equal((await call('a',{type:'text/plain'})).status,415)
// 無金鑰 → 503 明確訊息，不呼叫 Gemini
delete env.GEMINI_API_KEY
const noKey=await call('a')
assert.equal(noKey.status,503)
assert.match((await noKey.json()).error,/尚未設定 Gemini 金鑰/)
assert.equal(fetchCalls.length,0)
env.GEMINI_API_KEY='test-key-not-real'
// 正常翻譯：格式轉換、空項剔除、座標夾限、kind 正規化、剩餘額度
const ok=await call('a')
assert.equal(ok.status,200)
const data=await ok.json()
assert.equal(data.items.length,4)
assert.equal(data.items[0].zh,'「Ushigoro」套餐')
assert.equal(data.items[3].kind,'dish')
assert.deepEqual(data.items[3].box,[0,900,1000,1000])
assert.equal(data.remaining,29)
assert.ok(!JSON.stringify(data).includes('test-key-not-real'))
// 並發配額：count=29 時同席兩筆並發，只能一筆 200、一筆 429，累計恰 30（不得 31）
sql.exec(`update translate_usage set count=29 where seat=0`)
const both=await Promise.all([call('a'),call('a')])
assert.deepEqual(both.map(r=>r.status).sort(),[200,429])
assert.equal(sql.prepare('select count from translate_usage where seat=0').get().count,30)
// 每日上限：灌滿 30 次後 → 429
assert.equal((await call('a')).status,429)
// 其他席位不受影響
assert.equal((await call('b')).status,200)
// Gemini 失敗退還預扣：席位 b 已用 1 次，失敗後仍為 1 次
const realFetch=globalThis.fetch
globalThis.fetch=async()=>new Response('err',{status:500})
assert.equal((await call('b')).status,502)
assert.equal(sql.prepare('select count from translate_usage where seat=1').get().count,1)
// Gemini 逾時也要退還配額，包括已收到標頭、仍在讀取內容時。
globalThis.fetch=async(url,{signal})=>{
 assert.ok(signal instanceof AbortSignal)
 return {ok:true,json:async()=>{throw new DOMException('Timeout','TimeoutError')}}
}
const timedOut=await call('b')
assert.equal(timedOut.status,504)
assert.match((await timedOut.json()).error,/25 秒/)
assert.equal(sql.prepare('select count from translate_usage where seat=1').get().count,1)
// Replay upstream responses without sending a photo or waiting on wall-clock timers.
async function replay(statuses,retryAfter){
 const models=[]
 const requests=[]
 delays.length=0
 globalThis.fetch=async(url,options)=>{
  const status=statuses[models.length]
  assert.ok(status,'unexpected extra model call')
  models.push(url.split('/models/')[1].split(':')[0])
  requests.push(options)
  if(status===200)return realFetch(url,options)
  return new Response('upstream details',{status,headers:retryAfter?{'Retry-After':retryAfter}:{}})
 }
 const response=await call('c')
 assert.equal(models.length,statuses.length)
 return {models,status:response.status,data:await response.json()}
}
const main='gemini-flash-latest',lite='gemini-flash-lite-latest'
const retry=await replay([503,200],'3')
assert.deepEqual(retry.models,[main,lite])
assert.ok(delays[0]>=3000)
assert.equal(retry.data.remaining,29)
const backup=await replay([429,200])
assert.deepEqual(backup.models,[main,lite])
assert.equal(backup.data.model,lite)
assert.equal(backup.data.remaining,28)
for(const status of [503,429]){
 const failed=await replay(Array(2).fill(status))
 assert.equal(failed.status,status)
 assert.deepEqual(failed.models,[main,lite])
 assert.equal(delays.length,1)
 assert.doesNotMatch(failed.data.error,/金鑰|upstream details/)
}
const throttled=await replay([429],'120')
assert.equal(throttled.status,429)
assert.equal(delays.length,0)
const forbidden=await replay([403])
assert.match(forbidden.data.error,/權限/)
assert.equal(delays.length,0)
assert.equal(sql.prepare('select count from translate_usage where seat=2').get().count,2)
// 主模型逾時（15 秒，測試縮為 50ms）→ 自動改用備援 lite 並成功
{
 const models=[]
 globalThis.fetch=async(url,options)=>{
  const model=url.split('/models/')[1].split(':')[0];models.push(model)
  if(model===main)return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(options.signal.reason)))
  return realFetch(url,options)
 }
 const keep=setInterval(()=>{},20)
 const r=await call('c'),d=await r.json();clearInterval(keep)
 assert.equal(r.status,200);assert.deepEqual(models,[main,lite]);assert.equal(d.model,lite)
}
globalThis.fetch=realFetch
console.log('menu translate tests passed')
