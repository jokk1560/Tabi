"use client"
import {useMemo,useRef,useState,type ChangeEvent,type FormEvent} from "react"
import {
 Award,
 Camera,
 Check,
 CheckCircle2,
 ImagePlus,
 Lock,
 MapPin,
 Maximize2,
 Minimize2,
 Plus,
 ShieldCheck,
 Stamp,
 Trash2,
 WifiOff
} from "lucide-react"
import type {Row} from "./model"
import {days} from "./model"
import {
 compressPhotoFile,
 computeWallQuota,
 formatBytes,
 getStampCheckState,
 listAllStamps,
 type CompressedPhoto
} from "./stamps"
import {TRIP_DATES} from "./fuji"

const dateLabelOf=(d:number)=>`1/${14+d}（${days[d]||''}）`
const fmtTs=(n:number)=>n?new Date(n).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''

export interface SaveOptions{
 stay?:boolean
 noQueue?:boolean
}

export function StampWall({
 day,
 rows,
 pendingRows,
 names,
 me,
 canPrivate,
 offline,
 syncedAt,
 busy,
 onToast,
 onSave
}:{
 day:number
 rows:Row[]
 pendingRows:Row[]
 names:string[]
 me:number
 canPrivate:boolean
 offline:boolean
 syncedAt:number
 busy:boolean
 onToast:(m:string)=>void
 onSave:(rows:Row[],opts?:SaveOptions)=>Promise<boolean>
}){
 const stamps=useMemo(()=>listAllStamps(rows),[rows])
 const quota=useMemo(()=>computeWallQuota(rows),[rows])
 const photos=useMemo(()=>
  rows
   .filter(x=>!x.removed&&x.kind==='photo'&&typeof x.photoData==='string'&&x.photoData.length>0)
   .sort((a,b)=>(b.when||0)-(a.when||0)||(b.seq||0)-(a.seq||0)),
  [rows]
 )

 const [dayFilter,setDayFilter]=useState<number>(-1)
 const [onlyUnchecked,setOnlyUnchecked]=useState(false)
 const [showAddStamp,setShowAddStamp]=useState(false)
 const [stampTitle,setStampTitle]=useState('')
 const [stampDay,setStampDay]=useState(day)
 const [stampPlace,setStampPlace]=useState('')
 const [stampNote,setStampNote]=useState('')

 const [photoParent,setPhotoParent]=useState<string>('')
 const [photoTitle,setPhotoTitle]=useState('')
 const [photoDate,setPhotoDate]=useState(TRIP_DATES[day]||TRIP_DATES[0])
 const [compressed,setCompressed]=useState<CompressedPhoto|null>(null)
 const [compressing,setCompressing]=useState(false)
 const [photoErr,setPhotoErr]=useState('')
 const [confirmDeleteId,setConfirmDeleteId]=useState('')
 const [zoomPhoto,setZoomPhoto]=useState<Row|null>(null)
 const fileInputRef=useRef<HTMLInputElement>(null)
 const uploadSectionRef=useRef<HTMLElement>(null)

 const hasPendingStamp=pendingRows.some(r=>r.kind==='stamp'||r.kind==='stamp_mark')

 const stampStats=useMemo(()=>{
  let myCount=0
  let totalMarks=0
  for(const s of stamps){
   const st=getStampCheckState(s.id,rows,pendingRows)
   if(me>=0&&st.members[me])myCount++
   totalMarks+=st.members.filter(Boolean).length
  }
  return {myCount,totalMarks}
 },[stamps,rows,pendingRows,me])

 const filteredStamps=useMemo(()=>stamps.filter(s=>{
  if(dayFilter>=0&&s.day!==dayFilter)return false
  if(onlyUnchecked&&me>=0&&getStampCheckState(s.id,rows,pendingRows).members[me])return false
  return true
 }),[stamps,dayFilter,onlyUnchecked,rows,pendingRows,me])

 const stampTitleById=useMemo(()=>{
  const map=new Map<string,string>()
  for(const s of stamps)map.set(s.id,s.title)
  return map
 },[stamps])

 if(!canPrivate||me<0)return null

 async function toggleCheckIn(stampId:string,stampLabel:string,stampDayNo:number){
  const markId=`mark_${stampId}_${me}`
  const existing=rows.find(x=>x.kind==='stamp_mark'&&x.id===markId)
  const st=getStampCheckState(stampId,rows,pendingRows)
  const nextDone=!st.members[me]
  const nextRow:Row={
   id:markId,
   kind:'stamp_mark',
   title:stampLabel.slice(0,80),
   day:stampDayNo,
   v:existing?.v??0,
   member:me,
   parent:stampId,
   done:nextDone,
   date:TRIP_DATES[stampDayNo]||TRIP_DATES[0],
   removed:false
  }
  await onSave([nextRow],{stay:true})
 }

 async function handleCreateStamp(e:FormEvent){
  e.preventDefault()
  const title=stampTitle.trim()
  if(!title){onToast('請填寫集章地點名稱');return}
  const newStamp:Row={
   id:'u'+crypto.randomUUID(),
   kind:'stamp',
   title:title.slice(0,80),
   day:stampDay,
   v:0,
   cat:'自訂集章',
   place:stampPlace.trim().slice(0,120)||undefined,
   note:stampNote.trim().slice(0,300)||undefined,
   member:me
  }
  const ok=await onSave([newStamp],{stay:true})
  if(ok||offline){
   setStampTitle('')
   setStampPlace('')
   setStampNote('')
   setShowAddStamp(false)
  }
 }

 async function handleDeleteCustomStamp(stampRow:Row){
  if(offline){
   onToast('離線中無法刪除集章點，請恢復連線後再試')
   return
  }
  await onSave([{...stampRow,removed:true}],{stay:true,noQueue:true})
 }

 async function handleFileSelect(e:ChangeEvent<HTMLInputElement>){
  const file=e.target.files?.[0]
  setPhotoErr('')
  if(!file){setCompressed(null);return}
  setCompressing(true)
  try{
   const result=await compressPhotoFile(file)
   setCompressed(result)
   if(!photoTitle.trim()){
    const baseName=file.name.replace(/\.[^.]+$/,'').slice(0,40)
    setPhotoTitle(photoParent?(stampTitleById.get(photoParent)||baseName||'旅遊紀念'):(baseName||'東京富士山紀念'))
   }
  }catch(err){
   setCompressed(null)
   setPhotoErr(err instanceof Error?err.message:'無法處理此相片')
  }finally{
   setCompressing(false)
  }
 }

 async function handleUploadPhoto(e:FormEvent){
  e.preventDefault()
  if(offline){
   setPhotoErr('目前離線，相片上傳需在連線狀態下進行（確保容量上限與三人同步）')
   return
  }
  if(quota.isFull){
   setPhotoErr('相片牆已達容量上限，請先刪除舊相片再上傳')
   return
  }
  if(!compressed){
   setPhotoErr('請先選擇並壓縮相片')
   return
  }
  const title=photoTitle.trim()
  if(!title){
   setPhotoErr('請填寫相片標題或紀念說明')
   return
  }
  const selectedStamp=stamps.find(s=>s.id===photoParent)
  const photoRow:Row={
   id:'u'+crypto.randomUUID(),
   kind:'photo',
   title:title.slice(0,80),
   day:selectedStamp?selectedStamp.day:day,
   v:0,
   member:me,
   parent:photoParent||undefined,
   date:photoDate||TRIP_DATES[day]||TRIP_DATES[0],
   photoData:compressed.dataUrl,
   photoBytes:compressed.compressedBytes,
   photoW:compressed.width,
   photoH:compressed.height
  }
  const ok=await onSave([photoRow],{stay:true,noQueue:true})
  if(ok){
   setCompressed(null)
   setPhotoTitle('')
   setPhotoErr('')
   if(fileInputRef.current)fileInputRef.current.value=''
   onToast('已將縮圖分享給三位旅伴')
  }
 }

 async function handleDeleteOwnPhoto(photo:Row){
  if(photo.member!==me){
   onToast('僅可刪除自己上傳的相片')
   return
  }
  if(offline){
   onToast('離線中無法刪除雲端相片，請恢復連線後再試')
   return
  }
  const ok=await onSave([{
   ...photo,
   removed:true,
   photoData:undefined,
   photoBytes:undefined,
   photoW:undefined,
   photoH:undefined
  }],{stay:true,noQueue:true})
  if(ok){
   setConfirmDeleteId('')
   if(zoomPhoto?.id===photo.id)setZoomPhoto(null)
   onToast('已刪除自己的相片並釋放容量')
  }
 }

 function jumpToPhotoUpload(stampId:string,stampTitleText:string,stampDayNo:number){
  setPhotoParent(stampId)
  setPhotoDate(TRIP_DATES[stampDayNo]||TRIP_DATES[0])
  if(!photoTitle.trim())setPhotoTitle(stampTitleText.slice(0,40))
  uploadSectionRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'})
 }

 return <div className="toolBody stampWallRoot">
  <div className="cacheStatus">
   <span className="tag status0"><Lock/>僅三席位可見 · 預設不公開</span>
   <span className={`tag ${offline?'status2':'status1'}`}>
    {offline?<><WifiOff/>離線快取檢視</>:<><ShieldCheck/>已連線三人同步</>}
   </span>
  </div>

  {offline&&<div className="fujiAlertItem isWarn" role="status">
   <WifiOff/>
   <div>
    <b>離線模式（{syncedAt?`上次同步 ${fmtTs(syncedAt)}`:'本機快取'} · 非即時三人狀態）</b>
    <span>集章打卡可暫存「待同步佇列」，恢復連線後自動送出；相片上傳／刪除與旅伴最新相片須恢復連線後進行，避免容量衝突。</span>
   </div>
  </div>}

  {hasPendingStamp&&<div className="fujiAlertItem isInfo" role="status">
   <CheckCircle2/>
   <div>
    <b>尚有離線集章打卡等待同步</b>
    <span>待網路恢復後將自動寫入雲端手帳，未同步前僅顯示於本機。</span>
   </div>
  </div>}

  <div className="two stampStatsGrid">
   <div className="statPill">
    <small><Stamp/> 我的集章進度</small>
    <strong>{stampStats.myCount} / {stamps.length}</strong>
    <small>三人累計打卡 {stampStats.totalMarks} 次</small>
   </div>
   <div className="statPill">
    <small><Camera/> 私密相片牆配額</small>
    <strong>{quota.count} / {quota.maxCount} 張</strong>
    <small>{formatBytes(quota.totalBytesEst)} / {formatBytes(Math.round(quota.maxChars*0.75))}</small>
   </div>
  </div>

  <section className="helperBox">
   <div className="heading">
    <h3><Award/>紀念集章打卡</h3>
    <button type="button" className="tiny" onClick={()=>setShowAddStamp(v=>!v)}>
     <Plus/>{showAddStamp?'收合表單':'新增自訂點'}
    </button>
   </div>

   {showAddStamp&&<form className="editform stampAddForm" onSubmit={handleCreateStamp}>
    <div className="two">
     <label>地點名稱<input value={stampTitle} maxLength={60} placeholder="例如：東京鐵塔夜景" required onChange={e=>setStampTitle(e.target.value)}/></label>
     <label>行程日<select value={stampDay} onChange={e=>setStampDay(Number(e.target.value))}>{[0,1,2,3,4,5,6,7].map(d=><option key={d} value={d}>DAY {d+1} · {dateLabelOf(d)}</option>)}</select></label>
    </div>
    <label>位置補充（選填）<input value={stampPlace} maxLength={100} placeholder="例如：芝公園／赤羽橋站" onChange={e=>setStampPlace(e.target.value)}/></label>
    <label>紀念小記（選填）<input value={stampNote} maxLength={200} placeholder="例如：三人拍富士山倒影紀念" onChange={e=>setStampNote(e.target.value)}/></label>
    <button type="submit" className="primary" disabled={busy}>儲存集章點</button>
   </form>}

   <div className="filters">
    <button type="button" className={dayFilter===-1?'selected':''} onClick={()=>setDayFilter(-1)}>全部日期</button>
    {[0,1,2,3,4,5,6,7].map(d=><button key={d} type="button" className={dayFilter===d?'selected':''} onClick={()=>setDayFilter(d)}>D{d+1}</button>)}
    <button type="button" className={onlyUnchecked?'selected':''} onClick={()=>setOnlyUnchecked(v=>!v)}>我未打卡</button>
   </div>

   <div className="stampList">
    {filteredStamps.length===0&&<p className="advice">這個篩選條件下沒有集章點。</p>}
    {filteredStamps.map(s=>{
     const st=getStampCheckState(s.id,rows,pendingRows)
     const myChecked=st.members[me]
     const isPendingMine=st.pendingMember===me
     return <div key={s.id} className={`stampCard ${myChecked?'isChecked':''}`}>
      <div className="stampCardHead">
       <div className="grow">
        <div className="inline stampBadges">
         <span className="tag">DAY {s.day+1} · {dateLabelOf(s.day)}</span>
         <span className="opTag">{s.area}</span>
         {isPendingMine&&<span className="tag status2">待同步（離線）</span>}
        </div>
        <b>{s.title}</b>
        {s.place&&<small className="stampPlace"><MapPin/>{s.place}</small>}
        {s.note&&<small>{s.note}</small>}
       </div>
       {!s.isPreset&&s.row&&s.row.member===me&&<button type="button" className="bare" aria-label={`移除集章點 ${s.title}`} onClick={()=>handleDeleteCustomStamp(s.row!)}><Trash2/></button>}
      </div>

      <div className="stampMembersRow" aria-label="三人打卡狀態">
       {[0,1,2].map(idx=>{
        const checked=st.members[idx]
        const dt=st.dates[idx]
        const isPendingSeat=st.pendingMember===idx
        return <span key={idx} className={`stampMemberPill ${checked?'done':''}`}>
         {checked?<Check/>:<span className="dot"/>}
         <b>{names[idx]||`旅伴 ${'ABC'[idx]}`}</b>
         <small>{isPendingSeat?'待同步':checked?(dt?dt.slice(5):'已打卡'):'未打卡'}</small>
        </span>
       })}
      </div>

      <div className="inline stampActions">
       <button
        type="button"
        className={myChecked?'outline':'primary'}
        disabled={busy}
        onClick={()=>toggleCheckIn(s.id,s.title,s.day)}
       >
        <Stamp/>{myChecked?'已打卡（點此取消）':'我要打卡'}
       </button>
       <button type="button" className="tiny" onClick={()=>jumpToPhotoUpload(s.id,s.title,s.day)}>
        <Camera/>傳這站相片
       </button>
      </div>
     </div>
    })}
   </div>
  </section>

  <section className="helperBox" ref={uploadSectionRef}>
   <div className="heading">
    <h3><ImagePlus/>三人私密相片牆</h3>
    <span className="tag status0">僅三席位可見</span>
   </div>
   <p className="advice">
    <ShieldCheck/> 只分享給三位旅伴，請勿上傳票券或證件。公開唯讀連結與未認領／第四帳號皆無法讀取或寫入。本機自動縮圖至 ≤720px、≤40 KB 並移除 EXIF GPS，總上限 {quota.maxCount} 張（約 {formatBytes(Math.round(quota.maxChars*0.75))}）以控管雲端成本。
   </p>
   <progress max={quota.maxCount} value={quota.count}/>

   <form className="editform" onSubmit={handleUploadPhoto}>
    <div className="two">
     <label>關聯集章點（選填）
      <select value={photoParent} onChange={e=>setPhotoParent(e.target.value)} disabled={offline||quota.isFull}>
       <option value="">一般旅程紀念</option>
       {stamps.map(s=><option key={s.id} value={s.id}>DAY {s.day+1} · {s.title}</option>)}
      </select>
     </label>
     <label>拍攝日期
      <input type="date" value={photoDate} onChange={e=>setPhotoDate(e.target.value)} disabled={offline||quota.isFull}/>
     </label>
    </div>
    <label>相片說明（僅三席位可見）
     <input value={photoTitle} maxLength={80} placeholder="例如：清晨 06:40 大石公園看見完整富士山" disabled={offline||quota.isFull} onChange={e=>setPhotoTitle(e.target.value)}/>
    </label>
    <label className={`photoPickerBtn ${offline||quota.isFull?'disabled':''}`}>
     <input
      ref={fileInputRef}
      type="file"
      accept="image/*"
      disabled={offline||quota.isFull||compressing}
      onChange={handleFileSelect}
     />
     <span>
      <Camera/>
      {offline
       ?'離線中：需恢復連線才能上傳／刪除相片'
       :quota.isFull
        ?'已達 12 張上限：請先刪除自己的舊相片'
        :compressing
         ?'本機壓縮與去 EXIF 處理中…'
         :'選擇或拍攝相片（本機壓縮上傳）'}
     </span>
    </label>

    {photoErr&&<p className="warn" role="alert">{photoErr}</p>}

    {compressed&&<div className="photoPreviewBox">
     <img src={compressed.dataUrl} alt="壓縮後預覽"/>
     <div className="grow">
      <b>已本機壓縮並移除 EXIF 資訊</b>
      <small>{formatBytes(compressed.originalBytes)} → {formatBytes(compressed.compressedBytes)}（{compressed.width}×{compressed.height}）</small>
     </div>
     <button type="submit" className="primary" disabled={busy||offline}>
      {busy?'上傳中…':'上傳相片'}
     </button>
    </div>}
   </form>

   {zoomPhoto&&<div className="bigPhraseCard photoZoomBox" role="region" aria-label="放大檢視私密相片">
    <div className="heading">
     <b>{zoomPhoto.title}</b>
     <button type="button" className="tiny" onClick={()=>setZoomPhoto(null)}><Minimize2/>關閉放大</button>
    </div>
    <img src={zoomPhoto.photoData} alt={zoomPhoto.title} className="photoZoomImg"/>
    <small>
     {names[zoomPhoto.member??0]||'旅伴'} · {zoomPhoto.date||dateLabelOf(zoomPhoto.day)}
     {zoomPhoto.parent&&stampTitleById.get(zoomPhoto.parent)?` · ${stampTitleById.get(zoomPhoto.parent)}`:''}
     {zoomPhoto.photoBytes?` · ${formatBytes(zoomPhoto.photoBytes)}`:''}
    </small>
   </div>}

   {photos.length===0?<p className="advice">目前還沒有相片，挑選一張三人旅途紀念照開始吧！</p>:<div className="photoWallGrid">
    {photos.map(p=>{
     const isMine=p.member===me
     const confirming=confirmDeleteId===p.id
     return <article key={p.id} className="photoWallCard">
      <button type="button" className="photoThumbBtn" aria-label={`放大查看 ${p.title}`} onClick={()=>setZoomPhoto(p)}>
       <img src={p.photoData} alt={p.title} loading="lazy"/>
       <span className="photoZoomHint"><Maximize2/></span>
      </button>
      <div className="photoMeta">
       <b>{p.title}</b>
       <small>{names[p.member??0]||'旅伴'} · {p.date||dateLabelOf(p.day)}{p.photoBytes?` · ${formatBytes(p.photoBytes)}`:''}</small>
       {p.parent&&stampTitleById.get(p.parent)&&<span className="opTag">{stampTitleById.get(p.parent)}</span>}
      </div>
      {isMine&&<div className="inline photoOwnerActions">
       {confirming?<>
        <button type="button" className="ink red" disabled={busy||offline} onClick={()=>handleDeleteOwnPhoto(p)}>確認刪除</button>
        <button type="button" className="tiny" onClick={()=>setConfirmDeleteId('')}>取消</button>
       </>:<button type="button" className="tiny" disabled={busy||offline} onClick={()=>setConfirmDeleteId(p.id)}>
        <Trash2/>刪除我的相片
       </button>}
      </div>}
     </article>
    })}
   </div>}
  </section>
 </div>
}
