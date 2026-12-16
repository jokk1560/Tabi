import points from './stationPoints.json'
import {locate,distanceKm,type Point} from './geo'
import {endpoint} from './legs'
import {station} from './transit'
import type {Row} from './model'

// Compare only on-device. Never transmit a saved stop or position for matching.
export function stationsNear(row:Row){
 const exact=station(endpoint(row))
 if(exact)return [{name:exact,metres:0}]
 const xy=locate(row)
 if(!xy)return []
 return Object.entries(points).map(([name,coords])=>({
  name,metres:Math.round(1000*Math.min(...coords.map(p=>distanceKm(xy,p as Point))))
 })).filter(x=>x.metres<=1500).sort((a,b)=>a.metres-b.metres).slice(0,3)
}
export function tripSearch(a:Row,b:Row,day:number,now?:number){
 const left=stationsNear(a),right=stationsNear(b)
 const tripDate=(d:number)=>'2027-01-'+(14+d)
 const originDate=tripDate((a.day??day)+(a.endsNextDay?1:0)),arrivalDate=tripDate(b.day??day)
 const local=now!=null?new Date(now+32400000).toISOString():''
 const useNow=!!local&&(!a.endTime||originDate+'T'+a.endTime<=local.slice(0,16))
 const date=useNow?local.slice(0,10):originDate
 const time=useNow?local.slice(11,16):a.endTime||''
 const target=b.time?Date.parse(arrivalDate+'T'+b.time+'Z')/60000:undefined
 const minutes=(m:number)=>m?Math.ceil(m/65)+3:0
 return {left,right,useNow,tripDate:date,overnight:date!==arrivalDate,date:time?date:'',time,target,walkIn:minutes(left[0]?.metres),walkOut:minutes(right[0]?.metres)}
}
