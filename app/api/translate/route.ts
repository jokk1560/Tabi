import {env} from 'cloudflare:workers'
import {requireSeat} from '@/lib/seat-auth'
import {parseJsonArrayItems,runWorkersAiVisionJson} from '@/lib/ai-fallback'
export const dynamic='force-dynamic'

// 菜單照片翻譯：只有三位已認領席位（或 AI 測試席位）可呼叫，公開唯讀連結不可呼叫。
// Gemini 金鑰只存在伺服器環境變數 GEMINI_API_KEY，絕不進前端或回應內容。
const MODEL='gemini-flash-latest'
const BACKUP_MODEL='gemini-flash-lite-latest'
// 主模型最多等 15 秒；逾時、400、403、429、503 就改用備援，整體 Gemini 請求以 25 秒為上限。
const PRIMARY_TIMEOUT_MS=15_000
const REQUEST_TIMEOUT_MS=25_000
const DAILY_LIMIT=30
const MAX_BYTES=6*1024*1024
const PROMPT='逐欄翻譯這張日文菜單的菜名、套餐標題與價格（忽略注意事項、手機狀態列與介面按鈕）。只回傳單行精簡 JSON 陣列（勿縮排、勿換行），每項格式 {"kind":"dish","jp":"日文","zh":"繁體中文","box":[上,左,下,右],"vertical":false,"uncertain":false}。box 以整張輸入圖片（含狀態列或黑邊）為 0 至 1000 正規化座標 [ymin,xmin,ymax,xmax]，緊貼該行日文實際文字範圍且相鄰項目不可重疊。先精確辨識日文再譯成自然台灣繁體中文（勿截斷或亂碼；例：肉ねぎ汁=肉蔥湯、荒磯わかめ=荒磯海帶芽、もり=冷烏龍麵、ざる=竹簍冷麵、かけ=湯烏龍麵、たぬき=狸貓烏龍麵、きつね=豆皮烏龍麵）。分類或套餐標題用 course，價格另列 price 並保留金額，直排設 vertical 為 true，看不清設 uncertain 為 true，勿猜。'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})

type Item={kind:string,jp:string,zh:string,box:[number,number,number,number],vertical:boolean,uncertain:boolean}
function cleanItems(raw:unknown):Item[]{
 if(!Array.isArray(raw))return []
 const out:Item[]=[]
 for(const r of raw.slice(0,200)){
  if(!r||typeof r!=='object')continue
  const o=r as Record<string,unknown>
  const jp=typeof o.jp==='string'?o.jp.trim().slice(0,120):''
  const zh=typeof o.zh==='string'?o.zh.trim().slice(0,120):''
  if(!jp&&!zh)continue
  const kind=['dish','course','price'].includes(String(o.kind))?String(o.kind):'dish'
  const rawNums=Array.isArray(o.box)?o.box.map(v=>Number(v)||0):[0,0,0,0]
  while(rawNums.length<4)rawNums.push(0)
  const maxVal=Math.max(...rawNums.slice(0,4))
  const scale=maxVal>0&&maxVal<=1?1000:1
  const b=rawNums.slice(0,4).map(v=>Math.min(1000,Math.max(0,Math.round(v*scale))))
  const top=Math.min(b[0],b[2]),bottom=Math.max(b[0],b[2])
  const left=Math.min(b[1],b[3]),right=Math.max(b[1],b[3])
  out.push({kind,jp,zh,box:[top,left,bottom,right],vertical:Boolean(o.vertical),uncertain:Boolean(o.uncertain)})
 }
 return out
}

type MenuResult={ok:boolean,status:number,data:any,model:string,errorMessage?:string}
function isKeyError(status:number,msg:string){
 return status===401||status===403||/api[_ ]?key/i.test(msg)
}
async function requestMenu(key:string,type:string,base64:string,signal:AbortSignal):Promise<MenuResult>{
 const deadline=Date.now()+REQUEST_TIMEOUT_MS
 const contents=[{parts:[{text:PROMPT},{inlineData:{mimeType:type,data:base64}}]}]
 for(const model of [MODEL,BACKUP_MODEL]){
  const backup=model===BACKUP_MODEL
  const generationConfig={responseMimeType:'application/json',maxOutputTokens:4096,temperature:0}
  const body=JSON.stringify({contents,generationConfig})
  signal.throwIfAborted()
  const attempt=backup?signal:AbortSignal.any([signal,AbortSignal.timeout(Math.max(1,Math.min(PRIMARY_TIMEOUT_MS,deadline-Date.now())))])
  let resp:Response
  try{
   resp=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
    method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body,signal:attempt
   })
   if(resp.ok)return {ok:true,status:resp.status,data:await resp.json(),model}
  }catch(error){
   // 主模型自己的 15 秒到了、整體期限未到 → 改用備援。
   if(!backup&&attempt.aborted&&!signal.aborted)continue
   throw error
  }
  const errJson=await resp.json().catch(()=>null) as {error?:{message?:string,status?:string}} | null
  const errMsg=[errJson?.error?.status,errJson?.error?.message].filter(Boolean).join(': ')||`HTTP ${resp.status}`
  console.error(`[translate] Gemini ${model} error (${resp.status}):`,errMsg)
  if(backup||isKeyError(resp.status,errMsg)||(resp.status===400&&/location is not supported|FAILED_PRECONDITION/i.test(errMsg))){
   return {ok:false,status:resp.status,data:null,model,errorMessage:errMsg}
  }
  if(resp.status===429||resp.status===503){
   const retryAfter=resp.headers.get('Retry-After')?.trim()
   const retryAt=retryAfter&&/^\d+$/.test(retryAfter)
    ? Date.now()+Number(retryAfter)*1000 : Date.parse(retryAfter||'')
   const backoff=1000+Math.random()*250
   const delay=Math.max(backoff,Number.isFinite(retryAt)?retryAt-Date.now():0)
   if(Date.now()+delay>=deadline)return {ok:false,status:resp.status,data:null,model,errorMessage:errMsg}
   await new Promise(resolve=>setTimeout(resolve,delay))
  }
 }
 throw new Error('No translation response')
}

async function handle(req:Request){
 if(req.method!=='POST')return reply({error:'僅支援 POST'},405)
 const auth=await requireSeat(req)
 if(!auth.ok)return auth.response
 const {seat,db,isTestSeat}=auth
 const type=(req.headers.get('content-type')||'').split(';')[0].trim()
 if(type!=='image/jpeg'&&type!=='image/png')return reply({error:'請選擇 JPEG 或 PNG 照片。'},415)
 const key=(env as {GEMINI_API_KEY?:string}).GEMINI_API_KEY||process.env.GEMINI_API_KEY||''
 const hasAi=Boolean((env as {AI?:unknown}).AI)
 if(!key&&!hasAi)return reply({error:'尚未設定 Gemini 金鑰，照片沒有送到 Google。'},503)
 const img=await req.arrayBuffer()
 if(!img.byteLength)return reply({error:'沒有收到照片。'},400)
 if(img.byteLength>MAX_BYTES)return reply({error:'照片太大，請改選 6MB 以下的 JPEG 或 PNG。'},413)
 // 每席位每日上限（Asia/Taipei 日期），計數存 D1（表由 drizzle/0001_translate_usage.sql migration 建立）。
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei'}).format(new Date())
 const reserved=await db.prepare('INSERT INTO translate_usage(seat,day,count) VALUES(?,?,1) ON CONFLICT(seat,day) DO UPDATE SET count=count+1 WHERE count<? RETURNING count').bind(seat,day,DAILY_LIMIT).first<{count:number}>()
 if(!reserved)return reply({error:`今天已達每人 ${DAILY_LIMIT} 張翻譯上限，明天再試。`},429)
 const refund=async()=>{try{await db.prepare('UPDATE translate_usage SET count=count-1 WHERE seat=? AND day=? AND count>0').bind(seat,day).run()}catch{}}
 let base64=''
 const bytes=new Uint8Array(img)
 for(let i=0;i<bytes.length;i+=0x8000)base64+=String.fromCharCode(...bytes.subarray(i,i+0x8000))
 base64=btoa(base64)
 const forceGeminiFail=isTestSeat&&req.headers.get('x-force-gemini-fail')==='1'
 const signal=AbortSignal.timeout(REQUEST_TIMEOUT_MS)
 let data,usedModel,geminiErr=''
 if(key&&!forceGeminiFail){
  try{
   const result=await requestMenu(key,type,base64,signal)
   if(result.ok){
    usedModel=result.model
    data=result.data
   }else{
    geminiErr=`${result.status}: ${result.errorMessage||'unknown'}`
   }
  }catch(error){
   geminiErr=error instanceof Error?error.message:'Gemini 請求失敗'
  }
 }else{
  geminiErr=forceGeminiFail?'forced_fail_test':'尚未設定 GEMINI_API_KEY'
 }
 if(!data){
  // Gemini 400/403/429/503/逾時/未設金鑰 → 自動切換 Workers AI 備援
  let aiErrMsg=''
  try{
   const backupRes=await runWorkersAiVisionJson({mimeType:type,base64,prompt:PROMPT,maxTokens:4096})
   const backupItems=cleanItems(backupRes.items)
   if(backupItems.length){
    return reply({items:backupItems,model:backupRes.model,provider:'workers_ai',isBackup:true,geminiError:geminiErr,remaining:DAILY_LIMIT-reserved.count})
   }
   aiErrMsg='未辨識出菜名'
  }catch(aiErr){
   aiErrMsg=aiErr instanceof Error?aiErr.message:'Workers AI 失敗'
   console.error('[translate] Workers AI fallback failed:',aiErr)
  }
  await refund()
  return reply({error:`翻譯失敗（Gemini: ${geminiErr||'無回應'}；Workers AI: ${aiErrMsg}）。若為金鑰失效，請至 Google AI Studio 建新鑰並在 Cloudflare 後台替換 GEMINI_API_KEY secret。`},502)
 }
 const text=data?.candidates?.[0]?.content?.parts?.map((p:any)=>p?.text||'').join('')||''
 const {items:rawItems}=parseJsonArrayItems(text)
 const items=cleanItems(rawItems)
 if(!items.length){await refund();return reply({error:'這次沒翻出菜名。請靠近拍清楚一欄再試。'},422)}
 const u=data?.usageMetadata||{}
 return reply({items,model:usedModel,provider:'gemini',isBackup:false,usage:{promptTokenCount:u.promptTokenCount||0,candidatesTokenCount:u.candidatesTokenCount||0},remaining:DAILY_LIMIT-reserved.count})
}
export const POST=handle
