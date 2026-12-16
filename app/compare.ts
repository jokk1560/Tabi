import {estimateRoute,type Leg} from './transit'
import {arrival,connections,dateAt,clock,runType,transfersOf,type Board,type Run,type Tables} from './railClock'

export const modes=['綜合建議','少轉乘','最省時','最省錢'] as const
export type Mode=typeof modes[number]
export type Option={legs:Leg[],est:ReturnType<typeof estimateRoute>,board?:Board,path?:Run[],end:number,transfers:number,scheduled:boolean,signature:string}
export function compare(paths:Leg[][],tables:Tables,at:number,buffer:number,change:number,cutoff=0,deadline?:number){
 const memo=new Map<string,Run[]>()
 const rows=paths.map((legs,i)=>{
  const est=estimateRoute(legs)
  const board=est.stops&&legs.every(l=>l.walk||tables[l.from.line])?connections(legs,tables,at,buffer,change,memo,cutoff,deadline):undefined
  return {legs,est,board,i}
 })
 return modes.map(mode=>{
  const choices:Option[]=rows.map(({legs,est,board,i})=>{
   const path=mode==='最省時'?board?.fastest:mode==='少轉乘'?board?.fewest:board?.options[0]
   const end=path?arrival(path,board!.tail):at+est.totalMinHigh+(est.stops?buffer:0)
   const transfers=path?transfersOf(path):est.transfers
   const uncertain=path?.some((run,k)=>k>0&&run.start-path[k-1].end>60)
   return {legs,est:uncertain?{...est,complex:true}:est,board,path,end,transfers,scheduled:!!path||!est.stops,signature:i+'-'+path?.[0].start+'-'+end}
  })
  // A cheap trip tomorrow must not hide a train still running tonight.
  const service=(x:Option)=>!x.scheduled?2:x.board?.following?1:0
  const cost=(x:Option)=>x.est.complex?Infinity:x.est.icMin
  const score=(x:Option)=>mode==='最省錢'?cost(x):mode==='少轉乘'?x.transfers:mode==='最省時'?x.end:x.end+5*x.transfers+3*x.est.walkTransfers+(x.est.complex?5:0)
  return choices.sort((a,b)=>service(a)-service(b)||score(a)-score(b)||a.end-b.end||a.transfers-b.transfers||cost(a)-cost(b))[0]
 })
}
export function timeAt(t:number,at:number){
 return (dateAt(t)!==dateAt(at)?dateAt(t).slice(5)+' ':'')+clock(t)
}
export function shareTrain(legs:Leg[],board:Board,path:Run[],buffer:number,access=0,exit=0){
 const day=path[0].start
 const lines=[dateAt(day)+' 日本時間 · 表定班次',legs[0].from.name+' → '+legs.at(-1)!.to.name+'｜轉乘 '+transfersOf(path)+' 次']
 if(access)lines.push('前往出發站另抓 '+access+' 分')
 if(buffer)lines.push('進站預留 '+buffer+' 分')
 let k=0
 for(const [i,l] of legs.entries()){
  if(l.walk){lines.push(walkNote(l)+'（約 5–9 分）');continue}
  const t=path[k]
  if(t.through)lines.push('同車續乘，不用下車')
  else if(k)lines.push('轉乘間隔 '+(t.start-path[k-1].end)+' 分'+(legs[i-1].walk?'（含步行）':''))
  lines.push(timeAt(t.start,day)+' '+l.from.name+' '+l.from.code+' 搭'+l.from.title+' '+runType(t.type)+' 往'+t.dest+' → '+timeAt(t.end,day)+' '+l.to.name+' '+l.to.code)
  k++
 }
 lines.push((board.tail?'含步行約 ':'')+timeAt(arrival(path,board.tail),day)+' 到','未計誤點，請以站內看板為準。')
 if(exit)lines.push('到站後另估步行 '+exit+' 分，約 '+timeAt(arrival(path,board.tail)+exit,day)+' 抵達目的地')
 return lines.join('\n')
}

export function walkNote(l:Leg){
 return l.from.name===l.to.name?l.from.name+' 需出閘，經地面步行至'+l.to.title+'入口':'步行 '+l.from.name+' → '+l.to.name
}
