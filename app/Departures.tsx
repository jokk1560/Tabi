import {SaveMemo} from './RailMemo'
import {ToeiLive} from './ToeiLive'
import {useEffect,useState,useMemo} from 'react'
import {clock,arrival,lastStatus,transfersOf,runType,dateAt,jstNow,weekend,type Tables,type Trip} from './railClock'
import {cityRailUrl,type Leg} from './transit'
const cache=new Map<string,Promise<Trip[][]>>()
function read(line:string){
 if(!cache.has(line))cache.set(line,fetch('/rail18/'+(line==='m'?'branch':line)+".json",{signal:AbortSignal.timeout(10000)}).then(async r=>{
 if(!r.ok)throw Error()
 const a=await r.json() as Trip[][]
 if(!Array.isArray(a)||a.length!==2)throw Error()
 return a
 }).catch(e=>{cache.delete(line);throw e}))
 return cache.get(line)!
}
import {compare,modes,walkNote,shareTrain,timeAt,type Mode,type Option} from './compare'
import type {tripSearch} from './tripRail'
import {Copy,Check,Clock3,Footprints} from 'lucide-react'
import type {ReactNode} from 'react'
type Settings={date:string,time:string,buffer:number,change:number,setDate:(x:string)=>void,setTime:(x:string)=>void,setBuffer:(x:number)=>void,setChange:(x:number)=>void}
type Props={seat:number,luggage:boolean,paths:Leg[][],mode:Mode,choose:(x:Mode)=>void,input:Settings,trip?:ReturnType<typeof tripSearch>,offline:boolean,fallback:(legs:Leg[])=>ReactNode}
const duration=(n:number)=>n>=60?Math.floor(n/60)+' 小時 '+n%60+' 分':n+' 分'
function Summary({row,at}:{row:Option,at:number}){
 const {path,legs,est,end,transfers}=row
 return <span className="compareNumbers"><strong>{path?timeAt(end,at)+' 到':'約 '+est.totalMinHigh+' 分'}</strong>
 <span>{!est.stops?'步行':transfers?transfers+' 次轉乘':'免換車'}</span><span>{est.complex?'車資待查':'約 ¥'+est.icMin}</span>
 <small>{legs.map(l=>l.walk?'步行':l.from.title).join(' → ')}</small></span>
}
export function Departures({paths,seat,luggage,mode,choose,input,trip,offline,fallback}:Props){
 const {date,time,buffer,change,setDate,setTime,setBuffer,setChange}=input
 const [now,tick]=useState(jstNow),[tables,load]=useState<Tables>(),[retry,again]=useState(0)
 const [copied,copyId]=useState('')
 const [cutoff,skip]=useState(0)
 const lines=[...new Set(paths.flat().filter(l=>!l.walk).map(l=>l.from.line))].join(',')
 useEffect(()=>{
  const update=()=>tick(jstNow())
  const id=setInterval(update,10000)
  document.addEventListener('visibilitychange',update)
  return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',update)}
 },[])
 useEffect(()=>{
  let live=true
  if(!lines)return
  Promise.allSettled(lines.split(',').map(async l=>[l,await read(l)] as const)).then(results=>{
   if(live)load(Object.fromEntries(results.flatMap(r=>r.status==='fulfilled'?[r.value]:[])))
  })
  return ()=>{live=false}
 },[lines,retry])
 const at=date?Date.parse(date+'T'+time+'Z')/60000:now
 const valid=Number.isFinite(at)&&(!date||(date>='2026-01-01'&&date<='2027-12-31'))
 const access=trip?.walkIn||0
 const reserve=access+buffer
 const [requested,request]=useState<string|undefined>()
 const [overnight,tomorrow]=useState(false)
 const onDay=trip&&(date||dateAt(now))===trip.tripDate
 const conflict=onDay&&trip?.target&&(trip.overnight||trip.time&&trip.target<Date.parse(trip.tripDate+'T'+trip.time+'Z')/60000)
 const planned=onDay&&!conflict?trip?.target:undefined
 const limit=requested??(planned?clock(planned):'')
 const target=valid&&limit?Date.parse(dateAt(at)+'T'+limit+'Z')/60000+(overnight?1440:0):undefined
 const tooFar=target!==undefined&&target-at>1440
 const deadline=target&&!tooFar?target-(trip?.walkOut||0):undefined
 const ranked=useMemo(()=>valid&&tables?compare(paths,tables,at,reserve,change,cutoff,deadline):null,[paths,tables,valid,at,reserve,change,cutoff,deadline])
 if(!lines)return <div className="advice"><b><Footprints size={16}/> 這兩站可步行轉乘</b><p>{paths[0][0].from.name} → {paths[0][0].to.name}，約 5–9 分鐘，無需搭車。請依站內指標前往。</p></div>
 const partial=!!tables&&lines.split(',').some(l=>!tables[l])
 const selected=ranked?.[modes.indexOf(mode)]
 const {path,legs,board,est}=selected||{}
 const active=legs?.filter(l=>!l.walk).map(l=>l.from.line)||[]
 const toei=active.some(l=>'AISE'.includes(l)),metro=active.some(l=>!'AISE'.includes(l))
 const fmt=(t:number)=>timeAt(t,at)
 const first=path?.[0]
 const wait=first?first.start-at:0
 const out=first&&board?first.start-reserve-board.parts[0].walk:undefined
 const groups=new Map<string,Mode[]>()
 ranked?.forEach((r,i)=>groups.set(r.signature,[...(groups.get(r.signature)||[]),modes[i]]))
 const showTime=(manual:boolean)=>{skip(0);setDate(manual?dateAt(now):'');setTime(clock(now))}
 const showPaths=board&&path?[path,...board.options.filter(p=>p!==path)].slice(0,3):[]
 const spent=selected?selected.end-at:0
 const latest=board?.lastInTime
 const leave=latest&&board?latest[0].start-reserve-board.parts[0].walk:null
 const margin=target&&selected?.scheduled?target-selected.end-(trip?.walkOut||0):undefined
 async function copy(text:string,key:string){
  try{await navigator.clipboard.writeText(text);copyId(key);setTimeout(()=>copyId(''),2000)}catch{window.prompt('請複製這班的搭車資訊',text)}
 }
 return <section className="trainSearch">
 <div className="depHead"><strong><Clock3 size={15}/> 日本時間</strong><span>{date||dateAt(now)} {time&&date?time:clock(now)}</span>
 <button type="button" className="ink" onClick={()=>showTime(!date)}>{date?'回到現在':'指定出發時間'}</button></div>
 {date&&<div className="depOptions"><input type="date" aria-label="出發日期" min="2026-01-01" max="2027-12-31" value={date} onChange={e=>{skip(0);setDate(e.target.value)}}/><input type="time" aria-label="出發時間" value={time} onChange={e=>{skip(0);setTime(e.target.value||'08:00')}}/></div>}
 <div className="depOptions">
 <label>進站預留<select value={buffer} onChange={e=>{skip(0);setBuffer(+e.target.value)}}>{[0,3,5,10,15].map(n=><option key={n} value={n}>{n} 分</option>)}</select></label>
 <label>轉乘預留<select value={change} onChange={e=>{skip(0);setChange(+e.target.value)}}>{[5,8,12,15].map(n=><option key={n} value={n}>{n} 分</option>)}</select></label>
 </div>
 {luggage&&<small>{paths.some(p=>p.some(l=>l.walk))?'這次仍須步行轉乘。':'已排除路網中標明的地面及跨站轉乘。'}未核實電梯或無障礙動線，建議轉乘留 12 分以上。</small>}
 {cutoff>at+access+buffer&&<p className="skipNotice">只看 {fmt(cutoff)} 起發車 <button className="ink" onClick={()=>skip(0)}>取消篩選</button></p>}
 {partial&&<p className="advice">部分班表無法載入，優先比較已載入的路線。<button className="ink" onClick={()=>{load(undefined);again(retry+1)}}>重試</button></p>}
 {!valid?<p>請選 2026 或 2027 年的有效日期。</p>:!selected||!legs||!est||!ranked?<p>正在比對表定班次…</p>:<>
 {offline&&<small className="warn19">離線中 · 僅供參考，無即時列車動態</small>}
 <div className="compareMeta">候選 {paths.length} 條 · {path?'表定到站，含候車':'估時不含候車'} · 成人 IC 估價</div>
 {mode==='最省錢'&&est.complex&&<small>可搭班次皆缺可靠票價，暫以到站時間排序。</small>}
 <div className="compare19">{Array.from(groups,([key,labels])=>{
  const r=ranked[modes.indexOf(labels[0])]
  const same=groups.size===1
  return <button type="button" className="choice19" key={key} aria-pressed={labels.includes(mode)} onClick={()=>choose(labels.includes(mode)?mode:labels[0])}>
   <span className="choiceTag">{same?'四種偏好結果相同':labels.join(' · ')}</span>
   <Summary row={r} at={at}/>
  </button>
 })}</div>
 {!ranked[2].est.complex&&!ranked[3].est.complex&&ranked[2].scheduled&&ranked[3].scheduled&&ranked[2].est.icMin>ranked[3].est.icMin&&<p className="savings19">選最省錢，三人估省 ¥{3*(ranked[2].est.icMin-ranked[3].est.icMin)}{ranked[3].end>ranked[2].end?'，比最省時晚 '+(ranked[3].end-ranked[2].end)+' 分到':'，抵達時間相同'}。</p>}
 {conflict&&<p className="warn19">下一站時間早於前一站結束時間，請確認行程日期與順序。</p>}
 {board&&path&&<details className="deadline19" open={!!planned} key={planned||'custom'}>
 <summary>最晚幾點出門？{leave!=null?'　'+fmt(leave)+' 前':''}</summary>
 <div className="depOptions"><label>希望{trip?.walkOut?'抵達目的地':'到站'}<input aria-label="希望抵達時間" type="time" value={limit} onChange={e=>request(e.target.value)}/></label>
 <label className="luggage19"><input type="checkbox" checked={overnight} onChange={e=>tomorrow(e.target.checked)}/>隔日</label>
 {limit&&<button className="ink" onClick={()=>{request('');tomorrow(false)}}>清除時間</button>}</div>
 {!target?<small>填入日本時間，回推這條路線的最晚出發時間。</small>:tooFar?<p>請將出發時間調至希望抵達前 24 小時內。</p>:target<at?<p>抵達時間早於出發時間，跨日請勾選隔日。</p>:latest&&leave!=null?<><p>這條路線最晚 {fmt(leave)} 出發，搭 {fmt(latest[0].start)} 往 {latest[0].dest} 的車，{fmt(arrival(latest,board.tail))} 到站。</p>
 <small>已扣進站、轉乘及已知步行預留。表定極限，建議提前一班。</small>
 <button className="ink" onClick={()=>copy(shareTrain(legs,board,latest,buffer,access,trip?.walkOut),'latest')}>{copied==='latest'?'已複製':'複製最晚這班'}</button></>:<p>依目前條件，這條路線無法準時到達，請提早出發或改查最省時。</p>}
 </details>}
 {margin!==undefined&&!tooFar&&target!>=at&&<p className={margin<5?'warn19':'savings19'}>{planned===target?'下個行程':'希望抵達'} {fmt(target!)} · {margin<0?'預計遲到 '+duration(-margin):'預計剩 '+duration(margin)}{trip?.walkOut?'（含下車後步行粗估）':'（另留出站時間）'}</p>}
 {board&&first&&path?<div className="depart">
 {board.following&&<p className="warn19">{board.final?lastStatus(board,at):'本營運日查無可銜接班次'}，改列 {dateAt(first.start)} 首批班次。</p>}
 <small>{weekend(first.start-180)?'週末／假日':'平日'}班表 · {date?'指定時間起算':'現在起算'} · 到站共 {duration(spent)}</small>
 <h3>{date?fmt(first.start)+' 發車':wait===0?'本分鐘發車，可能已開':duration(wait)+'後發車'}</h3>
 {out!==undefined&&<p className={out-at<=1?'tight19':''}>{out<=at?'現在就要出發，若未準備好可改搭下一班':fmt(out)+' 前出發'+(date?'':' · 還有 '+duration(out-at))}（含預留）</p>}
 <div className="depHead"><b>{board.parts[0].l.from.name} → {first.dest} 方向</b><button className="ink" onClick={()=>skip(first.start+1)}>錯過這班</button></div>
 {legs[0].walk&&<small>先從 {legs[0].from.name} 步行至 {legs[0].to.name}，已留 9 分。</small>}
 {mode==='最省時'&&first.start>board.options[0][0].start&&<p>這班較晚開，沿途可比先開的車更早抵達。</p>}
 {showPaths.map((runs,i)=>{
 const id=selected.signature+'-'+runs[0].start+'-'+runs[0].number
 return <details key={id} open={i===0}><summary>{i===0?'推薦':'備選'}　{fmt(runs[0].start)} → {fmt(arrival(runs,board.tail))}</summary>
 {runs.map((t,k)=>{
 const l=board.parts[k].l,prev=legs[legs.indexOf(l)-1],gap=k?t.start-runs[k-1].end:0
 return <div className="depLeg" key={k} style={{borderColor:l.from.color}}>
 {t.through?<b>同車續乘，無需下車</b>:k>0&&<small className={gap<=board.parts[k].walk+1?'tight19':''}>{prev?.walk?walkNote(prev)+' · ':''}轉乘間隔 {gap} 分，含預留 {board.parts[k].walk} 分{gap<=board.parts[k].walk+1?'，銜接偏緊':''}</small>}
 <b>{fmt(t.start)}　{l.from.code} {l.from.name} · {l.from.title}</b>
 <span>{runType(t.type)} 往 {t.dest} · {t.stops?.length||l.via.length} 站</span>
 <span>{fmt(t.end)}　{l.to.code} {l.to.name}{runs[k+1]?.through?' 續乘':' 下車'}</span>
 {t.stops&&t.stops.length>1&&<details className="stops19"><summary>下一站 {t.stops[0]} · 看停靠站</summary>{t.stops.join(' → ')}</details>}
 </div>})}
 {board.tail>0&&<p>再步行約 5–9 分至 {legs.at(-1)!.to.name}，已計入抵達時間。</p>}
 <div className="depHead"><small>{transfersOf(runs)} 次轉乘 · {arrival(runs,board.tail)-runs[0].start} 分</small>
 {seat>=0&&<SaveMemo seat={seat} departure={runs[0].start} text={shareTrain(legs,board,runs,buffer,access,trip?.walkOut)} summary={legs[0].from.name+' → '+legs.at(-1)!.to.name}/>}
 <button className="ink" onClick={()=>copy(shareTrain(legs,board,runs,buffer,access,trip?.walkOut),id)}>{copied===id?<Check/>:<Copy/>}{copied===id?'已複製':'複製這班'}</button></div>
 </details>})}
 {!date&&!offline&&board.parts.map(({l},i)=>path[i].start-now<120&&'AISE'.includes(l.from.line)?<ToeiLive key={i} line={l.from.line} train={path[i]}/>:null)}
 {board.penultimate&&board.final&&board.final[0].start-at<=45&&<p>想留一班備援，可搭倒數第二班 {fmt(board.penultimate[0].start)}。</p>}
 {board.final&&<p className={!board.following&&board.options.length===1?'warn19':''}>{lastStatus(board,at)}　{fmt(board.final[0].start)} 發 → {fmt(arrival(board.final,board.tail))} 到{!board.following&&board.options.length===1?' · 錯過後本線無替代班次，請查其他路線。':''}</p>}
 <small>班次依時刻表推算，未計延誤、停駛或臨時改點。跨站步行至少預留 9 分，部分指定席車次除外。</small>
 </div>:<><p>無可用班次，以下為路網估算。最省時以估計車程比較。</p>{fallback(legs)}</>}
 <details className="price19"><summary>{est.complex?'跨業者或長時間轉乘 · 車資待查':'IC 每人約 ¥'+est.icMin+' · 三人約 ¥'+est.icMin*3}</summary>
 <p>{est.operators.join(' ＋ ')}{!est.complex&&' · 紙票每人約 ¥'+est.ticketMin+'。'}{!est.complex&&est.transferDiscount?'已假設符合跨業者轉乘折扣 ¥70。':''}{est.complex?' · 請至官方查詢，未列入車資比較。':''}</p>
 <small>僅比較列出的東京地鐵候選，優先選擇本營運日的班次。綜合建議兼顧到站時間、換車及步行，最省時看表定最早到站，最省錢依成人單程 IC 里程級距估算。出閘、共用路段、套票及特殊計費可能不同，請以實際扣款為準。</small>
 <a href="/rail18/sources19.txt" target="_blank" rel="noreferrer">里程與票價資料來源</a></details>
 {!offline&&<>
 <div className="depLinks">{metro&&<a href="https://www.tokyometro.jp/index.html" target="_blank" rel="noreferrer">Metro 運行資訊</a>}{metro&&<a target="_blank" rel="noreferrer" href="https://www.tokyometro.jp/mobiledevice/smartphone/my/howto01.html">Metro 列車位置查法</a>}{toei&&<a href="https://www.kotsu.metro.tokyo.jp/subway/schedule/" target="_blank" rel="noreferrer">都營運行資訊</a>}<a target="_blank" rel="noreferrer" href={cityRailUrl(legs[0].from.name,legs.at(-1)!.to.name)}>Yahoo! 查現時班次</a></div>
 <small>2026/12/15 匯入 · <a href="https://github.com/nagix/mini-tokyo-3d" target="_blank" rel="noreferrer">Mini Tokyo 3D</a>／ODPT 時刻資料</small>
 </>}
 </>}
 </section>
}
