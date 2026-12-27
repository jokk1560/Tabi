import type {Row} from './model'

const ACCOMMODATION_RE=/飯店|酒店|旅館|民宿|旅社|住宿|入住|退房|villa|hotel|hostel|airbnb|ryokan|inn\b/i
const BOOKING_LABEL_RE=/(?:訂單|訂位|訂房|預約|確認|取票|保單|票號|憑證|序號|代碼|代號|PNR|Booking|Order|Conf(?:irmation)?|Ref(?:erence)?|Reservation|Voucher|Locator|E-ticket)(?:\s*(?:編號|號碼|代號|號|碼|No\.?|ID|#))?\s*[:：#\s]*[A-Z0-9][A-Z0-9-]{3,}/gi
const ID_DOC_RE=/(?:護照|身分證|身份證|駕照|居留證|台胞證|VJW|Passport|ID\s*(?:No\.?|Number|#)|Driver'?s?\s*License)(?:\s*(?:號碼|字號|編號|號|資料))?\s*[:：#\s]*[A-Z0-9][A-Z0-9-]{3,}/gi
const TW_ID_RE=/\b[A-Z][12]\d{8}\b/g
const PAYMENT_RE=/(?:信用卡|金融卡|卡號|末四碼|末4碼|有效期限|安全碼|CVV|CVC|銀行帳號|匯款帳號|轉帳帳號|帳戶|帳號|付款碼|條碼|PIN\s*碼?|大門密碼|門鎖密碼|入住密碼|Wi-?Fi\s*密碼)(?:\s*[:：#]?\s*[^\n。；，,;]{1,28})/gi
const CARD_DIGITS_RE=/(?<!\d)(?:\d{4}[-\s]?){3}\d{1,7}(?!\d)/g
const POSTAL_RE=/〒\s*\d{3}-?\d{4}/g
const JP_CHOME_RE=/\d{1,3}丁目\s*\d{1,4}(?:[-－番地號之]+\d{1,4})*(?:號|番|番地)?/g
const ROOM_ADDR_RE=/(?:門牌|房號|房間|棟|號樓|樓層)\s*[:：#]?\s*[A-Z0-9-]{1,10}/gi
const PHONE_RE=/(?:\+81|\+886|0\d{1,4})[-\s]\d{2,4}[-\s]\d{3,4}/g
const EMAIL_RE=/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
// Money written without a currency unit, e.g. 每人3000 / 一人 1,500 / 三人共9000 /
// 人均 2000 / 合計 1800, incl. full-width and Chinese numerals. The trailing
// negative lookahead keeps counts like 每人一張票 / 每人一份 intact.
const NUM='(?:[0-9０-９][0-9０-９,，.．]*|[零〇一二三四五六七八九十百千萬万兩两]+)'
const UNIT='(?:元|圓|円|塊錢|塊|日幣|日圓|日元|台幣|新台幣|JPY|TWD)'
const COUNT_AFTER='(?![張张個个份天晚人次號号站歲岁])'
const MONEY_RE=new RegExp([
 `(?:每人|一人|人均|每位|一位|合計|總共|總計|共計|門票|票價|餐費|費用|預算|價格|金額|售價|房價|車資|公帳|付款)\\s*[:：]?\\s*${NUM}\\s*${UNIT}?${COUNT_AFTER}`,
 `(?:[0-9０-９]+|[一二三四五六七八九十兩两]+)人\\s*共\\s*[:：]?\\s*${NUM}\\s*${UNIT}?${COUNT_AFTER}`,
 `(?:新台幣|台幣|日圓|日幣|日元|NT\\$?|JPY|TWD|[$¥￥＄])\\s*[:：]?\\s*${NUM}`,
 `${NUM}\\s*${UNIT}`,
].join('|'),'gi')

export function redactMoneyText(text:string):string{
 return text.replace(MONEY_RE,'[金額已隱藏]')
}

export function isAccommodationRow(x:Row):boolean{
 if(x.cat==='住宿')return true
 if(x.kind==='event'||x.kind==='idea'){
  return ACCOMMODATION_RE.test([x.title,x.place,x.note].filter(Boolean).join(' '))
 }
 return false
}

export function redactSensitiveText(text:string|undefined,opts?:{isAccommodation?:boolean}):string|undefined{
 if(!text)return text
 let out=text
  .replace(BOOKING_LABEL_RE,'[已隱藏編號]')
  .replace(ID_DOC_RE,'[已隱藏證件資訊]')
  .replace(TW_ID_RE,'[已隱藏證件]')
  .replace(PAYMENT_RE,'[已隱藏付款/密碼資訊]')
  .replace(CARD_DIGITS_RE,'[已隱藏卡號]')
  .replace(EMAIL_RE,'[已隱藏聯絡資訊]')
  .replace(PHONE_RE,'[已隱藏電話]')
  .replace(POSTAL_RE,'[已隱藏郵遞區號]')
  .replace(JP_CHOME_RE,'[已隱藏門牌]')
  .replace(ROOM_ADDR_RE,'[已隱藏門牌]')
 out=redactMoneyText(out)
 // Avoid false-positive match on ISO dates like 2027-01-14 (4 digits at start)
 out=out.replace(/(?<!\d)\b\d{1,3}-\d{1,4}-\d{1,4}\b/g,m=>{
  if(/^\d{4}-/.test(m))return m
  return '[已隱藏門牌]'
 })
 if(opts?.isAccommodation){
  out=out
   .replace(/(?:地址|門牌|房號|房間)\s*[:：#]\s*[^\n。；，,;]{1,48}/gi,'[已隱藏住宿地址]')
   .replace(/https?:\/\/\S+/gi,'[已隱藏住宿連結]')
   .replace(/\b\d{1,5}\s*(?:號|番地?|F|階)\b/gi,'[已隱藏門牌]')
 }
 return out
}

export function sanitizeRowsForPublic(rows:Row[]):Row[]{
 const visible=rows.filter(x=>!['stamp','stamp_mark','photo','ride'].includes(x.kind)&&!x.removed&&x.kind!=='task'&&x.kind!=='expense'&&x.kind!=='transfer')
 const accomIds=new Set(visible.filter(isAccommodationRow).map(x=>x.id))
 return visible.map(({due,missing,tabelog,tScore,scoredAt,foodMemo,seatNote,legFrom,legMin,photoData,photoBytes,photoW,photoH,...x})=>{
  const isAccom=accomIds.has(x.id)||(x.parent?accomIds.has(x.parent):false)
  if(x.kind==='config'){
   return {id:x.id,kind:x.kind,title:x.title,day:x.day,v:x.v}
  }
  if(x.kind==='member'){
   return {id:x.id,kind:x.kind,title:x.title,day:x.day,v:x.v,member:x.member}
  }
  if(x.kind==='comment'){
   return {
    ...x,
    title:redactSensitiveText(x.title,{isAccommodation:isAccom})??'',
    amount:undefined,
    twd:undefined,
    rate:undefined,
    cur:undefined
   }
  }
  const cleanTitle=redactSensitiveText(x.title,{isAccommodation:isAccom})??x.title
  const cleanNote=redactSensitiveText(x.note,{isAccommodation:isAccom})
  const cleanBackup=redactSensitiveText(x.backup,{isAccommodation:isAccom})
  const noMoney={...(x.kind==='event'?{member:undefined}:{}),amount:undefined,twd:undefined,rate:undefined,cur:undefined}
  if(isAccom){
   return {
    ...x,
    ...noMoney,
    title:cleanTitle,
    note:cleanNote,
    backup:cleanBackup,
    place:undefined,
    lat:undefined,
    lng:undefined,
    fromPlace:undefined,
    fromLat:undefined,
    fromLng:undefined
   }
  }
  const cleanPlace=redactSensitiveText(x.place)
  const placeRedacted=cleanPlace!==x.place
  const cleanFrom=redactSensitiveText(x.fromPlace)
  const fromRedacted=cleanFrom!==x.fromPlace
  return {
   ...x,
   ...noMoney,
   title:cleanTitle,
   note:cleanNote,
   backup:cleanBackup,
   place:cleanPlace,
   fromPlace:cleanFrom,
   ...(placeRedacted?{lat:undefined,lng:undefined}:{}),
   ...(fromRedacted?{fromLat:undefined,fromLng:undefined}:{})
  }
 })
}
// A bearer link gets only itinerary fields. Never serialize a source row wholesale.
export function publicItinerary(rows:Row[]):Row[]{
 const safe=(v?:string)=>redactSensitiveText(v)
   ?.replace(/https?:\/\/\S+/gi,'[連結已隱藏]')
 return sanitizeRowsForPublic(rows).filter(x=>!x.skipped&&['day','meal','event'].includes(x.kind)).map(x=>{
   const accommodation=isAccommodationRow(x)
   return {id:x.id,kind:x.kind,v:x.v,day:x.day,time:x.time,endTime:x.endTime,endsNextDay:x.endsNextDay,
    title:accommodation?'住宿安排':safe(x.title)||'行程',cat:x.cat,state:x.state,slot:x.slot,
    place:accommodation?undefined:safe(x.place),fromPlace:accommodation?undefined:safe(x.fromPlace),seq:x.seq,rank:x.rank}
 })
}
