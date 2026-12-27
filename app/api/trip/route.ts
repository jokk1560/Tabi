import {env} from 'cloudflare:workers'
import {version as APP_VERSION} from '../../../package.json'
import {init,update,parse,claimParse,shareParse,type Data} from '../../store'
import {ids} from '../../model'
import {onRoster} from './roster'
import {publicItinerary} from '../../sanitize'
export const dynamic='force-dynamic'

async function fingerprintOf(text:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return Array.from(new Uint8Array(bytes)).map(b=>b.toString(16).padStart(2,'0')).join('')
}
const send=(obj:unknown,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'private, no-store','X-App-Version':APP_VERSION}})
const seatsOf=(s:Data)=>ids.map(i=>({index:i,name:s.rows.find(x=>x.id==='m'+i)?.title||('旅伴 '+'ABC'[i]),occupied:Boolean(s.users[i])}))

function safeEqual(a:string,b:string){
 if(!a||!b||a.length!==b.length)return false
 let diff=0
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i)
 return diff===0
}

async function handle(req:Request){
 try{
 const url=new URL(req.url)
 const values=url.searchParams.getAll('share')
 if(values.length&&(values.length!==1||!values[0].trim()))return send({shareInvalid:true},403)
 const shareParam=values[0]?.trim()||''
 const user=req.headers.get("oai-authenticated-user-id")||(process.env.NODE_ENV==='development'&&!shareParam?'preview':'')
 const post=req.method==='POST'
 if(post&&!user)return send({error:'請先登入旅伴帳號再進行操作'},401)
 if(post&&(!req.headers.get('content-type')?.startsWith('application/json')||req.headers.get('sec-fetch-site')==='cross-site'))return send({},403)
 if(post&&shareParam)return send({error:'公開唯讀連結僅供瀏覽，不可進行編輯或認領席位。',readOnly:true,shareMode:true},403)
 const clientVersion=req.headers.get('x-app-version')?.trim()
 if(post&&clientVersion&&clientVersion!==APP_VERSION){
  return send({error:'手帳已更新為 v'+APP_VERSION+'，請先重新載入頁面後再儲存。',staleClient:true,serverVersion:APP_VERSION},409)
 }

 const rawBody=post?await req.json().catch(()=>null):null
 const claimReq=post?claimParse.safeParse(rawBody):null
 const shareReq=post&&!claimReq?.success?shareParse.safeParse(rawBody):null
 const action=post&&!claimReq?.success&&!shareReq?.success?parse.safeParse(rawBody):null
 if(post&&!claimReq?.success&&!shareReq?.success&&!action?.success)return send({error:'請檢查輸入格式'},400)

 const actor=user&&!shareParam?await fingerprintOf('tabi27:'+user):''
 const digest=action?.success?await fingerprintOf(actor+JSON.stringify(action.data)):''
 if(action?.success&&action.data.actor&&action.data.actor!==actor)return send({error:'旅伴身分已變更'},403)
 const db=env.DB
 for(let attempt=0;attempt<6;attempt++){
  const current=await db.prepare('SELECT rev, content FROM journal WHERE id=1').first<{rev:number,content:string}>()
  const base=current?.rev??0
  const parsed:Partial<Data>|null=current?JSON.parse(current.content):null
  const s:Data=parsed?{...parsed,users:Array.isArray(parsed.users)?parsed.users:[],rows:Array.isArray(parsed.rows)?parsed.rows:[],ops:Array.isArray(parsed.ops)?parsed.ops:[],log:Array.isArray(parsed.log)?parsed.log:[]}:init()

  if(!post&&shareParam){
   if(!s.shareToken||!safeEqual(shareParam,s.shareToken)){
    return send({error:'此公開唯讀連結已失效或已撤銷，請向旅伴索取最新連結。',shareInvalid:true},403)
   }
   if(base>0&&url.searchParams.get('since')===String(base))return new Response(null,{status:204,headers:{'Cache-Control':'private, no-store'}})
   return send({rows:publicItinerary(s.rows),log:[],rev:base,me:-1,readOnly:true,shareMode:true})
  }

  if(!user)return send({error:'請先登入'},401)

  if(!(process.env.NODE_ENV==='development'&&user==='preview')&&
     !await onRoster(req.headers.get('oai-authenticated-user-email')||'',(env as {TABI_ROSTER_SHA256?:string}).TABI_ROSTER_SHA256)){
   return send({error:'請使用三位旅伴的指定帳號登入。',notMember:true},403)
  }

  // Release only the specific former A binding approved by the owner on 2026-12-14.
  // Keep all row IDs, author indices, ledger entries and other seat bindings intact.
  if(current&&!s.retiredSeatAReleased&&s.users[0]?.length===36){
   const fingerprint=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s.users[0]))
   const hex=Array.from(new Uint8Array(fingerprint),byte=>byte.toString(16).padStart(2,'0')).join('')
   if(hex===(env as {TABI_RETIRED_A_SHA256?:string}).TABI_RETIRED_A_SHA256){
    s.users[0]=''
    s.retiredSeatAReleased=true
    await db.prepare('UPDATE journal SET content=?,rev=rev+1 WHERE id=1 AND rev=?').bind(JSON.stringify(s),base).run()
    continue
   }
  }

  let me=s.users.slice(0,3).indexOf(user)
  const fullView=(rev:number)=>({actor,version:APP_VERSION,ack:action?.success&&s.ops.includes(action.data.op)?action.data.op:undefined,rows:s.rows,log:s.log,rev,me,shareEnabled:Boolean(s.shareToken),shareToken:s.shareToken||''})

  if(me===-1){
   const seats=seatsOf(s)
   const openCount=seats.filter(x=>!x.occupied).length
   if(claimReq?.success){
    if(openCount===0)return send({error:'三個旅伴席位皆已認領。如需更換裝置或帳號，請聯絡手帳管理者協助。',full:true,seats},403)
    const slot=claimReq.data.claim
    if(s.users[slot])return send({error:'此旅伴席位剛被其他帳號認領，請改選其他空席或聯絡管理者。',unclaimed:true,seats},409)
    while(s.users.length<=slot)s.users.push('')
    s.users[slot]=user
    const memberName=seats[slot]?.name||('旅伴 '+'ABC'[slot])
    s.log=[{by:slot,at:Date.now(),label:'認領席位 · '+memberName},...s.log].slice(0,100)
    me=slot
   }else if(openCount===0){
    return send({error:'三個旅伴席位皆已認領。如需更換裝置或帳號，請聯絡手帳管理者協助。',full:true,seats},403)
   }else if(post){
    return send({error:'請先確認並認領旅伴席位再進行修改。',unclaimed:true,seats},403)
   }else{
    if(base>0&&url.searchParams.get('since')===String(base))return new Response(null,{status:204,headers:{'Cache-Control':'private, no-store'}})
    return send({rows:publicItinerary(s.rows),log:[],rev:base,me:-1,unclaimed:true,seats,readOnly:true})
   }
  }else if(claimReq?.success){
   return send({error:'此帳號已認領旅伴席位，不可重複認領。'},403)
  }

  if(!post){
   if(base>0&&req.headers.get('X-Trip-Actor')===actor&&url.searchParams.get('since')===String(base))return new Response(null,{status:204,headers:{'Cache-Control':'private, no-store'}})
   return send(fullView(base))
  }

  if(shareReq?.success){
   if(s.ops.includes(shareReq.data.op))return send(fullView(base))
   if(shareReq.data.shareAction==='rotate'){
    s.shareToken=crypto.randomUUID().replaceAll('-','')
    s.log=[{by:me,at:Date.now(),label:'更新公開唯讀連結'},...s.log].slice(0,100)
   }else{
    s.shareToken=''
    s.log=[{by:me,at:Date.now(),label:'撤銷公開唯讀連結'},...s.log].slice(0,100)
   }
   s.ops=[...s.ops.slice(-499),shareReq.data.op]
  }else if(action?.success){
   if(s.ops.includes(action.data.op)){
    if(s.receipts?.[action.data.op]&&s.receipts[action.data.op]!==digest)return send({error:'這個操作代號已用於不同內容'},409)
    return send(fullView(base))
   }
   const code=update(s,me,base,action.data)
   if(code!==200)return send(fullView(base),code)
   const receipts={...s.receipts,[action.data.op]:digest}
   s.receipts=Object.fromEntries(s.ops.filter(id=>receipts[id]).map(id=>[id,receipts[id]]))
  }

  const res=current?await db.prepare("UPDATE journal SET content=?,rev=rev+1 WHERE id=1 AND rev=?").bind(JSON.stringify(s),base).run():await db.prepare("INSERT OR IGNORE INTO journal(id,rev,content) VALUES(1,1,?)").bind(JSON.stringify(s)).run()
  if(res.meta.changes)return send(fullView(base+1))
 }
 return send({error:'稍後重試'},503)
 }catch(err){
  const msg=err instanceof Error?err.message:String(err)
  console.error('[api/trip] unhandled error:',err)
  return send({error:'伺服器處理失敗：'+msg},500)
 }
}
export const GET=handle
export const POST=handle
