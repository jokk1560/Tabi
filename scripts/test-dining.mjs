import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createJiti} from 'jiti'
const j=createJiti(import.meta.url,{jsx:{runtime:'automatic'},fsCache:false})
const {restaurantURL,restaurantKey,sharedTitle,pastedRestaurant,suggestArea,areaPage,areas,genres,foodRow,savedRestaurants}=await j.import('../app/dining.ts')
const {RestaurantDetail,Dining}=await j.import('../app/RestaurantTools.tsx')
const {row}=await j.import('../app/model.ts')
const {publicItinerary,sanitizeRowsForPublic}=await j.import('../app/sanitize.ts')
const {canStage,preview}=await j.import('../app/outbox.ts')
const {init,parse,update}=await j.import('../app/store.ts')
const id=()=>'u'+crypto.randomUUID(),tx=rows=>({op:crypto.randomUUID(),rows})
const render=(t,p)=>renderToStaticMarkup(React.createElement(t,p))
const jp='https://tabelog.com/tokyo/A1304/A130401/13264721/',tw=jp.replace('com/','com/tw/')
for(const x of [jp,tw,jp+'dtlmenu/?ref=x#y',jp.replace('https://','http://s.'),jp.replace('com/','com/en/'),tw.slice(0,-1)]){
 assert.equal(restaurantURL(x),tw)
 assert.equal(restaurantURL(x,true),jp)
}
assert.equal(pastedRestaurant('測試店\n03-0000-0000\n'+jp+'?id=ignore#hide'),tw)
assert.equal(sharedTitle('測試分店\n03-0000-0000\n日本\n'+jp),'測試分店')
assert.equal(sharedTitle('訂位號碼 123456\n'+jp),'')
assert.equal(sharedTitle(jp),'')
assert.equal(restaurantKey(tw),restaurantKey(jp.replace('https://','https://s.')))
assert.equal(pastedRestaurant(jp+' '+tw),'')
for(const url of ['javascript:void(0)','data:text/html,hello','https://tabelog.com/','https://tabelog.com/tw/tokyo/A1304/A130401/rstLst/sushi/',jp.replace('.com','.com.example'),jp.replace('.com/','.com@other.example/'),jp.replace('tabelog','fake.tabelog'),jp.replace('130401','123456'),jp.replace('13264721','../'),jp+'booking/12345/',jp+'../malicious',jp.replace('tokyo','admin')]){
 assert.equal(restaurantURL(url),'')
 assert.equal(pastedRestaurant(url),'')
}
for(const [i] of areas.entries())for(const [n] of genres.entries()){
 const page=new URL(areaPage(i,n))
 assert.equal(page.origin,'https://tabelog.com')
 assert.equal(page.search,'')
 assert.ok(page.pathname.startsWith('/tw/'))
}
assert.equal(areaPage(suggestArea('市區',[{place:'新宿駅',title:'x'}]),1),'https://tabelog.com/tw/tokyo/A1304/A130401/rstLst/ramen/')
assert.equal(suggestArea('河口湖',[]),12)
assert.equal(suggestArea('鎌倉・江之島',[],{place:'江ノ島',title:'x'}),11)
assert.equal(suggestArea('東京市區',[{cat:'住宿',title:'新宿'}]),0)
const a=row('idea',id(),'測試分店',1,{state:'待討論',member:0,tabelog:tw,cat:'餐飲'})
const meal={...a,kind:'meal',state:'討論中',id:id(),slot:1,cur:'JPY',parent:a.id}
const db=init(),push=(...rows)=>update(db,0,1,parse.parse(tx(rows)))
assert.ok(foodRow(meal))
assert.ok(canStage(tx([meal]),[]))
assert.equal(preview([],[tx([meal])])[0].tabelog,tw)
for(const url of [tw+'?token=abc',tw+'#ref',jp,'https://other.example/','javascript:void(0)'])assert.ok(!parse.safeParse(tx([{...a,tabelog:url}])).success)
assert.equal(push({...a,cat:'景點'}),400)
assert.equal(push(a),200)
assert.equal(push({...a,id:id()}),409)
assert.equal(push({...a,v:1,done:true},meal),200)
assert.equal(push({...meal,id:id()}),409)
assert.equal(push({...meal,v:1,title:'old'}),200)
assert.equal(push({...meal,v:1,title:'stale'}),409)
assert.equal(savedRestaurants(db.rows).length,1)
assert.equal(savedRestaurants(db.rows)[0].tabelog,tw)
for(const f of [publicItinerary,sanitizeRowsForPublic]){
 assert.doesNotMatch(JSON.stringify(f(db.rows)),/tabelog|13264721/)
}
const detail=render(RestaurantDetail,{item:meal,area:1,offline:false})
assert.ok(detail.includes(tw)&&detail.includes(jp)&&detail.includes('noopener noreferrer'))
const offline=render(RestaurantDetail,{item:meal,area:1,offline:true})
assert.ok(offline.includes('需要網路')&&offline.includes(tw)&&!offline.includes('href='))
assert.doesNotMatch(render(RestaurantDetail,{item:{...meal,tabelog:'https://fake.example'},area:2,offline:false}),/fake\.example/)
const sheet=render(Dining,{item:a,rows:[meal],label:'新宿',offline:false})
assert.match(sheet,/已安排/)
assert.match(sheet,/不會向店家訂位/)
console.log('PASS dining links, filtering, area defaults, shared text, non-booking, occupied meals, duplicate proposals, adoption, offline preview, conflicts and sharing boundaries')
