import type {Row} from './model'
import {locate,distanceKm} from './geo'
import {findRoute,estimateRoute,station} from './transit'
export function endpoint(x:Row){return x.place?.trim()&&!/^https?:/i.test(x.place)?x.place.trim():x.title}
export const legKey=(a:Row,b:Row)=>JSON.stringify([a.id,endpoint(a),locate(a),endpoint(b),locate(b)])
export function journey(a:Row,b:Row){
 const p=locate(a),q=locate(b)
 const from=endpoint(a),to=endpoint(b)
 const url='https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',origin:p?.join(',')||from,destination:q?.join(',')||to,travelmode:'transit'})
 if(b.legFrom===legKey(a,b)&&b.legMin)return {label:'手填 '+b.legMin+' 分',url,low:b.legMin,detail:'旅伴手動設定'}
 if(station(from)&&station(to)){
  const route=findRoute(from,to)
  if(route.length){
   const e=estimateRoute(route)
   return {label:'地鐵約 '+e.totalMinLow+'–'+e.totalMinHigh+' 分',url,low:e.totalMinLow,high:e.totalMinHigh,detail:'依東京地鐵路網估算，含轉乘，不含進出站及等車。'}
  }
 }
 if(p&&q){
  const km=distanceKm(p,q)
  if(km<=2){
   const low=Math.max(1,Math.ceil(km*15))
   return {label:'步行約 '+low+'–'+Math.max(low+1,Math.ceil(km*21))+' 分',low,high:Math.max(low+1,Math.ceil(km*21)),url:url.replace('travelmode=transit','travelmode=walking'),detail:'依直線距離每公里約 15–21 分粗估，未計入實際道路、坡度與障礙。'}
  }
  return {label:'直線 '+km.toFixed(1)+' km · 查交通',url,low:0,detail:'跨區交通依班次而異，查路線後可填入時間。'}
 }
 return {label:'查交通時間',url,low:0,detail:'尚無足夠定位或站名，請核對起訖地點後填入時間。'}
}
