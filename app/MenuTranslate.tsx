"use client"
import {useRef,useState} from "react"
import {Camera,Download,ImagePlus,Languages} from "lucide-react"

// 菜單照片翻譯（精簡版）：選圖 → 確認送 Google → 中文疊圖／原圖／中日對照。
// 只在三席位私人模式掛載（TravelTools canPrivate），公開唯讀連結看不到入口。
type Item={kind:string,jp:string,zh:string,box:[number,number,number,number],vertical:boolean,uncertain:boolean}
type View='overlay'|'original'|'compare'

export function MenuTranslate({onToast}:{onToast:(m:string)=>void}){
 const [url,setUrl]=useState('')
 const [file,setFile]=useState<File|null>(null)
 const [items,setItems]=useState<Item[]>([])
 const [view,setView]=useState<View>('overlay')
 const [busy,setBusy]=useState(false)
 const [msg,setMsg]=useState('')
 const [backupNote,setBackupNote]=useState('')
 const [zoom,setZoom]=useState<Item|null>(null)
 const [remaining,setRemaining]=useState<number|null>(null)
 const stageRef=useRef<HTMLDivElement>(null)

 function pick(f:File|null){
  if(!f)return
  if(f.type!=='image/jpeg'&&f.type!=='image/png'){setMsg('請選擇 JPEG 或 PNG 照片（iPhone 照片請用螢幕截圖或先轉 JPEG）。');return}
  if(url)URL.revokeObjectURL(url)
  setFile(f);setUrl(URL.createObjectURL(f));setItems([]);setMsg('');setBackupNote('');setView('overlay')
 }
 async function translate(){
  if(!file||busy)return
  if(!window.confirm('要將這張照片送到 Google 翻譯嗎？服務忙碌時，手帳會自動重試或改用備援模型。翻譯成功只算一張。'))return
  setBusy(true);setBackupNote('');setMsg('正在翻譯，Google 忙碌時會自動重試或切換備援，約需 10～40 秒。')
  try{
   // 一律縮到長邊 1280px JPEG 再送：手機截圖/PNG 原圖太大會讓上傳與辨識變慢甚至逾時。
   const img=await createImageBitmap(file)
   const scale=Math.min(1,1280/Math.max(img.width,img.height))
   const c=document.createElement('canvas')
   c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale))
   try{
    const ctx=c.getContext('2d')
    if(!ctx)throw new Error('無法處理照片，請改用較小的圖片。')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,c.width,c.height)
    ctx.drawImage(img,0,0,c.width,c.height)
   }finally{img.close()}
   const body=await new Promise<Blob>((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('照片處理失敗')),'image/jpeg',.8))
   const r=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':body.type||'image/jpeg'},body})
   const data=await r.json().catch(()=>null) as {items?:Item[],remaining?:number,error?:string,isBackup?:boolean,model?:string}|null
   if(!r.ok)throw new Error(data?.error||`翻譯暫時失敗（HTTP ${r.status}），請稍後再試。`)
   if(!Array.isArray(data?.items)||!data.items.length)throw new Error('未收到可用譯文，請重新整理後再試。')
   const itemsList=data.items
   const dishes=itemsList.filter((i:Item)=>i.kind!=='price')
   setItems(itemsList)
   if(dishes.length>0&&dishes.every((i:Item)=>i.box.every(v=>v===0)))setView('compare')
   if(typeof data?.remaining==='number')setRemaining(data.remaining as number)
   if(data?.isBackup){
    const modelTag=data.model?`（${data.model.split('/').pop()}）`:''
    setBackupNote(`已自動切換 Workers AI 備援模型${modelTag}完成翻譯，請核對原圖。`)
    setMsg(`已使用 Workers AI 備援翻出 ${dishes.length} 項。點中文看日文大字，請核對原圖。`)
   }else{
    setBackupNote('')
    setMsg(`已翻出 ${dishes.length} 項。點中文看日文大字，黃色處請核對原圖。`)
   }
  }catch(e){
   setBackupNote('')
   setMsg(e instanceof Error?e.message:'翻譯失敗，請稍後再試。')
  }finally{setBusy(false)}
 }
 async function saveImage(){
  const img=stageRef.current?.querySelector('img')
  if(!img)return
  const c=document.createElement('canvas')
  c.width=img.naturalWidth;c.height=img.naturalHeight
  const ctx=c.getContext('2d')!
  ctx.drawImage(img,0,0)
  if(view==='overlay'){
   for(const it of items){
    if(it.kind==='price'||!it.zh)continue
    const [top,left,bottom,right]=it.box
    const x=left/1000*c.width,y=top/1000*c.height,w=Math.max(1,(right-left)/1000*c.width),h=Math.max(1,(bottom-top)/1000*c.height)
    ctx.fillStyle=it.uncertain?'#fff3b0':'#fffdf4'
    ctx.fillRect(x,y,w,h)
    ctx.fillStyle='#1c3857'
    ctx.font=`600 ${Math.max(14,h*.72)}px sans-serif`
    ctx.textBaseline='middle'
    ctx.fillText(it.zh,x+4,y+h/2,w-8)
   }
  }
  const a=document.createElement('a')
  a.href=c.toDataURL('image/png');a.download='tabi-menu-translated.png';a.click()
  onToast('已存圖')
 }
 const shown=items.filter(i=>i.kind!=='price'&&i.zh)
 return <div>
  <p className="meta">拍下日文菜單，翻成中文疊在原圖上，價格保留原樣。照片只在你按下翻譯後送到 Google 辨識，不會存進手帳。{remaining!==null&&`今天還可翻 ${remaining} 張。`}</p>
  <div className="inline" style={{flexWrap:'wrap',margin:'10px 0'}}>
   <label className="primary" style={{cursor:'pointer'}}><Camera/>拍菜單<input type="file" disabled={busy} accept="image/jpeg,image/png" capture="environment" hidden onChange={e=>pick(e.target.files?.[0]||null)}/></label>
   <label className="outline" style={{cursor:'pointer'}}><ImagePlus/>從相簿選擇<input type="file" disabled={busy} accept="image/jpeg,image/png" hidden onChange={e=>pick(e.target.files?.[0]||null)}/></label>
   {file&&<button type="button" className="primary" disabled={busy} onClick={translate}><Languages/>{busy?'翻譯中…':'用 Gemini 翻譯'}</button>}
   {items.length>0&&<button type="button" className="outline" onClick={saveImage}><Download/>存圖</button>}
  </div>
  {msg&&<p role="status" className="meta">{msg}</p>}
  {backupNote&&<p role="status" className="meta" style={{background:'#fff8e1',color:'#7a4f01',padding:'6px 10px',borderRadius:8,margin:'6px 0'}}>{backupNote}</p>}
  {url&&<>
   <div className="filters" role="tablist" aria-label="檢視方式" style={{margin:'8px 0'}}>
    {([['overlay','中文疊圖'],['original','原圖'],['compare','中日對照']] as [View,string][]).map(([v,label])=>
     <button key={v} type="button" role="tab" aria-selected={view===v} className={view===v?'selected':''} onClick={()=>setView(v)}>{label}</button>)}
   </div>
   {view!=='compare'
    ?<div ref={stageRef} style={{position:'relative',lineHeight:0}}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="菜單照片" style={{width:'100%',borderRadius:12}}/>
      {view==='overlay'&&shown.map((it,i)=>{
       const [top,left,bottom,right]=it.box
       return <button key={i} type="button" onClick={()=>setZoom(it)} aria-label={`${it.zh}（${it.jp}）`}
        style={{position:'absolute',top:`${top/10}%`,left:`${left/10}%`,width:`${Math.max(4,(right-left)/10)}%`,height:`${Math.max(2.2,(bottom-top)/10)}%`,
         background:it.uncertain?'rgba(255,243,176,.94)':'rgba(255,253,244,.94)',color:'#1c3857',border:'none',borderRadius:4,
         fontSize:'clamp(10px,2.6vw,17px)',fontWeight:650,lineHeight:1.15,padding:'1px 3px',overflow:'hidden',cursor:'pointer',textAlign:'center'}}>
        {it.zh}</button>
      })}
     </div>
    :<div>{items.map((it,i)=>
      <button key={i} type="button" className="lineItem" style={{width:'100%',textAlign:'left',background:'none',border:'none',cursor:'pointer',padding:'8px 2px',borderBottom:'1px solid var(--line)'}} onClick={()=>setZoom(it)}>
       <b style={{minWidth:0}}>{it.zh||it.jp}</b><span className="meta">{it.jp}{it.uncertain?'（請核對原圖）':''}</span>
      </button>)}</div>}
  </>}
  {zoom&&<div role="dialog" aria-label="菜名放大" onClick={()=>setZoom(null)}
   style={{position:'fixed',inset:0,background:'rgba(20,30,45,.72)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:14,zIndex:60,padding:24,textAlign:'center'}}>
   <div style={{background:'#fff',borderRadius:16,padding:'28px 24px',maxWidth:520,width:'100%'}}>
    <div style={{fontSize:'2rem',fontWeight:750,lineHeight:1.3}}>{zoom.jp}</div>
    <div className="meta" style={{justifyContent:'center',marginTop:10,fontSize:'1.05rem'}}>{zoom.zh}{zoom.uncertain?'（辨識不確定，請核對原圖）':''}</div>
    <p className="meta" style={{justifyContent:'center',marginTop:14}}>把日文大字給店員看即可，點任意處關閉。</p>
   </div>
  </div>}
 </div>
}
