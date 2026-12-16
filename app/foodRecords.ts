import type {Row} from './model'
export type SeatNote={day:number,time:string,party:3,result:'available'|'full'|'call',at:number}
export const seatResults={available:'曾查到空位',full:'查詢時無位',call:'需洽店家'} as const
export function stamp(ts:number){
 return new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ts)
}
export function oldSeat(r:Row,now:number){
 const s=r.seatNote
 if(!s)return false
 const dining=Date.parse('2027-01-'+(14+s.day)+'T'+s.time+':00+09:00')
 return s.day!==r.day||!!r.time&&r.time!==s.time||now<s.at||now-s.at>=15*60000||!Number.isFinite(dining)||dining<=now
}
export function validFood(r:Row,now=Date.now()){
 if(r.tScore!==undefined&&(!r.tabelog||!r.scoredAt||r.tScore<1||r.tScore>5||!Number.isFinite(r.tScore)||Math.abs(Math.round(r.tScore*100)-r.tScore*100)>1e-6))return false
 if(r.scoredAt&&(!r.tScore||r.scoredAt>now+300000))return false
 if(r.seatNote&&(!r.seatNote.at||r.seatNote.at>now+300000||r.seatNote.party!==3))return false
 return true
}

// Offer a labelled score in text intentionally pasted by a member. Never infer
// one from stars, dates or prices, and never keep the source text or comments.
export function scoreHint(raw:string){
 if(raw.length>5000)return
 const matches=[...raw.normalize('NFKC').matchAll(/^\s*(?:食べログ|Tabelog)\s*(?:評分|评分|評価|点数|score)?\s*[:★]?\s*([1-5]\.\d{1,2})\s*(?:点|分|\/5)?\s*$/gim)]
 if(matches.length===1&&+matches[0][1]<=5)return Number(matches[0][1])
}
