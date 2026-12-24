import {useState,useMemo} from 'react'
import {MapPin,Navigation,Route,LockKeyhole,Clock3} from 'lucide-react'
import type {Row} from './model'
import {locate} from './geo'
import {finish,segments,stay,suggest} from './plannerCore'
export function StayChoices({item,change}:{item:Row,change:(x:Partial<Row>)=>void}){
 const s=stay(item)
 if(!s)return null
 return <div className="stayChoices"><small>{s[0]}建議 {s[1]}–{s[2]} 分鐘 · {item.time?'點選帶入結束時間':'先填開始時間'}</small>
 {item.time&&<div>{Array.from(new Set([s[1],Math.round((s[1]+s[2])/30)*15,s[2]])).map(n=><button type="button" key={n} onClick={()=>change(finish(item.time!,n))}>{n} 分</button>)}</div>}</div>
}
const km=(n:number)=>n<1?Math.round(n*1000)+' m':n.toFixed(2)+' km'
export function Planner({rows,locked,readonly,apply,edit,mark}:{rows:Row[],locked:boolean,readonly:boolean,apply:(r:Row[])=>void,edit:(r:Row)=>void,mark:()=>void}){
 const [panel,set]=useState(''),[more,expand]=useState(false)
 const stops=rows.filter(x=>locate(x)),missing=rows.filter(x=>!locate(x))
 const links=segments(stops)
 const plan=useMemo(()=>panel==='sort'?suggest(rows):null,[panel,rows])
 function toggle(k:string){set(panel===k?'':k)}
 if(!rows.length)return null
 return <section className="planner">
 <div className="planBar">
 {links.length===1&&!missing.length?<a href={links[0].url} target="_blank" rel="noreferrer"><Navigation/>當日導航</a>:<button aria-expanded={panel==='nav'} onClick={()=>{expand(false);toggle('nav')}}><Navigation/>當日導航</button>}
 <button aria-expanded={more} onClick={()=>{expand(!more);set('')}}><Route/>規劃工具</button>
 </div>
 {more&&<div className="planBar">
 <button aria-expanded={panel==='sort'} onClick={()=>toggle('sort')}><Route/>順路規劃</button>
 <button aria-expanded={panel==='stay'} onClick={()=>toggle('stay')}><Clock3/>停留建議</button>
 </div>}
 {panel&&<div className="planBody">
 {panel==='nav'&&<><b>依目前順序導航 · 已定位 {stops.length}/{rows.length}</b>
 {links.length>1&&<p>每段最多五站，抵達後請開下一段。</p>}
 {links.map(({start,end,url},i)=><a key={i} href={url} target="_blank" rel="noreferrer"><Navigation/>{links.length>1?'第 '+(i+1)+' 段 · ':''}{start===end?'導航到 '+stops[start].title:stops.slice(start,end+1).map(x=>x.title).join(' → ')}</a>)}
 {links.length>0&&<small>在 Google 地圖選擇交通方式。搭車可從行程間的交通列逐段查詢。</small>}</>}
 {panel==='stay'&&<><b>停留時間參考</b><p>按活動類型估算，不含交通和排隊。點選項目可設定時段。</p>
 {rows.map(x=>{const s=stay(x);return <button className="stayRow" key={x.id} disabled={readonly} onClick={()=>edit(x)}><span>{x.title}</span><strong>{s?s[1]+'–'+s[2]+' 分':'依實際安排'}</strong></button>})}</>}
 {plan&&<><b>{plan.changed?'建議順序 · 直線距離縮短約 '+km(plan.before-plan.after):stops.length<3?'至少需要三個已定位地點':'目前沒有更短的可調整順序'}</b>
 <p>比較相鄰已定位點的直線距離，不含實際道路或車程。起點、交通、住宿、餐點、已定案、有時段、手填交通兩端及未定位項目維持原位。</p>
 {plan.changed&&<strong>{km(plan.before)} → {km(plan.after)}</strong>}
 <ol>{plan.list.map((x,i)=><li key={x.id} className={x.id!==rows[i].id?'different':''}>{x.id!==rows[i].id?<><del>{rows[i].title}</del> → </>:null}{x.title} {plan.fixed.has(x.id)&&<LockKeyhole aria-label="保留位置"/>}</li>)}</ol>
 {plan.changed&&!readonly&&<button className="primary" disabled={locked||rows.length>200} onClick={()=>{apply(plan.list);set('')}}>套用並同步順序</button>}</>}
 {panel!=='stay'&&missing.length>0&&<><small>未納入路線　{missing.map(x=>x.title).join('、')}</small>{!readonly&&<button className="ink" onClick={mark}><MapPin/>補標地點</button>}</>}
 <button className="ink" onClick={()=>set('')}>收合</button>
 </div>}
 </section>
}
