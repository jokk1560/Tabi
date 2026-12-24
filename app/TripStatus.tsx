import {ClipboardCheck,MapPin,ListChecks,Wallet,ChevronRight} from 'lucide-react'
import {type tripStatus} from './tripQueue'
import {type Row} from './model'
import {timeLabel} from './schedule'
type Summary=ReturnType<typeof tripStatus>
export type StatusKind=keyof Summary
const labels=[
 ['reservations','待確認',ClipboardCheck],
 ['bills','待補台幣',Wallet],
 ['locations','未定位',MapPin],
 ['tasks','未完成待辦',ListChecks]
] as const
export function TripStatus({summary,open,syncedAt,offline}:{summary:Summary,open:(key:StatusKind)=>void,syncedAt:number,offline:boolean}){
 const entries=Object.values(summary).flat()
 const count=new Set(entries.map(x=>x.id)).size
 if(!count)return null
 const clock=syncedAt?new Date(syncedAt+32400000).toISOString():''
 return <section className="tripStatus" aria-label="全旅程待處理">
  <div><strong title="同一筆行程跨類別只算一次">全旅程待處理 · {count} 項</strong><small>{offline?'離線快取':'最近同步'}{clock?' · 日本 '+(offline?clock.slice(5,10).replace('-','/')+' ':'')+clock.slice(11,16):' · 尚無紀錄'}</small></div>
  <div className="statusRow">{labels.map(([key,name,Icon])=>{
   const n=summary[key].length
   return <button key={key} className={n?'hasWork':''} aria-label={name+' '+n+' 項'} onClick={()=>open(key)}>
    <span><Icon aria-hidden="true"/><b>{n}</b></span>{name}
   </button>
  })}</div>
 </section>
}
export function Outstanding({items,locations,edit,names}:{items:Row[],locations:boolean,edit:(x:Row)=>void,names:string[]}){
 return <div className="focusSheet outstanding">
  <h2>{locations?'未定位的行程':'待補台幣的支出'}</h2>
  <p>{items.length?locations?'點選行程補上地點或座標，已略過的站點不列入。':'點選支出開啟編輯，會自動帶入匯率換算台幣並列入結算。':locations?'所有行程都已定位。':'目前沒有待補的支出。'}</p>
  {items.map(x=><button className="lineItem" key={x.id} onClick={()=>edit(x)}>
   {locations?<MapPin/>:<Wallet/>}<span className="grow"><small>{locations?'1/'+(14+x.day)+' · '+(timeLabel(x)||'待排時間'):(x.date?.slice(5).replace('-','/')||'')+' · '+names[x.member!]+' 先付'}</small>
    <b>{x.title}</b>{locations&&x.state==='已訂待核'&&<small>預訂也待確認</small>}</span>{!locations&&<strong>¥{x.amount?.toLocaleString()}</strong>}<ChevronRight/>
  </button>)}
 </div>
}
