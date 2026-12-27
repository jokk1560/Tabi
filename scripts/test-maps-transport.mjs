// v30.5.0: Google Maps link import + transport origin/destination (Offhand BFFE7719)
import assert from 'node:assert/strict'
import {createJiti} from 'jiti'
const jiti=createJiti(import.meta.url,{fsCache:false})
const geo=await jiti.import('../app/geo.ts')
const san=await jiti.import('../app/sanitize.ts')
const store=await jiti.import('../app/store.ts')
const model=await jiti.import('../app/model.ts')
const resolve=await jiti.import('../app/mapsResolve.ts')

// Link parsing formats
let r=geo.parseGoogleMapsLink('https://www.google.com/maps/place/%E6%B5%85%E8%8D%89%E5%AF%BA/@35.71472,139.79675,17z/data=!3d35.71472!4d139.79675')
assert.deepEqual(r.xy,[35.71472,139.79675]);assert.equal(r.name,'浅草寺')
r=geo.parseGoogleMapsLink('https://www.google.com/maps/@35.658514,139.70133,15z')
assert.deepEqual(r.xy,[35.658514,139.70133])
r=geo.parseGoogleMapsLink('https://maps.google.com/maps?q=35.68094,139.76773')
assert.deepEqual(r.xy,[35.68094,139.76773])
r=geo.parseGoogleMapsLink('https://www.google.com/maps/search/?api=1&query=35.319072,139.550436')
assert.deepEqual(r.xy,[35.319072,139.550436])
r=geo.parseGoogleMapsLink('https://www.google.com/maps/place/Shibuya+Station/@35.658,139.701,17z')
assert.equal(r.name,'Shibuya Station')
assert.equal(geo.parseGoogleMapsLink('https://maps.app.goo.gl/abc123').short,true)
assert.equal(geo.parseGoogleMapsLink('https://goo.gl/maps/abc123').short,true)
assert.equal(geo.parseGoogleMapsLink('https://evil.example.com/maps/@35,139'),undefined)
assert.equal(geo.parseGoogleMapsLink('新宿駅'),undefined)

// Short-link resolver: allowlist + per-hop check
const fake=(map)=>async(url)=>{const loc=map[url];return loc?new Response(null,{status:302,headers:{location:loc}}):new Response('ok',{status:200})}
assert.equal(await resolve.resolveMapsShortLink('https://maps.app.goo.gl/abc',fake({'https://maps.app.goo.gl/abc':'https://www.google.com/maps/place/X/@35.1,139.1,17z'})),
 'https://www.google.com/maps/place/X/@35.1,139.1,17z')
await assert.rejects(()=>resolve.resolveMapsShortLink('https://evil.example.com/x',fake({})))
await assert.rejects(()=>resolve.resolveMapsShortLink('http://maps.app.goo.gl/abc',fake({})))
await assert.rejects(()=>resolve.resolveMapsShortLink('https://maps.app.goo.gl/abc',fake({'https://maps.app.goo.gl/abc':'https://169.254.169.254/latest'})))
await assert.rejects(()=>resolve.resolveMapsShortLink('https://maps.app.goo.gl/a',fake({
 'https://maps.app.goo.gl/a':'https://maps.app.goo.gl/b','https://maps.app.goo.gl/b':'https://maps.app.goo.gl/c',
 'https://maps.app.goo.gl/c':'https://maps.app.goo.gl/d','https://maps.app.goo.gl/d':'https://maps.app.goo.gl/e'})))

// Transport row: save/read back, directions URL, auto title
const item=model.row('event','u'+crypto.randomUUID(),'新宿駅 → 河口湖駅',4,{cat:'交通',state:'暫定',fromPlace:'新宿駅',fromLat:35.69056,fromLng:139.69944,place:'河口湖駅',lat:35.49833,lng:139.76861})
let parsed=store.parse.safeParse({op:crypto.randomUUID(),rows:[item]})
assert(parsed.success,JSON.stringify(parsed.error))
let s=store.init();assert.equal(store.update(s,0,0,parsed.data),200)
let saved=s.rows.find(x=>x.id===item.id)
assert.equal(saved.fromPlace,'新宿駅');assert.equal(saved.fromLat,35.69056)
assert.equal(geo.transportTitle(saved),'新宿駅 → 河口湖駅')
const url=geo.mapUrl(saved)
assert(url.includes('/maps/dir/')&&url.includes('origin=35.69056%2C139.69944')&&url.includes('destination=35.49833%2C139.76861'),url)

// Old payload without from* must not clear origin (offline compat)
const oldClient={...saved,v:saved.v,title:'高速巴士'};delete oldClient.fromPlace;delete oldClient.fromLat;delete oldClient.fromLng
parsed=store.parse.safeParse({op:crypto.randomUUID(),rows:[oldClient]});assert(parsed.success)
assert.equal(store.update(s,0,1,parsed.data),200)
saved=s.rows.find(x=>x.id===item.id)
assert.equal(saved.fromPlace,'新宿駅','old payload cleared origin')
// Explicit clear (fromPlace:'') does clear
const cleared={...saved,v:saved.v,fromPlace:'',fromLat:undefined,fromLng:undefined}
parsed=store.parse.safeParse({op:crypto.randomUUID(),rows:[cleared]});assert(parsed.success)
assert.equal(store.update(s,0,2,parsed.data),200)
assert.equal(s.rows.find(x=>x.id===item.id).fromPlace,'')

// Validation: mismatched fromLat/fromLng rejected
const bad=model.row('event','u'+crypto.randomUUID(),'x',0,{cat:'交通',state:'暫定',fromLat:35})
parsed=store.parse.safeParse({op:crypto.randomUUID(),rows:[bad]});assert(parsed.success)
assert.equal(store.update(store.init(),0,0,parsed.data),400)

// Public masking of fromPlace amount; no coords in public itinerary
const pub=san.publicItinerary([model.row('event','t1','巴士',4,{cat:'交通',fromPlace:'新宿 每人3000',fromLat:35.69,fromLng:139.69,place:'河口湖 合計 1800',lat:35.49,lng:138.76})])
assert(!/3000|1800/.test(JSON.stringify(pub)),'public leaked amount in from/place')
assert(!('fromLat' in pub[0])&&!('lat' in pub[0]),'public leaked coords')
assert(pub[0].fromPlace.includes('新宿'))
// Legacy row without from* displays fine
const legacy=san.publicItinerary([model.row('event','t2','回到東京',6,{cat:'交通',place:'東京駅'})])
assert.equal(legacy[0].place,'東京駅');assert.equal(legacy[0].fromPlace,undefined)

console.log('PASS: maps link parsing, short-link SSRF allowlist, transport dual place save/compat/clear, directions URL, public fromPlace masking')

// v30.5.1: day map shows transport origin + destination with leg, index mapping
const dayStops=[
 model.row('event','a1','淺草寺',1,{cat:'景點',place:'淺草寺',lat:35.71472,lng:139.79675}),
 model.row('event','a2','新宿駅 → 河口湖駅',1,{cat:'交通',fromPlace:'新宿駅',fromLat:35.69056,fromLng:139.69944,place:'河口湖駅',lat:35.49833,lng:139.76861}),
 model.row('event','a3','只有起點的巴士',1,{cat:'交通',fromPlace:'東京駅',fromLat:35.68124,fromLng:139.76712}),
]
const {marks,legs}=geo.dayMapMarks(dayStops)
assert.equal(marks.length,4)
assert.deepEqual(marks.map(m=>[m.label,m.stop,!!m.from]),[['1',0,false],['2起',1,true],['2',1,false],['3起',2,true]])
assert.equal(legs.length,1);assert.deepEqual(legs[0],[[35.69056,139.69944],[35.49833,139.76861]])
assert(marks[1].title.includes('起點'))
// public view must not leak origin coords
const pubDay=JSON.stringify(san.publicItinerary(dayStops))
assert(!pubDay.includes('35.69056')&&!pub.includes('139.69944')&&!pub.includes('35.49833'),'public leaked coords')
console.log('test-maps-transport PASS')
