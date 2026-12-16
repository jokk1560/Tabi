import type {Row} from './model'
export function happening(x:Row,now:number){
 if(!x.time||!x.endTime||!now)return false
 const offset=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3))
 const elapsed=(now-Date.UTC(2027,0,14+x.day,-9))/60000
 return elapsed>=offset(x.time)&&elapsed<offset(x.endTime)+(x.endsNextDay?1440:0)
}
export function swipeDay(day:number,dx:number,dy:number){
 const next=day+(dx<0?1:-1)
 return Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*2&&next>=0&&next<8?next:day
}
