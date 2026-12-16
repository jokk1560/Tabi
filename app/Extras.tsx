import {useState,useEffect,useRef,type TouchEvent} from 'react'
import {Paperclip,FileText,GripVertical,Bookmark} from 'lucide-react'
import {swipeDay} from './moment'
import type {Row} from './model'
export function useSwipe(day:number,select:(i:number)=>void){
 const start=useRef<{x:number,y:number}|null>(null)
 return {
 onTouchStart(e:TouchEvent){
 const t=e.touches[0]
 start.current=e.touches.length===1&&!(e.target as Element).closest('input,textarea,select,.grip,.favorites,.leg,details,dialog')?{x:t.clientX,y:t.clientY}:null
 },
 onTouchCancel(){start.current=null},
 onTouchEnd(e:TouchEvent){
 const a=start.current;start.current=null
 if(!a||!e.changedTouches[0]||e.touches.length)return
 const dx=e.changedTouches[0].clientX-a.x,dy=e.changedTouches[0].clientY-a.y
 const next=swipeDay(day,dx,dy)
 if(next!==day)select(next)
 }}
}
type LocalFile={id:string,owner:string,name:string,file:Blob}
function access<T>(action:(s:IDBObjectStore)=>IDBRequest<T>,write=false):Promise<T>{
 return new Promise((resolve,reject)=>{
 const req=indexedDB.open('tabi-local-files',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('files',{keyPath:'id'}).createIndex('owner','owner')
 req.onerror=()=>reject(req.error)
 req.onsuccess=()=>{
 const db=req.result
 try{
 const tx=db.transaction('files',write?'readwrite':'readonly')
 const op=action(tx.objectStore('files'))
 tx.oncomplete=()=>{db.close();resolve(op.result)}
 tx.onabort=()=>{db.close();reject(tx.error)}
 }catch(e){db.close();reject(e)}
 }
 })
}
function Preview({entry}:{entry:LocalFile}){
 const [url,set]=useState('')
 useEffect(()=>{const u=URL.createObjectURL(entry.file);set(u);return ()=>URL.revokeObjectURL(u)},[entry])
 return <a href={url||undefined} target="_blank" rel="noopener noreferrer">{entry.file.type==='application/pdf'?<FileText/>:url&&<img alt="" src={url}/>}<span>{entry.name}</span></a>
}
export function LocalFiles({owner}:{owner:string}){
 const [files,list]=useState<LocalFile[]>([]),[msg,tell]=useState(''),[busy,wait]=useState(false)
 const input=useRef<HTMLInputElement>(null)
 useEffect(()=>{access(s=>s.index('owner').getAll(owner)).then(list).catch(()=>tell('無法讀取本機附件，請檢查瀏覽器儲存設定。'))},[owner])
 async function add(file:File){
 if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)||!file.size||file.size>15*1024*1024)return tell('請選擇 15 MB 內的 JPG、PNG、WebP 或 PDF。')
 wait(true)
 try{
 const entry={owner,id:crypto.randomUUID(),name:file.name,file}
 await access(s=>s.add(entry),true)
 list(prev=>[...prev,entry]);tell('已保存在這台裝置，點檔名可開啟。')
 }catch{tell('儲存失敗，請檢查本機空間。')}finally{wait(false)}
 }
 return <section className="localFiles"><div className="heading"><h3><Paperclip/>照片與票券</h3><button className="outline" disabled={busy} onClick={()=>input.current?.click()}>加入附件</button></div>
 <small>只存此瀏覽器，未上傳。共用裝置請勿存敏感票券，清除網站資料會失去附件，請保留原檔。</small>
 <input hidden type="file" ref={input} aria-label="選擇照片或票券" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{const f=e.target.files?.[0];if(f)add(f);e.target.value=''}}/>
 <div role="status">{msg}</div>{files.map(x=><Preview key={x.id} entry={x}/>)}</section>
}
export function Favorites({items,day,create,open,choose}:{items:Row[],day:number,create:()=>void,open:(x:Row)=>void,choose:(x:Row,d:number)=>void}){
 const [hover,over]=useState(-1)
 const [picked,pick]=useState<Row>()
 const bar=useRef<HTMLDivElement>(null)
 function hit(x:number,y:number){
 const buttons=bar.current?.querySelectorAll('button')||[]
 return Array.from(buttons).findIndex(b=>{const r=b.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom})
 }
 return <details className="favorites"><summary><Bookmark size={16}/>景點收藏 · {items.length}</summary>
 <button className="ink" onClick={create}>＋ 收藏新景點</button>
 {items.length>0&&<><small>拖曳握把到日期，或點「排入」選擇日期後確認。</small>
 <div ref={bar} className="pickDays">{Array.from({length:8},(_,i)=><button key={i} disabled={!picked} className={hover===i?'targetDay':''} onClick={()=>picked&&choose(picked,i)}>1/{14+i}</button>)}</div>
 {items.map(x=><div className={'favItem '+(picked?.id===x.id?'picked':'')} key={x.id}>
 <button className="grip" aria-label={'拖曳收藏 '+x.title} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pick(x)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))over(hit(e.clientX,e.clientY))}} onPointerCancel={()=>{over(-1);pick(undefined)}} onPointerUp={e=>{const i=hit(e.clientX,e.clientY);over(-1);if(i>=0)choose(x,i)}} onClick={()=>pick(x)}><GripVertical/></button>
 <button onClick={()=>open(x)}>{x.title}</button><button className="ink" onClick={()=>choose(x,day)}>排入 1/{14+day}</button></div>)}</>}
 </details>
}
