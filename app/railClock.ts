import {legMinutes,type Leg} from './transit'
export type Trip=[string,string,[string,number,number][],string]
export type Tables=Record<string,Trip[][]>
export const dateAt=(n:number)=>new Date(n*60000).toISOString().slice(0,10)
export const jstNow=()=>Math.floor(Date.now()/60000)+540
export function clock(n:number){
 return new Date(n*60000).toISOString().slice(11,16)
}
const holidays=new Set('2026-01-01 2026-01-12 2026-02-11 2026-02-23 2026-03-20 2026-04-29 2026-05-03 2026-05-04 2026-05-05 2026-05-06 2026-07-20 2026-08-11 2026-09-21 2026-09-22 2026-09-23 2026-10-12 2026-11-03 2026-11-23 2027-01-01 2027-01-11 2027-02-11 2027-02-23 2027-03-21 2027-03-22 2027-04-29 2027-05-03 2027-05-04 2027-05-05 2027-07-19 2027-08-11 2027-09-20 2027-09-23 2027-10-11 2027-11-03 2027-11-23'.split(' '))
export function weekend(n:number){return [0,6].includes(new Date(n*60000).getUTCDay())||holidays.has(dateAt(n))}
export type Run={start:number,end:number,dest:string,type:string,number:string,stops?:string[],through?:boolean}
export function runs(l:Leg,tables:Tables,base:number){
 const runs:Run[]=[]
 const first=l.from.name,last=l.to.name
 for(const [dest,type,stops,number] of tables[l.from.line][+weekend(base)]){
 if(['TH-LINER','S-TRAIN'].includes(type)||l.from.line==='C'&&type==='LimitedExpress')continue
 for(let i=0;i<stops.length-1;i++){
 const [name,dep]=stops[i]
 if(first!==name||dep<0)continue
 const j=stops.findIndex((x,k)=>k>i&&x[0]===last)
 if(j<0)continue
 if(l.from.line==='E'&&stops[i+1][0]!==l.via[0].name)continue
 const arrival=stops[j][2]
 if(arrival<=dep)continue
 runs.push({stops:stops.slice(i+1,j+1).map(s=>s[0]),start:base+dep,end:base+arrival,dest:dest||stops.at(-1)![0],type,number})
 }}
 return runs.sort((a,b)=>a.start-b.start||a.end-b.end)
}
export type Part={l:Leg,walk:number,times:Run[],tomorrow:Run[]}
export type Board=ReturnType<typeof connections>
export const transfersOf=(path:Run[])=>Math.max(0,path.filter(t=>!t.through).length-1)
export const arrival=(path:Run[],tail:number)=>path.at(-1)!.end+tail
export const businessDay=(now:number)=>Math.floor((now-180)/1440)*1440
// Conservative planning allowances, not observed walking times.
export function transferFloor(prev:Leg,next:Leg,change:number){
 if(prev.walk)return Math.max(change,legMinutes(prev)[1])
 const a=next.from.name,pair=[prev.from.line,next.from.line].sort().join('')
 if(a==='大手町')return Math.max(change,pair==='TZ'?6:8)
 if(['新宿','池袋','渋谷','飯田橋','日比谷','永田町','六本木'].includes(a))return Math.max(change,8)
 return change
}
export function connections(legs:Leg[],tables:Tables,now:number,buffer:number,change=5,memo=new Map<string,Run[]>(),cutoff=0,deadline?:number){
 const base=businessDay(now)
 const lookup=(l:Leg,day:number)=>{
  const key=[l.from.line,l.from.idx,l.to.idx,day].join(':')
  if(!memo.has(key))memo.set(key,runs(l,tables,day))
  return memo.get(key)!
 }
 const parts:Part[]=legs.flatMap((l,i)=>l.walk?[]:[{l,
  walk:i===0?0:transferFloor(legs[i-1],l,i===1&&legs[0].walk?0:change),
  times:lookup(l,base),tomorrow:lookup(l,base+1440)}])
 const start=Math.max(now+buffer+(parts[0]?.walk||0),cutoff)
 const tail=legs.at(-1)?.walk?legMinutes(legs.at(-1)!)[1]:0
 // Work backwards. A later express can beat the first train at any transfer.
 function paths(which:'times'|'tomorrow'){
  let suffix:Run[][]=[]
  for(let i=parts.length-1;i>=0;i--){
   const part=parts[i],next=parts[i+1]
   const heads=part[which]
   if(!next){suffix=heads.map(t=>[t]);continue}
   const best:Run[][]=[]
   for(let k=suffix.length-1;k>=0;k--){
    const other=best[k+1],current=suffix[k]
    best[k]=other&&arrival(other,0)<arrival(current,0)?other:current
   }
   const branch=part.l.to.name==='中野坂上'&&[part.l.from.line,next.l.from.line].sort().join('')==='Mm'
   const through=branch?new Map(suffix.map(p=>[p[0].number,p])):null
   const result:Run[][]=[]
   for(const head of heads){
    let lo=0,hi=suffix.length
    while(lo<hi){
     const mid=(lo+hi)>>1
     if(suffix[mid][0].start<head.end+next.walk)lo=mid+1
     else hi=mid
    }
    const same=head.number&&through?.get(head.number)
    if(same&&head.dest&&same[0].dest===head.dest&&same[0].start>=head.end&&same[0].start<=head.end+2&&(!best[lo]||arrival(same,0)<=arrival(best[lo],0))){
     result.push([head,{...same[0],through:true},...same.slice(1)])
    }else if(best[lo])result.push([head,...best[lo]])
   }
   suffix=result
  }
  return suffix
 }
 const today=paths('times')
 const final=today.at(-1)??null
 const usable=today.filter(p=>p[0].start>=start)
 const following=!usable.length&&parts.length>0
 const available=following?paths('tomorrow').filter(p=>p[0].start>=start):usable
 const options=available.slice(0,3)
 const fastest=available.reduce<Run[]|undefined>((a,b)=>!a||arrival(b,0)<arrival(a,0)?b:a,undefined)
 const fewest=available.reduce<Run[]|undefined>((a,b)=>!a||transfersOf(b)<transfersOf(a)?b:a,undefined)
 let lastInTime:Run[]|undefined
 if(deadline!==undefined){
  const lastBefore=(sequences:Run[][])=>sequences.slice().reverse().find(p=>p[0].start>=start&&arrival(p,tail)<=deadline)
  if(!following&&businessDay(deadline)>base)lastInTime=lastBefore(paths('tomorrow'))
  lastInTime??=lastBefore(available)
 }
 const earlier=today.at(-2)
 const penultimate=earlier&&earlier[0].start>=start?earlier:undefined
 return {parts,options,final,base,tail,start,cutoff,fastest,fewest,following,lastInTime,penultimate}
}
export function lastStatus(board:Board,at:number){
 const t=board.final?.[0].start
 if(t==null)return ''
 if(t<at)return '本營運日末班已過'
 if(t<board.cutoff)return '已略過本路線末班'
 if(t<board.start)return '依目前預留時間，趕不上末班'
 if(board.options.length===1)return '只剩末班可銜接'
 return '本路線最後可銜接'
}
export function runType(type:string){
 return ({Local:'普通',Rapid:'快速',CommuterRapid:'通勤快速',CommuterExpress:'通勤急行',Express:'急行',LimitedExpress:'特急',RapidLimitedExpress:'快特',AirportRapidLimitedExpress:'機場快特',AccessExpress:'Access 特急',CommuterLimitedExpress:'通勤特急'} as Record<string,string>)[type]||type
}
