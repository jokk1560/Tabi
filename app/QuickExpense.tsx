import {useEffect,useRef,useState,type FormEvent} from 'react'
import {ChevronRight,UsersRound} from 'lucide-react'
import {RateOption} from './SplitAmounts'
import {convert,type Row} from './model'
import {estimateYen} from './quick'

export function QuickExpense({item,names,logs,patch,full,submit,busy,warning,remember,setRemember,autoRate}:{
 remember:boolean,setRemember:(v:boolean)=>void,autoRate:string,
 item:Row,names:string[],logs:Row[],patch:(p:Partial<Row>)=>void,full:()=>void,submit:(e:FormEvent)=>void,busy:boolean,warning:string
}){
 const [custom,customize]=useState(false)
 const input=useRef<HTMLInputElement>(null)
 useEffect(()=>{input.current?.focus({preventScroll:true})},[])
 const yen=item.cur==='JPY',estimate=estimateYen(logs,item.amount||0)
 const pending=yen&&!item.twd&&!item.rate
 const prior=item.parent&&logs.find(x=>x.kind==='expense'&&x.parent===item.parent)
 return <form className="fastBill" onSubmit={submit}>
  <h2>快速記帳</h2>
  <div className="billTotal">
   <label><span>這筆共付</span><input ref={input} aria-label="付款總額" type="number" inputMode="numeric" step="1" min="1" max="100000000" required value={item.amount??''} placeholder="0" onChange={e=>patch({amount:e.target.value?+e.target.value:undefined,twd:undefined})}/></label>
   <div>{['JPY','TWD'].map(cur=><button key={cur} type="button" aria-pressed={cur===item.cur} onClick={()=>{if(cur!==item.cur)patch({cur,twd:undefined,rate:''});input.current?.focus()}}>{cur==='JPY'?'日圓':'台幣'}</button>)}</div>
  </div>
  <label>項目名稱<input maxLength={80} required value={item.title} onFocus={e=>e.target.select()} onChange={e=>patch({title:e.target.value})}/></label>
  <button className="billWho" type="button" aria-expanded={custom} onClick={()=>customize(!custom)}>
   <UsersRound/><span><b>{names[item.member!]} 先付 · {item.shares!.length===3?'三人均分':item.shares!.length+' 人分攤'}</b><small>{item.date} · 調整付款人及分攤</small></span><ChevronRight/>
  </button>
  {custom&&<div className="fastShare"><span>誰先付？</span><div>{names.map((name,i)=><button type="button" key={i} aria-pressed={item.member===i} onClick={()=>patch({member:i})}>{name}</button>)}</div>
  <span>誰要分攤？</span><div>{names.map((name,i)=><button type="button" key={i} aria-pressed={item.shares!.includes(i)} disabled={item.shares!.length===1&&item.shares![0]===i} onClick={()=>patch({shares:item.shares!.includes(i)?item.shares!.filter(n=>n!==i):[...item.shares!,i]})}>{name}</button>)}</div></div>}
  {yen&&<div className="yenDetails">
   {pending?<p>{!!item.amount&&<>約 NT${estimate.estimated.toLocaleString()}（{estimate.source} {estimate.rate}）<br/></>}未填匯率或實付台幣時列為待補，暫不結算。</p>:item.rate?<p>依{autoRate===item.rate?'上次儲存的':'這筆'}匯率換算 NT${convert(item.amount||0,item.rate).toLocaleString()}，將列入結算。</p>:<p>將以實付 NT${item.twd?.toLocaleString()} 結算。</p>}
   <div className="two"><label>1 日圓換多少台幣<input type="number" aria-label="日圓匯率" min="0.000001" max="1" step="0.000001" inputMode="decimal" placeholder="選填" value={item.rate||''} onChange={e=>{patch({rate:e.target.value,twd:undefined});setRemember(true)}}/></label>
   <label>實付台幣<input type="number" aria-label="實付台幣" placeholder="可稍後補" inputMode="numeric" min="1" step="1" max="100000000" value={item.twd??''} onChange={e=>patch({twd:e.target.value?+e.target.value:undefined,rate:''})}/></label>
   </div><RateOption item={item} remember={remember} setRemember={setRemember} autoRate={autoRate}/>
  </div>}
  <div className="billSubmit"><button className="ink" type="button" onClick={full}>完整表單</button>
   <button className="primary" disabled={busy||!!prior||!item.amount||!item.title.trim()} type="submit">{busy?'儲存中…':pending?'先記日圓，待補台幣':'儲存支出'}</button>
  </div>
  {(warning||prior)&&<p className="warn" role="alert">{prior?'旅伴已記下這一餐，請從原餐點查看。':warning}</p>}
 </form>
}
