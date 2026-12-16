"use client"
import {RailMemo} from './RailMemo'
import {Departures} from './Departures'
import {journey} from './legs'
import {tripSearch} from './tripRail'
import {modes,type Mode} from './compare'
import {useState,useMemo} from "react"
import {ArrowUpDown,TrainFront,Footprints,Map,Search,Ticket,Navigation,Copy,Check,ChevronDown,MapPin,LocateFixed,Clock3} from 'lucide-react'
import {station,matches,codes,routeCandidates,estimateRoute,legMinutes,operatorLabel,metroHome,networkMap,publicTransit,cityRailUrl,type Leg} from './transit'
import {RailDirectory} from './RailDirectory'
import {locate} from './geo'
import type {Row} from './model'
const frequent=['新宿','澀谷','淺草','銀座','上野','東京','秋葉原','國立競技場','六本木','池袋','押上','築地']
function Route({legs}:{legs:Leg[]}){
 const [copied,done]=useState(false)
 const est=estimateRoute(legs)
 const describe=(l:Leg)=>{
  const [lo,hi]=legMinutes(l)
  if(l.walk&&l.from.name===l.to.name)return l.from.name+'：出閘後經地面前往'+l.to.title+'，預留步行時間。'
  return l.walk?'從 '+l.from.name+' 依指標步行轉乘至 '+l.to.name+'（約 '+lo+'–'+hi+' 分）':l.from.name+' '+l.from.code+' 搭 '+l.from.title+'，往 '+l.toward+'（下一站 '+l.via[0].name+'），搭 '+l.via.length+' 站（約 '+lo+'–'+hi+' 分）到 '+l.to.name+' '+l.to.code
 }
 async function copy(){
  const header='路網估計約 '+est.totalMinLow+'–'+est.totalMinHigh+' 分，不含候車'
  const text=header+'\n'+legs.map(describe).join('\n')
  try{await navigator.clipboard.writeText(text);done(true);setTimeout(()=>done(false),1800)}catch{window.prompt('複製搭車步驟',text)}
 }
 return <div className="routeResult">
 <div className="heading"><b>{est.transfers===0&&est.walkTransfers===0?'免換車':est.transfers===0?'步行轉乘':'轉乘 '+est.transfers+' 次'}{est.stops?' · 共 '+est.stops+' 站':''}</b><button type="button" onClick={copy} className="ink">{copied?<Check/>:<Copy/>}{copied?'已複製':'複製步驟'}</button></div>
 <div className="routeEstimates">
  <span><Clock3/><b>預估約 {est.totalMinLow}–{est.totalMinHigh} 分</b><small>乘車 {est.rideMinLow}–{est.rideMinHigh} 分{est.transferMinHigh>0?`＋轉乘 ${est.transferMinLow}–${est.transferMinHigh} 分`:''}（不含候車）</small></span>
  {est.complex?<span>車資待查</span>:<span><Ticket/><b>預估 IC 約 ¥{est.icMin}{est.icMin===est.icMax?'':`–¥${est.icMax}`}</b><small>車票約 ¥{est.ticketMin}{est.ticketMin===est.ticketMax?'':`–¥${est.ticketMax}`}{est.transferDiscount?` · 已含 Metro＋都營轉乘折 ¥${est.transferDiscount}`:''}</small></span>}
 </div>

 {legs.map((l,i)=>{
  const [lo,hi]=legMinutes(l)
  const prevTrain=i>0&&!legs[i-1].walk&&!l.walk
  return <div key={i}>
   {prevTrain&&<div className="walkStep"><Footprints/>站內轉乘（{l.from.name}），預估步行約 3–5 分。</div>}
   {l.walk?<div className="walkStep"><Footprints/>{l.from.name===l.to.name?l.from.name+'：出閘後經地面前往'+l.to.title:l.from.name+' 至 '+l.to.name+'：依指標步行轉乘'}，約 {lo}–{hi} 分。</div>:
   <div className="lineLeg" style={{borderColor:l.from.color}}>
   <span className="trainCode" style={{borderColor:l.from.color}}>{l.from.code}</span>
   <div><b><span lang="ja">{l.from.name}</span>　{l.from.title} <small className="opTag">{operatorLabel(l.from.line)}</small></b>
   <p>往 <strong lang="ja">{l.toward}</strong> 方向 · 約 {lo}–{hi} 分</p>
   <details><summary>{l.via.length} 站 · 下一站 {l.via[0].name} <ChevronDown/></summary>
   <div className="viaList">{l.via.map(v=><span key={v.idx}>{v.code}　{v.name}</span>)}</div></details></div>
   <span className="trainCode" style={{borderColor:l.to.color}}>{l.to.code}</span><b>{l.to.name}　{legs[i+1]?'下車轉乘':'下車'}</b>
   </div>}
  </div>
 })}
 <small>時間依停靠站數、票價依里程估算（不含候車與延誤），請以「官方票價與轉乘」及月台公告為準。</small>
 </div>
}
export function Metro({departNow,seat=-1,origin,stops=[],initial,day=0,offline=false}:{departNow?:number,seat?:number,origin?:Row,stops?:Row[],initial?:Row,day?:number,offline?:boolean}){
 const trip=useMemo(()=>origin&&initial?tripSearch(origin,initial,day,departNow):undefined,[origin,initial,day,departNow])
 const [mode,setMode]=useState<Mode>('綜合建議')
 const [date,setDate]=useState(trip?.date||''),[time,setTime]=useState(trip?.time||'08:00')
 const [buffer,setBuffer]=useState(5),[change,setChange]=useState(5)
 const [linked,link]=useState(!!trip)
 const [luggage,carry]=useState(false)
 const [city,setCity]=useState(false)
 const [from,A]=useState(trip?.left[0]?.name||''),[to,B]=useState(trip?.right[0]?.name||(trip?'':initial?.place?.startsWith('http')?initial.title:initial?.place||initial?.title||''))
 const [fromTarget,FT]=useState<Row|undefined>(undefined),[toTarget,T]=useState<Row|undefined>(trip?undefined:initial)
 const [here,H]=useState(false),[focus,F]=useState(trip?.left[0]?1:0),[sent,S]=useState(!!(trip?.left[0]&&trip.right[0]))
 const items=matches(focus===0?from:to)
 const a=station(from),b=station(to),paths=useMemo(()=>!city&&sent&&a&&b&&a!==b?routeCandidates(a,b,luggage):[],[sent,city,a,b,luggage])
 const input={date,time,buffer,change,setDate,setTime,setBuffer,setChange}
 const active=linked&&trip?{...trip,walkIn:trip.left[0]?.name===a?trip.walkIn:0,walkOut:trip.right[0]?.name===b?trip.walkOut:0}:undefined
 const originParam=fromTarget?locate(fromTarget)?.join(',')||from:from
 const destParam=toTarget?locate(toTarget)?.join(',')||to:to
 const toCoords=toTarget?locate(toTarget):undefined
 const cityPlannerUsesMap=!from.trim()||!!fromTarget||!!toTarget
 const cityPlannerUrl=cityPlannerUsesMap?publicTransit(originParam,destParam):cityRailUrl(from,to)
 function pick(v:string,i=focus,x?:Row){
  if(x||!v)link(false);if(!i){A(v);FT(x);H(!v)}else {B(v);T(x)}
  F(i===0?1:0);S((i?!!from.trim()||here:true)&&!!(i?v.trim():to.trim()))
 }
 function field(i:number){
  const label=i?'到哪裡':'從哪裡出發',raw=i?to:from
  return <label className={'stationInput '+(i?'destination':'')}><span>{i?'到':'從'}</span>
  <input aria-label={label} type="search" autoComplete="off" maxLength={150} placeholder={i?'車站或目的地':offline?'出發站':here?'目前位置（Google Maps）':'出發站，留空用目前位置'} value={raw} onFocus={e=>{F(i);e.target.select()}} onChange={e=>{F(i);link(false);if(i){T(undefined);B(e.target.value)}else {FT(undefined);A(e.target.value);H(false)};S(false)}}/></label>
 }
 return <div className="phoneSheet metroSheet">
 <h2>東京交通</h2>
 {seat>=0&&<RailMemo key={seat} seat={seat} offline={offline}/>}
 <div className="seg railModes" aria-label="查詢範圍">{['地鐵全線','JR・私鐵・機場'].map((label,i)=><button type="button" aria-pressed={city===!!i} key={label} onClick={()=>{setCity(!!i);S(false)}}>{label}</button>)}</div>
 <form onSubmit={e=>{e.preventDefault();S(true);if(!to.trim())F(1)}}>
 <div className="stations">{field(0)}{field(1)}
 <button type="button" className="switch" aria-label="交換起點與終點" onClick={()=>{link(false);A(to);B(from);FT(toTarget);T(fromTarget);H(false);S(!!from.trim()&&!!to.trim())}}><ArrowUpDown/></button></div>
 {active&&!city&&<div className="tripHint"><b>{origin?.title} → {initial?.title}</b><small>{!a||!b?'請手選缺少的地鐵站 · ':''}{date?date===active.date&&time===active.time?(active.useNow?'現在出發 · ':'上一站結束後 · ')+time:'指定出發時間 · '+time:'現在出發'}</small>
 {(active.walkIn>0||active.walkOut>0)&&<small>鄰近車站依直線距離選取。{active.walkIn>0?'起點距站 '+active.left[0].metres+' m，另抓 '+active.walkIn+' 分。':''}{active.walkOut>0?'下車後距目的地 '+active.right[0].metres+' m，另抓 '+active.walkOut+' 分。':''}請核對步行路線。</small>}</div>}
 {!sent&&<><div className="pickCaption"><span>{focus?'選擇目的地':'選擇出發站'} · 支援站名和站號</span>{!focus&&!offline&&<button type="button" className="ink" onClick={()=>pick('',0)}><LocateFixed/>目前位置</button>}</div>
 <div className="stationChips">{(items.length?items:city?['新宿','東京','品川','羽田機場第3航廈','成田機場第1航廈','成田機場第2、3航廈','鎌倉','江之島','河口湖']:frequent).map(x=><button type="button" key={x} onClick={()=>pick(x)}>{x}{items.length>0&&<small>{codes(x)}</small>}</button>)}</div>
 {stops.length>0&&<><div className="pickCaption">1/{14+day} 行程目的地</div><div className="stationChips">{stops.map(x=><button type="button" key={x.id} onClick={()=>pick(x.place&&!x.place.startsWith('http')?x.place:x.title,1,x)}><MapPin/>{x.title}</button>)}</div></>}
 </>}
 {!city&&<RailDirectory target={focus?'選擇目的地':'選擇出發站'} onPick={name=>pick(name)}/>}
 {!city&&<label className="luggage19"><input type="checkbox" checked={luggage} onChange={e=>{carry(e.target.checked);if(e.target.checked)setChange(c=>Math.max(c,12))}}/>帶行李 · 優先避開地面與跨站轉乘</label>}
 {!city&&<div className="seg priorities" aria-label="地鐵路線偏好">{modes.map(s=><button type="button" key={s} aria-pressed={mode===s} onClick={()=>setMode(s)}>{s}</button>)}</div>}
 <div className="railActions">
 {city&&!offline&&to.trim()?<a className="primary" href={cityPlannerUrl} target="_blank" rel="noreferrer"><Navigation/>{cityPlannerUsesMap?'在 Google Maps 查路線':'在 Yahoo! 查班次'}</a>:<button className="primary" type="submit"><Search/>查路線</button>}</div></form>
 <div aria-live="polite">{sent&&(!to.trim()?<p className="advice">請先輸入目的地。</p>:city?<p className="advice">{offline?'跨路網班次需連線，可切到「地鐵全線」離線查詢。':from?'可用下方連結比較出發時間、轉乘及票價。':'請用 Google Maps 從目前位置規劃，或輸入出發站。'}</p>:a&&a===b?<p className="advice">{active?'兩地選到同一站，建議查看步行路線。':'起點和終點是同一站。'}</p>:paths.length?<Departures key={a+'|'+b} paths={paths} seat={seat} luggage={luggage} mode={mode} choose={setMode} input={input} trip={active} offline={offline} fallback={legs=><Route legs={legs}/>}/>:
 !b&&(toTarget||to.trim())?<div className="advice">
  <p>「{toTarget?.title||to}」不是東京 Metro／都營地鐵車站名稱{toCoords?`（已鎖定座標 ${toCoords.join(', ')}，可直接用 Google Maps 規劃公車／步行／JR 轉乘）`:'，離線地鐵圖表無法直接定位'}。</p>
  <button type="button" className="ink" onClick={()=>{F(1);B('');T(undefined);S(false)}}>改選最近地鐵站</button>
 </div>:
 <p className="advice">{offline?(!a?'「'+from+'」非東京地鐵站名；離線查詢僅限東京 Metro 與都營 13 線。':'離線查詢限東京地鐵，請填入兩個地鐵車站。'):!from.trim()?'在 Google Maps 開啟後，將以目前位置查詢到「'+(toTarget?.title||to)+'」的大眾運輸路線。':'這段路可能涉及 JR、私鐵或步行。請用 Google Maps 查詢，或改填兩個地鐵站名。'}</p>)}</div>
 {!offline&&<>{!!from.trim()&&!!to.trim()&&(!city&&sent&&(!a||!b))&&<a className="primary railOnline" href={cityRailUrl(from,to)} target="_blank" rel="noreferrer"><TrainFront/>在 Yahoo! 乘換案內查全路網</a>}{!!to.trim()&&!(city&&cityPlannerUsesMap)&&<a className="outline railOnline" href={active&&!city&&origin&&initial?journey(origin,initial).url.replace('travelmode=transit',a===b?'travelmode=walking':'travelmode=transit'):publicTransit(originParam,destParam)} target="_blank" rel="noreferrer"><Navigation/>{active&&!city?'Google Maps 查行程兩地路線':'Google Maps 查班次與轉乘（已預填起訖）'}</a>}
 <div className="railLinks"><a href={metroHome} target="_blank" rel="noreferrer"><Ticket/>官方票價與轉乘</a><a href={networkMap} target="_blank" rel="noreferrer"><Map/>東京地鐵全圖</a><a href="https://www.jreast.co.jp/TC/info/map_a4ol.pdf" target="_blank" rel="noreferrer">JR 首都圈路線圖</a></div></>}
 <small className="subnote">全線選站包含東京 Metro 9 線、都營 4 線及丸之內線方南町支線。{!offline&&'JR、私鐵及機場班次請切換查詢範圍。'}</small>
 </div>
}
