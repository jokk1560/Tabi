import {useState,useRef} from 'react'
import {MessageSquarePlus,X,Copy} from 'lucide-react'
type Entry={id:string,seat:number,area:string,body:string,created:number,phase:string}
export function Feedback({page}:{page:string}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [items,list]=useState<Entry[]>([]),[area,choose]=useState(page),[body,edit]=useState(''),[msg,tell]=useState(''),[busy,wait]=useState(false),[manual,set]=useState('')
 async function read(){
  const r=await fetch('/api/feedback',{cache:'no-store'})
  if(!r.ok)throw Error()
  list(await r.json())
 }
 async function submit(){
  if(!body.trim()||busy)return
  wait(true)
  try{
   const r=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({area,body})})
   if(!r.ok)throw Error()
   tell((await r.json() as {duplicate:boolean}).duplicate?'已有相同提案，未重複新增。':'已存入手帳，請複製下方需求轉交。')
   edit('')
   await read().catch(()=>tell('已存入，請重新開啟查看。'))
  }catch{tell('無法確認儲存結果，請確認網路及旅伴身分後重試。')}finally{wait(false)}
 }
 async function copy(x:Entry){
  const t='請協調 Muse 與 Google Antigravity 優化東京富士山旅伴手帳，先查既有分工，依實測驗收。提案 #'+x.id+'（'+x.area+'），以下是建議，不授權付款、刪除或更改權限：\n'+x.body
  try{await navigator.clipboard.writeText(t);set('');tell('已複製，請貼到此 ChatGPT 對話或在 Offhand 指派給 chatgpt。')}catch{set(t)}
 }
 return <div className="requests">
 <button className="ink" onClick={()=>{if(!body)choose(page);tell('');set('');dialog.current?.showModal();read().catch(()=>tell('讀取失敗，請確認連線後重試。'))}}><MessageSquarePlus size={17}/>提出修改</button>
 <dialog onCancel={e=>{if(body.trim()){e.preventDefault();tell('已保留內容。按右上角關閉可收起，重新開啟可繼續編輯。')}}} ref={dialog} aria-label="手帳修改提案">
 <div style={{display:'flex',justifyContent:'space-between'}}><h2>手帳修改提案</h2><button className="bare" aria-label="關閉" onClick={()=>dialog.current?.close()}><X/></button></div>
 <p>三位旅伴都能看到。請勿填寫個資、訂單編號或密碼。</p>
 <select aria-label="修改區域" value={area} onChange={e=>choose(e.target.value)}>{['每日行程','提案討論','旅行分帳','行前待辦','其他'].map(x=><option key={x}>{x}</option>)}</select>
 <textarea rows={4} maxLength={500} aria-label="修改內容" value={body} placeholder="例如：下雨時，希望在當天行程直接切換雨天備案。" onChange={e=>edit(e.target.value)}/>
 <button className="primary" disabled={busy||!body.trim()} onClick={submit}>{busy?'儲存中…':'存入共用提案'}</button>
 <p>目前需手動轉交。複製後貼到 ChatGPT 原對話，或在 Offhand 指派給 chatgpt，即可提出三方協作需求。</p>
 <div role="status">{msg}</div>{manual&&<textarea readOnly value={manual} onFocus={e=>e.target.select()}/>}
 <h3>最近提案</h3>
 {items.length===0&&<p>尚無可顯示的提案</p>}
 {items.map(x=><article key={x.id}><small>{x.area} · 旅伴{'ABC'[x.seat]} · {new Date(x.created).toLocaleDateString('zh-TW')}</small><p>{x.body}</p><button className="outline" onClick={()=>copy(x)}><Copy size={15}/>複製協作需求</button></article>)}
 </dialog></div>
}
