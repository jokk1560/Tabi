import {useState} from 'react'
import {TrainFront} from 'lucide-react'
import {row,type Row} from './model'
export function Ride({day,names,ride,disabled,submit}:{day:number,names:string[],ride?:Row,disabled:boolean,submit:(r:Row)=>void}){
 const [draft,set]=useState<Row>()
 const changed=draft&&draft.v!==(ride?.v??0)
 return <section className="panel rideBlock">
 <div className="rideTop"><div><h3><TrainFront/>三人共用下一班車 · 1/{14+day}</h3>
 {ride?<><strong>{ride.time}　{ride.title}</strong><p>{ride.note}</p><small>{names[ride.by??0]} 更新 · 日本時間，請核對站內資訊</small></>:<small>填入班次與集合點，三人都看得到。</small>}</div>
 {!draft&&<button className="outline" disabled={disabled} onClick={()=>set(ride||row('ride','ride_'+day,'',day))}>{ride?'更新班次':'設定班次'}</button>}</div>
 {draft&&<form onSubmit={e=>{e.preventDefault();if(changed||disabled||!draft.title.trim())return;submit({...draft,title:draft.title.trim()});set(undefined)}}>
 <label>發車時間（日本）<input required type="time" value={draft.time||''} onChange={e=>set({...draft,time:e.target.value})}/></label>
 <label>車站與方向<input required maxLength={64} placeholder="新宿 → 河口湖" value={draft.title} onChange={e=>set({...draft,title:e.target.value})}/></label>
 <label>月台或集合點<input maxLength={80} placeholder="例：南口閘門前" value={draft.note||''} onChange={e=>set({...draft,note:e.target.value})}/></label>
 {changed&&<p role="alert">旅伴已更新班次，請取消後再編輯。</p>}
 <div className="inline"><button type="button" className="ink" onClick={()=>set(undefined)}>取消</button><button className="primary" disabled={disabled||changed||!draft.title.trim()}>同步給旅伴</button></div></form>}
 </section>
}
