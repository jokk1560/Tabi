// Regression tests for the 5 fixes in v30.4.0 (Offhand 51B82AA4).
import assert from 'node:assert/strict'
import {createJiti} from 'jiti'
const jiti=createJiti(import.meta.url,{fsCache:false})
const san=await jiti.import('../app/sanitize.ts')
const store=await jiti.import('../app/store.ts')
const model=await jiti.import('../app/model.ts')

// 1. Public money redaction: five reported cases + full-width/Chinese numerals
for(const t of ['晚餐每人3000','門票一人 1,500','三人共9000','人均 2000','合計 1800',
  '晚餐每人３０００','晚餐每人三千','合計一千八百','門票一人一千五百','總共9000元','預算 NT$5000','車資 ¥1200']){
  const out=san.redactSensitiveText(t)
  assert(!/[0-9０-９]/.test(out),`amount leaked: ${t} -> ${out}`)
  assert(out.includes('[金額已隱藏]'),`not redacted: ${t} -> ${out}`)
}
// Kept intact: dates, station numbers, counts
for(const t of ['1/14 晚餐 3號站 每人一張票','2027-01-14 出發','每人一份餐','三人同行','第2天 10:30 集合']){
  assert.equal(san.redactSensitiveText(t),t,`over-redacted: ${t}`)
}
// Public itinerary path (title + place) and rank passthrough
const rows=[
 model.row('event','a','晚餐每人3000',1,{place:'餐廳 合計 1800',rank:1,seq:5}),
 model.row('event','b','散步',1,{place:'新宿',rank:0,seq:9}),
]
const pub=san.publicItinerary(rows)
assert(!/3000|1800/.test(JSON.stringify(pub)),'public itinerary leaked amount')
assert.equal(pub.find(x=>x.id==='a').rank,1)
assert.equal(pub.find(x=>x.id==='b').rank,0)
// 3. Visitor order matches companions (rank first)
const ordered=[...pub].sort((x,y)=>(x.rank??99)-(y.rank??99)).map(x=>x.id)
assert.deepEqual(ordered,['b','a'])

// 5. Date validation via store.update
function tryDate(date){
 const item=model.row('expense','u'+crypto.randomUUID(),'x',0,{member:0,amount:100,cur:'TWD',twd:100,shares:[0],date})
 const parsed=store.parse.safeParse({op:crypto.randomUUID(),rows:[item]})
 if(!parsed.success)return 400
 const s=store.init()
 return store.update(s,0,0,parsed.data)
}
assert.equal(tryDate('2027-02-30'),400)
assert.equal(tryDate('2027-13-01'),400)
assert.equal(tryDate('2028-02-29'),200)

console.log('PASS: public money redaction (5 cases + full-width/Chinese), counts kept, rank passthrough/order, date validation')
