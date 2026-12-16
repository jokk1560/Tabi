import distance19 from './distance19.json'
import {tracks} from './tracks'
export const metroHome='https://www.tokyometro.jp/lang_tcn/transit/index.php'
export const networkMap='https://www.tokyometro.jp/tcn/subwaymap/index.html'
const variants:Record<string,string>={"澀": "渋", "涉": "渋", "淺": "浅", "廣": "広", "东": "東", "臺": "台", "藏": "蔵", "寶": "宝", "戶": "戸", "區": "区", "樂": "楽", "會": "会", "關": "関", "鐵": "鉄", "增": "増", "國": "国", "圓": "円", "櫻": "桜", "鄉": "郷", "絲": "糸", "黑": "黒", "廳": "庁", "壽": "寿", "麴": "麹", "豐": "豊", "傳": "伝", "瀨": "瀬", "兩": "両", "ヶ": "ケ", "雜": "雑", "參": "参", "內": "内", "巢": "巣", "德": "徳", "橫": "横", "濱": "浜", "嶋": "島", "稻": "稲", "靑": "青", "惠": "恵", "灣": "湾", "爲": "為", "處": "処"}
Object.assign(variants,{'冰':'氷','營':'営','瀧':'滝','學':'学','櫻':'桜','绫':'綾','樱':'桜','后':'後','乐':'楽','涩':'渋','银':'銀','桥':'橋','门':'門','岛':'島','场':'場','马':'馬','滨':'浜','叶':'葉','锦':'錦','丝':'糸','广':'広','寿':'寿','户':'戸','长':'長','丰':'豊','莲':'蓮','关':'関','乡':'郷'})
const alias:Record<string,string>={'明治神宮前〈原宿〉':'明治神宮前','押上〈スカイツリー前〉':'押上',shinjuku:'新宿',ginza:'銀座',asakusa:'浅草',ueno:'上野',tokyo:'東京',shibuya:'渋谷',nihombashi:'日本橋',nihonbashi:'日本橋',roppongi:'六本木',akihabara:'秋葉原',ikebukuro:'池袋',omotesando:'表参道',aoyamaitchome:'青山一丁目',kokuritsukyogijo:'国立競技場',oshiage:'押上',ebisu:'恵比寿',tsukiji:'築地',nakameguro:'中目黒',shimbashi:'新橋',iidabashi:'飯田橋',daimon:'大門',tochomae:'都庁前',gaienmae:'外苑前',meijijingumae:'明治神宮前',shinjukunishiguchi:'新宿西口',shinjukusanchome:'新宿三丁目',otemachi:'大手町','市谷':'市ケ谷','霞関':'霞ケ関','四谷':'四ツ谷','原宿明治神宮前':'明治神宮前','東京車':'東京','惠比壽':'恵比寿','惠比寿':'恵比寿','代代木':'代々木','代代木上原':'代々木上原','代代木公園':'代々木公園','勝鬨':'勝どき','勝哄':'勝どき','豐洲':'豊洲','虎之門之丘':'虎ノ門ヒルズ','虎之門':'虎ノ門','東京晴空塔前':'押上','押上晴空塔前':'押上','新御茶之水':'新御茶ノ水','御茶之水':'御茶ノ水','雜司谷':'雑司が谷','三之輪':'三ノ輪','光之丘':'光が丘','虎之門hills':'虎ノ門ヒルズ','東京都廳':'都庁前','光丘':'光が丘','茗荷谷':'茗荷谷','四谷三丁目':'四谷三丁目','四谷站':'四ツ谷','本鄉三丁目':'本郷三丁目','北綾瀨':'北綾瀬','門前仲町':'門前仲町','押上站':'押上'}
function norm(q:string){return [...q.trim().normalize('NFKC').toLowerCase().replace(/[\s\-·・]/g,'').replace(/(車站|駅|站|station)$/,'')].map(c=>variants[c]||c).join('')}
const normalizedAliases=new Map(Object.entries(alias).map(([key,value])=>[norm(key),value]))
export type Stop={line:string,title:string,color:string,code:string,name:string,idx:number}
type Edge={to:Stop,transfer:boolean,distance:number}
const graph=new Map<Stop,Edge[]>(),stations=new Map<string,Stop[]>()
const links:Record<string,string>={}
// Same station name, but these transfers use a street-level route.
const streetTransfers=new Set(['蔵前','本郷三丁目'])
function edge(a:Stop,b:Stop,transfer:boolean,distance:number){
 graph.get(a)!.push({to:b,transfer,distance});graph.get(b)!.push({to:a,transfer,distance})
}
export const lines=tracks.map(([line,title,color,str])=>{
 const stops:Stop[]=[]
 str.split(' ').forEach((name,idx)=>{
 const seq=line==='E'?(idx||28):line==='m'?idx+3:idx+1
 const code=line==='m'?(idx===3?'M06':'Mb'+String(seq).padStart(2,'0')):line+String(seq).padStart(2,'0')
 const s={line,title,color,code,name,idx}
 if(!stations.has(name))stations.set(name,[])
 graph.set(s,[])
 if(idx)edge(stops[idx-1],s,false,1)
 stations.get(name)!.forEach(x=>edge(s,x,true,streetTransfers.has(name)?3:0))
 stations.get(name)!.push(s);stops.push(s)
 links[code.toUpperCase()]=name
 })
 return stops
})
for(const pair of ['赤坂見附 永田町','溜池山王 国会議事堂前','日比谷 有楽町','後楽園 春日','上野広小路 仲御徒町 上野御徒町','淡路町 新御茶ノ水 小川町','人形町 水天宮前','築地 新富町','銀座 銀座一丁目','東日本橋 馬喰横山','岩本町 秋葉原','新宿西口 新宿','虎ノ門 虎ノ門ヒルズ']){
 const group=pair.split(' ')
 group.forEach((a,i)=>group.slice(i+1).forEach(b=>stations.get(a)!.forEach(u=>stations.get(b)!.forEach(v=>{
 if(a==='新宿西口'&&v.line!=='M')return
 edge(u,v,true,3)
 }))))
}
export const allNames=[...stations.keys()]
export const codes=(name:string)=>[...new Set(stations.get(name)?.map(s=>s.code))].join(' · ')
export function station(q:string){
 const v=norm(q)
 if(!v)return ''
 const legacy=q.trim().normalize('NFKC').match(/^m-?(0[345])$/)
 return (legacy?links['MB'+legacy[1]]:'')||(Object.hasOwn(links,v.toUpperCase())?links[v.toUpperCase()]:'')||allNames.find(n=>norm(n)===v)||(normalizedAliases.get(v)||'')
}
export function matches(q:string){
 const v=norm(q);if(!v)return []
 return [...new Set([station(q),...allNames.filter(n=>norm(n).includes(v)||codes(n).toLowerCase().includes(v)),...[...normalizedAliases].filter(([key])=>key.startsWith(v)).map(([,value])=>value)])].filter(Boolean).slice(0,7)
}
export type Leg={from:Stop,to:Stop,via:Stop[],toward:string,walk?:boolean}
function oedo(idx:number,forward:boolean){
 if(forward){
  if(idx<6)return '飯田橋・両国'
  if(idx<12)return '両国・大門'
  if(idx<20)return '大門・六本木'
  if(idx<23)return '六本木・新宿'
  if(idx<27)return '新宿・都庁前'
  return '光が丘'
 }
 if(idx>28)return '都庁前・新宿'
 if(idx===28)return '新宿・六本木'
 if(idx>23)return '六本木・大門'
 if(idx>20)return '大門・両国'
 if(idx>12)return '両国・飯田橋'
 if(idx>6)return '飯田橋・新宿西口'
 return '都庁前'
}
export function findRoute(start:string,end:string,few=false){
 return search(start,end,few?500:4)
}
function search(start:string,end:string,penalty:number,avoid="",operator="",crossCost=0,skip="",noStreet=false){
 const from=station(start),to=station(end)
 if(!from||!to||from===to)return []
 const weight=new Map<Stop,number>(),pending=new Set<Stop>(),prev=new Map<Stop,Stop>()
 const allowed=(s:Stop)=>s.line!==avoid&&(!operator||operatorOf(s.line)===operator)
 for(const start of stations.get(from)!) {if(!allowed(start))continue;weight.set(start,0);pending.add(start)}
 let last:Stop|undefined
 while(pending.size){
 let node:Stop|undefined
 for(const v of pending)if(!node||weight.get(v)!<weight.get(node)!)node=v
 if(!node)break
 pending.delete(node)
 if(node.name===to){last=node;break}
 for(const e of graph.get(node)!){
 if(noStreet&&e.transfer&&e.distance>0)continue
 if(!allowed(e.to)||e.transfer&&skip&&node.name===skip)continue
 const cross=operatorOf(node.line)!==operatorOf(e.to.line)
 const value=weight.get(node)!+e.distance+(e.transfer?penalty+(cross?crossCost:0):0)
 if(value<(weight.get(e.to)??Infinity)){weight.set(e.to,value);prev.set(e.to,node);pending.add(e.to)}
 }
 }
 const path:Stop[]=[]
 while(last){path.unshift(last);last=prev.get(last)}
 const legs:Leg[]=[]
 for(let i=1;i<path.length;i++){
 const a=path[i-1],b=path[i]
 if(a.line!==b.line||Math.abs(a.idx-b.idx)!==1){
 if(a.name!==b.name||streetTransfers.has(a.name))legs.push({from:a,to:b,via:[],toward:'',walk:true})
 continue
 }
 const l=legs.at(-1)
 if(l&&!l.walk&&l.to===a){l.to=b;l.via.push(b)}
 else{
 const track=lines.find(x=>x[0].line===a.line)!
 const toward=a.line==='E'?oedo(a.idx,b.idx>a.idx):b.idx>a.idx?track.at(-1)!.name:track[0].name
 legs.push({from:a,to:b,via:[b],toward})
 }
 }
 return legs
}
export function publicTransit(from:string,to:string){
 const params=new URLSearchParams({api:'1',travelmode:'transit',destination:point(to)})
 if(from.trim())params.set('origin',point(from))
 return 'https://www.google.com/maps/dir/?'+params.toString()
}
export function operatorOf(line:string):'metro'|'toei'{
 return ['A','I','S','E'].includes(line)?'toei':'metro'
}
export function operatorLabel(line:string){
 return operatorOf(line)==='toei'?'都營地鐵':'東京 Metro'
}
export function legMinutes(l:Leg):[number,number]{
 if(l.walk)return [5,9]
 const n=l.via.length
 return [Math.max(2,Math.round(n*1.6)),Math.max(3,Math.round(n*2.3))]
}
// Tenths of a kilometre; F and N use fare kilometres where they differ.
const distances:Record<string,number[]>={...distance19,
 F:[22,14,18,14,15,10,10,12,18,15,9,11,14,12,10],
 N:[13,10,13,12,9,9,13,10,11,14,13,9,14,14,10,12,16,11]}
export function bracket(op:string,d:number){
 const tiers=op==='metro'?[[60,178,180],[110,209,210],[190,252,260],[270,293,300],[Infinity,324,330]]:
 [[40,178,180],[90,220,220],[150,272,280],[210,325,330],[270,377,380],[Infinity,430,430]]
 const [,ic,ticket]=tiers.find(([max])=>d<=max)!
 return {ic,ticket}
}
// Fare tables cover contiguous rides within an operator. For a recognized
// connection, compare eligible interchange pairs in the same operator order.
const fareCache=new Map<Stop,Map<Stop,number>>()
function fareDistance(from:Stop,to:Stop){
 const result=fareCache.get(from)
 if(result)return result.get(to)??Infinity
 const best=new Map<Stop,number>([[from,0]]),pending=new Set([from])
 const op=operatorOf(from.line)
 while(pending.size){
  let a:Stop|undefined
  for(const v of pending)if(!a||best.get(v)!<best.get(a)!)a=v
  if(!a)break
  pending.delete(a)
  for(const e of graph.get(a)!){
   if(operatorOf(e.to.line)!==op)continue
   const d=best.get(a)!+(e.transfer?0:distances[a.line][Math.min(a.idx,e.to.idx)])
   if(d<(best.get(e.to)??Infinity)){best.set(e.to,d);pending.add(e.to)}
  }
 }
 fareCache.set(from,best)
 return best.get(to)??Infinity
}
// Tokyo Metro IC terms, appendix 1 (2), plus the two in-gate interchanges.
const links19=('浅草 上野広小路・上野御徒町 日本橋 新橋 青山一丁目 後楽園・春日 本郷三丁目 淡路町・小川町 大手町 新宿三丁目 新宿・新宿西口 中野坂上 仲御徒町・上野御徒町 秋葉原・岩本町 人形町 東銀座 日比谷 有楽町・日比谷 六本木 飯田橋 門前仲町 新御茶ノ水・小川町 市ケ谷 月島 神保町 水天宮前・人形町 清澄白河 住吉 押上 麻布十番 東新宿 九段下 白金高輪').split(' ').map(item=>{
 const [m,t=m]=item.split('・')
 return [stations.get(m)!.find(s=>operatorOf(s.line)==='metro')!,stations.get(t)!.find(s=>operatorOf(s.line)==='toei')!]
})
function fareFor(train:Leg[]){
 const groups:{op:string,from:Stop,to:Stop}[]=[]
 for(const leg of train){
  const op=operatorOf(leg.from.line),last=groups.at(-1)
  if(last?.op===op)last.to=leg.to
  else groups.push({op,from:leg.from,to:leg.to})
 }
 let ic=0,ticket=0,discount=0
 for(const g of groups){
  const rate=bracket(g.op,fareDistance(g.from,g.to))
  ic+=rate.ic;ticket+=rate.ticket
 }
 if(groups.length===2){
  const [m,t]=groups[0].op==='metro'?groups:[groups[1],groups[0]]
  const forward=groups[0]===m
  const entry=forward?m.from:m.to,exit=forward?t.to:t.from
  const changeM=forward?m.to:m.from,changeT=forward?t.from:t.to
  const eligible=links19.some(([u,v])=>changeM.name===u.name&&changeT.name===v.name)
  if(eligible){
   for(const [u,v] of links19){
    const a=fareDistance(entry,u),b=fareDistance(exit,v)
    if(!a||!b||!Number.isFinite(a+b))continue
    const x=bracket('metro',a),y=bracket('toei',b)
    ic=Math.min(ic,x.ic+y.ic)
    ticket=Math.min(ticket,x.ticket+y.ticket)
   }
   discount=70
  }
 }
 return {ic:ic-discount,ticket:ticket-discount,discount,complex:groups.length>2}
}
export type RouteEstimate={
 stops:number,transfers:number,walkTransfers:number,inStationTransfers:number,
 rideMinLow:number,rideMinHigh:number,transferMinLow:number,transferMinHigh:number,
 totalMinLow:number,totalMinHigh:number,
 icMin:number,icMax:number,ticketMin:number,ticketMax:number,
 complex:boolean,transferDiscount:number,operators:string[]
}
export function estimateRoute(legs:Leg[]):RouteEstimate{
 const train=legs.filter(x=>!x.walk)
 const stops=train.reduce((t,x)=>t+x.via.length,0)
 const transfers=Math.max(0,train.length-1)
 const walkTransfers=legs.filter(x=>x.walk).length
 const inStationTransfers=Math.max(0,transfers-walkTransfers)
 let rideMinLow=0,rideMinHigh=0,metroStops=0,toeiStops=0
 for(const l of train){
  const [lo,hi]=legMinutes(l)
  rideMinLow+=lo;rideMinHigh+=hi
  if(operatorOf(l.from.line)==='toei')toeiStops+=l.via.length
  else metroStops+=l.via.length
 }
 const transferMinLow=walkTransfers*5+inStationTransfers*3
 const transferMinHigh=walkTransfers*9+inStationTransfers*5
 const {ic,ticket,discount,complex}=fareFor(train)
 const operators=[...(metroStops?['東京 Metro']:[]),...(toeiStops?['都營地鐵']:[])]
 return {
  stops,transfers,walkTransfers,inStationTransfers,
  rideMinLow,rideMinHigh,transferMinLow,transferMinHigh,
  totalMinLow:rideMinLow+transferMinLow,totalMinHigh:rideMinHigh+transferMinHigh,
  icMin:ic,icMax:ic,ticketMin:ticket,ticketMax:ticket,complex,
  transferDiscount:discount,operators
 }
}
const railNames:Record<string,string>={'鎌倉':'鎌倉','鐮倉':'鎌倉','江之島':'江ノ島','藤澤':'藤沢','澀谷':'渋谷','成田機場第1航廈':'成田空港','成田機場第2、3航廈':'空港第２ビル','羽田機場第3航廈':'羽田空港第３ターミナル','河口湖':'河口湖'}
export function railName(raw:string){
 const query=raw.trim()
 const key=query.replace(/(?:車站|站|駅)$/,'')
 return station(query)||(Object.hasOwn(railNames,key)?railNames[key]:query)
}
export function cityRailUrl(from:string,to:string){
 return 'https://transit.yahoo.co.jp/search/result?'+new URLSearchParams({from:railName(from),to:railName(to)}).toString()
}
function point(s:string){const n=station(s);return n?n+'駅, 日本':/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(s.trim())?s.trim():railName(s)+', 日本'}

// Diversify by interchange, operator and corridor before looking up actual runs.
export function routeCandidates(start:string,end:string,luggage=false){
 const paths=new Map<string,Leg[]>()
 function accept(legs:Leg[]){
  if(!legs.length||legs.some((l,i)=>l.walk&&legs[i-1]?.walk))return
  const key=legs.map(l=>[l.from.line,l.from.idx,l.to.line,l.to.idx].join(':')).join('/')
  if(!paths.has(key))paths.set(key,legs)
 }
 const a=station(start),b=station(end)
 if(a!==b)for(const from of stations.get(a)??[]){
  const edge=graph.get(from)!.find(e=>e.transfer&&e.to.name===b)
  if(edge)return [[{from,to:edge.to,via:[],toward:'',walk:true}]] as Leg[][]
 }
 for(const p of [4,500,1,2])accept(search(start,end,p))
 for(const op of ['metro','toei'])for(const p of [2,500])accept(search(start,end,p,'',op))
 accept(search(start,end,3,'','',50))
 const primary=[...paths.values()].slice(0,3)
 for(const line of new Set(primary.flat().filter(l=>!l.walk).map(l=>l.from.line))){
  accept(search(start,end,2,line))
  accept(search(start,end,5,line))
 }
 for(const change of new Set(primary.flatMap(path=>path.slice(1).map(l=>l.from.name)))){
  accept(search(start,end,2,'','',0,change))
 }
 if(luggage){
  for(const p of [2,500])accept(search(start,end,p,'','',0,'',true))
  const indoor=[...paths.values()].filter(path=>path.every(l=>!l.walk))
  if(indoor.length)return indoor
 }
 return [...paths.values()]
}
