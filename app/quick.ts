import {ids,row,convert,type Row} from './model'
import {mealTitles} from './geo'
import {TRIP_DATES} from './fuji'

export function startBill(id:string,me:number,day:number,today:string,stop?:Row){
 const meal=stop?.kind==='meal'
 const title=stop?(meal?mealTitles[stop.slot!]+' · ':'')+stop.title:'旅途支出'
 const note=stop?.place&&!/^https?:/i.test(stop.place)?stop.place:undefined
 return row('expense',id,title.slice(0,80),stop?.day??day,{
  cat:stop?.cat||'其他',date:stop?TRIP_DATES[stop.day]:today,member:me,shares:[...ids],
  cur:meal&&stop?.cur==='TWD'?'TWD':'JPY',parent:meal?stop.id:undefined,note
 })
}
export function estimateYen(logs:Row[],amount:number){
 // An estimate is never persisted on the expense. Only confirmed values affect settlement.
 const latest=logs.filter(x=>!x.removed&&x.kind==='expense'&&x.cur==='JPY'&&x.twd&&x.rate&&Number(x.rate)>0)
  .sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.when||0)-(a.when||0))[0]
 const rate=latest?.rate||'0.215'
 return {rate,estimated:convert(amount,rate),source:latest?'上筆匯率':'示例匯率'}
}

export function moveId(list:string[],from:number,to:number){
 if(!list[from]||!list[to]||from===to)return list
 const copy=list.slice()
 copy.splice(to,0,...copy.splice(from,1))
 return copy
}
export function ranked(list:Row[],order:string[]){
 const dict=new Map(list.map(x=>[x.id,x]))
 if(order.length!==list.length||new Set(order).size!==list.length||order.some(id=>!dict.has(id)))return list
 return order.map((id,rank)=>({...dict.get(id)!,rank}))
}
