import {useRef,useState,useEffect} from 'react'
import {ArrowDown,ArrowUp,GripVertical,ArrowUpRight,Route} from 'lucide-react'
import type {Row} from './model'
import {journey,legKey} from './legs'
export function Leg({a,b,locked,save,openRail}:{openRail:()=>void,a:Row,b:Row,locked:boolean,save:(r:Row)=>void}){
 const [online,setOnline]=useState(true)
 useEffect(()=>{
  const update=()=>setOnline(navigator.onLine)
  update()
  window.addEventListener('online',update);window.addEventListener('offline',update)
  return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}
 },[])
 const info=journey(a,b)
 const minutes=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3))
 const short=a.endTime&&b.time&&info.low>0&&minutes(b.time)-minutes(a.endTime)-(a.endsNextDay?1440:0)<info.low
 const ref=useRef<HTMLDetailsElement>(null)
 return <details ref={ref} className="leg"><summary><Route size={14}/>{info.label}{short&&<b>時間偏緊</b>}<span>›</span></summary>
 <div><p>{a.title} → {b.title}</p><small>{info.detail}</small>
 <button type="button" className="ink legRail" onClick={()=>{ref.current!.open=false;openRail()}}>查這段地鐵</button>
 {online?<a target="_blank" rel="noreferrer" href={info.url}>Google 地圖查路線 <ArrowUpRight size={15}/></a>:<p>離線中，連線後可查路線。</p>}
 {!locked&&<form onSubmit={e=>{e.preventDefault();const n=Number(new FormData(e.currentTarget).get('minutes'));save({...b,legMin:n||undefined,legFrom:n?legKey(a,b):undefined});ref.current!.open=false}}>
 <input type="number" min="1" max="1440" name="minutes" aria-label="交通分鐘" placeholder="分鐘" defaultValue={b.legFrom===legKey(a,b)?b.legMin:undefined} required/>
 <button className="outline">儲存</button>{b.legFrom===legKey(a,b)&&<button className="ink" type="button" onClick={()=>{save({...b,legFrom:undefined,legMin:undefined});ref.current!.open=false}}>改用估算</button>}</form>}
 </div></details>
}
export function Handle({index,rows,move,disabled}:{index:number,rows:Row[],move:(a:number,b:number)=>void,disabled:boolean}){
 const origin=useRef<number|null>(null)
 const target=useRef(index)
 const drag=useRef(false)
 function clean(el:HTMLElement){
  el.closest('.timeline')?.querySelectorAll('.moving,.dropBefore,.dropAfter').forEach(n=>n.classList.remove('moving','dropBefore','dropAfter'))
  origin.current=null
 }
 return <div className="reorder"><button className="grip" type="button" aria-label={'調整順序 '+rows[index].title} disabled={disabled} title="拖曳或使用鍵盤上下鍵"
 onPointerDown={e=>{if(e.button!==0||!e.isPrimary)return;drag.current=false;target.current=index;origin.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}}
 onPointerMove={e=>{
 if(origin.current===null||!e.currentTarget.hasPointerCapture(e.pointerId)||Math.abs(e.clientY-origin.current)<5&&!drag.current)return
 drag.current=true
 const nodes=Array.from(e.currentTarget.closest('.timeline')!.querySelectorAll<HTMLElement>('.timedEntry'))
 const y=e.clientY
 let nearest=index,dist=Infinity
 nodes.forEach((n,i)=>{n.classList.remove('dropBefore','dropAfter');const box=n.getBoundingClientRect(),d=Math.abs(y-box.top-box.height/2);if(d<dist){dist=d;nearest=i}})
 nodes[index].classList.add('moving');target.current=nearest
 if(nearest!==index)nodes[nearest].classList.add(nearest<index?'dropBefore':'dropAfter')
 if(y<90||y>window.innerHeight-80)window.scrollBy(0,y<90?-14:14)
 }}
 onPointerUp={e=>{if(origin.current===null)return;clean(e.currentTarget);if(drag.current&&index!==target.current)move(index,target.current)}}
 onPointerCancel={e=>clean(e.currentTarget)} onLostPointerCapture={e=>clean(e.currentTarget)}

 onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();move(index,index+(e.key==='ArrowUp'?-1:1))}}}><GripVertical size={17}/></button>
 <div className="stepBtns">{[-1,1].map(d=><button key={d} aria-label={(d<0?'上移 ':'下移 ')+rows[index].title} disabled={disabled||!rows[index+d]} onClick={()=>move(index,index+d)}>{d<0?<ArrowUp/>:<ArrowDown/>}<span>{d<0?'上移':'下移'}</span></button>)}</div>
 </div>
}
