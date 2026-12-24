import assert from 'node:assert/strict'
import {createJiti} from 'jiti'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
const j=createJiti(import.meta.url,{jsx:{runtime:'automatic'},fsCache:false})
const {formatFxRate,parseOpenEr,parseCurrencyApi,fetchFx,readFxCache,writeFxCache,fxStale,fallbackFx,lastExpenseRate,DEFAULT_FX_RATE,FX_STALE_MS}=await j.import('../app/fx.ts')
const {estimateYen}=await j.import('../app/quick.ts')
const {QuickExpense}=await j.import('../app/QuickExpense.tsx')

// Rate formatting: at most six decimals, sane range only
assert.equal(formatFxRate(0.204801),'0.204801')
assert.equal(formatFxRate(0.20490379),'0.204904')
assert.equal(formatFxRate(0.205),'0.205')
assert.equal(formatFxRate(0),'')
assert.equal(formatFxRate(2),'')
assert.equal(formatFxRate('x'),'')

// Source parsing (shapes verified against the live APIs on 2026-12-23)
const now=Date.parse('2026-12-23T12:00:00+08:00')
assert.deepEqual(
 parseOpenEr({result:'success',base_code:'JPY',time_last_update_unix:1797984151,rates:{TWD:0.204801}},now),
 {rate:'0.204801',source:'open.er-api.com',at:1797984151000})
assert.equal(parseOpenEr({rates:{}},now),null)
assert.deepEqual(
 parseCurrencyApi({date:'2026-12-22',jpy:{twd:0.20490379}},now),
 {rate:'0.204904',source:'currency-api',at:Date.parse('2026-12-22')})
assert.equal(parseCurrencyApi({jpy:{}},now),null)

// fetchFx: primary first, backup on failure, null when everything is down
const ok=data=>({ok:true,json:async()=>data})
const seen=[]
const primary=await fetchFx(async url=>{seen.push(url);return ok({rates:{TWD:0.204801},time_last_update_unix:1797984151})},now)
assert.equal(primary.rate,'0.204801')
assert.match(seen[0],/open\.er-api\.com/)
let calls=0
const backup=await fetchFx(async()=>{calls++;if(calls===1)throw Error('offline');return ok({date:'2026-12-22',jpy:{twd:0.20490379}})},now)
assert.equal(backup.source,'currency-api')
assert.equal(await fetchFx(async()=>{throw Error('offline')},now),null)
assert.equal(await fetchFx(async()=>({ok:false,json:async()=>({})}),now),null)

// Cache round-trip, validation and staleness
const store=new Map()
const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
assert.equal(readFxCache(storage),null)
writeFxCache(storage,{rate:'0.204801',source:'open.er-api.com',at:now})
assert.deepEqual(readFxCache(storage),{rate:'0.204801',source:'open.er-api.com',at:now})
assert.equal(fxStale({rate:'0.2',source:'x',at:now},now+FX_STALE_MS-1),false)
assert.equal(fxStale({rate:'0.2',source:'x',at:now},now+FX_STALE_MS+1),true)
store.set('tabi-fx-jpy-twd','{"rate":"9","at":1}')
assert.equal(readFxCache(storage),null)
store.set('tabi-fx-jpy-twd','not json')
assert.equal(readFxCache(storage),null)

// Fallback order: cache, then last expense rate, then labelled default
const logs=[
 {kind:'expense',cur:'JPY',amount:1000,twd:210,rate:'0.21',date:'2027-01-14',when:1},
 {kind:'expense',cur:'JPY',amount:1000,twd:220,rate:'0.22',date:'2027-01-15',when:2},
 {kind:'expense',cur:'JPY',amount:5000,date:'2027-01-16',when:3}, // pending, no rate
]
assert.equal(lastExpenseRate(logs),'0.22')
assert.equal(fallbackFx(logs,{rate:'0.204801',source:'open.er-api.com',at:now}).rate,'0.204801')
assert.deepEqual(fallbackFx(logs),{rate:'0.22',source:'上筆記帳匯率',at:0})
const def=fallbackFx([])
assert.equal(def.rate,DEFAULT_FX_RATE)
assert.equal(def.estimated,true)
assert.equal(estimateYen([],3000).estimated,615)
assert.equal(estimateYen(logs,3000).estimated,660)

// Quick form: automatic rate shown read-only, no rate input, actual-TWD
// override still offered, and the submit button no longer says 待補.
const bill={kind:'expense',title:'午餐',amount:3000,cur:'JPY',rate:'0.204801',member:0,shares:[0,1,2],date:'2027-01-15'}
const render=(c,p)=>renderToStaticMarkup(React.createElement(c,p))
const html=render(QuickExpense,{item:bill,names:['A','B','C'],logs:[],fx:{rate:'0.204801',source:'open.er-api.com',at:now}})
assert.match(html,/自動匯率 1¥ = NT\$0\.204801（open\.er-api\.com/)
assert.match(html,/換算 NT\$614/)
assert.match(html,/實付台幣（選填/)
assert.doesNotMatch(html,/1 日圓換多少台幣|aria-label="日圓匯率"|待補/)
const actual=render(QuickExpense,{item:{...bill,rate:'',twd:620},names:['A','B','C'],logs:[],fx:{rate:'0.204801',source:'open.er-api.com',at:now}})
assert.match(actual,/將以實付 NT\$620 結算/)
console.log('PASS automatic JPY FX: sources, backup fetch, cache/staleness, fallback order, read-only form with actual-TWD override')
