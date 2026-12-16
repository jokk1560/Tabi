import {useEffect,useState} from 'react'
import {Clock3,Star} from 'lucide-react'
import type {Row} from './model'
import {oldSeat,seatResults,stamp,type SeatNote} from './foodRecords'
import {mealTitles} from './geo'
export function RecordView({item}:{item:Row}){
 const [now,tick]=useState(()=>Date.now())
 const s=item.seatNote
 useEffect(()=>{
  if(!s)return
  const h=setInterval(()=>tick(Date.now()),30000)
  return ()=>clearInterval(h)
 },[s])
 return <section className="foodRecord">
  <div><span><Star/>Tabelog</span>{item.tScore&&item.scoredAt?<b>{item.tScore.toFixed(2)} <small>手動記錄 · {stamp(item.scoredAt)}</small></b>:<small>尚未記錄評分</small>}</div>
  <div><span><Clock3/>3 人空位</span>{s?<b>{oldSeat(item,now)?'需重新確認':seatResults[s.result]}<small>1/{14+s.day} {s.time} · 手動查詢 {stamp(s.at)}{oldSeat(item,now)?'，當時'+seatResults[s.result]:''}</small></b>:<small>未查證</small>}</div>
  {item.foodMemo&&<p><b>旅伴食記</b>{item.foodMemo}</p>}
  <small>日本時間 · 非即時資料，空位紀錄不代表已訂位。</small>
 </section>
}
export function RecordEditor({item,patch}:{item:Row,patch:(p:Partial<Row>)=>void}){
 const seat=item.seatNote
 const [time,setTime]=useState(seat?.time||item.time||['08:00','12:00','18:00'][item.slot??2]||'18:00')
 const [ownTime,own]=useState(!!seat)
 const target=ownTime?time:item.time||['08:00','12:00','18:00'][item.slot??2]
 function mark(result:SeatNote['result']){
  if(!target)return
  patch({seatNote:{party:3,result,day:item.day,time:target,at:Date.now()}})
 }
 return <details className="recordEdit"><summary>評分、旅伴食記與 3 人空位</summary>
 <div>
 {item.tabelog?<label>Tabelog 評分（手動）<input type="number" min="1" max="5" step="0.01" inputMode="decimal" placeholder="1.00 到 5.00" value={item.tScore??''} onChange={e=>patch({tScore:e.target.value?Number(e.target.value):undefined,scoredAt:e.target.value?Date.now():undefined})}/></label>:<small>可先填寫自己的食記，貼上 Tabelog 店家網址後可記錄評分。</small>}
 <label>旅伴食記<textarea maxLength={320} rows={2} placeholder="寫下自己的心得，請勿轉貼站外評論" value={item.foodMemo||''} onChange={e=>patch({foodMemo:e.target.value||undefined})}/></label>
 <label>1/{14+item.day} {item.kind==='meal'?mealTitles[item.slot!]:''} · 3 人用餐時間（日本）<input type="time" value={target} onChange={e=>{own(true);setTime(e.target.value)}}/></label>
 <small>僅在查過空位後點選結果。這會記錄現在時間，15 分鐘後標為需重新確認，不會代訂。</small>
 <div className="seatNoteBtns">{(['available','full','call'] as const).map((v,i)=><button type="button" key={v} disabled={!target} aria-pressed={seat?.result===v&&seat.day===item.day&&seat.time===target} onClick={()=>mark(v)}>{['查到有位','查到客滿','需洽店家'][i]}</button>)}</div>
 {seat&&<small role="status">已記錄 1/{14+seat.day} {seat.time} · {seatResults[seat.result]}。要更換查詢時段，請重新選擇查詢結果。</small>}
 </div></details>
}
