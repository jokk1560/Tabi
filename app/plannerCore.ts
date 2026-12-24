import type {Row} from './model'
import {locate,distanceKm,route,mapUrl} from './geo'
import {legKey} from './legs'
export function stay(x:Row):[string,number,number]|null{
 const t=x.title
 if(x.kind==='meal'||x.cat==='餐飲')return /咖啡|甜點|小吃/.test(t)?['茶點',30,60]:['用餐',45,90]
 if(x.cat==='交通'||x.cat==='住宿'||/退房|入住|一日遊|全天|自由活動|還車|取車/.test(t))return null
 if(/博物館|美術館|水族館|動物園/.test(t))return ['展館',90,180]
 if(/溫泉/.test(t))return ['泡湯',60,120]
 if(/神社|寺院|寺$|鳥居/.test(t))return ['寺社參觀',30,60]
 if(x.cat==='攝影'||/攝影|日出|日落/.test(t))return ['取景與等光',45,90]
 if(x.cat==='購物')return ['購物',60,120]
 if(x.cat==='景點')return ['景點散步',45,90]
 return null
}
export function finish(time:string,duration:number){
 const [h,m]=time.split(':').map(Number),n=h*60+m+duration
 return {endTime:[Math.floor(n/60)%24,n%60].map(x=>String(x).padStart(2,'0')).join(':'),endsNextDay:n>=1440}
}
export function segments(stops:Row[]){
 const result:{start:number,end:number,url:string}[]=[]
 if(stops.length===1)return [{start:0,end:0,url:mapUrl(stops[0],true)}]
 for(let i=0;i<stops.length-1;i+=4){
 const slice=stops.slice(i,i+5)
 result.push({start:i,end:i+slice.length-1,url:route(slice)})
 }
 return result
}
export function suggest(rows:Row[]){
 const pos=new Map(rows.map(x=>[x.id,locate(x)]))
 function gap(a?:Row,b?:Row){
 const p=a&&pos.get(a.id),q=b&&pos.get(b.id)
 return p&&q?distanceKm(p,q):0
 }
 const fixed=new Set<string>()
 rows.forEach((x,i)=>{
 if(i===0||!pos.get(x.id)||x.time||x.endTime||x.kind==='meal'||['住宿','交通'].includes(x.cat||'')||['已定案','已訂位','已訂待核'].includes(x.state||''))fixed.add(x.id)
 if(i&&x.legMin&&x.legFrom===legKey(rows[i-1],x)){fixed.add(x.id);fixed.add(rows[i-1].id)}
 })
 const list=rows.slice()
 const sum=(a:Row[])=>a.reduce((v,x,i)=>v+gap(a[i-1],x),0)
 // Reverse flexible subsequences only when both boundary edges improve in total.
 for(let pass=0;pass<Math.min(30,rows.length);pass++){
 let best=0.01,start=0,end=0
 for(let i=1;i<list.length;i++){
 if(fixed.has(list[i].id))continue
 for(let j=i+1;j<list.length&&!fixed.has(list[j].id);j++){
 const a=list[i-1],b=list[i],c=list[j],d=list[j+1]
 const gain=gap(a,b)+gap(c,d)-gap(a,c)-gap(b,d)
 if(gain>best){best=gain;start=i;end=j}
 }}
 if(!start)break
 list.splice(start,end-start+1,...list.slice(start,end+1).reverse())
 }
 return {list,fixed,before:sum(rows),after:sum(list),changed:list.some((x,i)=>x.id!==rows[i].id)}
}
