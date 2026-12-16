import type {Row} from './model'
import {journey} from './legs'
import {overlappingRows} from './schedule'

const stop=(x:Row)=>!x.removed&&!x.skipped&&(x.kind==='event'||x.kind==='meal')
export const mins=(s:string)=>+s.slice(0,2)*60+ +s.slice(3,5)
export const hm=(m:number)=>[Math.floor(m/60)%24,m%60].map(n=>String(n).padStart(2,'0')).join(':')
const start=(r:Row)=>mins(r.time!)
const finish=(r:Row)=>r.endTime?mins(r.endTime)+(r.endsNextDay?1440:0):start(r)+1
export {fixed} from './model'
import {fixed} from './model'
export function dayStops(rows:Row[],day:number){
 const list=rows.filter(x=>stop(x)&&x.day===day)
 return {timed:list.filter(x=>x.time).sort((a,b)=>start(a)-start(b)),untimed:list.filter(x=>!x.time)}
}
export function focusAt(rows:Row[],day:number,minute:number){
 const {timed,untimed}=dayStops(rows,day)
 const carry=rows.filter(x=>stop(x)&&x.day===day-1&&x.time&&x.endsNextDay&&finish(x)>minute+1440)
 const current=[...carry,...timed.filter(r=>start(r)<=minute&&finish(r)>minute)]
 const next=timed.find(r=>start(r)>minute)
 const previous=current.at(-1)||timed.filter(r=>start(r)<=minute).at(-1)
 const leg=previous&&next?journey(previous,next):undefined
 const travel=leg?.high||leg?.low||0
 return {current,next,previous,untimed,remaining:next?start(next)-minute:0,
  departure:next&&travel?start(next)-travel:null,leg:travel?leg?.label:null,
  left:(r:Row)=>r.endTime?finish(r)+(r.day-day)*1440-minute:null}
}
export function checkItems(rows:Row[]){
 const priority=(x:Row)=>x.kind==='event'?0:x.cat==='優先核對'?1:2
 return rows.filter(x=>!x.removed&&!x.skipped&&(x.kind==='task'&&!x.done||x.kind==='event'&&x.state==='已訂待核'))
 .sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||priority(a)-priority(b)||a.day-b.day)
}
export function delayPlan(rows:Row[],day:number,from:string,delay:number,minute=-1,trim=false){
 const {timed}=dayStops(rows,day)
 const first=timed.findIndex(r=>r.id===from&&!fixed(r)&&finish(r)>minute)
 const changes:Row[]=[], errors:string[]=[]
 let anchor:Row|undefined
 let buffer:{before:number,after:number,travel:number,known:boolean}|undefined
 let trimmed=0,canTrim=false
 if(first>=0)for(const x of timed.slice(first)){
  if(fixed(x)){anchor=x;break}
  if(finish(x)<=minute)continue
  const begin=start(x)<minute&&x.endTime?start(x):start(x)+delay
  const end=finish(x)+delay
  if(begin>=1440||end>2880||x.endTime&&end>=2880){
   errors.push(x.title+' 會跨出可安排的日期，請手動改天。')
   continue
  }
  changes.push({...x,time:hm(begin),...(x.endTime?{endTime:hm(end),endsNextDay:end>=1440}:{})})
 }
 if(anchor&&changes.length){
  const last=changes.at(-1)!
  const leg=journey(last,anchor)
  const travel=leg.high||leg.low
  const before=start(anchor)-Math.max(...changes.map(x=>finish(x)-delay))-travel
  buffer={before,after:before-delay,travel,known:travel>0}
  const shortage=-buffer.after
  canTrim=shortage>0&&!!last.endTime&&finish(last)-shortage>Math.max(start(last),minute)&&
   changes.slice(0,-1).every(x=>finish(x)<=start(anchor!)-travel)
  if(canTrim&&trim){
   trimmed=shortage
   const end=finish(last)-shortage
   last.endTime=hm(end);last.endsNextDay=end>=1440
   buffer.after=0
  }
  if(buffer.after<0)errors.push('距「'+anchor.title+'」少 '+(-buffer.after)+' 分鐘，請縮短停留或將彈性行程改天。')
 }
 const byId=new Map(changes.map(r=>[r.id,r]))
 const after=rows.map(x=>byId.get(x.id)||x)
 const conflict=[...overlappingRows(after,day),...overlappingRows(after,day+1)].find(r=>byId.has(r.id))
 if(conflict&&!errors.length)errors.push('「'+conflict.title+'」與其他時段重疊，請改選起點或手動調整。')
 return {changes,anchor,buffer,errors,trimmed,canTrim}
}
