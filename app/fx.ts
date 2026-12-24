import type {Row} from './model'

// Automatic JPY->TWD rate for expense entry, so nobody has to type a rate.
// Sources are keyless public APIs with CORS enabled (verified 2026-12-23):
// open.er-api.com returns rates.TWD and Access-Control-Allow-Origin: *;
// the jsDelivr currency-api mirror is the backup. Frankfurter has no TWD.
export type FxQuote={rate:string,source:string,at:number,estimated?:boolean}
export const FX_CACHE_KEY='tabi-fx-jpy-twd'
export const FX_STALE_MS=12*60*60*1000
// Last-resort estimate only, used when offline with no cache and no prior
// expense. Always labelled as an estimate in the UI.
export const DEFAULT_FX_RATE='0.205'
const RATE_RE=/^0?\.\d{1,6}$|^1(?:\.0{1,6})?$/
export const validFxRate=(rate:unknown):rate is string=>typeof rate==='string'&&RATE_RE.test(rate)&&Number(rate)>0

export function formatFxRate(value:unknown):string{
 const n=typeof value==='number'?value:Number(value)
 if(!Number.isFinite(n)||n<=0||n>1)return ''
 // Stored rates allow at most six decimals (see submit validation).
 return n.toFixed(6).replace(/0+$/,'').replace(/\.$/,'')
}
export function parseOpenEr(data:any,now=Date.now()):FxQuote|null{
 const rate=formatFxRate(data?.rates?.TWD)
 if(!rate)return null
 const at=Number(data?.time_last_update_unix)*1000
 return {rate,source:'open.er-api.com',at:Number.isFinite(at)&&at>0?at:now}
}
export function parseCurrencyApi(data:any,now=Date.now()):FxQuote|null{
 const rate=formatFxRate(data?.jpy?.twd)
 if(!rate)return null
 const at=Date.parse(data?.date||'')
 return {rate,source:'currency-api',at:Number.isFinite(at)&&at>0?at:now}
}
const SOURCES:{url:string,parse:(data:any,now:number)=>FxQuote|null}[]=[
 {url:'https://open.er-api.com/v6/latest/JPY',parse:parseOpenEr},
 {url:'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/jpy.json',parse:parseCurrencyApi},
]
export async function fetchFx(fetchFn:typeof fetch=fetch,now=Date.now()):Promise<FxQuote|null>{
 for(const {url,parse} of SOURCES){
  try{
   const res=await fetchFn(url,{signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(6000):undefined})
   if(!res.ok)continue
   const quote=parse(await res.json(),now)
   if(quote)return quote
  }catch{/* offline or source down: try the next one, then fall back */}
 }
 return null
}
type StorageLike={getItem:(key:string)=>string|null,setItem:(key:string,value:string)=>void}
export function readFxCache(storage:StorageLike):FxQuote|null{
 try{
  const raw=storage.getItem(FX_CACHE_KEY)
  if(!raw)return null
  const data=JSON.parse(raw)
  if(!validFxRate(data?.rate)||!Number.isFinite(data?.at)||data.at<=0)return null
  return {rate:data.rate,source:typeof data.source==='string'&&data.source?data.source:'快取匯率',at:data.at}
 }catch{return null}
}
export function writeFxCache(storage:StorageLike,quote:FxQuote){
 try{storage.setItem(FX_CACHE_KEY,JSON.stringify({rate:quote.rate,source:quote.source,at:quote.at}))}catch{/* cache is best-effort */}
}
export const fxStale=(quote:FxQuote,now=Date.now())=>now-quote.at>FX_STALE_MS
export function lastExpenseRate(logs:Row[]):string{
 const latest=logs.filter(x=>!x.removed&&x.kind==='expense'&&x.cur==='JPY'&&x.twd&&validFxRate(x.rate))
  .sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.when||0)-(a.when||0))[0]
 return latest?.rate||''
}
// Fallback order when no live rate is available yet: last successful fetch
// (cache, even if stale), then the most recent expense's rate, then the
// labelled default estimate. A live fetch replaces this in the background.
export function fallbackFx(logs:Row[],cache?:FxQuote|null):FxQuote{
 if(cache)return cache
 const last=lastExpenseRate(logs)
 if(last)return {rate:last,source:'上筆記帳匯率',at:0}
 return {rate:DEFAULT_FX_RATE,source:'預設估計匯率',at:0,estimated:true}
}
export function fxLabel(quote:FxQuote):string{
 const when=quote.at?new Date(quote.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''
 return `自動匯率 1¥ = NT$${quote.rate}（${quote.source}${when?' · '+when:''}${quote.estimated?'，估計':''}）`
}
