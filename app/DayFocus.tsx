"use client"
import {mapUrl} from './geo'
import {Wallet,ChevronDown,SkipForward,ListOrdered,Navigation,TrainFront} from 'lucide-react'
import {useState} from 'react'
import {ChevronRight,ClipboardCheck,Compass,LockKeyhole,TimerReset} from 'lucide-react'
import type {Row} from './model'
import {checkItems,dayStops,delayPlan,fixed,focusAt,hm,mins} from './focus'
import {timeLabel} from './schedule'
import {getDepartureStatus} from './fuji'

const date=(day:number)=>'1/'+(day+14)
const jp=(ts:number)=>new Date(ts+32400000).toISOString().slice(11,16)
type Base={rows:Row[],day:number,now:number,locked:boolean,editTime:(x:Row)=>void}
function Unscheduled({list,locked,editTime}:{list:Row[],locked:boolean,editTime:Base['editTime']}){
 if(!list.length)return null
 return <details className="focusUnset" >
  <summary>待排時間 · {list.length} 項</summary>
  {list.map(x=><button key={x.id} disabled={locked} onClick={()=>editTime(x)}><span>{x.title}</span><b>設定時間</b></button>)}
 </details>
}
export function DayFocus({rows,day,now,locked,editTime,open,see,select,place,offline,syncedAt,bill,canBill,skip,rail,showDay}:Base&{
 showDay?:()=>void,
 rail:(to:Row,from?:Row,now?:number)=>void,
 bill:(x?:Row)=>void,canBill:boolean,skip:(x:Row)=>void,
 open:(s:string)=>void,see:(x:Row)=>void,select:(d:number)=>void,place:string,offline:boolean,syncedAt:number
}){
 const actual=getDepartureStatus(now).tripDayIndex
 const today=actual===day
 const [expand,toggle]=useState<boolean|null>(null)
 const [sample,change]=useState('09:00')
 const expanded=expand??today
 const at=today?jp(now):sample
 const minute=mins(at||'09:00')
 const {current,next,previous,untimed,remaining,departure,leg,left}=focusAt(rows,day,minute)
 function entry(x:Row,active=false){
  const remain=left(x)
  return <button className={'focusStop '+(active?'atStop':'nextStop')} key={x.id} onClick={()=>see(x)}>
   <span><small>{active?'現在':'下一站'}　{timeLabel(x)}</small><b>{x.title}</b>
   {fixed(x)&&<small><LockKeyhole/>固定 · {x.state}</small>}
   {x.place&&!/^https?:/i.test(x.place)&&<small>{x.place}</small>}</span>
   <strong>{active?(remain?'剩 '+remain+' 分':'開始'):'還有 '+remaining+' 分'}<ChevronRight/></strong>
  </button>
 }
 const active=current.at(-1)
 const dismiss=active||next
 const linked=active?.kind==='meal'&&rows.some(r=>r.kind==='expense'&&!r.removed&&r.parent===active.id)
 const billName=linked?'查看這筆帳':'記一筆'
 const tomorrow=day<7?dayStops(rows,day+1).timed[0]:undefined
 const stay=rows.find(x=>x.kind==='event'&&x.cat==='住宿'&&x.day===day&&!x.removed&&!x.skipped&&!/退房/.test(x.title))
 const when=departure!==null?(departure<0?'需提前一天出發':departure<=minute?'建議現在出發':'建議 '+hm(departure)+' 出發'):''
 const lateBy=departure==null?0:minute-departure
 return <section className="focusDeck" aria-label="今日行動中心">
  <div className="nowTop">
   <button className="nowToggle" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
    <Compass/><span>{today?'今日模式':expanded?'預覽行程':'預覽今日模式'}{expanded?' · '+date(day)+' '+place:''}</span><ChevronDown/>
   </button>
   {actual>=0&&!today?<button className="toToday" onClick={()=>select(actual)}>回到今天</button>:expanded&&today?<small>日本 {at}</small>:null}
   {!expanded&&<button className="fastAction" disabled={!canBill} onClick={()=>bill(today?active:undefined)}><Wallet/>{today?billName:'記一筆'}</button>}
  </div>
  {expanded&&<div className="focusBody">
   {!today&&<div className="focusTop"><label>預覽日本時間<input aria-label="預覽日本時間" type="time" value={sample} onChange={e=>change(e.target.value||'09:00')}/></label></div>}
   {offline&&<small>離線資料{syncedAt?' · 上次同步 '+new Date(syncedAt+32400000).toISOString().slice(5,16).replace('T',' ')+'（日本時間）':''}</small>}
   {current.map(x=>entry(x,true))}
   {!current.length&&<small>{next?'移動中或自由時間':untimed.length?'還有行程未排時間，可在下方設定。':day===7?'回程日已無其他時段。':'今天沒有其他已排時段。'}</small>}
   {!current.length&&!next&&stay&&<button className="endCard" onClick={()=>see(stay)}>今晚住宿 · {stay.title}<ChevronRight/></button>}
   {!current.length&&!next&&day<7&&<button className="endCard" onClick={()=>select(day+1)}>{tomorrow?'明天首站 · '+tomorrow.time+' '+tomorrow.title:'查看明天的行程'}<ChevronRight/></button>}
   {next&&entry(next)}
   {next&&<div className={'tripDepart'+(lateBy>0?' hurry':'')}>
    <b>{when||'交通時間待確認'}</b>
    {departure!==null?<span>{lateBy>0?'比建議晚 '+lateBy+' 分':lateBy<0?-lateBy+' 分後':'現在'} · {leg}{leg?.includes('步行')?'':'，另留等車時間'}</span>:<span>{previous?'可查兩站之間的交通':'從目前位置出發'}</span>}
   </div>}
   <div className="liveActions" role="group" aria-label="快速處理">
    {next&&<a href={mapUrl(next,true)} target="_blank" rel="noreferrer" aria-label={'導航到下一站 '+next.title}><Navigation/>出發導航</a>}
    <button onClick={()=>next?rail(next,previous,today?Date.now():undefined):open('generalRail')} aria-label={next?'查交通到 '+next.title:'查交通路線'}><TrainFront/>查交通</button>
    <button disabled={!canBill} onClick={()=>bill(active)} aria-label={billName+(active?' · '+active.title:' · 新增支出')}><Wallet/>{billName}</button>
   </div>
   <div className={'focusLinks'+(lateBy>0?' urgentActions':'')}>
    <button onClick={()=>open('delay')}><TimerReset/>延誤試算</button>
    {dismiss&&!fixed(dismiss)&&<button disabled={locked} onClick={()=>skip(dismiss)} aria-label={(active?'略過這站':'略過下站')+' · '+dismiss.title}><SkipForward/>{active?'略過這站':'略過下站'}</button>}
    <button onClick={showDay} aria-controls="wholeDay"><ListOrdered/>完整行程<ChevronRight/></button>
   </div>
   {!next&&!current.length&&<Unscheduled list={untimed} locked={locked} editTime={editTime}/>}
  </div>}
 </section>
}
export function DelaySheet({rows,day,now,locked,editTime,rev,apply,close,offline}:Base&{
 rev:number,apply:(changes:Row[],base:number)=>void,close:()=>void,offline:boolean
}){
 const {timed,untimed}=dayStops(rows,day)
 const index=getDepartureStatus(now).tripDayIndex
 const minute=index===day?mins(jp(now)):-1
 const past=index>day||getDepartureStatus(now).phase==='after'
 const options=timed.filter(x=>!fixed(x)&&(minute<0||mins(x.time!)>=minute||x.endTime&&(x.endsNextDay||mins(x.endTime)>minute)))
 const [id,pick]=useState(options[0]?.id||'')
 const [delay,set]=useState(30),[trim,shorten]=useState(false)
 const [base,refresh]=useState(rev)
 const [confirmation,confirm]=useState('')
 const stale=base!==rev
 const plan=delayPlan(rows,day,id,delay,minute,trim)
 const {changes,anchor,buffer,errors}=plan
 const key=JSON.stringify([base,id,delay,trim,changes.map(x=>[x.id,x.time,x.endTime])])
 const ready=confirmation===key
 const changed=changes.some(x=>{const prev=timed.find(y=>y.id===x.id)!;return x.time!==prev.time||x.endTime!==prev.endTime})
 const disabled=locked||stale||!!errors.length||!changed||changes.length>200||past
 const first=options.find(x=>x.id===id)
 return <div className="focusSheet">
  <h2>延誤試算</h2><p>{date(day)} · 日本時間 · 只預覽，尚未套用</p>
  {stale&&<div className="focusWarn" role="alert">旅伴已更新手帳，請重新試算。<button className="ink" onClick={()=>{pick(options[0]?.id||'');shorten(false);refresh(rev);confirm('')}}>重新試算</button></div>}
  {offline&&<p className="focusWarn">目前離線，恢復同步後才能套用。</p>}
  {options.length>0?<><label>從哪一站開始？
   <select value={first?id:''} onChange={e=>{pick(e.target.value);shorten(false);confirm('')}}>
    {!first&&<option value="">重新選擇起點</option>}
    {options.map(x=><option key={x.id} value={x.id}>{x.time}　{x.title}</option>)}
   </select></label>
   <div className="delayChoose">{[15,30,60].map(n=><button key={n} aria-label={'延後 '+n+' 分鐘'} aria-pressed={n===delay} onClick={()=>{set(n);shorten(false);confirm('')}}>+{n} 分</button>)}</div>
   <p>只順延至下一個固定行程前，已略過的站點不變。進行中的行程只延後結束時間，未排時間的項目保留原樣。</p>
   <div aria-live="polite">
    {changes.map(x=><div className="deltaLine" key={x.id}><b>{x.title}</b><span>{timeLabel(timed.find(y=>y.id===x.id)!)} → <strong>{timeLabel(x)}</strong></span></div>)}
    {anchor&&<div className="deltaLine"><b><LockKeyhole/>{anchor.title} · 固定不動</b><span>{timeLabel(anchor)}</span>
     {buffer&&<span className={buffer.after<15?'focusWarn':''}>緩衝 {buffer.before} → {buffer.after} 分鐘{buffer.known?'（已扣交通約 '+buffer.travel+' 分）':'（未含移動）'}{buffer.after>=0&&buffer.after<15?'，時間偏緊':''}</span>}</div>}
    {errors.map((e,i)=><p className="focusWarn" key={i}>{e}</p>)}
   </div>
   {plan.canTrim&&<label className="focusTrim"><input type="checkbox" checked={trim} onChange={e=>{shorten(e.target.checked);confirm('')}}/>縮短「{changes.at(-1)?.title}」停留 {plan.trimmed||-(buffer?.after||0)} 分鐘</label>}
   {!!errors.length&&first&&<button className="ink" disabled={locked} onClick={()=>editTime(first)}>回原行程調整時段</button>}
   {!changed&&changes.length>0&&<p>調整後與原時段相同，無需同步。</p>}
   {past&&<p>這一天已過，只能預覽。</p>}
   {ready&&!disabled&&<p role="status">即將同步 {changes.length} 個時段給三位旅伴，固定預訂不變。{buffer&&buffer.after<15?'下一個固定行程的緩衝不足 15 分鐘。':''}</p>}
   <div className="focusActions"><button className="outline" onClick={close}>取消</button>
    <button className="primary" disabled={disabled} onClick={()=>ready?apply(changes,base):confirm(key)}>{ready?'確認套用並同步':'檢查變更'}{changes.length>0?' · '+changes.length+' 項':''}</button>
   </div>
  </>:<p>尚無可順延的時段。已定案、預訂、交通與住宿維持原時刻，請先為其他行程設定時間。</p>}
  {timed.some(fixed)&&!anchor&&<details className="focusUnset"><summary>固定不動 · {timed.filter(fixed).length} 項</summary>{timed.filter(fixed).map(r=><p key={r.id}>{timeLabel(r)}　{r.title}</p>)}</details>}
  <Unscheduled list={untimed} locked={locked} editTime={editTime}/>
 </div>
}
export function CheckCenter({rows,me,names,today,edit,locked,complete,initial}:{
 initial?:string,
 rows:Row[],me:number,names:string[],today:string,locked:boolean,edit:(x:Row)=>void,complete:(x:Row)=>void
}){
 const list=checkItems(rows)
 const [filter,set]=useState(initial||'全部')
 const [verify,ask]=useState('')
 const late=(x:Row)=>!!x.due&&x.due<today
 const match:Record<string,(r:Row)=>boolean>={'全部':()=>true,'已訂待核':x=>x.kind==='event','我的':x=>x.member===me,'未指派':x=>x.member==null,'逾期':late,'有缺件':x=>!!x.missing}
 const shown=list.filter(match[filter])
 return <div className="focusSheet">
  <h2>行前確認中心</h2><p>待核預訂 {list.filter(x=>x.kind==='event').length} 筆 · 未完成待辦 {list.filter(x=>x.kind==='task').length} 項 · 逾期 {list.filter(late).length} 項</p>
  <div className="checkFilters">{Object.keys(match).map(s=><button key={s} aria-pressed={s===filter} onClick={()=>{ask('');set(s)}}>{s}</button>)}</div>
  {!shown.length&&<p>{list.length?'這個分類沒有待確認項目。':'所有預訂與待辦都已確認。'}</p>}
  {shown.map(x=>{
   const event=x.kind==='event',key=x.id+'-'+x.v
   return <div key={x.id} className="checkLine">
    <small>{event?date(x.day)+' · 已訂待核':x.cat}　{names[x.member!]||'未指派'} · <span className={late(x)?'focusLate':''}>{late(x)?'逾期 ':''}{x.due||'未設期限'}</span></small>
    <b>{x.title}</b>{x.missing&&<p>待補資料 · {x.missing}</p>}
    {verify===key?<><p>{event?'已核對預訂並將原行程改為「已定案」？':'將原待辦標為已完成？'}</p>
     <div><button className="ink" onClick={()=>ask('')}>返回</button><button disabled={locked} className="outline" onClick={()=>{complete(x);ask('')}}>確認{event?'定案':'完成'}</button></div></>:
     <div><button className="ink" disabled={locked} onClick={()=>edit(x)}>編輯原{event?'行程':'待辦'}<ChevronRight/></button><button className="outline" disabled={locked} onClick={()=>ask(key)}>{event?'已核對':'標為完成'}</button></div>}
   </div>
  })}
 </div>
}
