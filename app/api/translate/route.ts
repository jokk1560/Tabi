import {env} from 'cloudflare:workers'
export const dynamic='force-dynamic'

// 菜單照片翻譯：只有三位已認領席位的旅伴可呼叫，公開唯讀連結不可呼叫。
// Gemini 金鑰只存在伺服器環境變數 GEMINI_API_KEY，絕不進前端或回應內容。
const MODEL='gemini-flash-latest'
const BACKUP_MODEL='gemini-flash-lite-latest'
// 主模型最多等 15 秒；逾時、429、503 就改用備援，整體仍以 25 秒為上限。
const PRIMARY_TIMEOUT_MS=15_000
const REQUEST_TIMEOUT_MS=25_000
const DAILY_LIMIT=30
const MAX_BYTES=6*1024*1024
const PROMPT='逐欄翻譯這張日文菜單。只回傳 JSON 陣列，每項格式 {"kind":"dish","jp":"日文","zh":"繁中","box":[上,左,下,右],"vertical":false,"uncertain":false}。框以整張照片為準，座標正規化到 0 至 1000。標題用 course，價格另列 price 並保留金額，直排設 vertical 為 true，看不清設 uncertain 為 true，勿猜。'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})

type Item={kind:string,jp:string,zh:string,box:[number,number,number,number],vertical:boolean,uncertain:boolean}
function cleanItems(raw:unknown):Item[]{
 if(!Array.isArray(raw))return []
 const out:Item[]=[]
 for(const r of raw.slice(0,200)){
  if(!r||typeof r!=='object')continue
  const o=r as Record<string,unknown>
  const jp=typeof o.jp==='string'?o.jp.slice(0,120):''
  const zh=typeof o.zh==='string'?o.zh.slice(0,120):''
  if(!jp&&!zh)continue
  const kind=['dish','course','price'].includes(String(o.kind))?String(o.kind):'dish'
  const b=Array.isArray(o.box)?o.box.map(v=>Math.min(1000,Math.max(0,Number(v)||0))):[0,0,0,0]
  while(b.length<4)b.push(0)
  out.push({kind,jp,zh,box:[b[0],b[1],b[2],b[3]],vertical:Boolean(o.vertical),uncertain:Boolean(o.uncertain)})
 }
 return out
}

// 主模型與備援共用 25 秒總期限；主模型另有 15 秒上限，逾時或 429/503 改用備援。
type MenuResult={ok:boolean,status:number,data:any,model:string,errorMessage?:string}
async function requestMenu(key:string,type:string,base64:string,signal:AbortSignal):Promise<MenuResult>{
 const deadline=Date.now()+REQUEST_TIMEOUT_MS
 const contents=[{parts:[{text:PROMPT},{inline_data:{mime_type:type,data:base64}}]}]
 for(const model of [MODEL,BACKUP_MODEL]){
  const backup=model===BACKUP_MODEL
  const generationConfig={response_mime_type:'application/json',maxOutputTokens:4096,temperature:0,
   ...(model==='gemini-flash-latest'?{thinkingConfig:{thinkingBudget:0}}:{})}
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
  const errMsg=errJson?.error?.message||errJson?.error?.status||`HTTP ${resp.status}`
  console.error(`[translate] Gemini ${model} error (${resp.status}):`,errMsg)
  if((resp.status!==429&&resp.status!==503)||backup){
   return {ok:false,status:resp.status,data:null,model,errorMessage:errMsg}
  }
  const retryAfter=resp.headers.get('Retry-After')?.trim()
  const retryAt=retryAfter&&/^\d+$/.test(retryAfter)
   ? Date.now()+Number(retryAfter)*1000 : Date.parse(retryAfter||'')
  const backoff=1000+Math.random()*250
  const delay=Math.max(backoff,Number.isFinite(retryAt)?retryAt-Date.now():0)
  if(Date.now()+delay>=deadline)return {ok:false,status:resp.status,data:null,model,errorMessage:errMsg}
  await new Promise(resolve=>setTimeout(resolve,delay))
 }
 throw new Error('No translation response')
}

async function runWorkersAiMenu(bytes:Uint8Array):Promise<Item[]>{
 const ai=(env as {AI?:{run:(m:string,i:Record<string,unknown>)=>Promise<unknown>}}).AI
 if(!ai)throw new Error('Workers AI binding not configured')
 const res=await ai.run('@cf/meta/llama-3.2-11b-vision-instruct',{
  prompt:PROMPT,
  image:Array.from(bytes),
  max_tokens:1500
 }) as {response?:string}
 const raw=res?.response||''
 const m=raw.match(/\[[\s\S]*\]/)
 const parsed=m?JSON.parse(m[0]):[]
 return cleanItems(parsed)
}

function providerError(status:number){
 if(status===503)return reply({error:'Google 翻譯服務目前忙碌（503）。照片還在畫面上，請稍後再按翻譯。'},503)
 if(status===429)return reply({error:'Google 目前限制翻譯用量（429），請稍後再試。'},429)
 if(status===401||status===403)return reply({error:`Google 未授權這次翻譯（${status}），請網站管理者確認金鑰權限。`},502)
 return reply({error:`Google 未能處理這次翻譯（${status}），請稍後再試。`},502)
}

async function handle(req:Request){
 if(req.method!=='POST')return reply({error:'僅支援 POST'},405)
 const user=req.headers.get('oai-authenticated-user-id')
 if(!user||new URL(req.url).searchParams.has('share'))return reply({error:'公開唯讀連結不可使用照片翻譯，請以旅伴帳號登入。'},403)
 if(req.headers.get('sec-fetch-site')==='cross-site')return reply({},403)
 const type=(req.headers.get('content-type')||'').split(';')[0].trim()
 if(type!=='image/jpeg'&&type!=='image/png')return reply({error:'請選擇 JPEG 或 PNG 照片。'},415)
 const db=env.DB
 const row=await db.prepare('SELECT content FROM journal WHERE id=1').first<{content:string}>()
 const seat=row?JSON.parse(row.content).users.indexOf(user):-1
 if(seat<0||seat>2)return reply({error:'僅限三位已認領席位的旅伴使用照片翻譯。'},403)
 const key=(env as {GEMINI_API_KEY?:string}).GEMINI_API_KEY||process.env.GEMINI_API_KEY||''
 if(!key)return reply({error:'尚未設定 Gemini 金鑰，照片沒有送到 Google。'},503)
 const img=await req.arrayBuffer()
 if(!img.byteLength)return reply({error:'沒有收到照片。'},400)
 if(img.byteLength>MAX_BYTES)return reply({error:'照片太大，請改選 6MB 以下的 JPEG 或 PNG。'},413)
 // 每席位每日上限（Asia/Taipei 日期），計數存 D1（表由 drizzle/0001_translate_usage.sql migration 建立）。
 // 先以單一原子語句預扣配額：INSERT ... ON CONFLICT ... WHERE count<上限 RETURNING，
 // 並發請求只有能把 count 推到上限以內者拿到列，其餘拿不到列直接 429，不會超額。
 // Gemini 失敗或翻不出菜名時退還預扣（refund），失敗不扣次。
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei'}).format(new Date())
 const reserved=await db.prepare('INSERT INTO translate_usage(seat,day,count) VALUES(?,?,1) ON CONFLICT(seat,day) DO UPDATE SET count=count+1 WHERE count<? RETURNING count').bind(seat,day,DAILY_LIMIT).first<{count:number}>()
 if(!reserved)return reply({error:`今天已達每人 ${DAILY_LIMIT} 張翻譯上限，明天再試。`},429)
 const refund=async()=>{try{await db.prepare('UPDATE translate_usage SET count=count-1 WHERE seat=? AND day=? AND count>0').bind(seat,day).run()}catch{}}
 let base64=''
 const bytes=new Uint8Array(img)
 for(let i=0;i<bytes.length;i+=0x8000)base64+=String.fromCharCode(...bytes.subarray(i,i+0x8000))
 base64=btoa(base64)
 const signal=AbortSignal.timeout(REQUEST_TIMEOUT_MS)
 let data,usedModel,geminiErr=''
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
 if(!data){
  // Gemini 400/403/429/503/逾時 → 自動切換 Workers AI 備援
  try{
   const backupItems=await runWorkersAiMenu(bytes)
   if(backupItems.length){
    return reply({items:backupItems,model:'@cf/meta/llama-3.2-11b-vision-instruct',provider:'workers_ai',isBackup:true,geminiError:geminiErr,remaining:DAILY_LIMIT-reserved.count})
   }
  }catch(aiErr){
   console.error('[translate] Workers AI fallback failed:',aiErr)
  }
  await refund()
  return reply({error:`翻譯失敗（Gemini: ${geminiErr||'無回應'}，備援模型亦未辨識出菜名）。若是金鑰失效，請至 AI Studio 重建並在 Cloudflare 後台更新 GEMINI_API_KEY。`},502)
 }
 const text=data?.candidates?.[0]?.content?.parts?.map((p:any)=>p?.text||'').join('')||''
 let parsed:unknown=null
 try{parsed=JSON.parse(text)}catch{}
 const items=cleanItems(Array.isArray(parsed)?parsed:(parsed as any)?.items)
 if(!items.length){await refund();return reply({error:'這次沒翻出菜名。請靠近拍清楚一欄再試。'},422)}
 const u=data?.usageMetadata||{}
 return reply({items,model:usedModel,usage:{promptTokenCount:u.promptTokenCount||0,candidatesTokenCount:u.candidatesTokenCount||0},remaining:DAILY_LIMIT-reserved.count})
}
export const POST=handle
