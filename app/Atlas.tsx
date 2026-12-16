"use client"
import {useEffect,useState,useRef} from 'react'
import type * as L from 'leaflet'
import {Copy,MapPinned,Navigation,ChevronDown,ChevronUp,Expand,MapPinPlus,Search,LocateFixed,MapPin,Check} from 'lucide-react'
import {timeLabel} from './schedule'
import type {Row} from './model'
import {sites,region,locate,route,mapUrl,mealTitles,readCoords,distanceKm,type Point} from './geo'

type Mark={xy:Point,title:string,food?:boolean}
export function Atlas({points,center,active=-1,choose,drop,big=false}:{points:Mark[],center:Point,active?:number,choose?:(i:number)=>void,drop?:(xy:Point)=>void,big?:boolean}){
 const div=useRef<HTMLDivElement>(null),map=useRef<L.Map|null>(null),reset=useRef<()=>void>(()=>{})
 const props=useRef({choose,drop});props.current={choose,drop}
 const [failed,fail]=useState(false),[attempt,retry]=useState(0)
 const key=JSON.stringify([points,center,big,attempt])
 useEffect(()=>{
  let stopped=false,resize:ResizeObserver|undefined
  fail(false)
  import('leaflet').then(m=>{
    if(!div.current||stopped)return
    const L=m.default||m
    const a=L.map(div.current,{attributionControl:false,dragging:big||!!props.current.drop||!L.Browser.mobile,scrollWheelZoom:false,zoomControl:false,minZoom:3,maxZoom:18,zoomSnap:0.5,doubleClickZoom:!props.current.drop})
    map.current=a
    L.control.zoom({position:'topright',zoomInTitle:'放大',zoomOutTitle:'縮小'}).addTo(a)
    let loaded=0
    const tile=L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',{maxNativeZoom:18,maxZoom:18,minNativeZoom:2,keepBuffer:1})
    tile.on('loading',()=>{loaded=0}).on('tileload',()=>{loaded++;if(!stopped)fail(false)}).on('load',()=>{if(!stopped&&!loaded)fail(true)})
    tile.addTo(a)
    if(props.current.drop)a.on('click',e=>props.current.drop?.([+e.latlng.lat.toFixed(6),+e.latlng.lng.toFixed(6)]))
    const groups=new Map<string,number[]>()
    points.forEach((p,i)=>{const key=p.xy.join();groups.set(key,[...(groups.get(key)||[]),i])})
    points.forEach((p,i)=>{
     const group=groups.get(p.xy.join())!,shift=(group.indexOf(i)-(group.length-1)/2)*27
     const icon=L.divIcon({className:'tabipin '+(p.food?'foodpin ':'')+'pin'+i,html:'<span><b>'+(i+1)+'</b></span>',iconSize:[30,40],iconAnchor:[15-shift,40],tooltipAnchor:[shift,-37]})
     const marker=L.marker(p.xy,{icon,title:p.title,keyboard:true,alt:p.title}).addTo(a)
     const node=document.createElement('span');node.textContent=p.title
     marker.bindTooltip(node,{direction:'top',opacity:1})
     marker.on('click',()=>props.current.choose?.(i))
    })
    const fit=()=>{
     if(!points.length)a.setView(center,center[1]<139.6?11:11.5,{animate:false})
     else if(points.length===1)a.setView(points[0].xy,big?15:14,{animate:false})
     else a.fitBounds(L.latLngBounds(points.map(p=>p.xy)),{paddingTopLeft:[36,54],paddingBottomRight:[58,26],maxZoom:15,animate:false})
    }
    reset.current=fit;fit()
    resize=new ResizeObserver(()=>{if(!stopped){a.invalidateSize();fit()}});resize.observe(div.current)
  }).catch(()=>{if(!stopped)fail(true)})
  return ()=>{stopped=true;resize?.disconnect();map.current?.remove();map.current=null}
 },[key])
 useEffect(()=>{if(active>=0&&map.current&&points[active])map.current.panInside(points[active].xy,{padding:[54,50]})},[active])
 return <div className={'atlas '+(big?'bigMap ':'')+(drop?'picking ':'')+'active'+active}>
 <div className="canvasMap" ref={div} aria-label={drop?'在地圖上點選位置':'每日行程地圖'}/>
 <a className="gsi" href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noreferrer">地圖來源：国土地理院</a>
 <button type="button" className="homeMap" title="顯示全部地點" aria-label="顯示全部地點" onClick={()=>reset.current()}><LocateFixed/></button>
 {failed&&<div className="maperror">底圖暫時無法載入 <button type="button" onClick={()=>retry(n=>n+1)}>重試</button></div>}
 {active>=0&&<style>{'.atlas.active'+active+' .pin'+active+' span{background:#b83d24;box-shadow:0 0 0 5px #ffbd71aa}'}</style>}
 </div>
}
export function DayMap({stops,unplaced,unplacedMeals=0,day,label,open,editPlace,expand,big=false,readOnly=false}:{stops:Row[],unplaced:number,unplacedMeals?:number,day:number,label:string,open:(x:Row)=>void,editPlace:()=>void,expand:()=>void,big?:boolean,readOnly?:boolean}){
 const [fold,set]=useState(false),[pick,select]=useState('')
 const [copied,copy]=useState('')
 const index=stops.findIndex(x=>x.id===pick),x=stops[index]
 const points=stops.map(x=>({xy:locate(x)!,title:x.place&&!x.place.startsWith('http')?x.place:x.title,food:x.kind==='meal'||x.cat==='餐飲'}))
 const routeLink=route(stops)
 return <section className={'mapCard '+(!big?'panel':'')}>
 <div className="heading"><h3><MapPinned/>當日地圖 <small>{points.length} 個地點{unplaced>0?` · ${unplaced} 筆待補`:''}</small></h3>
 {!big&&<div className="inline"><button className="bare" title="放大地圖" aria-label="放大地圖" onClick={expand}><Expand/></button><button className="bare" aria-expanded={!fold} aria-label={fold?'展開地圖':'收合地圖'} onClick={()=>set(!fold)}>{fold?<ChevronDown/>:<ChevronUp/>}</button></div>}</div>
 {!fold&&<><Atlas points={points} active={index} center={region(day,label)} big={big} choose={i=>select(stops[i].id)}/>
 {unplaced>0&&<div className="unplacedBar"><span>尚有 <b>{unplaced}</b> 筆未定位{unplacedMeals>0?`（含 ${unplacedMeals} 筆餐點）`:''}</span>{!readOnly&&<button type="button" className="ink" onClick={editPlace}>一鍵補定位</button>}</div>}
 {stops.length>0?<><div className="pinList">{stops.map((p,i)=><button className={p.id===pick?'pinchip current':'pinchip'} key={p.id} onClick={()=>select(p.id)}><span className={points[i].food?'foodnum':'pinNum'}>{i+1}</span>{p.kind==='meal'?mealTitles[p.slot!]+' · ':''}{p.title}</button>)}</div>
 {x&&<div className="chosenPin"><button onClick={()=>open(x)}><b>{timeLabel(x)} {x.title}</b><small>{x.place&&!x.place.startsWith('http')?x.place:'查看詳情'}</small></button><a className="ink" href={mapUrl(x,true)} target="_blank" rel="noreferrer"><Navigation/>導航</a></div>}
 {x&&<button type="button" className="copycoord ink" onClick={async()=>{try{await navigator.clipboard.writeText(points[index].xy.join(', '));copy(x.id);setTimeout(()=>copy(''),2200)}catch{copy('error')}}}>{copied===x.id?<Check/>:<Copy/>}{copied===x.id?'已複製座標':copied==='error'?'長按選取':'複製座標'} <span>{points[index].xy.join(', ')}</span></button>}</>:<small className="nopins">這天還沒有定位，補上行程或餐廳位置就能顯示大頭針。</small>}
 <div className="heading mapfoot">{!readOnly?<button className="ink" onClick={editPlace}><MapPinPlus/>標記地點{unplaced>0&&<small>（{unplaced} 筆待補）</small>}</button>:<span className="muted"><MapPinPlus/>唯讀瀏覽地圖</span>}
 {routeLink&&stops.length<=5&&<a className="ink" href={routeLink} target="_blank" rel="noreferrer"><Navigation/>規劃路線</a>}
 {stops.length>5&&<small>回每日行程點「當日導航」查看分段路線</small>}</div>
 {big&&<small className="mapExplain">編號依目前行程順序排列。{unplaced>0?'路線只包含已定位的地點。':''}</small>}
 </>}
 </section>
}
type Result={name:string,xy:Point,area:string,distKm:number}
export function PlaceInput({x,patch,label}:{x:Row,patch:(v:Partial<Row>)=>void,label:string}){
 const [open,toggle]=useState(false),[hint,H]=useState(''),[hits,hitsSet]=useState<Result[]>([]),[searching,busy]=useState(false)
 const stamp=useRef(0)
 const exact=locate(x),q=x.place?.trim()||'',center=region(x.day,label)
 const near=sites.filter(s=>[s.name,...s.aliases].some(n=>n.toLowerCase().includes(q.toLowerCase()))).slice(0,4)
 function apply(xy:Point,name?:string){stamp.current++;busy(false);patch({lat:xy[0],lng:xy[1],...(name?{place:name}:readCoords(q)?{place:xy.join(', ')}:{})});H('');hitsSet([]);toggle(true)}
 const handle=(str:string)=>{stamp.current++;busy(false);hitsSet([]);H('');const c=readCoords(str);patch({place:str,lat:c?.[0],lng:c?.[1]})}
 async function search(){
 if(!q||searching)return
 if(exact){toggle(true);return}
 if(q.startsWith('http')){H('此連結沒有明確座標。請貼上地圖長按後顯示的經緯度，或手動選點。');return}
 const cur=++stamp.current
 busy(true);H('');hitsSet([])
 try{
 const params=new URLSearchParams({q,limit:'6',lat:String(center[0]),lon:String(center[1]),bbox:'122,23,146,46'})
 const res=await fetch("https://photon.komoot.io/api/?"+params.toString(),{signal:AbortSignal.timeout(8500),referrerPolicy:'no-referrer'})
 if(!res.ok)throw Error()
 const data=await res.json() as {features:{properties:Record<string,string>,geometry:{coordinates:number[]}}[]}
 if(cur!==stamp.current)return
 const found=data.features.flatMap(f=>{const p=f.properties,[lng,lat]=f.geometry.coordinates;if(!Number.isFinite(lat)||!Number.isFinite(lng)||p.countrycode!=='JP')return []
 const xy:Point=[lat,lng]
 return [{name:p.name||q,area:[p.state,p.city,p.district||p.suburb,p.street,p.housenumber,p.postcode].filter(Boolean).join(' '),xy,distKm:distanceKm(center,xy)}]}).sort((a,b)=>a.distKm-b.distKm)
 hitsSet(found);if(!found.length)H('查無日本地點，試試日文地址或手動選點。')
 }catch{if(cur===stamp.current)H('目前無法搜尋。可貼上經緯度或從地圖選點。')}finally{if(cur===stamp.current)busy(false)}
 }
 return <div className="placeInput"><label>地點或地址<div className="inline"><input value={x.place||''} maxLength={500} placeholder="地名、地址或緯度, 經度" onChange={e=>handle(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();search()}}}/><button type="button" className="outline" disabled={!q||searching} onClick={search}><Search/>{searching?'搜尋中':exact?'查看':'搜尋'}</button></div></label>
 {q&&!exact&&near.length>0&&<div className="pinList">{near.map(s=><button type="button" key={s.name} className="pinchip" onClick={()=>apply(s.xy,s.name)}>{s.name}</button>)}</div>}
 {hits.map((v,i)=><button type="button" className="resultItem" key={i} onClick={()=>apply(v.xy,v.name.slice(0,160))}>{v.name}<small>距當日區域約 {v.distKm<1?Math.round(v.distKm*1000)+' m':v.distKm.toFixed(1)+' km'} · {v.area||'日本'} · {v.xy.map(x=>x.toFixed(5)).join(', ')}</small></button>)}
 {hint&&<small className="warn">{hint}</small>}
 <div className="heading"><button type="button" className="ink" onClick={()=>toggle(!open)}><MapPin/>{open?'收合選點':exact?'查看或調整位置':'在地圖上選點'}</button>
 {exact?<small className="located">已定位 {exact.map(v=>v.toFixed(5)).join(', ')}</small>:<small>{q?'尚未定位':'位置選填'}</small>}</div>
 {open&&<><Atlas points={exact?[{xy:exact,title:x.title||q}]:[]} center={center} drop={xy=>apply(xy)}/><small>拖曳、縮放後點一下落針。儲存前請核對分店與位置。</small>{exact&&(q||x.lat!=null)&&<button type="button" className="ink" onClick={()=>handle('')}>清除地點與座標</button>}</>}
 {q&&!exact&&<small>按搜尋只送出地點文字。請選一筆結果才會落針。</small>}
 {(hits.length>0||q&&!exact)&&<small>搜尋由 Photon 提供 · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></small>}
 </div>
}
