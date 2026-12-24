import {ids,row,convert,type Row} from './model'
import {fallbackFx} from './fx'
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
 // Display-only estimate using the same fallback chain as automatic FX
 // (last expense rate, then the labelled default). The rate actually stored
 // on a new expense comes from the live quote in page.tsx.
 const quote=fallbackFx(logs)
 return {rate:quote.rate,estimated:convert(amount,quote.rate),source:quote.source}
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
