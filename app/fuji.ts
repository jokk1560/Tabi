import type {Row} from './model'

export type RegionKey='tokyo'|'kamakura'|'fuji'
export type VisibilityVerdict='看得到'|'可能看得到'|'看不到'

export interface FujiDayForecast{
 date:string // YYYY-MM-DD in JST
 score:number // 1-10 full-day daylight estimate
 morningScore:number // 1-10 06:00-09:00 JST golden window estimate
 verdict:VisibilityVerdict
 lowCloudPct:number // average 06:00-17:00 low cloud cover %
 totalCloudPct:number
 humidityPct:number
 visibilityKm:number
 morningWindKmh:number
 precipProbPct:number
 tempMinC:number
 tempMaxC:number
 sunrise?:string
 sunset?:string
 reverseFujiChance:boolean
}

export interface RegionWeatherDay{
 date:string
 tempMinC:number
 tempMaxC:number
 apparentMinC:number
 precipProbPct:number
 windMaxKmh:number
}

export interface FujiForecastCache{
 version:1
 fetchedAt:number
 sourceLabel:string
 fuji:FujiDayForecast[]
 regions:Record<RegionKey,RegionWeatherDay[]>
}

export const FUJI_CACHE_KEY='tabi27-fuji-vis-v1'
export const TRIP_DATES=['2027-01-14','2027-01-15','2027-01-16','2027-01-17','2027-01-18','2027-01-19','2027-01-20','2027-01-21']

export const FUJI_EXTERNAL_LINKS=[
 {label:'富士見予報（官方能見度指數）',url:'https://fuji-san.info/zh-tw/index.html',note:'外連網站 · 含 1–10 分預報'},
 {label:'山梨縣官方 FUJISAN WATCHER 即時影像',url:'https://www.yamanashi-kankou.jp/fujisanwatcher/live/index.html',note:'外連網站 · 多角度實景攝影機'},
 {label:'河口湖站前即時影像（富士觀光開發）',url:'https://www.fuji-net.co.jp/',note:'外連網站 · 確認當下是否露臉'}
]

const COORDS:Record<RegionKey,{lat:number,lng:number,label:string}>={
 tokyo:{lat:35.6809,lng:139.7677,label:'東京市區'},
 kamakura:{lat:35.3191,lng:139.5504,label:'鎌倉・江之島'},
 fuji:{lat:35.4983,lng:138.7686,label:'河口湖（富士山北側）'}
}

export function regionForDay(day:number,placeLabel:string):RegionKey{
 if(/富士|河口湖|示範旅宿/i.test(placeLabel))return 'fuji'
 if(/鎌倉|江之島|江ノ島|江の島/.test(placeLabel))return 'kamakura'
 if(!placeLabel.trim())return day===2?'kamakura':day===4||day===5?'fuji':'tokyo'
 return 'tokyo'
}

export function regionDisplayName(r:RegionKey):string{
 return COORDS[r].label
}

export function verdictFromScore(score:number):VisibilityVerdict{
 if(score>=7)return '看得到'
 if(score>=4)return '可能看得到'
 return '看不到'
}

/**
 * Estimate Mt. Fuji visibility (1-10) from low/mid/total cloud cover, horizontal visibility,
 * humidity, and precipitation probability. Explicitly a heuristic estimate, NOT an official index.
 */
export function estimateVisibilityScore(params:{
 lowCloudPct:number
 midCloudPct:number
 totalCloudPct:number
 visibilityM:number
 humidityPct:number
 precipProbPct:number
}):number{
 const {lowCloudPct,midCloudPct,totalCloudPct,visibilityM,humidityPct,precipProbPct}=params
 let score=10
 // Low clouds around 0-2 km directly block the mountain body and summit from Kawaguchiko.
 score-=(lowCloudPct/100)*6.2
 score-=(midCloudPct/100)*2.0
 score-=(totalCloudPct/100)*1.0
 if(visibilityM<5000)score-=2.6
 else if(visibilityM<12000)score-=1.5
 else if(visibilityM<20000)score-=0.6
 if(humidityPct>88)score-=1.0
 else if(humidityPct>78)score-=0.4
 if(precipProbPct>=60)score-=1.6
 else if(precipProbPct>=35)score-=0.7
 return Math.max(1,Math.min(10,Math.round(score)))
}

interface OpenMeteoResponse{
 hourly?:{
  time:string[]
  temperature_2m:number[]
  apparent_temperature:number[]
  relative_humidity_2m:number[]
  precipitation_probability:number[]
  cloud_cover:number[]
  cloud_cover_low:number[]
  cloud_cover_mid:number[]
  visibility:number[]
  wind_speed_10m:number[]
 }
 daily?:{
  time:string[]
  temperature_2m_max:number[]
  temperature_2m_min:number[]
  precipitation_probability_max:number[]
  sunrise?:string[]
  sunset?:string[]
 }
}

function avg(nums:number[]):number{
 if(!nums.length)return 0
 return nums.reduce((a,b)=>a+b,0)/nums.length
}

export function parseOpenMeteoFuji(raw:OpenMeteoResponse):FujiDayForecast[]{
 const h=raw.hourly,d=raw.daily
 if(!h?.time?.length||!d?.time?.length)return []
 return d.time.map((date,di)=>{
  const dayIndices:number[]=[]
  const morningIndices:number[]=[]
  h.time.forEach((t,idx)=>{
   if(!t.startsWith(date))return
   const hr=Number(t.slice(11,13))
   if(hr>=6&&hr<=16)dayIndices.push(idx)
   if(hr>=6&&hr<=9)morningIndices.push(idx)
  })
  const useDay=dayIndices.length?dayIndices:[0]
  const useMorn=morningIndices.length?morningIndices:useDay
  const calcFor=(indices:number[])=>estimateVisibilityScore({
   lowCloudPct:avg(indices.map(i=>h.cloud_cover_low[i]??50)),
   midCloudPct:avg(indices.map(i=>h.cloud_cover_mid[i]??30)),
   totalCloudPct:avg(indices.map(i=>h.cloud_cover[i]??50)),
   visibilityM:avg(indices.map(i=>h.visibility[i]??15000)),
   humidityPct:avg(indices.map(i=>h.relative_humidity_2m[i]??70)),
   precipProbPct:avg(indices.map(i=>h.precipitation_probability[i]??20))
  })
  const score=calcFor(useDay)
  const morningScore=calcFor(useMorn)
  const morningWindKmh=Math.round(avg(useMorn.map(i=>h.wind_speed_10m[i]??10)))
  return {
   date,
   score,
   morningScore,
   verdict:verdictFromScore(morningScore),
   lowCloudPct:Math.round(avg(useDay.map(i=>h.cloud_cover_low[i]??0))),
   totalCloudPct:Math.round(avg(useDay.map(i=>h.cloud_cover[i]??0))),
   humidityPct:Math.round(avg(useDay.map(i=>h.relative_humidity_2m[i]??0))),
   visibilityKm:Math.round(avg(useDay.map(i=>h.visibility[i]??0))/100)/10,
   morningWindKmh,
   precipProbPct:Math.round(d.precipitation_probability_max[di]??0),
   tempMinC:Math.round(d.temperature_2m_min[di]??0),
   tempMaxC:Math.round(d.temperature_2m_max[di]??0),
   sunrise:d.sunrise?.[di]?.slice(11,16),
   sunset:d.sunset?.[di]?.slice(11,16),
   reverseFujiChance:morningScore>=7&&morningWindKmh<=9
  }
 })
}

export function parseOpenMeteoRegion(raw:OpenMeteoResponse):RegionWeatherDay[]{
 const h=raw.hourly,d=raw.daily
 if(!d?.time?.length)return []
 return d.time.map((date,di)=>{
  const indices:number[]=[]
  h?.time?.forEach((t,idx)=>{
   if(!t.startsWith(date))return
   const hr=Number(t.slice(11,13))
   if(hr>=7&&hr<=21)indices.push(idx)
  })
  const appTemps=indices.map(i=>h?.apparent_temperature[i]).filter((v):v is number=>typeof v==='number')
  const winds=indices.map(i=>h?.wind_speed_10m[i]).filter((v):v is number=>typeof v==='number')
  return {
   date,
   tempMinC:Math.round(d.temperature_2m_min[di]??0),
   tempMaxC:Math.round(d.temperature_2m_max[di]??0),
   apparentMinC:appTemps.length?Math.round(Math.min(...appTemps)):Math.round(d.temperature_2m_min[di]??0),
   precipProbPct:Math.round(d.precipitation_probability_max[di]??0),
   windMaxKmh:winds.length?Math.round(Math.max(...winds)):0
  }
 })
}

function buildOpenMeteoUrl(lat:number,lng:number):string{
 const params=new URLSearchParams({
  latitude:String(lat),
  longitude:String(lng),
  hourly:'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,cloud_cover,cloud_cover_low,cloud_cover_mid,visibility,wind_speed_10m',
  daily:'temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
  timezone:'Asia/Tokyo',
  forecast_days:'14'
 })
 return 'https://api.open-meteo.com/v1/forecast?'+params.toString()
}

export async function fetchFujiAndWeatherForecast(signal?:AbortSignal):Promise<FujiForecastCache>{
 const keys:RegionKey[]=['fuji','tokyo','kamakura']
 const responses=await Promise.all(keys.map(async k=>{
  const {lat,lng}=COORDS[k]
  const res=await fetch(buildOpenMeteoUrl(lat,lng),{cache:'no-store',signal:signal??AbortSignal.timeout(10000)})
  if(!res.ok)throw new Error('Weather API '+res.status)
  return (await res.json()) as OpenMeteoResponse
 }))
 return {
  version:1,
  fetchedAt:Date.now(),
  sourceLabel:'Open-Meteo 免費氣象 API（CC BY 4.0 · 依低層雲/能見度/濕度推估）',
  fuji:parseOpenMeteoFuji(responses[0]),
  regions:{
   fuji:parseOpenMeteoRegion(responses[0]),
   tokyo:parseOpenMeteoRegion(responses[1]),
   kamakura:parseOpenMeteoRegion(responses[2])
  }
 }
}

export function loadFujiCache():FujiForecastCache|null{
 try{
  const raw=localStorage.getItem(FUJI_CACHE_KEY)
  if(!raw)return null
  const parsed=JSON.parse(raw) as FujiForecastCache
  if(parsed?.version===1&&Array.isArray(parsed.fuji))return parsed
 }catch{}
 return null
}

export function saveFujiCache(data:FujiForecastCache){
 try{localStorage.setItem(FUJI_CACHE_KEY,JSON.stringify(data))}catch{}
}

export function fujiPlanBAdvice(score:number,fujiRows:Row[]):{
 level:'high'|'mid'|'low'
 headline:string
 detail:string
 backups:string[]
}{
 const backups=[...new Set(fujiRows.map(r=>r.backup?.trim()).filter((b):b is string=>Boolean(b)))]
 if(score>=7){
  return {
   level:'high',
   headline:'能見度推估佳：適合早起看山／搶拍逆富士',
   detail:'冬季清晨 06:30–09:00 JST 最清晰、湖面較無風。建議優先拍攝大石公園／湖畔主景，午後雲層易增多。',
   backups
  }
 }
 if(score>=4){
  return {
   level:'mid',
   headline:'能見度推估中等：出發前先看即時影像',
   detail:'山區低雲變動快，建議出門前先點下方官方即時攝影機確認山頂是否露臉，並保留室內／溫泉備案彈性（不會自動修改行程）。',
   backups
  }
 }
 return {
  level:'low',
  headline:'能見度推估偏低：建議評估切換室內／溫泉備案',
  detail:'低雲或水氣可能遮蔽山體，建議依既有 Plan B 調整步調（僅提供提示，不自動修改任何行程）。',
  backups
 }
}

export function outfitAdvice(dayWeather:RegionWeatherDay|undefined,region:RegionKey):{
 summary:string
 layers:string[]
 isSeasonalBaseline:boolean
}{
 if(!dayWeather){
  if(region==='fuji'){
   return {
    summary:'1 月河口湖氣候參考（預報尚未涵蓋此日）',
    layers:[
     '清晨常降至 -5°C～2°C，建議發熱衣＋刷毛中層＋防風羽絨外套。',
     '備毛帽、觸控手套、圍巾、暖暖包；自駕注意路面結霜與備用相機電池防寒。'
    ],
    isSeasonalBaseline:true
   }
  }
  if(region==='kamakura'){
   return {
    summary:'1 月鎌倉／江之島海邊氣候參考（預報尚未涵蓋此日）',
    layers:[
     '約 3°C～11°C 但海岸風大體感偏冷，建議防風外層＋圍巾。',
     '步行階梯較多，穿好走防滑鞋，帶輕便折疊傘備用。'
    ],
    isSeasonalBaseline:true
   }
  }
  return {
   summary:'1 月東京市區氣候參考（預報尚未涵蓋此日）',
   layers:[
    '約 2°C～10°C，洋蔥式穿法方便進出暖氣充足的電車與百貨。',
    '乾燥日夜溫差大，備護唇膏／防風外套與輕便摺疊傘。'
   ],
   isSeasonalBaseline:true
  }
 }
 const layers:string[]=[]
 const min=dayWeather.apparentMinC
 if(min<=0)layers.push(`體感低溫約 ${min}°C：務必穿發熱衣＋保暖中層＋防風羽絨，並備手套、毛帽與暖暖包（相機電池注意保暖）。`)
 else if(min<=6)layers.push(`體感低溫約 ${min}°C：建議長袖內搭＋針織／刷毛中層＋防風大衣，早晚加圍巾。`)
 else layers.push(`白天最高約 ${dayWeather.tempMaxC}°C、體感低溫 ${min}°C：建議可穿脫洋蔥式穿搭，室內暖氣較強。`)

 if(dayWeather.precipProbPct>=45)layers.push(`降雨機率 ${dayWeather.precipProbPct}%：攜帶折疊傘、防水鞋與相機防雨套／拭鏡布。`)
 else if(dayWeather.precipProbPct>=25)layers.push(`降雨機率 ${dayWeather.precipProbPct}%：包包放一把輕便折疊傘備用。`)

 if(dayWeather.windMaxKmh>=22||region==='kamakura')layers.push(`陣風可達 ${dayWeather.windMaxKmh} km/h：外層選防風材質，海邊或湖畔體感更冷。`)

 return {
  summary:`${COORDS[region].label} · ${dayWeather.tempMinC}°C～${dayWeather.tempMaxC}°C（降雨 ${dayWeather.precipProbPct}%）`,
  layers,
  isSeasonalBaseline:false
 }
}

export interface TransitAlert{
 severity:'warn'|'info'
 title:string
 body:string
}

export function getDepartureStatus(nowMs=Date.now()):{
 phase:'pre'|'during'|'after'
 daysUntilStart:number
 tripDayIndex:number
 label:string
}{
 const jstDate=new Date(nowMs+9*3600*1000).toISOString().slice(0,10)
 const startMs=Date.UTC(2027,0,14)
 const currentMidnight=Date.UTC(Number(jstDate.slice(0,4)),Number(jstDate.slice(5,7))-1,Number(jstDate.slice(8,10)))
 const diffDays=Math.round((startMs-currentMidnight)/86400000)
 if(diffDays>0){
  return {phase:'pre',daysUntilStart:diffDays,tripDayIndex:-1,label:`距離出發（1/14）還有 ${diffDays} 天`}
 }
 const idx=diffDays===0?0:-diffDays
 if(idx>=0&&idx<=7){
  return {phase:'during',daysUntilStart:0,tripDayIndex:idx,label:`旅途中 DAY ${idx+1}（日本時間）`}
 }
 return {phase:'after',daysUntilStart:0,tripDayIndex:-1,label:'旅程已結束（可檢視紀錄與結算）'}
}

export function getSparseTransitAlerts(day:number,placeLabel:string,schedule:Row[],nowMs=Date.now(),countdown=true):TransitAlert[]{
 const alerts:TransitAlert[]=[]
 const reg=regionForDay(day,placeLabel)
 if(reg==='kamakura'){
  alerts.push({
   severity:'warn',
   title:'稀疏／末班提醒（鎌倉・江之島）',
   body:'江之電與海線夜間班次間隔拉長，日落後建議保留 30–40 分鐘緩衝返回大船／藤澤轉 JR 回東京；實際末班時間請出發前用 Google Maps 確認。'
  })
 }
 if(reg==='fuji'||day===6){
  alerts.push({
   severity:'warn',
   title:'稀疏／還車與巴士警戒（河口湖）',
   body:day===6
    ?'還車日請預留驗車、滿油與搬行李至少 45–60 分鐘，再銜接新宿高速巴士或富士急行線（錯過班次需等較久）。'
    :'河口湖公車與富士急行夜間班次稀疏；冬季傍晚路面易結霜，夜間不走陌生山路，採買建議天黑前完成。'
  })
 }
 if(day===7){
  alerts.push({
   severity:'warn',
   title:'回程機場緩衝提醒',
   body:'前往成田／羽田建議抓起飛前至少 3 小時出發，留足寄放行李取件與購票排隊時間。'
  })
 }
 // Countdown to next timed stop when viewing today during the trip
 const dep=getDepartureStatus(nowMs)
 if(countdown&&dep.phase==='during'&&dep.tripDayIndex===day){
  const jstTime=new Date(nowMs+9*3600*1000).toISOString().slice(11,16)
  const jstMins=Number(jstTime.slice(0,2))*60+Number(jstTime.slice(3,5))
  const upcoming=schedule.filter(x=>!x.removed&&!x.skipped&&x.time&&x.time>jstTime).sort((a,b)=>a.time!.localeCompare(b.time!))[0]
  if(upcoming?.time){
   const uMins=Number(upcoming.time.slice(0,2))*60+Number(upcoming.time.slice(3,5))
   const remain=uMins-jstMins
   if(remain>=0&&remain<=180){
    alerts.unshift({
     severity:remain<=30?'warn':'info',
     title:`下一項倒數 ${remain} 分鐘（${upcoming.time} ${upcoming.title}）`,
     body:remain<=15?'距離預定時間不到 15 分鐘，請準備出發或確認集合點。':'請留意移動與轉乘步行時間，提前前往下一站。'
    })
   }
  }
 }
 return alerts
}
