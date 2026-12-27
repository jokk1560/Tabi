import {MAX_PHOTO_DATA_CHARS,MAX_WALL_PHOTOS,MAX_WALL_TOTAL_CHARS,PRESET_STAMP_IDS,computeWallQuota,validatePhotoDataUrl} from './stamps'
import {restaurantURL,restaurantKey,foodRow} from './dining'
import {validFood} from './foodRecords'
import {timeError} from './schedule'
import {mealStates} from './geo'
import {z} from 'zod'
import {fixed,seed,validParts,convert,type Row,type Book,states,cats} from './model'
const member=z.number().int().min(0).max(2)
const money=z.number().int().positive().max(100000000)
const id=z.string().regex(/^[A-Za-z0-9_-]{1,90}$/)
const clockTime=z.string().regex(/^$|^(?:[01]\d|2[0-3]):[0-5]\d$/).optional()
const checked=z.number().int().positive().safe()
const seatNote=z.object({party:z.literal(3),result:z.enum(['available','full','call']),day:z.number().int().min(0).max(7),time:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),at:checked})
const schema=z.object({id,tScore:z.number().min(1).max(5).optional(),scoredAt:checked.optional(),foodMemo:z.string().max(320).optional(),seatNote:seatNote.optional(),tabelog:z.string().min(1).max(150).refine(url=>restaurantURL(url)===url).optional(),skipped:z.boolean().optional(),due:z.string().date().optional(),missing:z.string().trim().max(120).optional(),favorite:z.boolean().optional(),rank:z.number().int().min(0).max(9999).optional(),legMin:z.number().int().min(1).max(1440).optional(),legFrom:z.string().max(9000).optional(),kind:z.enum(['stamp','stamp_mark','photo','ride','day','meal','event','idea','task','member','comment','vote','expense','transfer','config']),title:z.string().trim().min(1).max(100),day:z.number().int().min(0).max(7),v:z.number().int().nonnegative(),cat:z.string().max(20).optional(),note:z.string().max(1200).optional(),place:z.string().max(500).optional(),fromPlace:z.string().max(500).optional(),fromLat:z.number().min(-85).max(85).optional(),fromLng:z.number().min(-180).max(180).optional(),lat:z.number().min(-85).max(85).optional(),lng:z.number().min(-180).max(180).optional(),slot:member.optional(),backup:z.string().max(180).optional(),time:clockTime,endTime:clockTime,endsNextDay:z.boolean().optional(),member:member.optional(),parent:id.optional(),state:z.string().max(12).optional(),done:z.boolean().optional(),amount:money.optional(),cur:z.enum(['JPY','TWD']).optional(),twd:money.optional(),rate:z.string().regex(/^$|^0?\.\d{1,6}$|^1(?:\.0{1,6})?$/).optional(),parts:z.array(z.number().int().min(0).max(100000000)).length(3).optional(),shares:z.array(member).min(1).max(3).optional(),date:z.string().regex(/^20\d\d-\d\d-\d\d$/).refine(v=>{const[y,m,d]=v.split('-').map(Number);const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d}).optional(),removed:z.boolean().optional(),photoData:z.string().max(MAX_PHOTO_DATA_CHARS).optional(),photoBytes:z.number().int().positive().max(MAX_PHOTO_DATA_CHARS).optional(),photoW:z.number().int().positive().max(2048).optional(),photoH:z.number().int().positive().max(2048).optional()})
export const parse=z.object({actor:z.string().max(64).optional(),requires:z.array(z.string().uuid()).max(500).optional(),op:z.string().uuid(),purpose:z.enum(['order','restore']).optional(),baseRev:z.number().int().nonnegative().optional(),rows:z.array(schema).min(1).max(200)})
export const claimParse=z.object({claim:member})
export const shareParse=z.object({op:z.string().uuid(),shareAction:z.enum(['rotate','revoke'])})
export type Data={users:string[],rows:Row[],ops:string[],log:Book['log'],receipts?:Record<string,string>,shareToken?:string,retiredSeatAReleased?:boolean}
export function init():Data{return {users:[],rows:seed(),ops:[],log:[]}}
export function update(s:Data,u:number,version:number,input:z.infer<typeof parse>){
 if(!Array.isArray(s.ops))s.ops=[]
 if(!Array.isArray(s.log))s.log=[]
 if(!Array.isArray(s.rows))s.rows=[]
 if(!Array.isArray(s.users))s.users=[]
 if(s.ops.includes(input.op))return 200
 if(input.requires?.some(op=>!s.ops.includes(op)))return 409
 if(input.baseRev!==undefined&&input.baseRev!==version)return 409
 if(input.purpose==='restore'&&(input.baseRev===undefined||!input.rows.length))return 400
 const out=[...s.rows],now=Date.now()
 for(const x of input.rows){
 const k=out.findIndex(y=>x.id===y.id),old=out[k]
 if((old?.v??0)!==x.v||old&&old.kind!==x.kind)return 409
 if(input.purpose==='restore'&&(!old||old.by!==u||old.removed||x.removed||!['event','meal'].includes(old.kind)))return 409
 if(x.skipped&&(!old||!['meal','event'].includes(x.kind)||fixed(x)||fixed(old)))return 400
 if(old?.skipped&&x.skipped===undefined)return 409
 if(old?.parts&&!input.actor&&!x.parts)return 409
 if(!validParts(x))return 400
 if((x.tabelog||x.tScore||x.foodMemo||x.seatNote||x.scoredAt)&&!foodRow(x))return 400
 if(!validFood(x,now))return 400
 if(old?.tabelog&&!x.tabelog&&!input.actor)return 409
 if(!old&&x.kind==='idea'&&foodRow(x)&&x.lat!=null&&x.lng!=null&&out.some(y=>
   y.kind==='idea'&&foodRow(y)&&!y.done&&!y.removed&&y.lat===x.lat&&y.lng===x.lng&&y.title===x.title))return 409
 if(timeError(x))return 400
 if((x.lat===undefined)!==(x.lng===undefined))return 400
 if((x.fromLat===undefined)!==(x.fromLng===undefined))return 400
 if(x.kind==='meal'&&(x.slot===undefined||!mealStates.includes(x.state!)||x.cat!=='餐飲'))return 400
 if(x.kind==='day'&&(x.id!=='day'+x.day||x.title.length>8||x.removed))return 400
 if(x.kind==='ride'&&(x.id!=='ride_'+x.day||!x.time||x.removed||x.title.length>64||(x.note||'').length>80))return 400
 if(x.kind!=='photo'&&[x.photoData,x.photoBytes,x.photoW,x.photoH].some(v=>v!==undefined))return 400
 if(x.kind==='stamp'&&(x.member!==u||old&&old.member!==u))return 403
 if(!old&&x.kind!=='stamp_mark'&&x.kind!=='ride'&&x.kind!=='day'&&x.kind!=='vote'&&x.kind!=='config'&&!/^u[0-9a-f-]{36}$/.test(x.id))return 400
 if(x.kind==='member'&&(!old||old.member!==x.member||x.removed||x.title.length>12))return 400
 if(x.kind==='config'&&(x.id!=='config'||x.removed))return 400
 if(['event','idea'].includes(x.kind)&&(!cats.includes(x.cat!)||!states.includes(x.state!)))return 400
 if(x.kind==='task'&&!['優先核對','行程決策','行前準備'].includes(x.cat!))return 400
 if(x.kind==='vote'||x.kind==='comment'){
 const target=out.find(y=>y.id===x.parent&&['idea','event','meal'].includes(y.kind)&&!y.removed)
 if(!target||old&&old.parent!==x.parent)return 409
 if(x.member!==u||old&&old.member!==u)return 403
 if(x.kind==='vote'&&(x.id!=='vote_'+x.parent+'_'+u||target.kind!=='idea'||target.done))return 409
 }
 if(['expense','transfer'].includes(x.kind)){
 if(x.member===undefined||!x.amount||!x.cur||!x.date||!x.shares||new Set(x.shares).size!==x.shares.length)return 400
 if(x.cur==='TWD'&&(!x.twd||x.amount!==x.twd))return 400
 if(x.cur==='JPY'&&x.rate&&(!x.twd||convert(x.amount,x.rate)!==x.twd))return 400
 if(x.cur==='JPY'&&!x.rate&&x.twd!==undefined&&x.twd<1)return 400
 if(x.kind==='transfer'&&(x.cur!=='TWD'||!x.twd||x.amount!==x.twd||x.shares.length!==1||x.shares.includes(x.member)))return 400
 }
 if(x.kind==='stamp_mark'){
 if(x.member!==u||old&&old.member!==u)return 403
 if(!x.parent||x.id!=='mark_'+x.parent+'_'+u||old&&old.parent!==x.parent)return 400
 const hasStamp=PRESET_STAMP_IDS.has(x.parent)||out.some(y=>y.id===x.parent&&y.kind==='stamp'&&!y.removed)
 if(!hasStamp)return 409
 }
 if(x.kind==='photo'){
 if(x.member!==u||old&&old.member!==u)return 403
 if(x.parent&&!PRESET_STAMP_IDS.has(x.parent)&&!out.some(y=>y.id===x.parent&&y.kind==='stamp'&&!y.removed))return 409
 if(x.removed){
  if(!old)return 400
 }else{
  if(!x.date)return 400
  const check=validatePhotoDataUrl(x.photoData)
  if(!check.ok)return 400
 }
 }
 let next:Row={...x,...(old&&x.fromPlace===undefined&&x.fromLat===undefined&&x.fromLng===undefined?{fromPlace:old.fromPlace,fromLat:old.fromLat,fromLng:old.fromLng}:{}),seq:old?.seq??(old&&['event','meal'].includes(x.kind)?0:version+1),v:x.v+1,when:now,by:u}

 if(x.kind==='photo'){
  if(x.removed){
   next={...next,photoData:undefined,photoBytes:undefined,photoW:undefined,photoH:undefined}
  }else{
   const check=validatePhotoDataUrl(x.photoData)
   if(check.ok)next={...next,photoBytes:check.bytes}
  }
 }
 if(k===-1)out.push(next);else out[k]=next
 }
 if(input.rows.some(r=>r.kind==='photo'&&!r.removed)){
  const quota=computeWallQuota(out)
  if(quota.count>MAX_WALL_PHOTOS||quota.totalChars>MAX_WALL_TOTAL_CHARS)return 413
 }
 const proposals=out.filter(x=>x.kind==='idea'&&!x.done&&!x.removed&&x.tabelog)
 if(new Set(proposals.map(x=>restaurantKey(x.tabelog))).size!==proposals.length)return 409
 const meals=out.filter(y=>y.kind==='meal'&&!y.removed)
 if(new Set(meals.map(y=>y.day+'-'+y.slot)).size!==meals.length)return 409
 const bills=out.filter(y=>y.kind==='expense'&&y.parent&&!y.removed)
 if(new Set(bills.map(y=>y.parent)).size!==bills.length)return 409
 const x=input.rows[0],old=s.rows.find(y=>y.id===x.id)
 const label=input.purpose==='restore'?'復原行程變更 · 1/'+(14+x.day)+' · '+input.rows.length+' 項':!!old?.skipped!==!!x.skipped?(x.skipped?'略過 · ':'恢復 · ')+x.title:input.purpose==='order'?'調整順序 · 1/'+(14+x.day)+' · '+input.rows.length+' 項':input.baseRev!==undefined?'延誤調整 · 1/'+(14+x.day)+' · '+input.rows.length+' 個時段':(x.removed?'移除':old?.removed?'還原':x.kind==='day'&&input.rows.length>1?'對調行程 '+(14+x.day)+' 日與 '+(14+input.rows[1].day)+' 日':x.kind==='vote'?(x.done?'投票 '+x.state:'收回投票'):(x.kind==='idea'&&x.done?'採納':x.kind==='task'&&x.done?'完成':old?'更新':'新增'))+' · '+(x.kind==='meal'?'1/'+(14+x.day)+' '+['早餐','午餐','晚餐'][x.slot!]+' ':'')+x.title+(x.twd?' NT$'+x.twd:x.kind==='expense'&&x.cur==='JPY'&&x.amount?' ¥'+x.amount+'（待補台幣）':'')
 if(new Set(out.filter(x=>x.kind==='member').map(x=>x.title)).size!==3)return 400
 s.log=[{by:u,at:now,label},...s.log].slice(0,100)
 s.rows=out;s.ops=[...s.ops.slice(-499),input.op]
 return 200
}
