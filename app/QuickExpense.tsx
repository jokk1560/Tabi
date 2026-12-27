import {useEffect,useRef,useState,type FormEvent} from 'react'
import {ChevronRight,UsersRound} from 'lucide-react'
import {convert,type Row} from './model'
import {fallbackFx,fxLabel,type FxQuote} from './fx'

export function QuickExpense({item,names,logs,patch,full,submit,busy,warning,fx,canPersonal,target,onTargetChange}:{
 fx?:FxQuote,
 item:Row,names:string[],logs:Row[],patch:(p:Partial<Row>)=>void,full:()=>void,submit:(e:FormEvent)=>void,busy:boolean,warning:string,
 canPersonal?:boolean,target?:'shared'|'personal',onTargetChange?:(t:'shared'|'personal')=>void
}){
 const [custom,customize]=useState(false)
 const input=useRef<HTMLInputElement>(null)
 useEffect(()=>{input.current?.focus({preventScroll:true})},[])
 const isPersonal=!!canPersonal&&target==='personal'
 const yen=item.cur==='JPY'
 const quote=fx||fallbackFx(logs)
 const rate=item.rate||quote.rate
 const actual=yen&&!!item.twd&&!item.rate
 const prior=!isPersonal&&item.parent&&logs.find(x=>x.kind==='expense'&&x.parent===item.parent)
 return <form className="fastBill" onSubmit={submit}>
  <h2>快速記帳</h2>
  {canPersonal&&onTargetChange&&<div className="filters" role="tablist" aria-label="記帳目標" style={{marginBottom:8}}>
   <button type="button" role="tab" aria-selected={!isPersonal} className={!isPersonal?'selected':''} onClick={()=>onTargetChange('shared')}>團體分帳</button>
   <button type="button" role="tab" aria-selected={isPersonal} className={isPersonal?'selected':''} onClick={()=>onTargetChange('personal')}>私帳紀錄</button>
  </div>}
  <div className="billTotal">
   <label><span>這筆共付</span><input ref={input} aria-label="付款總額" type="number" inputMode="numeric" step="1" min="1" max="100000000" required value={item.amount??''} placeholder="0" onChange={e=>patch({amount:e.target.value?+e.target.value:undefined,twd:actual?item.twd:undefined})}/></label>
   <div>{['JPY','TWD'].map(cur=><button key={cur} type="button" aria-pressed={cur===item.cur} onClick={()=>{if(cur!==item.cur)patch({cur,twd:undefined,rate:''});input.current?.focus()}}>{cur==='JPY'?'日圓':'台幣'}</button>)}</div>
  </div>
  <label>項目名稱<input maxLength={80} required value={item.title} onFocus={e=>e.target.select()} onChange={e=>patch({title:e.target.value})}/></label>
  {!isPersonal&&<button className="billWho" type="button" aria-expanded={custom} onClick={()=>customize(!custom)}>
   <UsersRound/><span><b>{names[item.member!]} 先付 · {item.shares!.length===3?'三人均分':item.shares!.length+' 人分攤'}</b><small>{item.date} · 調整付款人及分攤</small></span><ChevronRight/>
  </button>}
  {!isPersonal&&custom&&<div className="fastShare"><span>誰先付？</span><div>{names.map((name,i)=><button type="button" key={i} aria-pressed={item.member===i} onClick={()=>patch({member:i})}>{name}</button>)}</div>
  <span>誰要分攤？</span><div>{names.map((name,i)=><button type="button" key={i} aria-pressed={item.shares!.includes(i)} disabled={item.shares!.length===1&&item.shares![0]===i} onClick={()=>patch({shares:item.shares!.includes(i)?item.shares!.filter(n=>n!==i):[...item.shares!,i]})}>{name}</button>)}</div></div>}
  {yen&&<div className="yenDetails">
   {actual?<p>將以實付 NT${item.twd?.toLocaleString()} {isPersonal?'記為私帳':'結算'}。清空實付台幣可改用{fxLabel(quote)}。</p>
    :<p>{fxLabel({...quote,rate})}{item.amount?<>，換算 NT${convert(item.amount,rate).toLocaleString()}</>:null}，將列入{isPersonal?'個人私帳':'結算'}，不用自己輸入匯率。</p>}
   <label>實付台幣（選填，刷卡實際金額）<input type="number" aria-label="實付台幣" placeholder={item.amount?'自動換算 NT$'+convert(item.amount,rate).toLocaleString():'選填'} inputMode="numeric" min="1" step="1" max="100000000" value={actual?item.twd:''} onChange={e=>patch({twd:e.target.value?+e.target.value:undefined,rate:''})}/></label>
  </div>}
  <div className="billSubmit">{!isPersonal&&<button className="ink" type="button" onClick={full}>完整表單</button>}
   <button className="primary" disabled={busy||!!prior||!item.amount||!item.title.trim()} type="submit">{busy?'儲存中…':isPersonal?'儲存私帳':'儲存支出'}</button>
  </div>
  {(warning||prior)&&<p className="warn" role="alert">{prior?'旅伴已記下這一餐，請從原餐點查看。':warning}</p>}
 </form>
}
