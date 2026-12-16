import {ids,shares,convert,type Row} from './model'
export function RateOption({item,remember,setRemember,autoRate}:{item:Row,remember:boolean,setRemember:(v:boolean)=>void,autoRate:string}){
 return item.rate?<label className="remember23"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>{autoRate===item.rate?'已帶入本機匯率，繼續沿用':'記住這個匯率，下次自動換算'}</label>:null
}
export function SplitAmounts({item,patch,names}:{item:Row,patch:(p:Partial<Row>)=>void,names:string[]}){
 const total=(item.cur==='TWD'?item.amount:item.rate?convert(item.amount||0,item.rate):item.twd)||0
 const parts=item.parts
 const delta=total-(parts||[]).reduce((n,v)=>n+v,0)
 return <div className="split23">
 <label className="remember23"><input type="checkbox" disabled={!total&&!parts} checked={!!parts} onChange={e=>{
  patch(e.target.checked?{parts:shares(item,total)}:{parts:undefined,shares:[...ids]})
 }}/>各自填金額（台幣）</label>
 {parts?<><div>{names.map((name,i)=><label key={i}>{name}<input type="number" min="0" max={total} step="1" inputMode="numeric" placeholder="0" value={parts[i]||''} onChange={e=>{const next=parts.slice();next[i]=+e.target.value;patch({parts:next,shares:ids.filter(j=>next[j]>0)})}}/></label>)}</div>
 <small role="status">{!total?'請先填寫台幣實付或匯率':delta?(delta<0?'超出 ':'還差 ')+'NT$'+Math.abs(delta):'合計 NT$'+total+'，分攤相符'} · 不分攤者填 0</small></>:!total&&<small>有台幣金額後即可指定各自分攤。</small>}
 </div>
}
