import {useState,useEffect} from 'react'
import type {Run} from './railClock'
type Feed={trains:{line:string,number:string,at:string,from:string,to:string,delay:number}[],info:{line:string,text:string,at:string}[]}
const lines:Record<string,string>={A:'Asakusa',I:'Mita',S:'Shinjuku',E:'Oedo'}
const stamp=(at:string)=>new Date(Date.parse(at)+32400000).toISOString().slice(11,16)
export function ToeiLive({line,train}:{line:string,train?:Run}){
 const [feed,set]=useState<Feed>()
 const [revision,refresh]=useState(0)
 useEffect(()=>{
 const ctl=new AbortController()
 fetch('/api/rail',{signal:ctl.signal}).then(r=>r.json()).then(x=>{if(!ctl.signal.aborted)set(x as Feed)}).catch(()=>{if(!ctl.signal.aborted)set({trains:[],info:[]})})
 return ()=>ctl.abort()
 },[line,revision,train?.number])
 const key='odpt.Railway:Toei.'+lines[line]
 const t=feed?.trains?.find(x=>x.line===key&&train?.number&&x.number===train.number&&x.from&&Date.now()-Date.parse(x.at)<120000)
 const info=feed?.info?.find(x=>x.line===key&&x.text&&Date.now()-Date.parse(x.at)<300000)
 return <div className="toeiLive"><small>都營交通局 · ODPT　{!feed?'查詢中…':t?stamp(t.at)+' '+t.from+(t.to?' → '+t.to:'')+(t.delay>0?' · 延誤約 '+Math.ceil(t.delay/60)+' 分':''):'未取得本班即時位置，請依站內看板。'}</small>
 {info&&<small>{stamp(info.at)}　{info.text}</small>}
 <button className="ink" onClick={()=>refresh(revision+1)}>更新運行資訊</button></div>
}
