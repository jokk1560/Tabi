import type {Row} from "./model"
export type Point=[number,number]
export const mealTitles=['早餐','午餐','晚餐']
export const mealStates=['討論中','已決定','已訂位','各自用餐']
export const sites:{name:string,xy:Point,aliases:string[]}[]=[
 {name:"鎌倉駅",xy:[35.319072,139.550436],aliases:["鎌倉站","Kamakura Station"]},
 {name:"江の島",xy:[35.29972,139.48028],aliases:["江之島","江ノ島","Enoshima"]},
 {name:"河口湖駅",xy:[35.49833,138.76861],aliases:["河口湖站","Kawaguchiko Station"]},
 {name:"浅草寺",xy:[35.71472,139.79675],aliases:["淺草寺","Senso-ji"]},
 {name:"長谷駅 鎌倉",xy:[35.31139,139.53639],aliases:["鎌倉長谷站","長谷站 鎌倉"]},
 {name:"渋谷駅",xy:[35.658514,139.70133],aliases:["澀谷站","涉谷站","Shibuya Station"]},
 {name:"大石公園 河口湖",xy:[35.522904,138.745752],aliases:["河口湖大石公園","大石公園","Oishi Park"]},
 {name:"新宿駅",xy:[35.69056,139.69944],aliases:["新宿站","Shinjuku Station"]},
 {name:"東京駅",xy:[35.68094,139.76773],aliases:["東京站","東京車站","Tokyo Station"]},
 {name:"上野駅",xy:[35.706655,139.77619],aliases:["上野站","Ueno Station"]}
]
export function region(day:number,label:string):Point{
 if(/鎌倉|江之島/.test(label))return [35.314,139.515]
 if(/富士|河口湖/.test(label)||day===4||day===5)return [35.507,138.755]
 return [35.68,139.747]
}
export function readCoords(raw:string):Point|undefined{
 let str=raw.trim()
 try{str=decodeURIComponent(str)}catch{}
 const m=str.match(/!3d(-?\d+\.?\d*)!4d(-?\d+\.?\d*)/)||str.match(/(?:^|[?&](?:q|query|destination|ll)=)\s*(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)(?:$|[& ])/i)
 if(m&&Math.abs(+m[1])<=85&&Math.abs(+m[2])<=180)return [+m[1],+m[2]]
}
function norm(s:string){return s.toLowerCase().replaceAll(' ','')}
export function locate(x:Row):Point|undefined{
 if(x.lat!=null&&x.lng!=null)return [x.lat,x.lng]
 const str=x.place?.trim()||x.title
 return readCoords(str)??sites.find(p=>[p.name,...p.aliases].some(n=>norm(n)===norm(str)))?.xy
}
export function mapUrl(x:Row,dir=false){
 const ll=locate(x),s=x.place?.trim()
 const from=locateFrom(x),fromName=x.fromPlace?.trim()
 if(x.cat==='交通'&&(from||fromName)&&(ll||s)){
  const params=new URLSearchParams({api:'1',origin:from?.join(',')||fromName!,destination:ll?.join(',')||s!})
  return 'https://www.google.com/maps/dir/?'+params.toString()
 }
 if(!ll&&s&&/^https:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.|maps\.)?google\.com\/maps)\//i.test(s))return s
 return 'https://www.google.com/maps/'+(dir?'dir/?api=1&destination=':'search/?api=1&query=')+encodeURIComponent(ll?.join(',')||s||x.title)
}
export function route(stops:Row[]){
 const points=stops.map(x=>locate(x)?.join(',')).filter((x):x is string=>!!x)
 if(points.length<2)return ''
 const params=new URLSearchParams({api:'1',origin:points[0],destination:points.at(-1)!})
 if(points.length>2)params.set('waypoints',points.slice(1,-1).join('|'))
 return 'https://www.google.com/maps/dir/?'+params.toString()
}
export function distanceKm(a:Point,b:Point){
 const rad=Math.PI/180,dLat=(b[0]-a[0])*rad,dLng=(b[1]-a[1])*rad
 const h=Math.sin(dLat/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLng/2)**2
 return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h))
}
export const ordered=(a:Row,b:Row)=>(a.rank??10000)-(b.rank??10000)||(a.time||'99').localeCompare(b.time||'99')||(a.seq??0)-(b.seq??0)
export const slot=(rows:Row[],day:number,i:number)=>rows.find(x=>x.day===day&&x.kind==='meal'&&x.slot===i&&!x.removed)

export type MapsLink={xy?:Point,name?:string,short?:boolean}
const MAPS_HOSTS=new Set(['maps.app.goo.gl','goo.gl','www.google.com','maps.google.com','google.com'])
export function parseGoogleMapsLink(raw:string):MapsLink|undefined{
 const m=raw.trim().match(/https?:\/\/[^\s"'<>]+/i)
 if(!m)return undefined
 let u:URL
 try{u=new URL(m[0])}catch{return undefined}
 if(u.protocol!=='https:'||!MAPS_HOSTS.has(u.hostname))return undefined
 if(u.hostname==='goo.gl'&&!u.pathname.startsWith('/maps'))return undefined
 if((u.hostname==='www.google.com'||u.hostname==='google.com')&&!u.pathname.startsWith('/maps'))return undefined
 if(u.hostname==='maps.app.goo.gl'||u.hostname==='goo.gl')return {short:true}
 const text=decodeURIComponent(u.pathname+u.search)
 let xy=readCoords(text)
 if(!xy){const a=text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);if(a&&Math.abs(+a[1])<=85&&Math.abs(+a[2])<=180)xy=[+a[1],+a[2]]}
 let name:string|undefined
 const place=u.pathname.match(/\/place\/([^/]+)/)
 if(place){try{name=decodeURIComponent(place[1]).replaceAll('+',' ').trim()}catch{name=place[1].replaceAll('+',' ').trim()}}
 if(!name){const q=u.searchParams.get('q')||u.searchParams.get('query')||u.searchParams.get('destination');if(q&&!readCoords('q='+q)&&!/^-?\d/.test(q.trim()))name=q.trim()}
 if(name&&name.length>160)name=name.slice(0,160)
 return {xy,name}
}
export function locateFrom(x:Row):Point|undefined{
 if(x.fromLat!=null&&x.fromLng!=null)return [x.fromLat,x.fromLng]
 const str=x.fromPlace?.trim()||''
 return readCoords(str)??sites.find(p=>[p.name,...p.aliases].some(n=>norm(n)===norm(str)))?.xy
}
export function transportTitle(x:Pick<Row,'fromPlace'|'place'>):string{
 const a=x.fromPlace?.trim(),b=x.place?.trim()
 return a&&b&&!a.startsWith('http')&&!b.startsWith('http')?a+' → '+b:''
}
export type DayMark={xy:Point,title:string,food?:boolean,label:string,stop:number,from?:boolean}
// Day-map marks: transport rows contribute origin (label N起) + destination (N),
// linked by a dashed leg. stop indexes back into the stops array.
export function dayMapMarks(stops:Row[]){
 const marks:DayMark[]=[],legs:Point[][]=[]
 stops.forEach((x,i)=>{
  const food=x.kind==='meal'||x.cat==='餐飲'
  const from=x.cat==='交通'?locateFrom(x):undefined,to=locate(x)
  if(from)marks.push({xy:from,title:(x.fromPlace&&!x.fromPlace.startsWith('http')?x.fromPlace:x.title)+'（起點）',label:(i+1)+'起',stop:i,from:true})
  if(to)marks.push({xy:to,title:x.place&&!x.place.startsWith('http')?x.place:x.title,food,label:String(i+1),stop:i})
  if(from&&to)legs.push([from,to])
 })
 return {marks,legs}
}
