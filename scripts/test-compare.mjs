import {createJiti} from 'jiti'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const j=createJiti(import.meta.url)
const {compare,shareTrain}=await j.import('../app/compare.ts')
const {bracket,lines,allNames,routeCandidates,findRoute}=await j.import('../app/transit.ts')
const {clock,dateAt,connections,lastStatus}=await j.import('../app/railClock.ts')
const {tripSearch,stationsNear}=await j.import('../app/tripRail.ts')
const tables={},day=Date.UTC(2027,0,14)/60000
const dist=JSON.parse(readFileSync('app/distance19.json'))
const points=JSON.parse(readFileSync('app/stationPoints.json'))
for(const n of allNames)assert(points[n].every(([lat,lng])=>lat>35&&lat<37&&lng>138&&lng<141))
for(const list of lines){
 const l=list[0].line
 assert.equal(dist[l].length,list.length-1)
 assert(dist[l].every(x=>Number.isInteger(x)&&x>0))
 tables[l]=JSON.parse(readFileSync('public/rail18/'+(l==='m'?'branch':l)+'.json'))
}
for(const [op,thresholds,prices] of [['metro',[60,110,190,270],[178,209,252,293,324]],['toei',[40,90,150,210,270],[178,220,272,325,377,430]]]){
 thresholds.forEach((n,i)=>{assert.equal(bracket(op,n).ic,prices[i]);assert.equal(bracket(op,n+1).ic,prices[i+1])})
}
const query=(a,b,t=510,buffer=3,change=5,cutoff=0,limit=undefined)=>compare(routeCandidates(a,b),tables,day+t,buffer,change,cutoff,limit)
const [,few,fast,cheap]=query('大手町','新宿')
assert.deepEqual([clock(fast.end),clock(few.end),few.transfers,fast.transfers,fast.est.icMin,cheap.est.icMin],['08:51','08:55',0,1,286,209])
assert.equal((fast.est.icMin-cheap.est.icMin)*3,231)
const overtaken=query('中野','浦安',400)
assert.deepEqual([overtaken[0],overtaken[2]].map(r=>[clock(r.path[0].start),clock(r.end)]),[['06:43','07:26'],['06:46','07:24']])
const branch=query('方南町','銀座')[0]
assert.equal(branch.transfers,0);assert.equal(branch.path[1].through,true)
assert.equal(clock(branch.end),'09:08')
const late=query('新宿','東京',1432,5)[0]
assert(lastStatus(late.board,day+1432).includes('趕不上'))
assert.equal(dateAt(late.path[0].start),'2027-01-15')
assert.equal(clock(late.path[0].start),'05:00')
const missed=query('新宿','東京',1432,0,5,day+1435)[0]
assert(lastStatus(missed.board,day+1432).includes('略過'))
const after=query('新宿','東京',1439,0)[0]
assert(lastStatus(after.board,day+1439).includes('已過'))
const deadline=query('新宿','東京',510,3,5,0,day+540)[0].board
assert.equal(clock(deadline.lastInTime.at(-1).end),'09:00')
assert.equal(clock(deadline.lastInTime[0].start-3),'08:36')
const tomorrow=query('新宿','東京',1432,0,5,0,day+1440+360)[0].board
assert(tomorrow.lastInTime[0].start>day+1440+250)
const walk=routeCandidates('赤坂見附','永田町')[0]
assert(walk.length===1&&walk[0].walk)
assert(routeCandidates('新宿','浅草',true).every(p=>!p.some(l=>l.walk)))
const lead=findRoute('岩本町','上野')
const leadBoard=connections(lead,tables,day+500,3,5,new Map(),day+520)
assert.equal(leadBoard.start,day+520)
const tail=query('上野','岩本町',400,0)[0]
assert.equal(clock(tail.end),'06:52')
const copy=shareTrain(cheap.legs,cheap.board,cheap.board.options[1],3,10,15)
assert(copy.includes('08:36')&&copy.includes('08:57')&&!copy.includes('¥')&&copy.includes('09:12')&&!copy.includes('08:34'))
const street=findRoute('両国','浅草橋')
const streetBoard=connections(street,tables,day+510,0)
assert(shareTrain(street,streetBoard,streetBoard.options[0],0).includes('蔵前 需出閘'))
const long=query('浅草','六本木',510,3,12)[2]
assert(long.path[1].start>=long.path[0].end+12)
const near=tripSearch({title:'東京駅',endTime:'18:15'},{title:'浅草寺',time:'19:00'},2)
assert.equal(near.date,'2027-01-16');assert.equal(near.time,'18:15');assert(near.walkOut>0)
assert.equal(near.left[0].name,'東京');assert.equal(near.right[0].name,'浅草')
assert.equal(stationsNear({title:'河口湖駅'}).length,0)
assert.equal(tripSearch({title:'新宿',endTime:'00:12',endsNextDay:true},{title:'上野'},2).date,'2027-01-17')
assert(compare(routeCandidates('新宿','浅草'),{},day+510,0,5).every(x=>!x.scheduled))
console.log('PASS 19: distance tiers, route comparison, express, transfer, midnight, luggage, deadlines, copy, proximity and fallback')
const {estimateRoute}=await j.import('../app/transit.ts')
const {transferFloor}=await j.import('../app/railClock.ts')
const by=(l,n)=>lines.find(s=>s[0].line===l).find(s=>s.name===n)
const dummy=(l,a,b)=>({from:by(l,a),to:by(l,b),via:[by(l,b)]})
assert.equal(transferFloor(dummy('M','東京','大手町'),dummy('I','大手町','神保町'),5),8)
assert.equal(transferFloor(dummy('T','日本橋','大手町'),dummy('Z','大手町','神保町'),5),6)
assert.equal(transferFloor(dummy('T','日本橋','大手町'),dummy('Z','大手町','神保町'),12),12)
assert.equal(estimateRoute([dummy('M','銀座','新宿'),dummy('S','新宿','曙橋')]).transferDiscount,0)
const fares=routeCandidates('押上','六本木').map(p=>[p.map(l=>l.from.line).join(''),estimateRoute(p)])
for(const [key,ic] of [['ZE',328],['AE',272],['ZMH',252],['AH',317]])assert.equal(fares.find(x=>x[0]===key)[1].icMin,ic)
assert.equal(query('押上','六本木')[3].est.icMin,252)
assert(query('目黒','白金高輪').every(r=>r.est.icMin===178))
assert(query('新宿','東京',1420,0)[0].board.penultimate)
assert(!query('新宿','東京',1434,0)[0].board.penultimate)
console.log('PASS joint fares, shared lines, late options, interchange floors')
