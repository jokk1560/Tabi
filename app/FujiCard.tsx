"use client"
import {useEffect,useState,useRef} from "react"
import {Mountain,Sun,CloudRain,ExternalLink,RefreshCw,AlertTriangle,Shirt,Clock3,ChevronDown,ChevronUp,TrainFront,Sparkles,Utensils} from "lucide-react"
import type {Row} from "./model"
import {
 FUJI_EXTERNAL_LINKS,
 TRIP_DATES,
 fetchFujiAndWeatherForecast,
 fujiPlanBAdvice,
 getDepartureStatus,
 getSparseTransitAlerts,
 loadFujiCache,
 outfitAdvice,
 regionForDay,verdictFromScore,
 saveFujiCache,
 type FujiForecastCache
} from "./fuji"

function fmtTime(ts:number){
 return new Date(ts).toLocaleString('zh-TW',{timeZone:'Asia/Tokyo',hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
}

function verdictClass(score:number){
 if(score>=7)return 'fujiGood'
 if(score>=4)return 'fujiMid'
 return 'fujiLow'
}

export function FujiCard({
 day,
 placeLabel,
 allRows,
 schedule,
 offline,
 onSelectDay,
 onOpenMetro,
 onDining,
 onOpenTools
}:{
 day:number
 placeLabel:string
 allRows:Row[]
 schedule:Row[]
 offline:boolean
 onSelectDay:(d:number)=>void
 onOpenMetro:()=>void
 onDining?:()=>void
 onOpenTools:(panel?:string)=>void
}){
 const [cache,setCache]=useState<FujiForecastCache|null>(null)
 const [loading,setLoading]=useState(false)
 const [fetchErr,setFetchErr]=useState('')
 const sheet=useRef<HTMLDialogElement>(null)
 const [expanded,setExpanded]=useState(false)

 const fetching=useRef(false)
 async function load(force=false){
  if(fetching.current)return
  const existing=loadFujiCache()
  if(existing)setCache(existing)
  const jpDate=(n:number)=>new Date(n+32400000).toISOString().slice(0,10)
  const freshEnough=existing&&Date.now()-existing.fetchedAt<30*60*1000&&jpDate(existing.fetchedAt)===jpDate(Date.now())
  if(!force&&freshEnough){setFetchErr('');return}
  if(typeof navigator!=='undefined'&&!navigator.onLine){
   setFetchErr('目前離線')
   return
  }
  fetching.current=true;setLoading(true);setFetchErr('')
  try{
   const fresh=await fetchFujiAndWeatherForecast()
   saveFujiCache(fresh)
   setCache(fresh)
  }catch{
   setFetchErr('暫時無法連線氣象服務')
  }finally{
   fetching.current=false;setLoading(false)
  }
 }

 const dep=getDepartureStatus()
 useEffect(()=>{
  if(!expanded&&dep.tripDayIndex!==day)return
  const refresh=()=>{if(!document.hidden)load(false)}
  refresh()
  const timer=setInterval(refresh,60000)
  document.addEventListener('visibilitychange',refresh)
  window.addEventListener('online',refresh)
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('online',refresh)}
 },[expanded,day,dep.tripDayIndex])
 const tripDate=TRIP_DATES[day]||TRIP_DATES[0]
 const region=regionForDay(day,placeLabel)
 const dayWeather=cache?.regions?.[region]?.find(x=>x.date===tripDate)
 const outfit=outfitAdvice(dayWeather,region)
 const wear=dayWeather?dayWeather.apparentMinC<=0?'羽絨外套、手套和毛帽':dayWeather.apparentMinC<=6?'長袖、毛衣和防風外套':'多層穿搭，方便穿脫':''
 const rain=dayWeather?dayWeather.precipProbPct>=45?'帶傘，穿防水鞋':dayWeather.precipProbPct>=25?'備把折傘':'降雨機率低':''
 const stale=!!cache&&(offline||!!fetchErr||Date.now()-cache.fetchedAt>=1800000)
 const transitAlerts=getSparseTransitAlerts(day,placeLabel,schedule,Date.now(),false)

 const jan18=cache?.fuji.find(x=>x.date==='2027-01-18')
 const jan19=cache?.fuji.find(x=>x.date==='2027-01-19')
 
 const focusFuji=cache?.fuji.find(x=>x.date===tripDate)
 const focusLabel=focusFuji?'河口湖 '+focusFuji.date.slice(5)+' 能見度推估':'富士山能見度'
 const fujiRows=allRows.filter(x=>!x.removed&&!x.skipped&&(x.kind==='event'||x.kind==='idea'||x.kind==='meal')&&(x.day===4||x.day===5||x.day===day))
 const planB=fujiPlanBAdvice(focusFuji?.morningScore??focusFuji?.score??5,fujiRows)
 const hasFujiDaysForecast=Boolean(jan18||jan19)

 return <section className="panel fujiStrip" aria-label="出發倒數、富士山能見度與今日提醒">
  <div className="fujiTopRow">
   <div className="inline fujiQuickBtns">
    <button type="button" className="tiny" onClick={()=>onOpenTools('pack')}><Sparkles/>隨身工具箱</button>
    <button type="button" className="tiny" aria-haspopup="dialog" onClick={()=>{setExpanded(true);sheet.current?.showModal();if(sheet.current)sheet.current.scrollTop=0}}><Sun/>天氣與穿搭</button>
    <button className="tiny" onClick={onOpenMetro}><TrainFront/>東京交通</button>
    {onDining&&<button type="button" className="tiny foodOpen" aria-label="Tabelog 找餐廳" aria-haspopup="dialog" onClick={onDining}><Utensils/>找餐廳</button>}
   </div>
  </div>

  {dep.tripDayIndex===day&&dayWeather&&<button className="weatherLine" onClick={()=>{setExpanded(true);sheet.current?.showModal()}}>
   <Sun/><strong>{rain}</strong> {dayWeather.tempMinC}–{dayWeather.tempMaxC}°C · 降雨 {dayWeather.precipProbPct}%
   {dayWeather.precipProbPct>=45&&schedule.some(x=>x.backup)&&<b>備案 · {schedule.find(x=>x.backup)?.backup}</b>}
   {stale&&<span> · 快取，非即時</span>}
  </button>}
  {transitAlerts.length>0&&<div className="fujiAlerts">
   {transitAlerts.map((a,i)=><div key={i} className={'fujiAlertItem '+(a.severity==='warn'?'isWarn':'isInfo')}>
    <AlertTriangle/>
    <div className="grow"><b>{a.title}</b><span>{a.body}</span></div>
    <button type="button" className="ink" onClick={onOpenMetro}><TrainFront/>查路線</button>
   </div>)}
  </div>}

  <dialog className="weatherSheet" ref={sheet} aria-label="天氣與穿搭" onClose={()=>setExpanded(false)} onClick={e=>{if(e.target===sheet.current)sheet.current.close()}}>
   <div className="weatherHead"><strong>1/{14+day} · {placeLabel}</strong><button className="outline" onClick={()=>sheet.current?.close()}>關閉</button></div>
   <div className="weatherBody"><div className="weatherActions">    <button type="button" className="tiny" disabled={loading} onClick={()=>load(true)} aria-label="更新富士山能見度"><RefreshCw className={loading?'spin':''}/>{loading?'更新中':'更新預估'}</button>    {cache&&<span className="fujiUpdated">{offline||fetchErr?'快取可能過期 · ':''}更新（日本）{fmtTime(cache.fetchedAt)}</span>}</div>
  {expanded&&<div className="fujiSummaryGrid">
   <div className="fujiMiniCard">
    <div className="fujiCardHead">
     <span><Shirt/>{tripDate.slice(5)} 穿搭與天候</span>
     <span className="tag">{outfit.isSeasonalBaseline?'季節參考':stale?'快取預報':'推估預報'}</span>
    </div>
    {dayWeather&&<p className="forecastLead">{rain} · {wear}</p>}
    <p className="fujiMeta"><b>{outfit.summary}</b></p>
    <p className="fujiPlanB">{outfit.layers[0]}</p>
   </div>

   <div className="fujiMiniCard">
    <div className="fujiCardHead">
     <span><Mountain/>{focusLabel}</span>
     {focusFuji?<span className={'fujiBadge '+verdictClass(focusFuji.morningScore)}>{focusFuji.morningScore}/10 · {verdictFromScore(focusFuji.morningScore)}（推估）</span>:<span className="tag">{cache?'無該日預報':offline||fetchErr?'無快取':'載入中'}</span>}
    </div>
    {focusFuji?<>
     <p className="fujiMeta">
      清晨 06–09 時 <b>{focusFuji.morningScore}/10</b> · 日間 <b>{focusFuji.score}/10</b> · 低層雲 {focusFuji.lowCloudPct}% · 水平能見度 {focusFuji.visibilityKm} km
      {focusFuji.reverseFujiChance&&' · 早晨低風有機會逆富士'}
     </p>
     <p className="fujiPlanB">{planB.headline}（{planB.level==='low'?'建議參考備案，不自動改行程':'不自動改行程'}）</p>
    </>:<p className="fujiMeta">{fetchErr?`${fetchErr}，無已存快取。可點下方官方即時影像連結確認，或恢復連線後點「更新預估」。`:cache?'選定日期尚無預報，請接近出發日再確認。':'正在從免費氣象 API 讀取河口湖雲量與能見度推估…'}</p>}
   </div>

  </div>}

  {expanded&&<div className="fujiExpanded">
   <div className="fujiNotice">
    <b>資料來源　</b>
    {cache?cache.sourceLabel:'Open-Meteo 免費氣象 API（CC BY 4.0）'}。
    本卡片之 1–10 分與「看得到／可能看得到／看不到」係依據低/中層雲量、水平能見度與濕度演算法<strong>推估</strong>，非「富士見予報」官方數值；實際是否露臉受即時微氣候影響。
    {(offline||fetchErr)&&cache&&<span> 目前處於離線或連線異常，顯示 <b>{fmtTime(cache.fetchedAt)}</b> 之快取值（可能已過期）。</span>}
   </div>

   <div className="fujiSection">
    <h4>河口湖預報 · 請核對日期</h4>
    {!hasFujiDaysForecast&&<p className="fujiNote">1/18、1/19 尚無預報。以下為近期資料，不代表旅遊當天。</p>}
    {cache?.fuji?.length?<div className="fujiDaysRow">
     {(hasFujiDaysForecast?cache.fuji.filter(x=>TRIP_DATES.includes(x.date)||x.date==='2027-01-18'||x.date==='2027-01-19'):cache.fuji.slice(0,7)).map(d=><div key={d.date} className={'fujiDayPill '+(d.date==='2027-01-18'||d.date==='2027-01-19'?'isTarget':'')}>
      <small>{d.date.slice(5)}{(d.date==='2027-01-18'||d.date==='2027-01-19')?' 富士山日':''}</small>
      <strong className={verdictClass(d.morningScore)}>早 {d.morningScore}/10</strong>
      <span>日間 {d.score}/10 · {d.verdict}</span>
      <span>低雲 {d.lowCloudPct}% · {d.tempMinC}~{d.tempMaxC}°C</span>
      {d.sunrise&&<span>日出 {d.sunrise}</span>}
     </div>)}
    </div>:<p className="fujiNote">尚未取得預報資料，請於連線時點「更新預估」。</p>}
   </div>

   {focusFuji&&<div className="fujiSection">
    <h4>結合既有 Plan B 建議（僅提示，不自動修改行程）</h4>
    <p className="fujiNote">{planB.detail}</p>
    {planB.backups.length>0&&<ul className="fujiBackupList">
     {planB.backups.map((b,i)=><li key={i}><CloudRain/>備案：{b}</li>)}
    </ul>}
    <div className="inline">
     {day!==5&&<button type="button" className="outline" onClick={()=>{sheet.current?.close();onSelectDay(5)}}><Sun/>切到 1/19（富士山全日）看備案</button>}
     <button type="button" className="outline" onClick={()=>{sheet.current?.close();onOpenTools('pack') }}>開啟今日交通應變包</button>
    </div>
   </div>}

   {outfit.layers.length>1&&<div className="fujiSection">
    <h4>穿搭與器材防寒細項</h4>
    <ul className="fujiBackupList">{outfit.layers.map((l,i)=><li key={i}><Shirt/>{l}</li>)}</ul>
   </div>}

   <div className="fujiSection">
    <h4>預報與即時影像連結</h4>
    <div className="fujiLinks">
     {FUJI_EXTERNAL_LINKS.map(link=><a key={link.url} className="outline" target="_blank" rel="noreferrer" href={link.url}>
      <ExternalLink/><span>{link.label}<small>{link.note}</small></span>
     </a>)}
    </div>
   </div>
  </div>}
   </div>
  </dialog>
 </section>
}
