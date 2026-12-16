import assert from 'node:assert/strict'
import {createJiti} from 'jiti'
const jiti=createJiti(import.meta.url,{jsx:{runtime:'automatic'},fsCache:false})
const {init,update,parse}=await jiti.import('../app/store.ts')
const {ledger,convert,shares,seed}=await jiti.import('../app/model.ts')
const state=init(),id=()=> 'u'+crypto.randomUUID()
const e={kind:'expense',id:id(),v:0,title:'test',cat:'餐飲',date:'2027-01-14',member:0,cur:'JPY',amount:10000,rate:'0.21',twd:2100,shares:[0,1,2],day:0}
const b={...e,member:1,id:id(),amount:900,twd:900,rate:'',cur:'TWD'}
const push=(rows,u=0,op=crypto.randomUUID())=>update(state,u,state.log.length,parse.parse({op,rows}))
assert.equal(seed().filter(x=>x.kind==='task').length,21)
assert.equal(seed().filter(x=>x.kind==='idea').length,8)
assert.equal(convert(10000,'.21'),2100)
assert.deepEqual(shares(e,1000),[333,334,333])
assert.deepEqual(shares({...e,shares:[2,1]},101),[0,51,50])
let op=crypto.randomUUID()
assert.equal(push([e],0,op),200)
assert.equal(push([e],0,op),200)
assert.equal(ledger(state.rows).total,2100)
assert.equal(push([b],1),200)
assert.deepEqual(ledger(state.rows).pay,[{a:1,b:0,n:100},{a:2,b:0,n:1000}])
assert.equal(push([{...e,amount:500}]),409)
assert.equal(push([{...e,id:id(),twd:300}]),400)
assert.equal(push([{...state.rows[0],title:'改名'}]),200)
assert.equal(ledger(state.rows).total,3000)
assert.equal(push([{...b,kind:'transfer',id:id(),amount:100,twd:100,shares:[0]}]),200)
assert.deepEqual(ledger(state.rows).net,[1000,0,-1000])
assert.equal(ledger(state.rows).total,3000)
for(const i of [0,1,2]){
 const v={kind:'vote',id:'vote_p0_'+i,member:i,parent:'p0',title:'vote',day:1,v:0,state:'想去',done:true}
 assert.equal(push([v],(i+1)%3),403)
 assert.equal(push([v],i),200)
}
assert.equal(state.rows.filter(x=>x.kind==='vote').length,3)
for(let n=1;n<200;n++){
 for(let p=0;p<3;p++)for(let bits=1;bits<8;bits++){
 const x={...e,member:p,twd:n,shares:[0,1,2].filter(i=>bits&(1<<i))}
 const r=ledger([x,b]);assert.equal(r.net.reduce((a,b)=>a+b,0),0);assert.ok(r.pay.length<=2)
 assert.equal(shares(x).reduce((a,b)=>a+b,0),n)
 }}
console.log('verified 4179 distributions, locked FX, transfers, 3 voters, CAS and replay, seed counts')
const {locate,readCoords,route,ordered,slot,mealTitles}=await jiti.import('../app/geo.ts')
assert.equal(locate({title:'示範旅宿'}),undefined)
assert.equal(locate({title:'鎌倉站',place:'尚未核對的分店'}),undefined)
assert.equal(readCoords('https://maps.app.goo.gl/example'),undefined)
assert.equal(readCoords('98, 999'),undefined)
assert.deepEqual(readCoords('35.5001，138.70'),[35.5001,138.7])
assert.deepEqual(readCoords('https://www.google.com/maps/search/?api=1&query=35.5%2C138.7'),[35.5,138.7])
assert.deepEqual(readCoords('https://www.google.com/maps/place/shop/data=!3d35.55!4d138.9'),[35.55,138.9])
const kamakura=seed().filter(x=>x.kind==='event'&&x.day===2&&locate(x))
assert.equal(kamakura.length,2)
assert.equal(8*mealTitles.length,24)
const lunch={id:id(),day:2,kind:'meal',v:0,title:'午餐測試',cat:'餐飲',slot:1,state:'討論中',amount:1200,cur:'JPY',time:'12:00',lat:35.31,lng:139.53,backup:'備案'}
assert.deepEqual([kamakura[0],lunch].sort(ordered),[lunch,kamakura[0]])
assert.equal(new URL(route([kamakura[0],lunch,kamakura[1]])).searchParams.get('waypoints'),'35.31,139.53')
assert.equal(route([lunch]),'')
assert.equal(push([{...lunch,lng:undefined}]),400)
assert.equal(push([{...lunch,slot:undefined}]),400)
assert.equal(push([lunch]),200)
assert.equal(push([{...lunch,id:id(),title:'同日同餐'}],1),409)
assert.equal(slot(state.rows,2,1).title,lunch.title)
assert.equal(push([{...lunch,id:id(),slot:2,amount:undefined}],1),200)
assert.equal(push([{kind:'comment',v:0,id:id(),parent:lunch.id,member:2,title:'好',day:2}],2),200)
assert.equal(ledger(state.rows).total,3000)
const alt={...lunch,id:id(),day:3,title:'隔天'}
assert.equal(push([alt]),200)
assert.equal(push([{...lunch,v:1,day:3},{...alt,v:1,day:2}]),200)
assert.equal(slot(state.rows,3,1).title,lunch.title)
assert.equal(slot(state.rows,2,1).title,alt.title)
assert.equal(push([{...lunch,v:1,title:'過時的版本'}]),409)
assert.equal(push([{...e,id:id(),parent:lunch.id}]),200)
assert.equal(push([{...e,id:id(),parent:lunch.id}],1),409)
assert.equal(ledger(state.rows).total,5100)
const pendingJpy={...e,id:id(),rate:'',twd:undefined,amount:3500}
assert.equal(push([pendingJpy]),200)
assert.equal(ledger(state.rows).total,5100)
assert.equal(ledger(state.rows).pendingTwdCount,1)
assert.equal(ledger(state.rows).pendingJpyTotal,3500)
assert.equal(push([{...pendingJpy,v:1,rate:'0.2',twd:700}]),200)
assert.equal(ledger(state.rows).total,5800)
assert.equal(ledger(state.rows).pendingTwdCount,0)
assert.deepEqual(shares({...e,twd:1000},1000),[333,334,333])
console.log('verified geocoding, routes, all 24 meal slots, concurrent edits, comments, swaps, JPY pending and deduplicated meal bills')
const {station,lines,findRoute,estimateRoute,allNames,publicTransit}=await jiti.import('../app/transit.ts')
const {distanceKm}=await jiti.import('../app/geo.ts')
assert.ok(distanceKm([35.68,139.747],[35.507,138.755])>80)
const {readFileSync,existsSync}=await import('node:fs')
const manifest=JSON.parse(readFileSync('public/manifest.webmanifest','utf8'))
for(const {src} of [...manifest.icons,...manifest.shortcuts.flatMap(x=>x.icons)])assert.ok(existsSync('public'+src))
assert.equal(new Set(lines.map(line=>line[0].line.toUpperCase())).size,13)
for(const [q,name] of [['G01','渋谷'],['澀谷站','渋谷'],['新宿駅','新宿'],['M-08','新宿'],['M03','新高円寺'],['m03','方南町'],['國立競技場','国立競技場'],['H-16','秋葉原'],['Ginza','銀座'],['東京車站','東京'],['淺草','浅草'],['E28','都庁前'],['C07','国会議事堂前']])assert.equal(station(q),name)
const direct=findRoute('G01','銀座')
assert.equal(direct.length,1);assert.equal(direct[0].via.length,8);assert.equal(direct[0].toward,'浅草')
assert.equal(findRoute('銀座','G01')[0].toward,'渋谷')
assert.equal(findRoute('新宿','六本木')[0].via[0].name,'代々木')
assert.equal(findRoute('新宿西口','光が丘').length,2)
assert.ok(findRoute('新宿','淺草').some(l=>l.walk))
assert.equal(findRoute('新宿','鎌倉').length,0)
for(const [a,b,expectTransfer] of [['新宿','淺草',true],['渋谷','銀座',false],['新宿西口','光が丘',true]]){
 const legs=findRoute(a,b),est=estimateRoute(legs)
 assert.ok(legs.length>0&&est.totalMinLow>0&&est.totalMinHigh>=est.totalMinLow)
 assert.ok(est.icMin>=178&&est.icMax>=est.icMin&&est.ticketMin>=est.icMin)
 assert.equal(est.transfers>0,expectTransfer)
}
for(const name of allNames){
 if(name==='新宿')continue
 for(const legs of [findRoute('新宿',name),findRoute(name,'新宿',true)]){
  assert.ok(legs.length,name)
  for(const [i,l] of legs.entries()){
   if(i)assert.equal(l.from.name,legs[i-1].to.name)
   if(!l.walk)assert.equal(l.via.length,Math.abs(l.from.idx-l.to.idx))
  }
 }
}
const mapsUrl=new URL(publicTransit('','河口湖駅')).searchParams
assert.ok(!mapsUrl.has('origin'));assert.equal(mapsUrl.get('travelmode'),'transit')
assert.equal(station('constructor'),'')
console.log('verified 13 lines, '+allNames.length+' station names, travel in both directions, 2 transfer priorities, and app icons')

const {timeLabel,overlappingRows}=await jiti.import('../app/schedule.ts')
const testDay=6
const museum={...kamakura[0],id:id(),day:testDay,v:0,time:'09:30',endTime:'11:00'}
assert.equal(push([museum]),200)
const scheduled=state.rows.find(x=>x.id===museum.id)
assert.equal(timeLabel(scheduled),'09:30–11:00')
assert.equal(push([{...scheduled,endTime:'09:00'}]),400)
assert.equal(push([{...scheduled,time:''}]),400)
assert.equal(push([{...scheduled,endTime:'09:30'}]),400)
assert.equal(timeLabel({time:'09:30'}),'09:30')
const dinner={...museum,id:id(),kind:'meal',cat:'餐飲',state:'討論中',slot:2,time:'23:30',endTime:'00:45',endsNextDay:true}
assert.equal(push([dinner]),200)
assert.equal(timeLabel(state.rows.find(x=>x.id===dinner.id)),'23:30–隔日 00:45')
assert.equal(push([{...scheduled,endTime:'11:30'}]),200)
assert.equal(push([{...scheduled,endTime:'11:45'}]),409)
const latest=state.rows.find(x=>x.id===museum.id)
assert.equal(timeLabel(latest),'09:30–11:30')
assert.equal(push([{...latest,time:'',endTime:'',endsNextDay:false}]),200)
assert.equal(timeLabel(state.rows.find(x=>x.id===museum.id)),'')
const contact={...museum,id:id(),time:'11:00',endTime:'12:00'}
const middle={...museum,id:id(),time:'10:20',endTime:''}
const nextMorning={...museum,id:id(),day:7,time:'00:30',endTime:'01:30'}
assert.deepEqual(overlappingRows([contact,museum],testDay),[])
assert.deepEqual(overlappingRows([museum,middle,contact],testDay).map(x=>x.id),[museum.id,middle.id])
assert.deepEqual(overlappingRows([nextMorning,dinner],7).map(x=>x.id),[dinner.id,nextMorning.id])
assert.deepEqual(overlappingRows([nextMorning,dinner],6),[])
console.log('Verified start/end persistence, legacy entries, edits, clear, collisions, midnight and adjacent intervals.')

const {cityRailUrl}=await jiti.import('../app/transit.ts')
for (const track of lines) {
 for(const stop of track)assert.equal(station(stop.code),stop.name,stop.code)
}
assert.equal(station('MB-03'),'方南町')
assert.equal(station('m05'),'中野新橋')
assert.equal(station('M05'),'新中野')
assert.equal(station('北綾瀨站'),'北綾瀬')
assert.equal(station('代代木公園'),'代々木公園')
assert.ok(findRoute('北綾瀨','Mb03').length)
assert.ok(findRoute('西高島平','本八幡').length)
assert.deepEqual([...new URL(cityRailUrl('澀谷','成田機場第2、3航廈')).searchParams],[['from','渋谷'],['to','空港第２ビル']])
assert.ok(!JSON.stringify(manifest).includes('photo'))
const {createElement}=await import('react')
const {renderToStaticMarkup}=await import('react-dom/server')
const {Metro}=await jiti.import('../app/Metro.tsx')
const {LaunchBar}=await jiti.import('../app/Launch.tsx')
const rail=renderToStaticMarkup(createElement(Metro))
assert.ok(rail.includes('按路線選站')&&rail.includes('JR・私鐵・機場')&&rail.includes('G19'))
assert.ok(!renderToStaticMarkup(createElement(LaunchBar,{open:()=>{},installed:false})).includes('翻譯'))
console.log('Verified every subway code, branch routes, regional queries, directory display and removal of translation shortcuts.')
for(const [a,b,via] of [['浅草橋','新御徒町','蔵前'],['御茶ノ水','牛込柳町','本郷三丁目']]){
 // If this path is selected it must include the street-level walk, even with the same station name.
 const legs=findRoute(a,b)
 for(let i=1;i<legs.length;i++)assert.ok(legs[i].walk||legs[i-1].walk||legs[i].from.name!==via)
}
for(const [from,to,via] of [['両国','浅草橋','蔵前'],['御茶ノ水','上野御徒町','本郷三丁目']]){
 assert.ok(findRoute(from,to).some(l=>l.walk&&l.from.name===via&&l.to.name===via))
}
