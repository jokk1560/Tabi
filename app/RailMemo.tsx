import {useEffect,useState} from 'react'
import {clock,dateAt,jstNow,weekend} from './railClock'
import {Bookmark} from 'lucide-react'

type Memo={departure:number,created:number,summary:string,text:string}
const key=(seat:number)=>'tabi27-rail-19:'+seat
const get=(seat:number):Memo[]=>{
 if(!Number.isInteger(seat)||seat<0||seat>2)return []
 const items=JSON.parse(localStorage.getItem(key(seat))||'[]')
 if(!Array.isArray(items))throw Error()
 return items.filter(m=>m&&Number.isSafeInteger(m.departure)&&Math.abs(m.departure)<1e8&&Number.isSafeInteger(m.created)&&Math.abs(m.created)<1e8&&typeof m.summary==='string'&&typeof m.text==='string')
}
export function SaveMemo({seat,departure,text,summary}:{seat:number,departure:number,text:string,summary:string}){
 const [status,tell]=useState('')
 function save(){
  if(seat<0||seat>2)return
  try{
   const list=get(seat)
   if(list.some(x=>x.text===text)){tell('這班已存在');return}
   if(list.length>=40){tell('已達 40 筆，請先整理本機備忘');return}
   const next:Memo={departure,summary,text,created:jstNow()}
   localStorage.setItem(key(seat),JSON.stringify([next,...list]))
   window.dispatchEvent(new Event('tabi-rail-save'))
   tell('已存本機 · '+dateAt(departure).slice(5))
  }catch{tell('無法儲存，請改用複製')}
 }
 return <button type="button" className="ink" onClick={save}><Bookmark/>{status||'存本機備忘'}</button>
}
export function RailMemo({seat,day,offline}:{seat:number,day?:number,offline:boolean}){
 const [items,set]=useState<Memo[]>([])
 const [err,fail]=useState(false)
 const [now,tick]=useState(jstNow)
 useEffect(()=>{
  function read(){try{set(get(seat));fail(false)}catch{fail(true)}}
  read()
  window.addEventListener('tabi-rail-save',read)
  window.addEventListener('storage',read)
  return ()=>{window.removeEventListener('tabi-rail-save',read);window.removeEventListener('storage',read)}
 },[seat])
 useEffect(()=>{
  if(items.length===0)return
  const timer=setInterval(()=>tick(jstNow()),30000)
  return ()=>clearInterval(timer)
 },[items.length])
 const visible=day===undefined?items:items.filter(m=>dateAt(m.departure)==='2027-01-'+(14+day))
 if(err)return <small>本機備忘無法讀取。</small>
 if(!visible.length)return null
 function forget(m:Memo){
  if(!window.confirm('移除這筆本機班次備忘？不影響共同的每日行程。'))return
  try{
   localStorage.setItem(key(seat),JSON.stringify(get(seat).filter(x=>x.text!==m.text||x.created!==m.created)))
   window.dispatchEvent(new Event('tabi-rail-save'))
  }catch{fail(true)}
 }
 return <details className="railMemo"><summary><Bookmark size={15}/> {day===undefined?'本機':'當日'}班次備忘 · {visible.length}</summary>
 <small>只存這部裝置，未同步旅伴。班表可能調整，出發前請再查詢。</small>
 {visible.sort((a,b)=>day===undefined?b.created-a.created:a.departure-b.departure).map(m=><details key={m.created+m.text}>
 <summary>{dateAt(m.departure).slice(5)} {clock(m.departure)}　{m.summary}</summary>
 <small>{offline?'離線 · ':''}{dateAt(m.created)} {clock(m.created)} 儲存 · {weekend(m.departure-180)?'假日':'平日'}班表 · 非即時</small>
 {m.departure<=now?<b>這班可能已發車</b>:dateAt(now)!==dateAt(m.departure)&&<b>非今日班次</b>}
 <p>{m.text}</p>
 <button className="ink" type="button" onClick={()=>forget(m)}>移除這筆備忘</button>
 </details>)}</details>
}
