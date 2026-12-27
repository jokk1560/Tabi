"use client"
import {useEffect,useMemo,useState} from "react"
import {
 Briefcase,
 Calculator,
 Check,
 Compass,
 Copy,
 Dices,
 ExternalLink,
 FileText,
 Languages,
 MapPin,
 Maximize2,
 Minimize2,
 PackageCheck,
 Plus,
 ShieldCheck,
 Sparkles,
 Trash2,
 Users
} from "lucide-react"
import {journey} from './legs'
import {isAccommodationRow} from "./sanitize"
import {ledger,type Row} from "./model"
import {locate,mapUrl,mealTitles} from "./geo"
import {getSparseTransitAlerts,loadFujiCache,verdictFromScore,TRIP_DATES} from "./fuji"
import {publicTransit} from "./transit"
import {PersonalLedger} from "./PersonalLedger"

export type ToolPanel='pack'|'phrases'|'personal'|'meetup'|'packing'|'helpers'

interface PhraseItem{
 cat:'點餐結帳'|'過敏禁忌'|'問路車站'|'遺失求助'|'自駕加油'
 zh:string
 ja:string
 kana:string
 romaji:string
}

const PHRASES:PhraseItem[]=[
 {cat:'點餐結帳',zh:'請問三位有位子嗎？',ja:'大人3名です。席はありますか？',kana:'おとな さんめい です。せき は ありますか？',romaji:'Otona san-mei desu. Seki wa arimasu ka?'},
 {cat:'點餐結帳',zh:'請給我這個（指菜單），謝謝',ja:'これをください。',kana:'これ を ください。',romaji:'Kore o kudasai.'},
 {cat:'點餐結帳',zh:'請結帳，可以使用信用卡／IC卡嗎？',ja:'お会計お願いします。カードやICカードは使えますか？',kana:'おかいけい おねがいします。かーど や あいしーかーど は つかえますか？',romaji:'Okaikei onegaishimasu. Kado ya IC-kado wa tsukaemasu ka?'},
 {cat:'過敏禁忌',zh:'我有食物過敏（請幫我確認食材）',ja:'食物アレルギーがあります。原材料を確認できますか？',kana:'しょくもつ あれるぎー が あります。げんざいりょう を かくにん できますか？',romaji:'Shokumotsu arerugi ga arimasu. Genzairyo o kakunin dekimasu ka?'},
 {cat:'過敏禁忌',zh:'我不吃牛肉／甲殼類／花生（請依實際勾選口頭指）',ja:'牛肉・えび・かに・ピーナッツは食べられません。',kana:'ぎゅうにく・えび・かに・ぴーなっつ は たべられません。',romaji:'Gyuniku / ebi / kani / pinattsu wa taberaremasen.'},
 {cat:'問路車站',zh:'請問去這個地方的月台或出口在哪裡？',ja:'ここへ行きたいですが、何番ホーム・どの出口ですか？',kana:'ここ へ いきたい ですが、なんばん ほーむ・どの でぐち です か？',romaji:'Koko e ikitai desu ga, nanban homu / dono deguchi desu ka?'},
 {cat:'問路車站',zh:'請問往這個方向的末班車是幾點？',ja:'この方面の終電は何時ですか？',kana:'この ほうめん の しゅうでん は なんじ です か？',romaji:'Kono homen no shuden wa nanji desu ka?'},
 {cat:'遺失求助',zh:'我遺失了物品／手機／錢包，請問有失物招領嗎？',ja:'落とし物をしました。遺失物取扱所はどちらですか？',kana:'おとしもの を しました。いしつぶつ とりあつかいじょ は どちら です か？',romaji:'Otoshimono o shimashita. Ishitsubutsu toriatsukaijo wa dochira desu ka?'},
 {cat:'遺失求助',zh:'我身體不舒服，請幫我叫救護車或指引最近的醫院',ja:'体調が悪いです。近くの病院か救急車を呼んでください。',kana:'たいちょう が わるい です。ちかく の びょういん か きゅうきゅうしゃ を よんで ください。',romaji:'Taicho ga warui desu. Chikaku no byoin ka kyukyusha o yonde kudasai.'},
 {cat:'自駕加油',zh:'（自助加油前確認）請問這台租車加普通汽油（Regular）對嗎？',ja:'このレンタカーはレギュラーガソリンで合っていますか？',kana:'この れんたかー は れぎゅらー がそりん で あって います か？',romaji:'Kono rentaka wa regyura gasorin de atte imasu ka?'},
 {cat:'自駕加油',zh:'我要加滿油（Regular 滿油），需要收據',ja:'レギュラー満タンでお願いします。領収書もください。',kana:'れぎゅらー まんたん で おねがいします。りょうしゅうしょ も ください。',romaji:'Regyura mantan de onegaishimasu. Ryoshusho mo kudasai.'}
]

interface PackItem{
 id:string
 cat:'證件金融'|'保暖攝影'|'三人共用'|'雪地自駕'
 title:string
 owner:number // -1 shared, 0/1/2 member
 done:boolean
}

const DEFAULT_PACKING:PackItem[]=[
 {id:'pk1',cat:'證件金融',title:'護照正本、VJW QR、日圓現金與雙信用卡',owner:-1,done:false},
 {id:'pk2',cat:'證件金融',title:'台灣駕照正本＋日文譯本（自駕駕駛必帶）',owner:0,done:false},
 {id:'pk3',cat:'保暖攝影',title:'Sony FX30、雙鏡頭、備用電池（貼身保暖防掉電）',owner:0,done:false},
 {id:'pk4',cat:'保暖攝影',title:'發熱衣、刷毛中層、防風羽絨、毛帽、觸控手套、暖暖包',owner:-1,done:false},
 {id:'pk5',cat:'三人共用',title:'多孔充電器與延長線（共用）',owner:0,done:false},
 {id:'pk6',cat:'三人共用',title:'常備藥（腸胃／止痛／感冒／暈車藥）',owner:1,done:false},
 {id:'pk7',cat:'三人共用',title:'大容量行動電源與傳輸線',owner:2,done:false},
 {id:'pk8',cat:'雪地自駕',title:'Toyota 門市取還車時間與冬季雪胎（スタッドレス）確認',owner:-1,done:false},
 {id:'pk9',cat:'雪地自駕',title:'ETC 卡片確認（河口湖／高速道路）',owner:-1,done:false},
 {id:'pk10',cat:'雪地自駕',title:'取車檢查：刮雪器、防霧空調、滿油還車規定',owner:-1,done:false}
]

interface MeetupState{
 spot:string
 exitNote:string
 time:string
 backupSpot:string
 hotelJa:string
 emergencyNote:string
}

const PACKING_KEY='tabi27-packing-v1'
const MEETUP_KEY='tabi27-meetup-v1'
const TODAY_PACK_KEY='tabi27-today-pack-v1'

export function TravelTools({
 initialTab='pack',
 day,
 placeLabel,
 dateLabel,
 rows,
 syncedTotal,
 waitingCount=0,
 schedule,
 nextDaySchedule,
 names,
 me,
 isReadOnly,
 isShareMode,
 offline,
 onShare,
 onToast,
 onOpenMetro
}:{
 initialTab?:ToolPanel
 day:number
 placeLabel:string
 dateLabel:string
 rows:Row[]
 syncedTotal?:number
 waitingCount?:number
 schedule:Row[]
 nextDaySchedule:Row[]
 names:string[]
 me:number
 isReadOnly:boolean
 isShareMode:boolean
 offline:boolean
 onShare:(title:string,owner:number)=>void
 onToast:(m:string)=>void
 onOpenMetro:(target?:Row)=>void
}){
 const canPrivate=!isReadOnly&&!isShareMode
 const availableTabs=useMemo(()=>[
  {id:'pack' as const,label:'今日交通包',icon:Briefcase},
  {id:'phrases' as const,label:'日文大字卡',icon:Languages},
  ...(canPrivate?[{id:'personal' as const,label:'個人記帳',icon:Calculator}]:[]),
  ...(canPrivate?[
   {id:'meetup' as const,label:'走散集合卡',icon:Users},
   {id:'packing' as const,label:'打包／自駕',icon:PackageCheck}
  ]:[]),
  {id:'helpers' as const,label:canPrivate?'旅費／小結／抽籤':'小結／抽籤',icon:Sparkles}
 ],[canPrivate])

 const [panel,setPanel]=useState<ToolPanel>(availableTabs.some(t=>t.id===initialTab)?initialTab:'pack')
 useEffect(()=>{
  if(availableTabs.some(t=>t.id===initialTab))setPanel(initialTab)
  else setPanel('pack')
 },[initialTab,availableTabs])

 // Phrases state
 const [phraseCat,setPhraseCat]=useState<string>('全部')
 const [zoomPhrase,setZoomPhrase]=useState<PhraseItem|null>(null)

 // Meetup state (local only, hidden in public/read-only mode)
 const [meetup,setMeetup]=useState<MeetupState>({
  spot:'新宿駅 南口',
  exitNote:'JR 新宿站南口剪票口外顯眼柱子旁',
  time:'18:30',
  backupSpot:'站內星巴克／改札口前',
  hotelJa:'',
  emergencyNote:'緊急聯絡請透過三人 LINE 群組＋約定整點於集合點等待 15 分鐘'
 })
 const [meetupBig,setMeetupBig]=useState(false)
 useEffect(()=>{
  if(!canPrivate)return
  try{
   const raw=localStorage.getItem(MEETUP_KEY+':'+me)
   if(raw)setMeetup(prev=>({...prev,...JSON.parse(raw)}))
  }catch{}
 },[canPrivate])
 function updateMeetup(patch:Partial<MeetupState>){
  setMeetup(prev=>{
   const next={...prev,...patch}
   try{localStorage.setItem(MEETUP_KEY+':'+me,JSON.stringify(next))}catch{}
   return next
  })
 }

 // Packing state (local only, hidden in public/read-only mode)
 const [packItems,setPackItems]=useState<PackItem[]>(DEFAULT_PACKING)
 const [newPackTitle,setNewPackTitle]=useState('')
 const [newPackCat,setNewPackCat]=useState<PackItem['cat']>('三人共用')
 useEffect(()=>{
  if(!canPrivate)return
  try{
   const raw=localStorage.getItem(PACKING_KEY+':'+me)
   if(raw){
    const parsed=JSON.parse(raw) as PackItem[]
    if(Array.isArray(parsed)&&parsed.length)setPackItems(parsed)
   }
  }catch{}
 },[canPrivate])
 function savePacking(next:PackItem[]){
  setPackItems(next)
  try{localStorage.setItem(PACKING_KEY+':'+me,JSON.stringify(next))}catch{}
 }

 // Expense helper (strictly hidden when !canPrivate)
 const logs=useMemo(()=>canPrivate?rows.filter(x=>!x.removed&&['expense','transfer'].includes(x.kind)):[],[canPrivate,rows])
 const ledgerSummary=useMemo(()=>canPrivate?ledger(logs):null,[canPrivate,logs])
 const configRow=useMemo(()=>rows.find(x=>x.id==='config'&&!x.removed),[rows])
 const tripDate=TRIP_DATES[day]||TRIP_DATES[0]
 const todayExpenses=useMemo(()=>logs.filter(x=>x.kind==='expense'&&x.date===tripDate),[logs,tripDate])
 const todaySpentTwd=todayExpenses.reduce((s,x)=>s+(x.twd||0),0)
 const todayPendingJpy=todayExpenses.filter(x=>!x.twd&&x.cur==='JPY').reduce((s,x)=>s+(x.amount||0),0)
 const [fxRate,setFxRate]=useState('0.215')
 const [calcJpy,setCalcJpy]=useState('3000')
 const calcRateNum=Number(fxRate)||0
 const calcJpyNum=Number(calcJpy)||0

 // Randomizer state
 const dayIdeas=useMemo(()=>rows.filter(x=>!x.removed&&x.kind==='idea'&&!x.done&&(x.day===day||x.backup)).map(x=>x.title),[rows,day])
 const [choiceInput,setChoiceInput]=useState('')
 const [pickedResult,setPickedResult]=useState('')
 useEffect(()=>{
  if(!choiceInput){
   const defaults=dayIdeas.length>=2?dayIdeas.slice(0,4):['大石公園拍富士','河口湖咖啡廳放空','天上山纜車','在地餺飥麵']
   setChoiceInput(defaults.join('\n'))
  }
 },[day])
 function drawRandom(){
  const opts=choiceInput.split('\n').map(s=>s.trim()).filter(Boolean)
  if(opts.length<2){onToast('請至少輸入兩個選項（每行一個）');return}
  const buf=new Uint32Array(1)
  crypto.getRandomValues(buf)
  const chosen=opts[buf[0]%opts.length]
  setPickedResult(chosen)
 }

 // Today Offline Transit Pack text + cache
 const transitAlerts=useMemo(()=>getSparseTransitAlerts(day,placeLabel,schedule),[day,placeLabel,schedule])
 const safeSchedule=useMemo(()=>schedule.map(x=>{
  const isAccom=isAccommodationRow(x)
  const hideAccom=!canPrivate&&isAccom
  return {
   row:x,
   isAccom,
   hideAccom,
   displayPlace:hideAccom?'（公開唯讀已隱藏住宿精確位置）':(x.place||x.title)
  }
 }),[schedule,canPrivate])

 const todayPackText=useMemo(()=>{
  const lines=[`【離線今日交通包】${dateLabel} ${placeLabel}`]
  safeSchedule.forEach((item,idx)=>{
   if(idx&&canPrivate)lines.push("   ↳ "+journey(safeSchedule[idx-1].row,item.row).label)
   lines.push(`${idx+1}. ${item.row.time||'時間彈性'} ${item.row.kind==='meal'?mealTitles[item.row.slot!]+' · ':''}${item.row.title}${item.hideAccom?'':item.row.place?'（'+item.row.place+'）':''}`)
   if(item.row.backup)lines.push(`   備案：${item.row.backup}`)
  })
  if(transitAlerts.length){
   lines.push('','【末班／稀疏警戒】')
   transitAlerts.forEach(a=>lines.push(`- ${a.title}：${a.body}`))
  }
  if(!canPrivate)lines.push('','（公開唯讀模式已自動隱藏住宿精確地址與個人聯絡資訊）')
  return lines.join('\n')
 },[dateLabel,placeLabel,safeSchedule,transitAlerts,canPrivate])

 const [cachedPackText,setCachedPackText]=useState('')
 useEffect(()=>{
  setCachedPackText('')
  if(!canPrivate)return
  try{
   if(canPrivate&&safeSchedule.length){
    localStorage.setItem(TODAY_PACK_KEY+':'+me + ':'+day,JSON.stringify({savedAt:Date.now(),text:todayPackText}))
   }else{
    const raw=localStorage.getItem(TODAY_PACK_KEY+':'+me + ':'+day)
    if(raw)setCachedPackText((JSON.parse(raw) as {text:string}).text||'')
   }
  }catch{}
 },[day,me,todayPackText,canPrivate,safeSchedule.length])

 // Daily Recap generator (strictly strips amounts when !canPrivate)
 const recapText=useMemo(()=>{
  const forecast=loadFujiCache()
  const fuji=forecast?.fuji?.find(d=>d.date===tripDate)
  const lines=[`# 每日小結｜${dateLabel} ${placeLabel}`]
  lines.push('## 今日行程與餐飲')
  if(!schedule.length)lines.push('- 今日暫無排定項目')
  else schedule.forEach(x=>lines.push(`- ${x.time||'全天'} ${x.kind==='meal'?mealTitles[x.slot!]+' · ':''}${x.title}（${x.state||'待定'}）`))
  if(canPrivate){
   lines.push('','## 今日公帳小計')
   lines.push(`- ${tripDate} 已記台幣支出：NT$${todaySpentTwd.toLocaleString()}${todayPendingJpy?`（另有 ¥${todayPendingJpy.toLocaleString()} 待補台幣）`:''}`)
   if(ledgerSummary)lines.push(`- 已同步支出：NT$${(syncedTotal??ledgerSummary.total).toLocaleString()}${waitingCount?`／待同步淨額 NT$${(ledgerSummary.total-(syncedTotal??ledgerSummary.total)).toLocaleString()}／預估合計 NT$${ledgerSummary.total.toLocaleString()}`:''}`)
   if(configRow?.amount&&ledgerSummary)lines.push(`- 團體預算${ledgerSummary.pendingTwdCount||waitingCount?'暫餘（尚有未換算或待同步支出）':'剩餘'}：NT$${(configRow.amount-ledgerSummary.total).toLocaleString()}`)
  }
  lines.push('','## 明天第一站')
  const firstNext=[...nextDaySchedule].sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'))[0]
  lines.push(firstNext?`- ${firstNext.time||'時間未定'} ${firstNext.title}`:'- 明天尚無排定項目（回程或自由探索）')
  if(fuji&&Number.isFinite(fuji.morningScore))lines.push('',`## 富士山能見度推估參考：${tripDate} 清晨 ${fuji.morningScore}/10（${verdictFromScore(fuji.morningScore)}，來源 Open-Meteo 推估）`)
  else lines.push('','富士山能見度：當日尚無預報')
  if(fuji&&forecast?.fetchedAt)lines.push('預報更新於 '+new Date(forecast.fetchedAt+32400000).toISOString().slice(5,16).replace('T',' ')+'（日本時間）'+(offline||Date.now()-forecast.fetchedAt>=1800000?' · 快取，非即時':''))
  return lines.join('\n')
 },[offline,dateLabel,placeLabel,schedule,canPrivate,tripDate,todaySpentTwd,todayPendingJpy,configRow,ledgerSummary,nextDaySchedule])

 async function copyText(txt:string,label:string){
  try{
   await navigator.clipboard.writeText(txt)
   onToast(`已複製${label}`)
  }catch{
   window.prompt(`複製${label}`,txt)
  }
 }

 return <div className="phoneSheet toolsSheet">
  <div className="kicker"><Sparkles/> TRAVEL TOOLBOX</div>
  <h2>旅伴隨身工具箱</h2>
  <div className="seg toolTabs" role="tablist" aria-label="隨身工具分頁">
   {availableTabs.map(t=>{
    const Icon=t.icon
    return <button key={t.id} type="button" role="tab" aria-selected={panel===t.id} aria-pressed={panel===t.id} onClick={()=>setPanel(t.id)}><Icon/>{t.label}</button>
   })}
  </div>

  {panel==='pack'&&<div className="toolBody">
   <div className="cacheStatus">
    <span className="tag status0">可複製離線保存 · {dateLabel}</span>
    <button type="button" className="outline" onClick={()=>copyText(todayPackText,'今日交通應變包')}><Copy/>複製純文字包</button>
   </div>
   {!canPrivate&&<p className="advice"><ShieldCheck/> 公開唯讀已自動隱藏精確住宿地址與私人聯絡細節。</p>}
   {safeSchedule.length===0&&<p className="advice">這天目前沒有排定行程；可先查看地鐵查詢或複製備用文字包。</p>}
   <div className="packList">
    {safeSchedule.map(({row:x,hideAccom,displayPlace},idx)=><div key={x.id} className="packItem">
     <div className="packHead">
      <span className="pinNum">{idx+1}</span>
      <div className="grow">
       <b>{x.time||'彈性'} · {x.kind==='meal'?mealTitles[x.slot!]+' · ':''}{x.title}</b>
       <small>{displayPlace}</small>
      </div>
     </div>
     {x.backup&&<small className="rain">備案：{x.backup}</small>}
     <div className="inline packActions">
      {!hideAccom&&<button type="button" className="tiny" onClick={()=>copyText(x.place||x.title,'站名／地點')}><Copy/>複製日文名</button>}
      {!hideAccom&&(x.place||locate(x))&&<a className="tiny" target="_blank" rel="noreferrer" href={mapUrl(x,true)}><ExternalLink/>Google 導航</a>}
      {!hideAccom&&<button type="button" className="tiny" onClick={()=>onOpenMetro(x)}>地鐵轉乘</button>}
     </div>
    </div>)}
   </div>
   {transitAlerts.length>0&&<div className="advice">
    <b>末班與交通緩衝：</b>
    {transitAlerts.map((a,i)=><p key={i}>• {a.title}：{a.body}</p>)}
   </div>}
   <a className="outline wide" target="_blank" rel="noreferrer" href={publicTransit('',placeLabel)}><ExternalLink/>用 Google Maps 查當日最新末班車</a>
   {offline&&cachedPackText&&!safeSchedule.length&&<pre className="pre packCache">{cachedPackText}</pre>}
  </div>}

  {panel==='phrases'&&<div className="toolBody">
   <div className="cacheStatus">
    <span className="tag status0">100% 離線可用</span>
    <a className="tiny" target="_blank" rel="noreferrer" href="https://translate.google.com/?sl=ja&tl=zh-TW&op=images"><ExternalLink/>Google 翻譯相機（外連）</a>
   </div>
   <div className="filters">
    {['全部','點餐結帳','過敏禁忌','問路車站','遺失求助','自駕加油'].map(c=><button key={c} type="button" className={phraseCat===c?'selected':''} onClick={()=>setPhraseCat(c)}>{c}</button>)}
   </div>
   {zoomPhrase&&<div className="bigPhraseCard" role="region" aria-label="放大日文大字卡">
    <div className="heading">
     <small>{zoomPhrase.zh}</small>
     <button type="button" className="tiny" onClick={()=>setZoomPhrase(null)}><Minimize2/>縮小</button>
    </div>
    <div className="jaHuge">{zoomPhrase.ja}</div>
    <div className="kanaLine">{zoomPhrase.kana}</div>
    <small className="romajiLine">{zoomPhrase.romaji}</small>
    <button type="button" className="outline wide" onClick={()=>copyText(zoomPhrase.ja,'日文句子')}><Copy/>複製日文</button>
   </div>}
   <div className="phraseGrid">
    {PHRASES.filter(p=>phraseCat==='全部'||p.cat===phraseCat).map((p,i)=><button key={i} type="button" className="phraseCard" onClick={()=>setZoomPhrase(p)}>
     <div className="heading"><span className="tag">{p.cat}</span><Maximize2/></div>
     <b>{p.zh}</b>
     <div className="jaPreview">{p.ja}</div>
     <small>{p.kana}</small>
    </button>)}
   </div>
  </div>}

 {panel==='personal'&&canPrivate&&<div className="toolBody"><PersonalLedger me={me} offline={offline} onToast={onToast}/></div>}
  {panel==='meetup'&&canPrivate&&<div className="toolBody">
   <div className="cacheStatus">
    <span className="tag status1">僅存這台裝置 · 無即時定位</span>
    <button type="button" className="outline" onClick={()=>setMeetupBig(v=>!v)}>{meetupBig?<Minimize2/>:<Maximize2/>}{meetupBig?'返回編輯':'大字給站員看'}</button>
   </div>
   {meetupBig?<div className="bigPhraseCard">
    <small>走散／會合資訊（{meetup.time||'時間未定'}）</small>
    <div className="jaHuge">{meetup.spot}</div>
    <p><b>出口／地標：</b>{meetup.exitNote}</p>
    {meetup.hotelJa&&<p><b>住宿日文：</b>{meetup.hotelJa}</p>}
    <p><b>備案集合點：</b>{meetup.backupSpot}</p>
    <small>{meetup.emergencyNote}</small>
   </div>:<>
    {schedule.length>0&&<div className="stationChips">
     {schedule.slice(0,4).map(x=><button key={x.id} type="button" onClick={()=>updateMeetup({spot:x.place||x.title,time:x.time||meetup.time})}>帶入：{x.title}</button>)}
    </div>}
    <div className="editform">
     <label>集合站名／地點<input value={meetup.spot} maxLength={60} onChange={e=>updateMeetup({spot:e.target.value})}/></label>
     <div className="two">
      <label>約定時間<input type="time" value={meetup.time} onChange={e=>updateMeetup({time:e.target.value})}/></label>
      <label>備案點<input value={meetup.backupSpot} maxLength={40} onChange={e=>updateMeetup({backupSpot:e.target.value})}/></label>
     </div>
     <label>出口與明顯地標<input value={meetup.exitNote} maxLength={80} onChange={e=>updateMeetup({exitNote:e.target.value})}/></label>
     <label>今晚住宿日文名稱／地址（僅存本機）<input value={meetup.hotelJa} maxLength={120} placeholder="僅供急用大字顯示，不進公開版" onChange={e=>updateMeetup({hotelJa:e.target.value})}/></label>
     <label>緊急聯絡／等待規則<input value={meetup.emergencyNote} maxLength={120} onChange={e=>updateMeetup({emergencyNote:e.target.value})}/></label>
    </div>
    <button type="button" className="primary wide" onClick={()=>copyText(`【走散集合】時間 ${meetup.time}｜地點：${meetup.spot}（${meetup.exitNote}）｜備案：${meetup.backupSpot}`,'集合通知')}><Copy/>複製集合訊息貼給旅伴</button>
   </>}
  </div>}

  {panel==='packing'&&canPrivate&&<div className="toolBody">
   <div className="cacheStatus">
    <span className="tag status0">已完成 {packItems.filter(x=>x.done).length} / {packItems.length}</span>
    <small>清單保留在本機。加入共用待辦後，請到「行前待辦」更新進度。</small>
   </div>
   <progress max={packItems.length||1} value={packItems.filter(x=>x.done).length}/>
   <div className="packCheckList">
    {packItems.map(item=><div key={item.id} className="task">
     <input type="checkbox" aria-label={item.title} checked={item.done} onChange={()=>savePacking(packItems.map(x=>x.id===item.id?{...x,done:!x.done}:x))}/>
     <div className="grow">
      <div className={item.done?'finished':''}><b>{item.title}</b></div>
      <small>{item.cat} · 負責：{item.owner<0?'各自／共用':(names[item.owner]||'旅伴')}</small>
     </div>
     <select aria-label="指派負責人" className="miniOwner" value={item.owner} onChange={e=>savePacking(packItems.map(x=>x.id===item.id?{...x,owner:Number(e.target.value)}:x))}>
      <option value={-1}>共用</option>
      {names.map((n,i)=><option key={i} value={i}>{n}</option>)}
     </select>
     <button type="button" className="tiny" disabled={offline||rows.some(r=>r.kind==='task'&&r.title==='打包｜'+item.title)} onClick={()=>onShare(item.title,item.owner)}>{rows.some(r=>r.kind==='task'&&r.title==='打包｜'+item.title)?'已加入':'加入共用待辦'}</button>
     <button type="button" className="bare" aria-label="刪除此項" onClick={()=>savePacking(packItems.filter(x=>x.id!==item.id))}><Trash2/></button>
    </div>)}
   </div>
   <form className="inline" onSubmit={e=>{e.preventDefault();if(!newPackTitle.trim())return;savePacking([...packItems,{id:'pk'+Date.now(),cat:newPackCat,title:newPackTitle.trim(),owner:me>=0?me:-1,done:false}]);setNewPackTitle('')}}>
    <select aria-label="分類" value={newPackCat} onChange={e=>setNewPackCat(e.target.value as PackItem['cat'])} style={{width:'auto'}}>
     <option value="證件金融">證件金融</option>
     <option value="保暖攝影">保暖攝影</option>
     <option value="三人共用">三人共用</option>
     <option value="雪地自駕">雪地自駕</option>
    </select>
    <input value={newPackTitle} maxLength={60} placeholder="新增打包或檢查項目…" onChange={e=>setNewPackTitle(e.target.value)}/>
    <button type="submit" className="primary"><Plus/>加入</button>
   </form>
  </div>}

  {panel==='helpers'&&<div className="toolBody">
   {canPrivate&&ledgerSummary&&<section className="helperBox">
    <h3><Calculator/>旅費小幫手（僅三位旅伴可見）</h3>
    <div className="two">
     <div className="statPill"><small>{tripDate} 今日已花</small><strong>NT${todaySpentTwd.toLocaleString()}</strong>{todayPendingJpy>0&&<small>+{todayPendingJpy.toLocaleString()} JPY 待補</small>}</div>
     <div className="statPill"><small>{configRow?.amount?(ledgerSummary.pendingTwdCount||waitingCount?'團體預算暫餘':'團體預算剩餘'):'預估支出合計'}</small><strong>NT${(configRow?.amount?configRow.amount-ledgerSummary.total:ledgerSummary.total).toLocaleString()}</strong><small>已同步 NT${(syncedTotal??ledgerSummary.total).toLocaleString()}{waitingCount?` · 待同步淨額 NT${(ledgerSummary.total-(syncedTotal??ledgerSummary.total)).toLocaleString()}`:''} · 累計 {ledgerSummary.pendingTwdCount} 筆待補台幣</small></div>
    </div>
    <div className="two fxCalc">
     <label>日圓試算（JPY）<input type="number" inputMode="numeric" value={calcJpy} onChange={e=>setCalcJpy(e.target.value)}/></label>
     <label>參考匯率<input type="number" step="0.001" inputMode="decimal" value={fxRate} onChange={e=>setFxRate(e.target.value)}/></label>
    </div>
    <p className="advice">試算參考：¥{calcJpyNum.toLocaleString()} ≈ <b>NT${Math.round(calcJpyNum*calcRateNum).toLocaleString()}</b>（僅供參考，實際入帳依單筆記帳匯率為準）。</p>
   </section>}

   <section className="helperBox">
    <h3><Dices/>隨機決定器（吃什麼／去哪裡）</h3>
    <p className="advice">每行輸入一個候選，交給公平抽籤決定，避免選擇困難。</p>
    <textarea rows={3} value={choiceInput} onChange={e=>setChoiceInput(e.target.value)} aria-label="抽籤選項"/>
    <div className="inline">
     <button type="button" className="primary" onClick={drawRandom}><Dices/>抽一個！</button>
     {pickedResult&&<span className="tag status0">抽中：{pickedResult}</span>}
    </div>
   </section>

   <section className="helperBox">
    <h3><FileText/>每日小結自動生成</h3>
    <pre className="pre packCache">{recapText}</pre>
    <button type="button" className="outline wide" onClick={()=>copyText(recapText,'每日小結')}><Copy/>複製今日小結</button>
   </section>
  </div>}
 </div>
}
