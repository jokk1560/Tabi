"use client"
import {useMemo,useRef,useState} from "react"
import {Camera,Download,ImagePlus,Languages} from "lucide-react"

// 菜單照片翻譯（精簡版）：選圖 → 確認送 Google → 中文疊圖／原圖／中日對照。
// 只在三席位私人模式掛載（TravelTools canPrivate），公開唯讀連結看不到入口。
type Item={kind:string,jp:string,zh:string,box:[number,number,number,number],vertical:boolean,uncertain:boolean}
type Box=[number,number,number,number]
type View='overlay'|'original'|'compare'

function clampBox(raw:Box):Box{
 let [t,l,b,r]=raw
 if(t>b)[t,b]=[b,t]
 if(l>r)[l,r]=[r,l]
 t=Math.max(0,Math.min(1000,t))
 l=Math.max(0,Math.min(1000,l))
 b=Math.max(0,Math.min(1000,b))
 r=Math.max(0,Math.min(1000,r))
 if(b-t<18){const m=(t+b)/2;t=Math.max(0,m-9);b=Math.min(1000,t+18);if(b-t<18)t=Math.max(0,b-18)}
 if(r-l<35){const m=(l+r)/2;l=Math.max(0,m-17.5);r=Math.min(1000,l+35);if(r-l<35)l=Math.max(0,r-35)}
 return [t,l,b,r]
}

// 消除相鄰標籤重疊並夾限於圖片邊界 [0, 1000]
function resolveOverlayBoxes(items:Item[]):Box[]{
 const boxes=items.map(it=>clampBox(it.box))
 const order=boxes.map((_,i)=>i).sort((a,b)=>boxes[a][0]-boxes[b][0]||boxes[a][1]-boxes[b][1])
 const gap=2
 for(let i=0;i<order.length;i++){
  for(let j=i+1;j<order.length;j++){
   const ia=order[i],ib=order[j]
   const a=boxes[ia],b=boxes[ib]
   const ox=Math.min(a[3],b[3])-Math.max(a[1],b[1])
   const oy=Math.min(a[2],b[2])-Math.max(a[0],b[0])
   if(ox<=0||oy<=0)continue
   if(oy<=ox){
    const mid=(a[2]+b[0])/2
    const newAB=Math.max(a[0]+10,mid-gap/2)
    const newBT=Math.min(b[2]-10,mid+gap/2)
    if(newAB<newBT){a[2]=newAB;b[0]=newBT}
    else{b[0]=Math.min(990,a[2]+gap);if(b[2]<=b[0]+10)b[2]=Math.min(1000,b[0]+14)}
   }else{
    if(a[1]<=b[1]){
     const mid=(a[3]+b[1])/2
     const newAR=Math.max(a[1]+16,mid-gap/2)
     const newBL=Math.min(b[3]-16,mid+gap/2)
     if(newAR<newBL){a[3]=newAR;b[1]=newBL}
    }else{
     const mid=(b[3]+a[1])/2
     const newBR=Math.max(b[1]+16,mid-gap/2)
     const newAL=Math.min(a[3]-16,mid+gap/2)
     if(newBR<newAL){b[3]=newBR;a[1]=newAL}
    }
   }
  }
 }
 return boxes.map(([t,l,b,r])=>[Math.max(0,t),Math.max(0,l),Math.min(1000,Math.max(t+10,b)),Math.min(1000,Math.max(l+16,r))])
}

function weightedLength(text:string):number{
 let n=0
 for(const ch of text)n+=/[\x20-\x7e]/.test(ch)?0.58:1
 return Math.max(1,n)
}

function fitOverlayText(text:string,boxW:number,boxH:number,verticalHint:boolean){
 const isVert=(verticalHint&&boxH>boxW*1.15)||(boxH>boxW*1.85)
 const len=weightedLength(text)
 let best=1.4
 if(isVert){
  for(let cols=1;cols<=3;cols++){
   const fsH=(boxH*0.9)/Math.max(1,len/cols)
   const fsW=(boxW*0.86)/(cols*1.18)
   best=Math.max(best,Math.min(fsH,fsW))
  }
 }else{
  for(let lines=1;lines<=4;lines++){
   const fsW=(boxW*0.92)/Math.max(1,len/lines)
   const fsH=(boxH*0.88)/(lines*1.18)
   best=Math.max(best,Math.min(fsW,fsH))
  }
 }
 return {isVert,fontSizeCqw:Math.min(4.6,Math.max(1.35,best))}
}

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
 const [aspect,setAspect]=useState(1.33)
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
   const modelTag=data.model?`（${data.model.split('/').pop()}）`:''
   if(data?.isBackup){
    setBackupNote(`已自動切換 Workers AI 備援模型${modelTag}完成翻譯，請核對原圖。`)
    setMsg(`已使用 Workers AI 備援翻出 ${dishes.length} 項。點中文看日文大字，請核對原圖。`)
   }else{
    setBackupNote('')
    setMsg(`已翻出 ${dishes.length} 項${modelTag}。點中文看日文大字，黃色處請核對原圖。`)
   }
  }catch(e){
   setBackupNote('')
   setMsg(e instanceof Error?e.message:'翻譯失敗，請稍後再試。')
  }finally{setBusy(false)}
 }
 const shown=useMemo(()=>items.filter(i=>i.kind!=='price'&&i.zh),[items])
 const resolvedBoxes=useMemo(()=>resolveOverlayBoxes(shown),[shown])

 async function saveImage(){
  const img=stageRef.current?.querySelector('img')
  if(!img)return
  const c=document.createElement('canvas')
  c.width=img.naturalWidth;c.height=img.naturalHeight
  const ctx=c.getContext('2d')!
  ctx.drawImage(img,0,0)
  if(view==='overlay'){
   const imgAspect=c.height/Math.max(1,c.width)
   shown.forEach((it,idx)=>{
    const [top,left,bottom,right]=resolvedBoxes[idx]||it.box
    const x=left/1000*c.width,y=top/1000*c.height
    const w=Math.max(1,(right-left)/1000*c.width),h=Math.max(1,(bottom-top)/1000*c.height)
    const boxW=(right-left)/10,boxH=((bottom-top)/10)*imgAspect
    const {fontSizeCqw}=fitOverlayText(it.zh,boxW,boxH,it.vertical)
    const px=Math.max(11,Math.min(h*0.8,fontSizeCqw/100*c.width))
    ctx.fillStyle=it.uncertain?'rgba(255,243,176,0.94)':'rgba(255,253,244,0.94)'
    ctx.fillRect(x,y,w,h)
    ctx.fillStyle='#1c3857'
    ctx.font=`650 ${px}px sans-serif`
    ctx.textBaseline='middle'
    ctx.fillText(it.zh,x+3,y+h/2,Math.max(4,w-6))
   })
  }
  const a=document.createElement('a')
  a.href=c.toDataURL('image/png');a.download='tabi-menu-translated.png';a.click()
  onToast('已存圖')
 }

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
    ?<div ref={stageRef} style={{position:'relative',lineHeight:0,containerType:'inline-size',overflow:'hidden',borderRadius:12}}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="菜單照片" style={{width:'100%',display:'block',borderRadius:12}} onLoad={e=>{
       const im=e.currentTarget
       if(im.naturalWidth>0&&im.naturalHeight>0)setAspect(im.naturalHeight/im.naturalWidth)
      }}/>
      {view==='overlay'&&shown.map((it,i)=>{
       const [top,left,bottom,right]=resolvedBoxes[i]||it.box
       const boxW=(right-left)/10
       const boxH=((bottom-top)/10)*aspect
       const {isVert,fontSizeCqw}=fitOverlayText(it.zh,boxW,boxH,it.vertical)
       return <button key={i} type="button" onClick={()=>setZoom(it)} aria-label={`${it.zh}（${it.jp}）`}
        style={{position:'absolute',top:`${top/10}%`,left:`${left/10}%`,width:`${boxW}%`,height:`${(bottom-top)/10}%`,
         display:'flex',alignItems:'center',justifyContent:'center',
         writingMode:isVert?'vertical-rl':'horizontal-tb',
         background:it.uncertain?'rgba(255,243,176,.93)':'rgba(255,253,244,.92)',color:'#1c3857',
         border:'1px solid rgba(28,56,87,.14)',borderRadius:4,boxShadow:'0 1px 3px rgba(0,0,0,.16)',
         fontSize:`${fontSizeCqw.toFixed(2)}cqw`,fontWeight:650,lineHeight:1.12,padding:'1px 2px',
         overflow:'hidden',wordBreak:'break-word',cursor:'pointer',textAlign:'center'}}>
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
