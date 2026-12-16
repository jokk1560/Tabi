import {useEffect,useState,useRef,useMemo} from 'react'
import type * as Leaf from 'leaflet'
import {MapPin,Search,ChevronRight,Crosshair,X,ChevronDown} from 'lucide-react'
import type {Row} from './model'
import {areas} from './dining'
import {ordered,locate,type Point} from './geo'
import {centres,byCentre,pinsFor,metres,uniquePlaces,type Place,type View} from './foodPlaces'
import {RecordView} from './RestaurantRecord'

const filters=['','餐廳','咖啡','速食','甜點','酒吧','手帳']
function viewport(map:Leaf.Map):View{
 const b=map.getBounds(),c=map.getCenter()
 return {north:b.getNorth(),south:b.getSouth(),west:b.getWest(),east:b.getEast(),center:[c.lat,c.lng],zoom:map.getZoom()}
}
const credit={target:'_blank',rel:'noreferrer noopener'} as const
type Spot=Place&{km:number}
export function FoodMap({rows,day,area,visible,changeArea,take,see,offline,returnMap,hasDraft,start}:{
 rows:Row[],day:number,area:number,visible:boolean,changeArea:(n:number)=>void,take:(x:Place)=>void,see:(r:Row)=>void,offline:boolean,returnMap?:{current:(()=>boolean)|null},hasDraft:boolean,start?:Row
}){
 const itinerary=rows.filter(r=>r.day===day&&!r.skipped&&!r.removed&&['event','meal'].includes(r.kind)&&locate(r)).sort(ordered)
 const stops=start&&!itinerary.some(x=>x.id===start.id)?[start,...itinerary]:itinerary
 const anchor=start||stops.find(r=>r.cat!=='交通'&&r.cat!=='住宿')||stops[0]
 const firstArea=useRef(area||1)
 const initial=useRef<Point>(anchor&&locate(anchor)||centres[area||1])
 const [position,setPosition]=useState(anchor?'pin:'+anchor.id:'area:'+(area||1))
 const el=useRef<HTMLDivElement>(null),map=useRef<Leaf.Map|null>(null),lib=useRef<typeof Leaf|null>(null)
 const serial=useRef(0),[view,viewTo]=useState<View>(),[spots,setPlaces]=useState<Place[]>([])
 const [status,setStatus]=useState<'loading'|'ready'|'partial'|'failed'|'zoom'|'offline'>('loading')
 const [moved,markMoved]=useState(false),[failed,noBase]=useState(false),[badLib,noMap]=useState(false)
 const [pick,select]=useState<Place|undefined>(()=>start?pinsFor([start])[0]:undefined),[filter,kind]=useState(''),[text,search]=useState(''),[limit,show]=useState(12)
 const latest=useRef(offline);latest.current=offline
 const saved=useMemo(()=>pinsFor(rows),[rows])
 const items=useMemo(()=>view?byCentre(uniquePlaces(saved,spots),view,filter,text):[],[saved,spots,view,filter,text])
 const selected=pick?.row?saved.find(s=>s.id===pick.id):pick
 const searched=useRef<View|undefined>(undefined)
 const list=useRef<HTMLDivElement>(null)
 useEffect(()=>{if(list.current)list.current.scrollTop=0},[filter,text,view])
 async function find(v:View,keep=false){
  const n=++serial.current
  searched.current=v;markMoved(false);show(12);if(!keep)select(undefined)
  if(latest.current){setStatus('offline');return}
  if(v.zoom<15){setStatus('zoom');return}
  setStatus('loading')
  try{
   const res=await (await import('./poiTiles')).shopsInView(v)
   if(serial.current!==n)return
   setPlaces(res.items);setStatus(res.partial?(res.items.length?'partial':'failed'):'ready')
  }catch{if(serial.current===n)setStatus('failed')}
 }
 function go(point:Point,zoom=16){
  if(!map.current)return
  map.current.setView(point,zoom,{animate:false})
  const v=viewport(map.current);viewTo(v)
  search('');kind('');find(v)
 }
 useEffect(()=>{
  if(!visible||!returnMap)return
  returnMap.current=()=>{if(!pick)return false;select(undefined);return true}
  return ()=>{returnMap.current=null}
 },[returnMap,visible,pick])
 useEffect(()=>{
  let disposed=false,observer:ResizeObserver|undefined
  import('leaflet').then(module=>{
   if(disposed||!el.current)return
   const L=module.default||module;lib.current=L
   const a=L.map(el.current,{attributionControl:false,zoomControl:false,scrollWheelZoom:false,dragging:true,touchZoom:true,minZoom:13,maxZoom:19,zoomAnimation:false,markerZoomAnimation:false,worldCopyJump:false,maxBounds:[[24,122],[46,148]]})
   map.current=a
   L.control.zoom({position:'topright',zoomInTitle:'放大餐廳地圖',zoomOutTitle:'縮小餐廳地圖'}).addTo(a)
   let loaded=false
   L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',{maxNativeZoom:18,maxZoom:19,keepBuffer:1})
    .on('loading',()=>{loaded=false}).on('tileload',()=>{loaded=true;if(!disposed)noBase(false)}).on('load',()=>{if(!disposed&&!loaded)noBase(true)}).addTo(a)
   a.setView(initial.current,16,{animate:false})
   const v=viewport(a);viewTo(v);find(v,true)
   a.on('moveend',()=>{
    const v=viewport(a);viewTo(v);const b=searched.current;markMoved(!b||b.zoom!==v.zoom||metres(b.center,v.center)>18);show(12)
   })
   a.on('click',()=>select(undefined))
   observer=new ResizeObserver(()=>{if(!disposed&&el.current?.offsetWidth)a.invalidateSize({pan:false})})
   observer.observe(el.current)
  }).catch(()=>{if(!disposed){noMap(true);setStatus('failed')}})
  return ()=>{disposed=true;serial.current++;observer?.disconnect();map.current?.remove();map.current=null}
 },[])
 useEffect(()=>{
  if(visible&&map.current)map.current.invalidateSize({pan:false})
 },[visible])
 useEffect(()=>{
  const a=map.current,L=lib.current
  if(!a||!L||!view||!visible)return
  const group=L.layerGroup().addTo(a)
  const bins:{p:Leaf.Point,group:Spot[]}[]=[]
  for(const s of items){
   const p=a.latLngToContainerPoint(s.xy)
   const bin=bins.find(b=>b.p.distanceTo(p)<(view.zoom<17?54:40))
   if(bin)bin.group.push(s)
   else bins.push({p,group:[s]})
  }
  for(const {group:bin} of bins){
   const active=bin.find(x=>x.id===selected?.id),s=active||bin[0]
   const clustered=bin.length>1&&a.getZoom()<19&&!active&&!s.row
   const label=clustered?'放大查看 '+bin.length+' 間餐廳':'查看 '+s.name
   const icon=L.divIcon({className:'foodDot'+(active?' chosen':s.row?' mine':clustered?' cluster':''),html:'<span>'+(clustered?bin.length:s.row?'★':s.kind==='咖啡'?'咖':s.kind==='甜點'?'甜':s.kind==='酒吧'?'酒':'食')+'</span>',iconAnchor:[19,19],iconSize:[38,38]})
   const pin=L.marker(s.xy,{icon,keyboard:true,title:label,zIndexOffset:active?900:0}).addTo(group)
   pin.getElement()?.setAttribute('aria-label',label)
   pin.on('click',()=>{
    if(clustered){a.setView(s.xy,Math.min(19,a.getZoom()+1),{animate:false});select(undefined)}
    else select(s)
   })
  }
  return ()=>{group.remove()}
 },[items,selected?.id,visible,view])
 const more=items.length>limit
 const choose=(s:Place)=>{select(s);map.current?.panInside(s.xy,{padding:[35,40],animate:false})}
 const countMsg=offline?'離線 · 顯示已載入的店家':badLib?'地圖未載入，請查看手帳':status==='loading'?'正在找這一帶的餐廳…':status==='failed'?'未取得附近店家，可重試或看手帳':status==='partial'?'僅載入部分店家':!view||view.zoom<15?'請放大地圖再搜尋':moved?'移動後按「搜尋此區」':items.length?'此區 '+items.length+' 家 · '+(items[0].row?'手帳優先 · ':'')+'距中心直線距離':'這個範圍找不到符合的店家'
 return <section className="foodMap" aria-label="手帳餐廳地圖">
  <div className="fmWhere">
   <label><MapPin/><select aria-label="切換地區或當日站點" value={position} onChange={e=>{
    const where=e.target.value
    const r=stops.find(t=>where==='pin:'+t.id)
    const index=Number(where.split(':')[1])
    const xy=r?locate(r):centres[index]
    if(!xy)return
    setPosition(where);if(!r)changeArea(index);go(xy)
   }}>
    {!!stops.length&&<optgroup label="當日行程">{stops.map(r=><option value={'pin:'+r.id} key={r.id}>{r.title}</option>)}</optgroup>}
    <optgroup label="常用地區">{areas.slice(1).map(([name],i)=><option value={'area:'+(i+1)} key={name}>{name}</option>)}</optgroup>
   </select></label>
   <button type="button" title="回到起點" aria-label="回到地圖起點" onClick={()=>{setPosition(anchor?'pin:'+anchor.id:'area:'+firstArea.current);changeArea(firstArea.current);go(initial.current)}}><Crosshair/></button>
  </div>
  <div className="fmMap">
   <div className="fmCanvas" ref={el} aria-label="拖動尋找餐廳"/>
   {!badLib&&!offline&&<button type="button" className="fmSearch" disabled={!view||status==='loading'&&!moved} onClick={()=>{
    if(!view)return
    if(view.zoom<15)go(view.center,16)
    else find(view)
   }}><Search/>{view&&view.zoom<15?'放大搜尋':'搜尋此區'}</button>}
   {failed&&<span className="fmUnavailable">底圖未載入</span>}
   <span className="fmCentre" aria-hidden="true"/><div className="fmBy"><a {...credit} href="https://maps.gsi.go.jp/development/ichiran.html">国土地理院</a> · <a {...credit} href="https://openfreemap.org/">OpenFreeMap</a> · <a {...credit} href="https://openmaptiles.org/">OpenMapTiles</a> · <a {...credit} href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a></div>
  </div>
  {selected?<div className="foodPeek">
   <div className="peekName"><div><strong>{selected.name}</strong><small>{selected.kind} · 距中心 {view?metres(selected.xy,view.center):0} m（直線）</small></div><button type="button" aria-label="收起店家卡片" onClick={()=>select(undefined)}><X/></button></div>
   {selected.row?<><RecordView item={selected.row}/>{selected.row.note&&<p>{selected.row.note}</p>}</>:<p>OpenStreetMap 店家位置 · 未連結 Tabelog，空位未查證。</p>}
   <button type="button" className="primary" disabled={hasDraft} onClick={()=>selected.row?see(selected.row):take(selected)}>{hasDraft?'請先處理編輯中的餐廳':selected.row?'查看手帳與旅伴留言':'帶入店名與位置，加入手帳'}<ChevronRight/></button>
  </div>:<>
   <div className="fmFilter">{filters.map(f=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>{kind(f);show(12)}}>{f||'全部'}</button>)}</div>
   <label className="fmQuery"><Search/><input type="search" aria-label="篩選此區店名" placeholder="篩選此區店名（日文或英文）" value={text} onChange={e=>{search(e.target.value);show(12)}}/></label>
   <div role="status" className="fmCount">{countMsg}</div>
   <div className="fmList" ref={list}>{items.slice(0,limit).map(s=><button type="button" key={s.id} onClick={()=>choose(s)}>
    <span><strong>{s.name}</strong><small>{s.kind}{s.row?.tScore?' · 手記 ★ '+s.row.tScore.toFixed(2):''}</small></span>
    <b>{Math.round(s.km*1000)} m</b><ChevronRight/>
   </button>)}{more&&<button type="button" className="fmMore" onClick={()=>show(limit+20)}>更多店家<ChevronDown/></button>}</div>
  </>}
 </section>
}
