"use client"
import {version as APP_VERSION} from '../package.json'
import {canStage,confirm as acknowledge,identity,markIssue,preview,readBox,stage,type Entry,type Action} from './outbox'
import {useSheetHistory} from './Guard'
import {Dining,RestaurantDetail,RestaurantEditor,StoreShortcut} from './RestaurantTools'
import {restaurantURL,restaurantKey,suggestArea,foodRow} from './dining'
import {Emergency} from './Emergency'
import {SplitAmounts} from './SplitAmounts'
import {startBill,moveId,ranked} from './quick'
import {TripStatus,Outstanding,type StatusKind} from './TripStatus'
import {needsLocation,tripStatus,undoChange,canUndo,type UndoChange} from './tripQueue'
import {ChevronDown,Undo2,ListOrdered as ListIcon} from 'lucide-react'
import {QuickExpense} from './QuickExpense'
import {fallbackFx,fxLabel} from './fx'
import {useAutoFx} from './useFx'
import {ArrowUpDown} from 'lucide-react'
import {DayFocus,DelaySheet,CheckCenter} from './DayFocus'
import {getDepartureStatus} from './fuji'
import {StampWall} from './StampWall'
import {Planner,StayChoices} from './Planner'
import {LocalFiles,Favorites} from './Extras'
import {happening} from './moment'
import {Leg,Handle} from './PlanTools'
import {Ride} from './Ride'
import {FujiCard} from './FujiCard'
import {TravelTools,type ToolPanel} from './TravelTools'
import {PersonalLedger} from './PersonalLedger'
import {Feedback} from "./Feedback"
import {Fragment,useState,useEffect,useRef, type FormEvent} from "react"
import {timeLabel,timeError,overlappingRows} from './schedule'
import {Install,LaunchBar,LaunchPrefBanner,useLaunch} from './Launch'
import {RailMemo} from './RailMemo'
import {Metro} from './Metro'
import {DayMap,PlaceInput} from './Atlas'
import {mealTitles,mealStates,ordered,locate,locateFrom,slot,mapUrl,transportTitle} from './geo'
import {Coffee,Sun,Moon,Navigation,CloudRain,CalendarDays,MessagesSquare,Wallet,ClipboardCheck,Settings2,Plus,CloudCheck,RefreshCw,CalendarRange,UsersRound,Plane,MapPin,Utensils,Hotel,ShoppingBag,Camera,Bookmark,TrainFront,MessageCircle,Heart,Pencil,Trash2,Check,X,Lightbulb,ChevronRight,ChevronLeft,ReceiptText,Landmark,Coins,Download,History,Share2,RotateCcw,CheckCircle2,NotebookPen,Map as MapIcon,Clock3,Link2,CloudOff,Ellipsis,Info,WalletCards,UserRound,MoveUp,MoveDown,ShieldCheck,Copy,Calculator} from "lucide-react"
import {fixed,type Row,type Book,seed,places as defaults,days,cats,states,ids,row,ledger,convert,shares,validParts} from './model'

const tabs=['每日行程','提案討論','記帳','行前待辦']
const navIcons=[CalendarDays,MessagesSquare,Wallet,ClipboardCheck]
const icons=[TrainFront,MapPin,Utensils,Hotel,ShoppingBag,Camera,Bookmark]
function StopIcon({x}:{x:Row}){const index=cats.indexOf(x.cat||'');const Icon=x.kind==='meal'?Utensils:index===0&&/航班|飛往|搭機/.test(x.title)?Plane:icons[index]||Bookmark;return <Icon className={'stopIcon cat'+index}/>}
function StopTime({x}:{x:Row}){return x.time?<><strong>{x.time}</strong>{x.endTime&&<small>{x.endsNextDay?'隔日 ':''}{x.endTime}</small>}</>:<span>待排</span>}
const groups=['優先核對','行程決策','行前準備']
const cash=(n:number)=>'NT$'+n.toLocaleString('en-US')
const dateOf=(d:number)=>'1/'+(14+d)+'（'+days[d]+'）'
const fmt=(n:number)=>new Date(n).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
const today=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
const newId=()=>'u'+crypto.randomUUID()
const namesOf=(data:Row[])=>ids.map(i=>data.find(x=>x.id==='m'+i)?.title||('旅伴 '+'ABC'[i]))
const sortTime=(a:Row,b:Row)=>(a.time||'99').localeCompare(b.time||'99')||(a.seq||0)-(b.seq||0)
function Av({i,name}:{i:number,name:string}){return <span title={name} className={'av av'+i}>{name.startsWith('旅伴 ')?name.slice(-1):Array.from(name)[0]}</span>}
function saveFile(name:string,body:string){
const url=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));let a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function ExtraFields({fold,children}:{fold:boolean,children:React.ReactNode}){
 return fold?<details className="adoptMore"><summary>地點、狀態與備註</summary>{children}</details>:<>{children}</>
}
function TimeFields({item,change}:{item:Row,change:(patch:Partial<Row>)=>void}){
 return <fieldset className="timeFields"><legend>行程時段</legend>
  <div className="two"><label>開始時間<input type="time" value={item.time||''} onChange={e=>change({time:e.target.value})}/></label>
  <label>結束時間<input type="time" value={item.endTime||''} onChange={e=>change({endTime:e.target.value,endsNextDay:!!e.target.value&&item.endsNextDay})}/></label></div>
  <StayChoices item={item} change={change}/>
  <label className="overnight"><input type="checkbox" checked={!!item.endsNextDay} disabled={!item.endTime} onChange={e=>change({endsNextDay:e.target.checked})}/>隔日結束</label>
 </fieldset>
}
function Modal({children,close}:{children:React.ReactNode,close:()=>void}){
const ref=useRef<HTMLDialogElement>(null)
useEffect(()=>{const d=ref.current!;d.showModal()
const heading=d.querySelector('h2')
if(heading){heading.id='sheet-title';d.setAttribute('aria-labelledby',heading.id)}
d.querySelector<HTMLInputElement>('.fastBill input')?.focus({preventScroll:true})
return ()=>d.close()},[])
return <dialog aria-label="旅行手帳操作" ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}><div className="inside"><button type="button" className="bare close" aria-label="關閉" onClick={()=>close()}><X/></button>{children}</div></dialog>
}
const SNAPSHOT_KEY='tabi27-snapshot-v2'
const LAST_USER='tabi27-last-owner-v2'
export default function Page(){
const [book,setBook]=useState<Book>({rows:seed(),rev:0,me:-1,log:[],readOnly:true}),[tab,setTab]=useState(0),[day,setDay]=useState(0),[modal,setModal]=useState(''),[draft,D]=useState<Row>(row('event','','')),[detail,setDetail]=useState(''),[msg,message]=useState(''),[warn,W]=useState(''),[reply,R]=useState(''),[filter,F]=useState('全部'),[view,V]=useState('全部'),[sync,S]=useState('連線中'),[outbox,setOutbox]=useState<Entry[]>([]),[busy,B]=useState(false),[conflict,C]=useState<Action|null>(null),[prefs,setPrefs]=useState<Row[]>([])
const [syncedAt,setSyncedAt]=useState(0),[offlineCache,setOfflineCache]=useState(false),[claimSlot,setClaimSlot]=useState(0),[claiming,setClaiming]=useState(false),[shareUrlParam,setShareUrlParam]=useState(''),[accessBlock,setAccessBlock]=useState(''),[shareBusy,setShareBusy]=useState(false)
const version=useRef(0),lock=useRef(false),timer=useRef<any>(null),dayNav=useRef<HTMLDivElement>(null),dismissedClaim=useRef(false),shareRef=useRef('')
const isShareMode=Boolean(book.shareMode||shareUrlParam)
const isReadOnly=book.me<0||Boolean(book.readOnly)||isShareMode
const owner=isReadOnly?'':identity(book)
const box=outbox.filter(x=>owner&&x.owner===owner)
const waiting=box.filter(x=>!x.issue),pending=waiting[0]
const review=box.filter(x=>x.issue)
const currentSeat=useRef(''),verified=useRef(''),dirty=useRef(false),[confirmClose,askClose]=useState(false)

useSheetHistory()
useEffect(()=>{
 const leave=(e:BeforeUnloadEvent)=>{if(dirty.current){e.preventDefault();e.returnValue=''}}
 window.addEventListener('beforeunload',leave);return ()=>window.removeEventListener('beforeunload',leave)
},[])
const all=preview(book.rows,waiting),live=all.filter(x=>!x.removed),names=namesOf(live),me=book.me,kind=(k:string)=>live.filter(x=>x.kind===k)
const liveFx=useAutoFx(!isReadOnly)
const fxQuote=liveFx||fallbackFx(live)
const [autoRate,setAutoRate]=useState('')
// Keep an open JPY expense form on the automatic rate: fill it when empty
// (new bill, currency switch, cleared actual-TWD override, or an old
// pending-TWD expense being edited) and refresh it when a fresher quote
// lands. A stored historical rate or a typed actual TWD is never touched.
useEffect(()=>{
 if(!['quickBill','edit'].includes(modal)||draft.kind!=='expense'||draft.cur!=='JPY'||draft.twd||draft.parts)return
 if(draft.rate&&draft.rate!==autoRate)return
 if(draft.rate===fxQuote.rate)return
 setAutoRate(fxQuote.rate)
 D(prev=>prev.kind==='expense'&&prev.cur==='JPY'&&!prev.twd&&!prev.parts&&(!prev.rate||prev.rate===autoRate)?{...prev,rate:fxQuote.rate}:prev)
},[modal,draft.kind,draft.cur,draft.rate,draft.twd,draft.parts,autoRate,fxQuote.rate])
const daysData=defaults.map((t,i)=>live.find(x=>x.id==='day'+i)||row('day','day'+i,t,i))
const places=daysData.map(x=>x.title)
const [swapTo,setSwap]=useState(-1)
const ideaVersion=useRef(-1)
const proposalClashes=modal==='adopt'&&draft.time?overlappingRows([...live,draft],draft.day):[]
const proposalConflict=proposalClashes.includes(draft)?proposalClashes.filter(x=>x!==draft&&overlappingRows([draft,x],draft.day).length):[]
const items=kind('event').filter(x=>x.day===day).sort(sortTime),tasks=kind('task'),done=tasks.filter(x=>x.done).length,ideas=kind('idea').sort((a,b)=>Number(!!a.done)-Number(!!b.done)||(b.seq||0)-(a.seq||0))
const meals=ids.map(i=>slot(live,day,i))
const stopsOnDay=[...items,...kind('meal').filter(x=>x.day===day)].sort(ordered)
const skipped=stopsOnDay.filter(x=>x.skipped)
const baseSchedule=stopsOnDay.filter(x=>!x.skipped)
function requestSkip(x:Row){if(!locked&&(!fixed(x)||x.skipped)){D(x);show('skipStop')}}
const [sorting,order]=useState<{day:number,rev:number,ids:string[],history:string[][]}|null>(null)
const editingOrder=!!sorting&&sorting.day===day&&sorting.rev===book.rev&&!isReadOnly
const schedule=editingOrder?ranked(baseSchedule,sorting.ids):baseSchedule
const orderChanged=editingOrder&&sorting.ids.some((id,i)=>id!==baseSchedule[i]?.id)
useEffect(()=>{
 if(sorting&&!editingOrder){
  if(sorting.rev!==book.rev&&sorting.day===day)toast('手帳已更新，請重新排序')
  order(null)
 }
},[sorting,editingOrder,book.rev,day])
const locked=busy||!!pending||sync!=='已同步'||isReadOnly
const manual=schedule.some(x=>x.rank!=null)
const timed=schedule.filter(x=>x.time)
const reversed=timed.some((x,i)=>i>0&&timed[i-1].time!>x.time!)
function moveStop(i:number,j:number){
 if(locked||!editingOrder||!schedule[j]||i===j)return
 order({...sorting,ids:moveId(sorting.ids,i,j),history:[...sorting.history.slice(-29),sorting.ids]})
}
function saveOrder(automatic=false){
 if(locked||schedule.length>200||!automatic&&!orderChanged)return
 const rows=automatic?baseSchedule.filter(x=>x.rank!=null).map(x=>({...x,rank:undefined})):schedule.filter(x=>baseSchedule.find(y=>y.id===x.id)?.rank!==x.rank)
 if(!rows.length)return
 const baseRev=sorting?.rev??book.rev
 order(null)
 write({op:crypto.randomUUID(),rows,baseRev,purpose:'order'},true,true)
}
const nextDaySchedule=day<7?[...kind('event').filter(x=>x.day===day+1).sort(sortTime),...kind('meal').filter(x=>x.day===day+1)].filter(x=>!x.skipped).sort(ordered):[]
const [toolsPanel,setToolsPanel]=useState<ToolPanel>('pack')
const [ledgerMode,setLedgerMode]=useState<'group'|'personal'>('group')
const [quickTarget,setQuickTarget]=useState<'shared'|'personal'>('shared')
const [personalRev,setPersonalRev]=useState(0)
const stops=schedule.filter(x=>!!locate(x)||!!locateFrom(x))
const unplacedMeals=schedule.filter(x=>(x.kind==='meal'||x.cat==='餐飲')&&!locate(x)).length
const collisions=overlappingRows(live,day)
const [origin,setOrigin]=useState<Row>()
const [departNow,setDepartNow]=useState<number>()
const [undo,setUndo]=useState<UndoChange>()
const returnList=useRef('')
const [narrow,setNarrow]=useState(false)
const [fold,setFold]=useState<{day:number,open:boolean}>()
const [openMaps,setMaps]=useState<number[]>([])
const mapOpen=openMaps.includes(day)
useEffect(()=>{
 const mq=window.matchMedia('(max-width: 920px)')
 const update=()=>setNarrow(mq.matches)
 update();mq.addEventListener('change',update)
 return ()=>mq.removeEventListener('change',update)
},[])
useEffect(()=>{
 if(!undo)return
 if(isReadOnly||!canUndo(undo,book.rev,me,all)){setUndo(undefined);return}
 const id=setTimeout(()=>setUndo(undefined),16000)
 return ()=>clearTimeout(id)
},[undo,book.rev,isReadOnly,me])
const overview=tripStatus(isReadOnly?[]:live)
function reviewStatus(key:StatusKind){
 if(isReadOnly)return
 if(key==='tasks'){change(3);F('未完成');return}
 show(key)
}
function restoreAction(){
 if(!undo||locked||!canUndo(undo,book.rev,me,all))return
 write({op:crypto.randomUUID(),rows:undo.rows,baseRev:undo.rev,purpose:'restore'},false,true)
}

const [dest,setDest]=useState<Row>()
const [expenseStart,startExpense]=useState(false)
useEffect(()=>{
 if(!expenseStart)return
 if(book.me>=0&&!isShareMode&&book.rev>0){startExpense(false);billFor();return}
 if(sync!=='連線中'){startExpense(false);show(!isShareMode&&book.unclaimed?'claim':'expenseBlocked')}
},[book.rev,book.me,book.unclaimed,expenseStart,sync,isShareMode])
function tool(which:string,target?:Row,from?:Row,departure?:number){
 setDepartNow(departure)
 setOrigin(from)
 setDest(target)
 if(which==='expense'){
  if(isShareMode){show('expenseBlocked');return}
  if(book.me>=0&&book.rev>0){billFor();return}
  if(sync==='連線中'&&book.rev===0){startExpense(true);show('expenseWait');return}
  show(book.unclaimed?'claim':'expenseBlocked')
  return
 }
 show(which)
}
const launch=useLaunch(tool)
const pin=(x:Row)=>{const i=stops.findIndex(t=>t.id===x.id);return i<0?null:<span className={x.cat==='餐飲'?'foodnum':'pinNum'}>{i+1}</span>}
const mapProps={stops,unplaced:schedule.filter(needsLocation).length,unplacedMeals,day,label:places[day],open:see,editPlace:()=>show('pinList'),expand:()=>show('atlas'),readOnly:isReadOnly}
const returnMap=useRef<(()=>boolean)|null>(null),[startRestaurant,setStartRestaurant]=useState<Row>()
function findFood(start?:Row){
 setStartRestaurant(start)
 if(isReadOnly)return
 D(row('idea',newId(),'',start?.day??day,{cat:'餐飲',state:'待討論',member:me}))
 show('dining')
}
function foodArea(item:Row){
 return suggestArea(places[item.day],live.filter(y=>y.day===item.day&&['event','meal'].includes(y.kind)).sort(ordered),item)
}
function meal(i:number){const x=meals[i];if(x)see(x);else if(!isReadOnly)edit(row('meal',newId(),'',day,{slot:i,cat:'餐飲',state:mealStates[0],member:me>=0?me:0,cur:'JPY'}))}
function billFor(x?:Row){
 if(isReadOnly)return
 if(busy){toast('正在同步，請稍候');return}
 const existing=x?.kind==='meal'&&kind('expense').find(z=>z.parent===x.id)
 if(existing){edit(existing);return}
 const item=startBill(newId(),me,day,today(),x)
 if(item.cur==='JPY')item.rate=fxQuote.rate
 setAutoRate(item.rate||'')
 setQuickTarget(!x&&ledgerMode==='personal'?'personal':'shared')
 D(item);show('quickBill')
}
async function submitQuickPersonal(e:FormEvent){
 e.preventDefault()
 if(busy||!d.amount||!d.title.trim())return
 B(true)
 try{
  const res=await fetch('/api/personal/ledger',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({
    status:'confirmed',
    entryType:'expense',
    source:'manual',
    amount:d.amount,
    currency:d.cur==='TWD'?'TWD':'JPY',
    twdOverride:d.cur==='JPY'&&d.twd&&!d.rate?d.twd:null,
    category:'其他',
    merchant:d.title.trim(),
    occurredAt:d.date||today(),
   }),
  })
  if(!res.ok)throw new Error('儲存失敗')
  setPersonalRev(v=>v+1)
  close(true)
  toast('已記到私帳紀錄')
 }catch{
  W('儲存私帳失敗，請稍後再試')
 }finally{
  B(false)
 }
}
const comments=(x:Row)=>kind('comment').filter(y=>y.parent===x.id)
const votes=(x:Row)=>kind('vote').filter(y=>y.parent===x.id&&y.done)

const [now,setNow]=useState(0)
useEffect(()=>{const tick=()=>setNow(Date.now());tick();const id=setInterval(tick,30000);document.addEventListener('visibilitychange',tick);return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',tick)}},[])
const tripDay=now?getDepartureStatus(now).tripDayIndex:-1
const compactToday=narrow&&!isReadOnly&&tripDay===day&&!!timed.length
const dayExpanded=isReadOnly||editingOrder||(fold?.day===day?fold.open:!compactToday)
function openDay(){
 setFold({day,open:true})
 requestAnimationFrame(()=>document.getElementById('wholeDay')?.scrollIntoView({block:'start',behavior:'smooth'}))
}
const previousDay=useRef(-1)
useEffect(()=>{
 if(modal||editingOrder||!now)return
 if(tripDay>=0&&(day===previousDay.current||previousDay.current===-1&&day===0)&&tripDay!==day)select(tripDay)
 previousDay.current=tripDay
},[tripDay,modal,editingOrder,!!now])
function editTime(x:Row){D({...x});show('time')}
const chosen=live.find(x=>x.id===detail)
const logs=live.filter(x=>['expense','transfer'].includes(x.kind)).sort((a,b)=>b.date!.localeCompare(a.date!)||b.seq!-a.seq!)
const {total,paid,cost,net,pay,pendingTwdCount,pendingJpyTotal}=ledger(book.rows.filter(x=>!x.removed&&['expense','transfer'].includes(x.kind)))
const previewTotal=ledger(logs).total,waitingNet=previewTotal-total,waitingIds=new Set(waiting.flatMap(a=>a.rows.map(y=>y.id)))
const shownLogs=logs.filter(x=>view==='待補台幣'?x.kind==='expense'&&!x.twd:view==='全部'||view===names[x.member!]||view===(x.kind==='expense'?'支出':'還款'))
const config=live.find(x=>x.id==='config')||row('config','config','旅程設定')
const ava=(i:number)=><Av key={i} i={i} name={names[i]||'旅伴 '+'ABC'[i]}/>
const d=draft,patch=(p:Partial<Row>)=>{dirty.current=true;D(prev=>({...prev,...p}));W('')}
const patchPlace=(p:Partial<Row>)=>{if(d.cat==='交通'){const next={...d,...p},auto=transportTitle(next);if(auto&&(!d.title.trim()||d.title===transportTitle(d)))p={...p,title:auto}}patch(p)}
function toast(t:string){message(t);clearTimeout(timer.current);timer.current=setTimeout(()=>message(''),3100)}
function show(t:string){
 if(!(modal==='quickBill'&&t==='edit'))dirty.current=false
 askClose(false)
 if(t!=='edit')returnList.current='';W('');setModal(t)}
function close(force=false){if(!lock.current){if(!force&&modal==='dining'&&returnMap.current?.())return;if(!force&&dirty.current){askClose(v=>!v);return}if(modal==='edit'&&returnList.current){show(returnList.current);returnList.current='';return}if(modal==='claim')dismissedClaim.current=true;if(modal==='expenseWait')startExpense(false);show('');C(null);if(location.search.includes('tool=')){const u=new URL(location.href);u.searchParams.delete('tool');history.replaceState(history.state,'',u.pathname+(u.search||''))}}}
function change(t:number){order(null);setTab(t);F('全部');V('全部');window.scrollTo({top:0,behavior:'instant'})}
function select(i:number){if(i!==day){order(null);setFold(undefined)}setDay(i);dayNav.current?.children[i]?.scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'})}
function see(x:Row){setDetail(x.id);R('');show('detail')}
function edit(x:Row){
 setAutoRate('')
 returnList.current=['locations','reservations','bills'].includes(modal)?modal:''
 if(isReadOnly){show(!isShareMode&&book.unclaimed?'claim':'expenseBlocked');return}
 D(x);show('edit')
}
function make(k:string,dayNo=day){
 if(isReadOnly){show(!isShareMode&&book.unclaimed?'claim':'expenseBlocked');return}
 if(k==='expense'){billFor();return}
 edit(row(k,newId(),'',dayNo,k==='task'?{cat:groups[1],done:false}:k==='transfer'?{title:'還款',member:me,cur:'TWD',shares:[(me+1)%3],date:today()}:{cat:'景點',state:k==='event'?'暫定':'待討論',member:me}))
}
function saveSnapshot(data:Book){
 if(data.rev>0&&data.me>=0&&!data.unclaimed&&!data.shareMode){
  const ts=Date.now()
  setSyncedAt(ts);setOfflineCache(false)
  try{
   const id=identity(data)
   if(!id)return
   localStorage.setItem(SNAPSHOT_KEY+id,JSON.stringify({book:{...data,shareToken:undefined,ack:undefined,rows:data.rows.filter(x=>x.kind!=='photo')},syncedAt:ts}))
   localStorage.setItem(LAST_USER,id)
   warnCache(false)
  }catch{warnCache(true)}
 }
}
function refresh(data:Book){
 if(data.rev>=version.current){
  version.current=data.rev;setBook(data)
  if(data.unclaimed&&data.seats&&!data.shareMode){
   const firstFree=data.seats.find(s=>!s.occupied)?.index??0
   setClaimSlot(prev=>data.seats?.some(s=>s.index===prev&&!s.occupied)?prev:firstFree)
   if(!dismissedClaim.current)setModal(m=>m|| 'claim')
  }
 }
}
async function pull(){
 if(lock.current)return
 const sp=shareRef.current
 try{
  const qs=new URLSearchParams({since:String(version.current)})
  if(sp)qs.set('share',sp)
  const res=await fetch('/api/trip?'+qs.toString(),{cache:'no-store',headers:{'X-Trip-Actor':verified.current.slice(2),'X-App-Version':APP_VERSION},signal:AbortSignal.timeout(12000)})
  const serverVer=res.headers.get('x-app-version')
  if(serverVer&&serverVer!==APP_VERSION)setNewVersion(serverVer)
  if(lock.current)return
  if(!res.ok||res.redirected||res.status!==204&&!res.headers.get('content-type')?.includes('application/json')){
   verified.current=''
   if(!sp&&(res.status===401||res.status===403))try{localStorage.setItem(LAST_USER,'')}catch{}
   const errData=await res.json().catch(()=>({})) as {full?:boolean,shareInvalid?:boolean,notMember?:boolean}
   if(res.status===403&&errData.shareInvalid){
    version.current=0
    setBook({rows:[],rev:0,me:-1,log:[],readOnly:true,shareMode:true,shareInvalid:true})
    setAccessBlock('shareInvalid')
    S('連結已失效')
    return
   }
   if(res.status===403&&errData.full){
    version.current=0
    setBook({rows:[],rev:0,me:-1,log:[],full:true,readOnly:true})
    setAccessBlock('full')
    S('席位已滿')
    return
   }
   if(res.status===401||errData.notMember||res.redirected||res.ok){
    if(!sp)try{localStorage.setItem(LAST_USER,'')}catch{}
    version.current=0
    setBook({rows:[],rev:0,me:-1,log:[],readOnly:true})
    setAccessBlock('unauthorized')
    S('請登入')
    return
   }
   S(res.status===403?'尚未認領席位':'連線失敗')
   return
  }
  setAccessBlock('')
  if(res.status!==204){
   const data=await res.json() as Book
   if(lock.current||data.rev<version.current)return
   const id=identity(data)
   if(!sp&&!id)try{localStorage.setItem(LAST_USER,'')}catch{}
   if(currentSeat.current&&id!==currentSeat.current){
    dirty.current=false;setModal('');C(null);setPrefs([]);setTaskUndo(undefined);setLastSync('');R('');setOutbox([])
   }
   currentSeat.current=id
   verified.current=id
   refresh(data)
   if(!data.unclaimed&&data.me>=0&&!data.shareMode)saveSnapshot(data)
  }else{
   setOfflineCache(false);setSyncedAt(Date.now())
  }
  S('已同步')
 }catch{
  if(lock.current)return
  verified.current=''
  S('離線中')
  if(version.current===0&&!sp){
   try{
    const id=localStorage.getItem(LAST_USER)
    const rawSnap=id&&localStorage.getItem(SNAPSHOT_KEY+id)
    if(rawSnap){
     const snap=JSON.parse(rawSnap) as {book:Book,syncedAt:number}
     if(snap.book&&identity(snap.book)===id){
      currentSeat.current=id!
      version.current=snap.book.rev
      setBook(snap.book)
      setSyncedAt(snap.syncedAt||0)
      setOfflineCache(true)
     }
    }
   }catch{}
  }
 }
}
async function claimSeat(slotIdx:number){
 if(claiming||lock.current||isShareMode)return
 setClaiming(true);W('')
 try{
  const res=await fetch('/api/trip',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({claim:slotIdx}),signal:AbortSignal.timeout(12000)})
  const data=await res.json().catch(()=>({})) as Book&{error?:string}
  if(!res.ok){
   if(data.seats)setBook(prev=>({...prev,seats:data.seats,unclaimed:data.unclaimed??prev.unclaimed}))
   W(data.error||'無法認領席位，請改選其他空席。')
   return
  }
  currentSeat.current=verified.current=identity(data)
  dismissedClaim.current=false
  version.current=data.rev
  setBook(data)
  saveSnapshot(data)
  S('已同步')
  setModal('')
  toast('已確認旅伴身分：'+namesOf(data.rows)[data.me])
 }catch{
  W('目前無法連線確認席位，請檢查網路後重試。')
 }finally{setClaiming(false)}
}
async function manageShare(shareAction:'rotate'|'revoke'){
 if(shareBusy||lock.current||book.me<0||isShareMode)return
 if(verified.current!==owner||sync!=='已同步'||pending||!navigator.onLine){W('請先連線並完成同步再變更分享設定');return}
 setShareBusy(true);W('')
 try{
  const res=await fetch('/api/trip',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:crypto.randomUUID(),shareAction}),signal:AbortSignal.timeout(12000)})
  const data=await res.json().catch(()=>({})) as Book&{error?:string}
  if(!res.ok){W(data.error||'無法更新公開唯讀連結');return}
  refresh(data)
  if(data.me>=0&&!data.unclaimed)saveSnapshot(data)
  toast(shareAction==='rotate'?'已更新公開唯讀連結（舊連結已失效）':'已撤銷公開唯讀連結')
 }catch{
  W('目前無法連線更新公開唯讀連結，請稍後重試。')
 }finally{setShareBusy(false)}
}
const [boxError,setBoxError]=useState(''),[snapshotProblem,warnCache]=useState(false)
const [taskUndo,setTaskUndo]=useState<Row>()
const [lastSync,setLastSync]=useState('')
useEffect(()=>{if(!lastSync)return;const id=setTimeout(()=>setLastSync(''),5000);return ()=>clearTimeout(id)},[lastSync])
const legacy='tabi27-waiting-'+me
function reloadBox(){
 if(!owner)return
 try{setOutbox(readBox(localStorage,owner));setBoxError('')}
 catch{setBoxError('無法讀取本機暫存，請檢查儲存空間與瀏覽器設定。')}
}
useEffect(()=>{
 if(!owner){setOutbox([]);return}
 try{
  const old=localStorage.getItem(legacy)
  if(old){
   const a=JSON.parse(old) as Action
   if(a.op&&a.rows?.length){
    const entry=stage(localStorage,owner,a)
    markIssue(localStorage,entry,'舊版暫存，請核對後重新編輯')
    localStorage.removeItem(legacy)
   }
  }
 }catch{setBoxError('舊版暫存尚未移轉，請檢查本機儲存空間。')}
 reloadBox()
 const update=(e:StorageEvent)=>{if(e.key?.startsWith('tabi27-outbox-v2-'+owner))reloadBox()}
 window.addEventListener('storage',update)
 return ()=>window.removeEventListener('storage',update)
},[owner])
function archive(item:Entry){
 try{
  localStorage.setItem('tabi27-reviewed-'+owner+':'+item.op,JSON.stringify(item))
  localStorage.removeItem('tabi27-outbox-v2-'+owner+':'+item.op);reloadBox()
  return true
 }catch{W('無法封存，已保留原暫存');return false}
}
function accepted(a:Action,stay:boolean){
 const source=review.find(x=>x.op===conflict?.op)
 if(source&&modal==='edit'&&source.rows.length===1&&source.rows[0].id===a.rows[0].id)archive(source)
 if(a.rows.some(x=>x.kind==='comment')){R('');dirty.current=false}
 if(!stay){dirty.current=false;askClose(false);setModal(modal==='edit'?returnList.current:'');returnList.current=''}
}
async function write(a:Action,stay=false,noQueue=false,replay?:Entry){
 if(lock.current)return false
 if(isReadOnly||!owner||owner!==currentSeat.current||shareRef.current||!version.current){W('請先連線確認旅伴身分');return false}
 if(replay&&(replay.owner!==owner||verified.current!==owner))return false
 const safe=!noQueue&&canStage(a,book.rows)
 let entry=replay
 const defer=()=>{if(!replay){accepted(a,stay);C(null);toast('已暫存於這台裝置，連線後依序送出')}reloadBox();return true}
 if(!replay){
  if(!safe&&(pending||sync!=='已同步'||verified.current!==owner||!navigator.onLine)){
   const reason='這項操作須先連線並完成同步，內容尚未送出'
   W(reason);toast(reason);return false
  }
  if(safe){
   try{
    entry=stage(localStorage,owner,a)
    if(readBox(localStorage,owner).find(x=>!x.issue)?.op!==a.op||verified.current!==owner||sync!=='已同步'||!navigator.onLine)return defer()
   }catch{const reason='本機空間不足或儲存受限，尚未存檔，請保持表單開啟';setBoxError(reason);W(reason);return false}
  }
 }
 if(!replay&&newVersion&&newVersion!==APP_VERSION){
  const reason='手帳已更新為 v'+newVersion+'，請先點上方「點此更新」或重新整理頁面後再儲存，避免舊版快取寫入失敗。'
  W(reason);toast('請先更新頁面後再儲存');return false
 }
 B(true);lock.current=true
 if(!replay)W('')
 try{
 const payload={op:a.op,rows:a.rows,baseRev:a.baseRev,purpose:a.purpose,actor:book.actor,requires:entry?.requires}
 const res=await fetch('/api/trip',{method:'POST',headers:{'Content-Type':'application/json','X-App-Version':APP_VERSION},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)})
 const serverVer=res.headers.get('x-app-version')
 if(serverVer&&serverVer!==APP_VERSION)setNewVersion(serverVer)
 const ct=res.headers.get('content-type')||''
 if(res.redirected||!ct.includes('application/json')){
  if(res.redirected&&res.url.includes('/login')){
   verified.current='';try{localStorage.setItem(LAST_USER,'')}catch{};S('請重新登入');W('登入狀態已過期，請重新登入原本的帳號再同步');return false
  }
  throw Error('伺服器回應格式異常（HTTP '+res.status+'），請重新連線或重整頁面後再試。')
 }
 const data=await res.json() as Book&{error?:string,staleClient?:boolean,serverVersion?:string}
 if(res.status===409&&data.staleClient){
  const ver=data.serverVersion||serverVer||''
  if(ver)setNewVersion(ver)
  const reason=data.error||'手帳已更新，請重新載入頁面後再儲存。'
  if(!replay)W(reason)
  toast('請先更新頁面後再儲存');return false
 }
 if(res.status>=500||res.status===429){
  const reason=res.status===429?'操作過於頻繁，請稍候幾秒再儲存。':data.error?('伺服器暫時無法儲存：'+data.error+'（HTTP '+res.status+'）'):'伺服器暫時發生錯誤（HTTP '+res.status+'），請稍後再試。'
  throw Error(reason)
 }
 if(res.status===401||(res.status===403&&!data.rows)){
  verified.current='';try{localStorage.setItem(LAST_USER,'')}catch{};S('請重新登入');W(data.error||'請重新登入原本的帳號再同步');return false
 }
 if(data.rows&&identity(data)===owner){refresh(data);if(data.rev>=version.current)saveSnapshot(data)}
 if(res.status===409&&a.baseRev!==undefined){setUndo(undefined);toast(a.purpose==='restore'?'手帳已更新，未復原舊資料':a.purpose==='order'?'手帳已更新，請重新排序':'手帳已更新，請重新試算');return false}
 if(!res.ok){
  const problem=data.error||(res.status===409?'旅伴已更新，請核對兩個版本':res.status===413?'容量已滿':res.status===403?'沒有這項操作的權限':'欄位格式有誤，請核對後再儲存')
  if(entry){
   markIssue(localStorage,entry,problem);reloadBox()
   if(!replay){C(entry);show('conflict')}
  }else if(res.status===409){C(a);show('conflict')}
  if(!replay)W(problem)
  toast(problem);return false
 }
 if(data.rows&&identity(data)!==owner)throw Error('目前登入席位或帳號已變更，請重新載入頁面後再儲存。')
 if(!data.rows||data.ack!==a.op)throw Error('伺服器未回傳寫入確認，請重新同步核對是否已儲存。')
 if(entry){acknowledge(localStorage,entry,data);reloadBox()}
 S('已同步')
 if(replay){setLastSync('已補送「'+a.rows[0].title+'」');return true}
 C(null);accepted(a,stay)
 const first=a.rows[0]
 const action=a.purpose==='restore'?null:a.purpose==='order'?'order':a.baseRev!==undefined?'delay':noQueue&&first.skipped!==undefined?'skip':null
 const reversible=action&&data.rows&&data.rev===book.rev+1&&data.me===me?undoChange(all,a.rows,data.rows,data.rev,me,action):undefined
 setUndo(reversible)
 if(reversible)message('')
 else toast(a.purpose==='restore'?'已復原並同步':first.kind==='idea'&&first.done&&a.rows.length===2?'已排進 1/'+(first.day+14)+'，可點行程調整':'已儲存並同步')
 return true
 }catch(err){
  verified.current=''
  const detail=!navigator.onLine?'目前處於離線狀態，這筆行程須連線才能儲存，請恢復網路後再試。':(err instanceof DOMException&&err.name==='TimeoutError')?'連線逾時（超過 15 秒未回應），無法確認寫入結果，請重新連線核對後再操作。':(err instanceof TypeError)?'網路連線中斷，無法送出儲存請求，請確認網路後重試。':(err instanceof Error&&err.message)?err.message:'無法確認寫入結果，請重新連線核對後再操作。'
  if(!entry){S('待確認同步');W(detail);toast(detail);return false}
  S('待同步');return defer()
 }finally{B(false);lock.current=false}
}
function save(rows:Row[],stay=false){return write({rows,op:crypto.randomUUID()},stay)}
async function toggleTask(x:Row,undo=false){
 if(isReadOnly||busy)return
 const ok=await save([{...x,done:!x.done}],true)
 if(ok){setTaskUndo(undo?undefined:{...x,done:!x.done,v:x.v+1});if(!undo)message('')}
}
useEffect(()=>{
 if(!taskUndo)return
 const id=setTimeout(()=>setTaskUndo(undefined),10000)
 return ()=>clearTimeout(id)
},[taskUndo])
useEffect(()=>{if(today()>="2027-01-14"&&today()<="2027-01-21")select(+today().slice(-2)-14);
 const values=new URLSearchParams(location.search).getAll('share')
 const sp=values.length?(values.length===1&&values[0].trim()?values[0].trim():'invalid-share'):''
 shareRef.current=sp;setShareUrlParam(sp)
 pull()
 const on=()=>{if(!document.hidden)pull()};let id=setInterval(on,7000);document.addEventListener('visibilitychange',on);window.addEventListener('online',on)
 return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',on);window.removeEventListener('online',on)}
},[])
useEffect(()=>{
 if(!pending||!owner||busy||sync!=='已同步'||verified.current!==owner)return
 let alive=true
 const run=async()=>{
  if(!alive||lock.current||!navigator.onLine)return
  const first=readBox(localStorage,owner).find(x=>!x.issue)
  if(first?.op===pending?.op)await write(first,true,false,first)
  else reloadBox()
 }
 const id=setTimeout(()=>{
  const job=navigator.locks?navigator.locks.request('tabi27-sync-'+owner,run):run()
  job.catch(()=>setBoxError('無法補送，暫存仍在本機，請重新連線。'))
 },180)
 return ()=>{alive=false;clearTimeout(id)}
},[pending?.op,sync,busy,owner,book.rev])
function vote(x:Row,stay=false,stance="想去"){if(isReadOnly){toast('唯讀模式無法投票');return}const id='vote_'+x.id+'_'+me;const v=live.find(y=>y.id===id)||row('vote',id,x.title,x.day,{member:me,parent:x.id});save([{...v,state:stance,done:v.state===stance?!v.done:true}],stay)}
function swap(source?:Row){
 if(isReadOnly)return
 if(swapTo<1||swapTo>3||swapTo===day||day<1||day>3)return
 const a=day,b=swapTo
 const targets=live.filter(x=>(x.day===a||x.day===b)&&['event','idea','meal'].includes(x.kind)&&x.id!=='p1')
 if(targets.some(x=>x.kind==='event'&&['已定案','已訂待核'].includes(x.state!)||x.kind==='meal'&&x.state==='已訂位'))return W('這兩天已有定案項目，請逐項編輯，避免移動已訂行程。')
 const flip=(i:number)=>i===a?b:a
 save([{...daysData[a],title:places[b]},{...daysData[b],title:places[a]},...targets.map(x=>({...x,day:flip(x.day)})),...(source?[{...source,done:true}]:[])])
}
function adopt(x:Row){ideaVersion.current=x.v;if(isReadOnly){toast('唯讀模式無法變更行程');return}if(x.id==='p1'&&x.title.includes('改週五')&&places[2].includes('鎌倉')){setDay(1);setSwap(2);setDetail(x.id);show('swapIdea');return}D(row('event',newId(),x.title,x.day,{cat:x.cat,note:x.note,place:x.place,lat:x.lat,lng:x.lng,backup:x.backup,tabelog:x.tabelog,tScore:x.tScore,scoredAt:x.scoredAt,foodMemo:x.foodMemo,seatNote:x.seatNote,state:states[0],parent:x.id,member:me}));setDetail(x.id);show('adopt')}
function remove(x:Row){if(isReadOnly){toast('唯讀模式無法移除項目');return}D(x);show('remove')}
function setting(){if(me>=0&&!isShareMode)setPrefs([...ids.map(i=>live.find(x=>x.id==='m'+i)!),config]);show('setting')}
async function submit(e:FormEvent){
 e.preventDefault()
 const invalidTime=timeError(d)
 if(invalidTime)return W(invalidTime)
 let x={...d,title:d.title.trim()}
 if(!x.title)return W('請填寫名稱')
 if(modal==='dining'&&!restaurantURL(x.tabelog)&&(x.lat==null||x.lng==null))return W('請先選擇地圖上的店家或貼上 Tabelog 連結')
 if(!foodRow(x)&&(x.foodMemo||x.seatNote||x.tScore))return W('含有用餐紀錄，請使用餐飲分類。')
 if(x.tabelog){
  if(!foodRow(x))return W('如需儲存餐廳連結，請選餐飲分類或先清空連結欄位。')
  if(!restaurantURL(x.tabelog))return W('請核對 Tabelog 店家連結')
  if(x.kind==='idea'&&ideas.some(y=>!y.done&&y.id!==x.id&&restaurantKey(y.tabelog)===restaurantKey(x.tabelog)))return W('已有這間店的提案，可直接投票。')
 }
 if(x.kind==='expense'&&x.cur==='JPY'&&!x.rate&&!x.twd)x={...x,rate:fxQuote.rate}
 if(x.kind==='meal'&&live.some(y=>y.id!==x.id&&y.kind==='meal'&&y.slot===x.slot&&y.day===x.day))return W('這一餐已有安排，請先編輯原紀錄或改選日期。')
 if(x.kind==='expense'&&x.parent&&kind('expense').some(y=>y.id!==x.id&&y.parent===x.parent))return W('這一餐已記帳，請從餐點詳情查看原本的支出。')
 if(x.kind==='expense'||x.kind==='transfer'){
 if(x.parts)x.shares=ids.filter(i=>x.parts![i]>0)
 if(!x.shares?.length)return W('至少選一位分攤人')
 if(x.kind==='transfer'&&x.shares.includes(x.member!))return W('還款人和收款人不可相同')
 if(x.cur==='TWD'){
  x={...x,twd:x.amount,rate:''}
  if(!x.twd||x.twd<1)return W('請填寫台幣實付金額')
 }else if(x.cur==='JPY'){
  if(!x.amount||x.amount<1)return W('請填寫日圓金額')
  if(x.rate){
   x.twd=convert(x.amount,x.rate)
   if(!x.twd||x.twd<1)return W('匯率換算後台幣金額需大於 0')
  }else if(x.twd&&x.twd>0){
   x={...x,rate:''}
  }else{
   x={...x,rate:'',twd:undefined}
  }
 }
 }
 if(!validParts(x))return W('請確認各自台幣金額合計等於這筆支出，未分攤請填 0。')
 if(modal==='adopt'&&proposalConflict.some(fixed))return W('請先避開固定行程或暫時不填時間。')
 if(modal==='adopt'&&chosen?.kind==='idea'&&!chosen.done&&chosen.v===ideaVersion.current&&chosen.id===x.parent){
  if(await save([{...chosen,done:true,day:x.day},x])){
   change(0);select(x.day);jumpTo(x.id,x.day)
  }
  return
 }
 if(modal==='adopt')return W('提案狀態已改變，請重新查看')
 if(modal==='dining'){
  if(await save([x])){
   if(x.kind==='idea')change(1)
   else{change(0);select(x.day);jumpTo(x.id,x.day)}
  }
  return
 }
 save([x])
}
function csv(){
 if(isReadOnly)return
 const safe=(s:string)=>'"'+(/^[\s]*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"'
 saveFile('旅伴手帳-帳本.csv','\uFEFF'+[['日期','類別','名稱','付款人','分攤人或收款人','幣別','原價','匯率','台幣','備註',...names.map(n=>n+'分攤')],...logs.map(x=>[x.date,x.kind==='transfer'?'還款':x.cat,x.title,names[x.member!],x.shares!.map(i=>names[i]).join('、'),x.cur,x.amount,x.rate,x.twd??'待補台幣',(waitingIds.has(x.id)?'待同步 '+(x.note||''):x.note),...(x.kind==='expense'&&x.twd?shares(x):['','',''])])].map(l=>l.map(t=>safe(String(t??''))).join(',')).join('\r\n'))}
function exportBook(){
 const lines=['# 東京・富士山｜三人旅伴手帳','2027/1/14–21 · 修訂 '+book.rev+' · 匯出 '+fmt(Date.now())+'（臺灣）','旅伴：'+names.join('、')]
 for(let i=0;i<8;i++){lines.push('','## '+dateOf(i)+' '+places[i]);for(const m of ids)if(!slot(live,i,m))lines.push('- '+mealTitles[m]+'｜待安排')
 for(const x of live.filter(x=>['meal','event'].includes(x.kind)&&x.day===i).sort(ordered))lines.push('- '+(x.skipped?'[已略過] ':'')+[timeLabel(x),x.kind==='meal'?mealTitles[x.slot!]:'',x.title,x.place,x.state,!isReadOnly&&restaurantURL(x.tabelog)||'',!isReadOnly&&x.kind==='meal'&&x.amount?'預算 '+x.cur+' '+x.amount+' / 人':'',x.backup?'備案 '+x.backup:'',x.note,locate(x)?mapUrl(x):''].filter(Boolean).join(' ｜ '),...comments(x).map(y=>'  - '+names[y.member!]+'：'+y.title))}
 lines.push('','## 提案',...ideas.flatMap(x=>['- '+[dateOf(x.day),x.title,x.done?'已採納':'討論中',x.note,'票向 '+votes(x).map(v=>names[v.member!]+' '+v.state).join('、')].join(' ｜ '),...comments(x).map(y=>'  - '+names[y.member!]+'：'+y.title)]))
 if(isReadOnly){
  lines.push('','（公開唯讀匯出已自動隱藏待辦、公帳與預算金額及異動紀錄）')
 }else{
  lines.push('','## 待辦',...tasks.map(x=>'- ['+(x.done?'x':' ')+'] '+x.title+' '+(names[x.member!]||'未指派')+' '+(x.note||'')),'','## 已記支出 已同步 '+cash(total)+(waiting.length?'／待同步淨額 '+cash(waitingNet)+'／預估合計 '+cash(previewTotal):'')+(pendingTwdCount?'（另有 '+pendingTwdCount+' 筆日圓待補台幣）':''),...logs.map(x=>'- '+[x.date,x.kind==='transfer'?'還款':'支出',waitingIds.has(x.id)?'[待同步] '+x.title:x.title,names[x.member!],x.cur,x.amount,x.twd?cash(x.twd):'待補台幣',x.shares!.map(i=>names[i]+(x.parts?' '+cash(x.parts[i]):'')).join('、'),x.note].join(' ｜ ')),...pay.map(p=>names[p.a]+' 需付 '+names[p.b]+' '+cash(p.n)),'','## 最近異動',...book.log.map(x=>'- '+fmt(x.at)+' '+names[x.by]+' '+x.label))
 }
 saveFile('東京富士山-手帳-r'+book.rev+'.md',lines.join('\n'))
}
const isCost=d.kind==='expense'||d.kind==='transfer',transfer=d.kind==='transfer'
const actLabel=d.kind==='meal'?mealTitles[d.slot!]:d.kind==='task'?'待辦':d.kind==='idea'?(d.favorite?'收藏景點':'提案'):d.kind==='event'?'行程':transfer?'還款':'支出'
const memberOpts=ids.map(i=><option key={i} value={i}>{names[i]}</option>)
function jumpTo(id:string,targetDay:number){
 setFold({day:targetDay,open:true})
 requestAnimationFrame(()=>{
  const target=document.getElementById('stop-'+id)
  target?.scrollIntoView({block:'center',behavior:'smooth'})
  target?.animate([{backgroundColor:'#caeee2'},{backgroundColor:'transparent'}],{duration:2400})
 })
}
function ideaActions(x:Row,stay=false){
 const target=x.done&&live.find(y=>['event','meal'].includes(y.kind)&&y.parent===x.id)
 const count=votes(x),on=me>=0&&count.some(v=>v.member===me&&v.state==="想去")
 return <div className="inline actions">{!stay&&!isReadOnly&&x.tabelog&&<StoreShortcut item={x} offline={sync==='離線中'} open={()=>see(x)}/>}{target?<button className="tiny joinedStop" onClick={()=>{close();change(0);select(target.day);jumpTo(target.id,target.day)}}>查看 1/{14+target.day} 行程<ChevronRight/></button>:x.done?<span className="tag green">已採納</span>:isReadOnly?<span className="tiny" aria-label="想去票數"><Heart fill="none"/>想去 {count.filter(v=>v.state==='想去').length}</span>:<button className={'tiny '+(on?'on':'')} aria-pressed={on} onClick={()=>vote(x,stay)}><Heart fill={on?'currentColor':'none'}/>想去 {count.filter(v=>v.state==='想去').length}</button>}<button className="tiny" onClick={()=>stay?(!isReadOnly&&document.querySelector<HTMLInputElement>('.inside form input')?.focus()):see(x)}><MessageCircle/>留言 {comments(x).length}</button><span className="grow"/>{!x.done&&!isReadOnly&&<button className="ink" onClick={()=>adopt(x)}>排進行程</button>}</div>
}
const quick=(t:number)=>isReadOnly?null:<button className="primary" onClick={()=>t===2?billFor():make(['event','idea','expense','task'][t])}><Plus/>{['新增行程','新增提案','記一筆','新增待辦'][t]}</button>
const featured=ideas.find(x=>!x.done&&x.day===day)||ideas.find(x=>!x.done)
const shareLink=typeof window!=='undefined'&&book.shareToken?location.origin+'/?share='+book.shareToken:''
const blockedView=book.rev===0&&(accessBlock==='shareInvalid'||accessBlock==='unauthorized'||accessBlock==='full'||(Boolean(shareUrlParam)&&sync==='連線中'))
const [newVersion,setNewVersion]=useState('')
 useEffect(()=>{
  let dead=false
  const check=()=>{
   if(document.visibilityState==='hidden')return
   fetch('/api/version',{cache:'no-store'}).then(r=>r.ok?r.json() as Promise<{version?:string}>:null).then(d=>{
    if(!dead&&d?.version&&d.version!==APP_VERSION)setNewVersion(d.version)
   }).catch(()=>{})
  }
  check()
  document.addEventListener('visibilitychange',check)
  return ()=>{dead=true;document.removeEventListener('visibilitychange',check)}
 },[])
 return <>
<header><div className="wrap top">
<button className="brand" onClick={()=>change(0)}><img src="/favicon.svg" alt=""/>旅伴手帳<small style={{fontSize:'11px',fontWeight:500,opacity:.65,marginLeft:'6px'}}>v{APP_VERSION}</small></button>
{!blockedView&&<nav>{tabs.map((t,i)=>{const Icon=navIcons[i];return <button key={t} className={tab===i?'active':''} onClick={()=>change(i)}><Icon/>{t}</button>})}{owner&&<button className="quickNav" disabled={busy} onClick={()=>billFor()} aria-label="快速記帳"><Plus/>記帳</button>}</nav>}
<div className="topend">{owner&&<button className="sosTop" onClick={()=>show('emergency')}><ShieldCheck/>急用卡</button>}<button className="sync" title="重新同步" disabled={busy} onClick={()=>{S('連線中');pull()}}>{pending?<CloudOff/>:sync==='已同步'?<CloudCheck/>:<RefreshCw/>}{pending?'待同步 '+waiting.length:sync}</button>
{!blockedView&&<><button className="people" aria-label="旅伴與設定" onClick={setting}>{ids.map(i=><span className={i===me?"mine":""} key={i}>{ava(i)}</span>)}</button><button className="bare" aria-label="設定與匯出" onClick={setting}><Settings2/></button></>}</div>
</div></header>
<main className="wrap">
{newVersion&&<div role="status" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'10px',padding:'8px 12px',marginBottom:'10px',borderRadius:'10px',background:'#eef6ff',border:'1px solid #bfdbfe',color:'#1e3a8a',fontSize:'13px'}}>
 <span>有新版本 v{newVersion}</span>
 <button type="button" className="ink" style={{fontWeight:600,whiteSpace:'nowrap'}} onClick={()=>{
  if(pending){S('連線中');pull();toast('尚有 '+waiting.length+' 筆待同步資料，已先嘗試同步；同步完成後請再點一次更新');return}
  const u=new URL(window.location.href);u.searchParams.set('_v',newVersion);window.location.replace(u.toString())
 }}>點此更新</button>
</div>}

{blockedView?<section className="panel block accessBlock">
 <div className="kicker"><ShieldCheck/> ACCESS CONTROL</div>
 <h2>{accessBlock==='shareInvalid'?'公開唯讀連結已失效或已撤銷':accessBlock==='full'?'三個旅伴席位皆已認領':accessBlock==='unauthorized'?'請先登入或使用公開唯讀連結':'正在載入唯讀行程…'}</h2>
 <p>{accessBlock==='shareInvalid'?'這個公開唯讀連結可能已被旅伴更換或撤銷，請向旅伴索取最新連結。':accessBlock==='full'?'此手帳僅開放三位認領旅伴進行編輯。如需更換帳號或取得唯讀瀏覽連結，請聯絡旅伴或管理者。':accessBlock==='unauthorized'?'未登入狀態無法直接讀取私人手帳。請先登入有權限的帳號，或開啟旅伴提供的公開唯讀連結。':'正在驗證公開唯讀連結權限，請稍候…'}</p>
 <div className="inline">{accessBlock==='unauthorized'&&<a className="primary" href="/login">旅伴登入</a>}<button type="button" className={accessBlock==='unauthorized'?'outline':'primary'} disabled={busy} onClick={()=>{S('連線中');pull()}}>重新檢查</button><button type="button" className="outline" onClick={()=>tool('metro')}>離線查地鐵</button></div>
</section>:<>
{!!owner&&<div className="journeyBar">
 <button onClick={()=>show('emergency')}><ShieldCheck/>急用卡</button>
 <button onClick={()=>billFor()} disabled={busy}><Plus/>快速記帳</button>
</div>}
{owner&&snapshotProblem&&<div role="alert" className="alert">本機儲存受限，請保持連線，重新開啟可能無法離線讀取。</div>}
{!!owner&&boxError&&<div className="alert" role="alert">{boxError}</div>}
{!!owner&&lastSync&&!box.length&&<p role="status" className="syncHint">{lastSync}</p>}
{!!box.length&&<div className="outbox23">
 <div><b>本機暫存 {waiting.length} 筆{review.length?' · 待核對 '+review.length+' 筆':''}</b>
 {pending&&<button className="ink" disabled={busy} onClick={()=>{reloadBox();pull()}}>重試同步</button>}</div>
 <small>請在原裝置開啟手帳並連線，未確認的支出暫不列入結算。</small>
 {pending&&<details><summary>查看待同步內容</summary>{waiting.map(a=><p key={a.op}>{a.rows.map(x=>x.title+(x.amount?' '+x.cur+' '+x.amount:'')).join('、')}</p>)}</details>}
 {review.map(x=><button className="ink" key={x.op} onClick={()=>{C(x);show('conflict')}}>{x.rows[0].title} · {x.issue}</button>)}
</div>}
{!pending&&isShareMode&&book.rev>0&&<div className="alert">目前為公開唯讀連結瀏覽（僅供瀏覽行程，無法投票、留言、記帳、改行程或認領席位）。</div>}
{!pending&&!isShareMode&&book.me===-1&&book.unclaimed&&<div className="alert">目前為唯讀瀏覽（尚未認領旅伴席位）。<button onClick={()=>show('claim')}>確認認領席位</button></div>}
{!pending&&sync==='席位已滿'&&<div className="alert">三個旅伴席位皆已認領。如需更換帳號或裝置，請聯絡手帳管理者協助。</div>}
{!pending&&sync!=='已同步'&&sync!=='連線中'&&sync!=='席位已滿'&&<div className="alert">{sync} · {book.rev?(offlineCache&&syncedAt?'顯示上次同步內容（'+fmt(syncedAt)+'，可暫存）':'顯示上次同步的內容'):'尚未載入共用資料'} <button onClick={pull}>重試</button></div>}
{!isShareMode&&launch.askPref&&<LaunchPrefBanner savePref={launch.savePref} dismissAskPref={launch.dismissAskPref}/>}
{tab===0&&<>
<section className={tripDay>=0?'hero inTrip':'hero'}><div className="eyebrow"><b/> JAPAN TRIP &nbsp; 2027</div><h1>東京<span>・</span>富士山{now>0&&getDepartureStatus(now).phase==='pre'&&<small className="mobileCountdown">倒數 {getDepartureStatus(now).daysUntilStart} 天</small>}</h1>
<div className="meta"><span><CalendarRange/>2027.01.14 – 01.21</span><i/>8 天 7 夜<i/><span><UsersRound/>3 人</span></div></section>
<div className="days" ref={dayNav}>{places.map((p,i)=><button key={i} className={(i===day?'selected':'')+(i===tripDay?' isToday':'')} aria-current={i===tripDay?'date':undefined} aria-pressed={i===day} onClick={()=>select(i)}><strong>1/{14+i} <span>{i===tripDay?'今天':'週'+days[i]}</span></strong><span>{p}</span></button>)}</div>
{!isReadOnly&&<div className="travelHub"><DayFocus key={'focus-'+day+'-'+tripDay} showDay={openDay} rail={(to,from,at)=>tool('metro',to,from,at)} skip={requestSkip} bill={billFor} canBill={!busy} day={day} rows={live} now={now} place={places[day]} offline={sync!=='已同步'} syncedAt={syncedAt} locked={locked} editTime={editTime} open={t=>t==='generalRail'?tool('metro'):show(t)} see={see} select={select}/>
<div className="tripSide"><TripStatus summary={overview} open={reviewStatus} syncedAt={syncedAt} offline={sync!=='已同步'}/>
<FujiCard
 day={day}
 placeLabel={places[day]}
 allRows={live}
 schedule={schedule}
 offline={sync!=='已同步'}
 onSelectDay={select}
 onOpenMetro={()=>tool('metro')}
 onDining={()=>findFood()}
 onOpenTools={(p='pack')=>{setToolsPanel((p as ToolPanel)||'pack');show('tools')}}
/></div></div>}
<div className={'columns daycols'+(!isReadOnly?' personalDay':'')}><div className="dayStack">
{!isReadOnly&&narrow&&<button type="button" className={'foldHeader dayFold'+(skipped.length?' withSkips':'')} aria-expanded={dayExpanded} aria-controls="wholeDay" disabled={editingOrder} onClick={()=>setFold({day,open:!dayExpanded})}>
 <ListIcon/> <strong>{dayExpanded?'收合行程':'看完整行程'}</strong><span>{schedule.length} 站{schedule.length>timed.length?' · '+(schedule.length-timed.length)+' 待排':''}{skipped.length?' · 略過 '+skipped.length+' 站':''}</span><ChevronDown/>
</button>}
<section id="wholeDay" className="panel daypanel" hidden={!dayExpanded}>
<div className="heading"><div><div className="kicker">DAY {day+1} <i/> {dateOf(day)}</div>{isReadOnly?<h2>{places[day]}</h2>:<h2><button className="daytitle" onClick={()=>{D(daysData[day]);setSwap(-1);show('dayEdit')}}>{places[day]} <Pencil/></button></h2>}</div><div className="dayActions">{!editingOrder&&<>
{!isReadOnly&&schedule.length>1&&schedule.some(x=>!x.time||!fixed(x))&&<button className="ink" disabled={locked||schedule.length>200} onClick={()=>order({day,rev:book.rev,ids:schedule.map(x=>x.id),history:[]})}><ArrowUpDown/>排序</button>}
<button className="ink" aria-label="開啟當日大地圖" onClick={mapProps.expand}><MapIcon/>地圖</button>{quick(0)}</>}</div></div>
{editingOrder?<div className="orderTray"><span role="status">{orderChanged?'已移動 '+sorting.ids.filter((id,i)=>id!==baseSchedule[i]?.id).length+' 站，時段不變':'可拖曳或用箭頭調整，時段不變'}{reversed?' · 順序與時間不符':''}</span>
 <button className="ink" disabled={locked||!sorting.history.length} onClick={()=>order({...sorting,ids:sorting.history.at(-1)!,history:sorting.history.slice(0,-1)})}><Undo2/>上一步</button>
 <button className="ink" onClick={()=>order(null)}>取消</button><button className="primary" onClick={()=>saveOrder()} disabled={locked||!orderChanged}>儲存順序</button>
 </div>:<Planner key={'planner-'+day} rows={schedule} readonly={isReadOnly} locked={locked} edit={editTime} mark={mapProps.editPlace} apply={list=>write({rows:list.map((x,rank)=>({...x,rank})),op:crypto.randomUUID(),baseRev:book.rev,purpose:'order'},true,true)}/>}
{collisions.length>0&&<div className="timecheck"><Clock3/> {collisions.map(x=>x.title).join("、")} 的時間重疊。</div>}
{schedule.length===0&&<p className="muted">這天還有空檔，可以從提案討論挑一個行程。</p>}
{manual&&!editingOrder&&<div className="sortHint"><span>{reversed?'順序與時間不符，請調整時段':'自訂順序 · 時間不變'}</span>{!isReadOnly&&!editingOrder&&<button className="ink" disabled={locked||schedule.length>200} onClick={()=>saveOrder(true)}>按時間排序</button>}</div>}
{!editingOrder&&!isReadOnly&&<RailMemo key={'memo-'+me} seat={me} day={day} offline={offlineCache||sync==='離線中'}/>}
<div className={editingOrder?'timeline reordering':'timeline'}>{schedule.map((x,i)=><Fragment key={x.id}>
 {!editingOrder&&i>0&&<Leg openRail={()=>tool('metro',x,schedule[i-1])} key={schedule[i-1].id+'-'+x.v} a={schedule[i-1]} b={x} locked={locked} save={r=>save([r],true)}/>}
 <div key={x.id} id={'stop-'+x.id} className={happening(x,now)?"timedEntry happening":"timedEntry"}>
  {isReadOnly||editingOrder?<span className="timeSlot"><StopTime x={x}/></span>:
   <button type="button" className={'timeSlot '+(x.time?'':'unscheduled')} disabled={busy} aria-label={x.title+'，'+(timeLabel(x)||'尚無時間')+'，調整時間'} onClick={()=>{D({...x});show('time')}}>
    <StopTime x={x}/>
   </button>}
  <button type="button" className="entry" disabled={editingOrder} onClick={()=>see(x)}>
   <StopIcon x={x}/><span className="body"><span className="eventname">{pin(x)}<b>{x.kind==='meal'?mealTitles[x.slot!]+' · ':''}{x.title}</b></span>
    <small className="stopInfo">{happening(x,now)&&<strong>進行中</strong>}{x.state==='已訂待核'&&<em>待核對</em>}{x.place&&!x.place.startsWith('http')&&<span>{x.place}</span>}{x.backup&&<CloudRain aria-label="有雨天備案"/>}{comments(x).length>0&&<span>{comments(x).length} 則留言</span>}</small></span><ChevronRight className="chev"/>
  </button>
 {!editingOrder&&!isReadOnly&&x.tabelog&&<StoreShortcut item={x} offline={sync==='離線中'} open={()=>see(x)}/>}
 {editingOrder&&schedule.length>1&&(fixed(x)&&x.time?<span className="orderLock" aria-label="固定時段"><ShieldCheck/></span>:<Handle index={i} rows={schedule} move={moveStop} disabled={locked}/>)}
 </div></Fragment>)}</div>
{skipped.length>0&&!isReadOnly&&<div className="omittedStops"><strong>已略過 · {skipped.length}</strong>
{skipped.map(x=><div key={x.id} id={'stop-'+x.id}><span>{timeLabel(x)}　{x.title}</span><button className="ink" disabled={locked||editingOrder} onClick={()=>requestSkip(x)}><RotateCcw/>恢復</button></div>)}</div>}
{!isReadOnly&&<Favorites day={day} items={ideas.filter(x=>x.favorite&&!x.done)} create={()=>edit(row('idea',newId(),'',day,{cat:'景點',state:'待討論',member:me,favorite:true}))} open={see} choose={(x,i)=>adopt({...x,day:i})}/>}
<details className="mealsExtra"><summary>安排三餐 · {meals.filter(Boolean).length}/3</summary>{!isReadOnly&&<button type="button" className="ink findMeal" onClick={()=>findFood()}><Utensils/>餐廳地圖與 Tabelog</button>}<div className="mealstrip">{mealTitles.map((title,i)=>{const Icon=[Coffee,Sun,Moon][i],m=meals[i];return <button key={i} className={'mealbox meal'+i} disabled={isReadOnly&&!m} onClick={()=>meal(i)}>
 <span><Icon/>{title}{m?.skipped?'已略過':m?pin(m):isReadOnly?null:<Plus/>}</span>
 <b>{m?.title||'待安排'}</b>{m&&<small>{timeLabel(m)} {m.state}</small>}</button>})}</div>
</details><div className="dayfoot"><button className="ink" disabled={!day} onClick={()=>select(day-1)}><ChevronLeft/>前一天</button>{!isReadOnly&&<button className="ink" onClick={()=>make('idea')}><Lightbulb/>提個想法</button>}<button className="ink" disabled={day===7} onClick={()=>select(day+1)}>後一天<ChevronRight/></button></div>
</section>
{narrow&&!isReadOnly&&<button type="button" className="foldHeader" aria-expanded={mapOpen} onClick={()=>setMaps(mapOpen?openMaps.filter(i=>i!==day):[...openMaps,day])}>
 <MapIcon/><strong>當日地圖</strong><span>已定位 {stops.length} / {schedule.length}</span><ChevronDown/>
</button>}
{(!narrow||isReadOnly||mapOpen)&&<DayMap key={day} {...mapProps}/>}
{!isShareMode&&me>=0&&<details className="extraRide" key={'ride'+day}><summary><TrainFront/>共用下一班車<span>{live.find(x=>x.id==='ride_'+day)?.time||'選用'}</span></summary>{!isShareMode&&me>=0&&<Ride key={day} day={day} names={names} ride={live.find(x=>x.id==='ride_'+day)} disabled={busy||!!pending||sync!=='已同步'||isReadOnly} submit={r=>save([r],true)}/>}
</details>}
{!isShareMode&&me>=0&&!offlineCache&&<button className="outline" onClick={()=>show('wall')}><Camera/>紀念集章與三人相片牆</button>}
</div><aside>{isShareMode||me<0?<LaunchBar open={tool} installed={launch.installed}/>:<button className="ink" onClick={()=>tool('install')}>{launch.installed?'啟動設定':'加到主畫面'}</button>}

<section className="panel block"><div className="heading"><h3><Wallet/>旅行分帳</h3>{!isReadOnly&&<button className="ink" onClick={()=>change(2)}>分帳明細<ChevronRight/></button>}</div>
{isReadOnly?<p className="muted sub">公帳總額、每人分攤與預算僅限三位旅伴檢視，公開唯讀連結已自動隱藏。</p>:<><div className="summary"><div><small>三人已同步支出</small><strong>{cash(total)}</strong>{waiting.length>0&&<small>待同步淨額 {cash(waitingNet)} · 預估 {cash(previewTotal)}</small>}</div><button className="outline" onClick={()=>billFor()}><Plus/>記一筆</button></div>
<div className="muted sub">{logs.length?'平均每人約 '+cash(Math.round(total/3))+(pendingTwdCount?' · 另有 '+pendingTwdCount+' 筆待補台幣':''):'尚未記帳，已訂費用待補'}</div></>}</section>
<section className="panel block"><div className="heading"><h3><MessagesSquare/>提案討論</h3><button className="ink" onClick={()=>change(1)}>全部提案<ChevronRight/></button></div>
{featured?<><button className="feature" onClick={()=>see(featured)}><small>{featured.favorite&&!featured.done?"收藏 · 待排日期":<>DAY {featured.day+1}</>}　{featured.cat}提案</small><b>{featured.title}</b><span>{featured.note}</span></button>{ideaActions(featured)}</>:!isReadOnly?<button className="outline" onClick={()=>make('idea')}>提出新想法</button>:<p className="muted sub">目前沒有討論中的提案。</p>}</section>
<section className="panel block"><div className="heading"><h3><ClipboardCheck/>行前待辦</h3>{!isShareMode&&<button className="ink" onClick={()=>change(3)}>{done} / {tasks.length}<ChevronRight/></button>}</div>{isShareMode?<p className="muted sub">含訂票、住宿確認與證件核對資料，公開唯讀連結已自動隱藏。</p>:<><progress value={done} max={tasks.length||1}/>{tasks.filter(x=>!x.done).slice(0,2).map(x=><button key={x.id} className="miniTask" disabled={isReadOnly} onClick={()=>toggleTask(x)}>{x.title}</button>)}</>}</section>
</aside></div></>}
{tab>0&&<div className="heading pagehead"><div><div className="kicker">東京・富士山 <i/> 2027.01.14 – 01.21</div><h2>{tab===2?(ledgerMode==='personal'&&!isShareMode&&me>=0?'私帳紀錄':'團體分帳'):tabs[tab]}</h2></div>{tab===2&&ledgerMode==='personal'&&!isShareMode&&me>=0?null:quick(tab)}</div>}
{tab===1&&<>
<div className="filters">{['全部','討論中','已採納',...(isReadOnly?[]:['我投過的'])].map(t=><button key={t} className={filter===t?'selected':''} onClick={()=>F(t)}>{t}</button>)}</div>
<div className="ideas">{ideas.filter(x=>filter==='全部'||filter==='我投過的'&&votes(x).some(y=>y.member===me)||filter===(x.done?'已採納':'討論中')).map(x=><section key={x.id} className="panel block"><button className="feature" onClick={()=>see(x)}><small>{x.favorite&&!x.done?"收藏 · 待排日期":<>DAY {x.day+1} · {dateOf(x.day)}</>}　{x.cat}　{names[x.member!]||'旅程建議'}</small><b>{x.title}</b><span>{x.note}</span></button>{ideaActions(x)}</section>)}{!isReadOnly&&<button className="addcard" onClick={()=>make('idea')}><Plus/>提出另一個想法</button>}</div></>}
{tab===2&&<>
{!isShareMode&&me>=0&&<div className="filters" role="tablist" aria-label="記帳模式切換">
<button type="button" role="tab" aria-selected={ledgerMode==='group'} className={ledgerMode==='group'?'selected':''} onClick={()=>setLedgerMode('group')}>團體分帳</button>
<button type="button" role="tab" aria-selected={ledgerMode==='personal'} className={ledgerMode==='personal'?'selected':''} onClick={()=>setLedgerMode('personal')}>私帳紀錄</button>
</div>}
{ledgerMode==='personal'&&!isShareMode&&me>=0?<PersonalLedger key={personalRev} me={me} offline={sync==='離線中'} onToast={toast} sharedMyCostTwd={cost[me]||0}/>:(isReadOnly?<section className="panel block"><div className="empty"><ShieldCheck/><b>旅行分帳僅限三位旅伴檢視</b>為保護同行旅伴帳務隱私，公開唯讀瀏覽已自動隱藏公帳與預算資料。</div></section>:<>
<section className="finances panel"><div className="money"><small>已同步支出合計</small><strong>{cash(total)}</strong><span>每人平均約 {cash(Math.round(total/3))}</span>{pendingTwdCount>0&&<span>另有 {pendingTwdCount} 筆待補台幣（¥{pendingJpyTotal.toLocaleString()}）</span>}{waiting.length>0&&<span>待同步淨額 {cash(waitingNet)} · 預估合計 {cash(previewTotal)}</span>}{config.amount&&<span>團體預算 {cash(config.amount)} · {pendingTwdCount||waiting.length?'暫餘':'餘'} {cash(config.amount-previewTotal)}</span>}</div>
{ids.map(i=><div className="person" key={i}><b>{ava(i)}{names[i]}</b><span>已付 {cash(paid[i])}</span><span>應攤 {cash(cost[i])}</span><strong className={net[i]<0?'red':''}>{box.length?'待同步核對':net[i]===0?(pendingTwdCount?'待補台幣':'已結清'):(pendingTwdCount?'暫估':'')+(net[i]<0?'應付 ':'應收 ')+cash(Math.abs(net[i]))}</strong></div>)}</section>
{pendingTwdCount>0&&<div className="alert">尚有 {pendingTwdCount} 筆日圓支出（合計 ¥{pendingJpyTotal.toLocaleString()}）待補台幣／匯率，暫不計入結算。<button className="ink" onClick={()=>V('待補台幣')}>查看待補明細</button></div>}
<div className="columns"><section className="panel block"><div className="heading"><h3><ReceiptText/>收支明細</h3><button className="ink" onClick={csv}><Download/>匯出 CSV</button></div>
<div className="filters">{['全部','支出','還款',...(pendingTwdCount||view==='待補台幣'?['待補台幣']:[]),...names].map((t,i)=><button key={i} className={view===t?'selected':''} onClick={()=>V(t)}>{t}</button>)}</div>
{shownLogs.map(x=>isReadOnly?<div className="lineItem" key={x.id}>{ava(x.member!)}<span className="grow"><b>{x.title}</b><small>{x.date?.slice(5)} · {names[x.member!]} {waiting.some(a=>a.rows.some(y=>y.id===x.id))?'本機待同步 · ':''}{x.kind==='transfer'?'還給 '+names[x.shares![0]]:'付款 · '+x.shares!.length+' 人分攤'}</small></span><span>{x.twd?<b>{cash(x.twd)}</b>:<b className="warn">待補台幣</b>}<small>{x.cur==='JPY'?'¥'+x.amount?.toLocaleString():x.cat}</small></span></div>:<button className="lineItem" key={x.id} onClick={()=>edit(x)}>{ava(x.member!)}<span className="grow"><b>{x.title}</b><small>{x.date?.slice(5)} · {names[x.member!]} {waiting.some(a=>a.rows.some(y=>y.id===x.id))?'本機待同步 · ':''}{x.kind==='transfer'?'還給 '+names[x.shares![0]]:'付款 · '+x.shares!.length+' 人分攤'}</small></span><span>{x.twd?<b>{cash(x.twd)}</b>:<b className="warn">待補台幣</b>}<small>{x.cur==='JPY'?'¥'+x.amount?.toLocaleString():x.cat}</small></span><ChevronRight/></button>)}
{!logs.length&&<div className="empty"><WalletCards/><b>還沒有支出紀錄</b>從第一筆機票或餐費開始，金額確認後再記帳。</div>}
{!!logs.length&&!shownLogs.length&&<p>這個條件下沒有紀錄。</p>}
</section><aside><section className="panel block"><div className="heading"><h3><Coins/>結算建議</h3>{!isReadOnly&&!box.length&&<button className="ink" onClick={()=>make('transfer')}>登記還款</button>}</div>
{!box.length&&!pendingTwdCount&&pay.map(({a,b,n})=><div key={''+a+b} className="settle"><span>{names[a]} 付給 {names[b]}<b>{cash(n)}</b></span>{!isReadOnly&&<button className="outline" onClick={()=>edit(row('transfer',newId(),'還款',day,{date:today(),member:a,shares:[b],amount:n,cur:'TWD'}))}>記錄</button>}</div>)}
{box.length?<p>暫存內容同步並核對完畢後再結算。</p>:pendingTwdCount>0?<p>補齊 {pendingTwdCount} 筆台幣金額後再結算。</p>:!pay.length&&<p>目前沒有待結清款項。</p>}<span className="muted sub">實際轉帳後再登記。還款只調整餘額，不計入支出。</span></section>
<section className="panel block"><h3><Info/>記帳原則</h3><p>只登記已付款的項目。尚未核對的費用不會自動列入。日圓會自動帶入即時匯率換算台幣，也可填刷卡實付台幣覆寫。</p><p>均分餘數優先分給未付款的分攤人，再依旅伴順序分配。私人購物請另記。</p>{!isReadOnly&&<button className="ink" onClick={setting}>設定團體預算</button>}</section></aside></div></>)}
</>}
{tab===3&&(isShareMode?<section className="panel block"><div className="empty"><ShieldCheck/><b>行前待辦僅限三位旅伴檢視</b>為保護訂位訂單號、證件、付款資訊與精確住宿門牌，公開唯讀連結已自動隱藏行前待辦清單。</div></section>:<><div className="heading"><span>完成 {done} / {tasks.length} 項</span><div className="filters">{['全部','未完成',...(isReadOnly?[]:['我的']),'已完成'].map(t=><button key={t} className={filter===t?'selected':''} onClick={()=>F(t)}>{t}</button>)}</div></div>
{!isReadOnly&&<button className="ink centerLink" onClick={()=>show('checks')}><ClipboardCheck/>行前確認中心<ChevronRight/></button>}
<progress max={tasks.length||1} value={done}/><div className="taskboard">{groups.map(g=><section key={g} className="panel block"><h3>{g}</h3>{tasks.filter(x=>x.cat===g&&(filter==='全部'||filter==='我的'&&x.member===me||filter===(x.done?'已完成':'未完成'))).map(x=><div className="task" key={x.id}><button className={'taskToggle '+(x.done?'finished':'')} role="checkbox" aria-checked={!!x.done} disabled={isReadOnly||busy} onClick={()=>toggleTask(x)}><span>{x.done?<Check/>:null}</span><div>{x.title}<small>{names[x.member!]||'未指派'}{x.note&&' · '+x.note}</small></div></button>{!isReadOnly&&<button className="bare taskEdit" aria-label={'編輯'+x.title} onClick={()=>edit(x)}><Pencil/></button>}</div>)}{!isReadOnly&&<button className="ink" onClick={()=>edit(row('task',newId(),'',0,{cat:g}))}><Plus/>新增待辦</button>}</section>)}</div></>)}
{!blockedView&&!isShareMode&&me>=0&&<Feedback page={tabs[tab]||"其他"}/>}
<footer><span>目前身分　{me>=0?names[me]:isShareMode?'公開唯讀瀏覽':'尚未認領（唯讀）'}</span>{!isShareMode&&<button className="ink" onClick={()=>show('history')}><History/>異動紀錄</button>}<button className="ink" onClick={exportBook}><Download/>匯出手帳</button></footer></>}</main>
 {modal&&<Modal key={modal} close={()=>close()}>
 {confirmClose&&<div className="leave23" role="alertdialog" aria-label="尚未儲存"><div><h3>還沒儲存，要離開嗎？</h3><p>繼續編輯會保留剛才填的內容。</p><button className="primary" type="button" onClick={()=>askClose(false)}>繼續編輯</button><button className="ink" type="button" onClick={()=>close(true)}>不儲存並離開</button></div></div>}
 <div style={{display:"contents"}} inert={confirmClose} onChangeCapture={e=>{if(['time','quickBill','edit','adopt','setting','dayEdit','emergency','detail'].includes(modal)&&(e.target as HTMLInputElement).type!=='file')dirty.current=true}}>
 {!isReadOnly&&modal==='dining'&&<Dining start={startRestaurant} returnMap={returnMap} item={d} patch={patch} rows={live} label={places[d.day]} submit={submit} busy={busy} offline={sync!=='已同步'} see={see}/>}
 {owner&&modal==='emergency'&&<Emergency key={owner} owner={owner} hotels={kind('event').filter(x=>x.cat==='住宿')} dirty={v=>{dirty.current=v}}/>}

{!isReadOnly&&modal==='skipStop'&&<div className="focusSheet">
 <h2>{d.skipped?'恢復這一站？':'略過這一站？'}</h2>
 <b>{dateOf(d.day)} {timeLabel(d)}　{d.title}</b>
 <p>{d.skipped?'恢復後會依原時段列入三人的行程。':'三人的下一站、試算和導航都會跳過這一站。原時段與備註會保留，可從當日行程的「已略過」恢復。'}</p>
 <div className="focusActions"><button className="outline" onClick={()=>close()}>取消</button>
 <button className="primary" disabled={locked} onClick={()=>write({op:crypto.randomUUID(),rows:[{...d,skipped:!d.skipped}]},false,true)}>{d.skipped?'確認恢復':'三人同步略過'}</button></div></div>}
{!isReadOnly&&modal==='quickBill'&&<QuickExpense item={d} names={names} logs={logs} patch={patch} fx={fxQuote} full={()=>show('edit')} submit={!isShareMode&&me>=0&&!d.parent&&quickTarget==='personal'?submitQuickPersonal:submit} busy={busy} warning={warn} canPersonal={!isShareMode&&me>=0&&!d.parent} target={quickTarget} onTargetChange={setQuickTarget}/>}
{!isReadOnly&&modal==='delay'&&<DelaySheet day={day} rows={live} now={now} locked={locked} offline={sync!=='已同步'} editTime={editTime} rev={book.rev} close={()=>close()} apply={(rows,baseRev)=>write({rows,baseRev,op:crypto.randomUUID()},false,true)}/>}
{!isReadOnly&&(modal==='locations'||modal==='bills')&&<Outstanding locations={modal==='locations'} items={overview[modal]} names={names} edit={edit}/>}
{!isReadOnly&&(modal==='checks'||modal==='reservations')&&<CheckCenter initial={modal==='reservations'?'已訂待核':'全部'} rows={live} names={names} me={me} today={today()} edit={edit} locked={locked} complete={x=>save([x.kind==='task'?{...x,done:true}:{...x,state:'已定案'}],true)}/>}
{modal==='install'&&<Install {...launch}/>}
{modal==='metro'&&<Metro departNow={departNow} seat={isReadOnly?-1:me} origin={origin} initial={dest} day={day} stops={stops} offline={sync==='離線中'}/>}
{modal==='expenseWait'&&<div className="phoneSheet"><h2>正在載入共用帳本…</h2><p className="advice">載入完成後會自動開啟記帳表單；若目前無訊號且先前已同步過，將直接切換至離線暫存記帳。</p><button type="button" className="outline wide" onClick={()=>close()}>取消</button></div>}
{modal==='expenseBlocked'&&<div className="phoneSheet"><h2>目前無法直接記帳</h2><p className="advice">{isShareMode?'目前為公開唯讀連結瀏覽，只有三位已認領席位的旅伴可記帳與編輯。':sync==='席位已滿'?'三個旅伴席位皆已認領，無法新增支出。如需協助請聯絡手帳管理者。':sync==='請登入'?'請先登入有權限的帳號後再記帳。':'目前離線且本機尚未載入過共用帳本，無法建立待同步記帳。請恢復連線後重試，或先使用離線地鐵。'}</p><button type="button" className="primary wide" onClick={()=>{close();S('連線中');pull()}}>重試連線</button><div className="inline"><button type="button" className="outline" onClick={()=>tool('metro')}>離線查地鐵</button></div></div>}
{modal==='claim'&&!isShareMode&&<div className="phoneSheet">
 <div className="kicker"><UserRound/> SEAT CONFIRMATION</div>
 <h2>確認你的旅伴席位</h2>
 <p>為避免誤用帳號先佔走同行旅伴名額，請確認你要認領的身分。確認後會將這個登入帳號綁定該席位。</p>
 <div className="seatList">{(book.seats||ids.map(i=>({index:i,name:names[i],occupied:false}))).map(s=><button type="button" key={s.index} disabled={s.occupied||claiming} className={'seatCard '+(claimSlot===s.index&&!s.occupied?'selected':'')} onClick={()=>setClaimSlot(s.index)}>
  {ava(s.index)}<span className="grow"><b>{s.name}</b><small>{s.occupied?'已被其他帳號認領':'可認領（你將成為 '+s.name+'）'}</small></span>
 </button>)}</div>
 <button type="button" className="primary wide" disabled={claiming||(book.seats?.every(s=>s.occupied)??false)} onClick={()=>claimSeat(claimSlot)}>{claiming?'確認中…':'確認成為 '+(book.seats?.[claimSlot]?.name||names[claimSlot]||'旅伴')}</button>
 <button type="button" className="ink wide" disabled={claiming} onClick={()=>close()}>先以唯讀模式瀏覽</button>
</div>}
{!isShareMode&&me>=0&&modal==='wall'&&<><h2>紀念集章與三人相片牆</h2><StampWall day={day} rows={all} pendingRows={pending?.rows||[]} names={names} me={me} canPrivate={!isReadOnly} offline={sync!=='已同步'} syncedAt={syncedAt} busy={busy||!!pending} onToast={toast} onSave={async(rows,opts)=>!!(await write({op:crypto.randomUUID(),rows},true,!!opts?.noQueue))}/></>}
{!isShareMode&&me>=0&&modal==='tools'&&<TravelTools
 initialTab={toolsPanel}
 key={me}
 onShare={(title,owner)=>{if(!isReadOnly&&sync==='已同步'&&!pending&&!tasks.some(t=>t.title==='打包｜'+title))save([row('task',newId(),'打包｜'+title,0,{cat:'行前準備',member:owner>=0?owner:undefined,done:false})],true)}}
 day={day}
 placeLabel={places[day]}
 dateLabel={dateOf(day)}
 rows={live}
 syncedTotal={total}
 waitingCount={waiting.length}
 schedule={schedule}
 nextDaySchedule={nextDaySchedule}
 names={names}
 me={me}
 isReadOnly={isReadOnly}
 isShareMode={isShareMode}
 offline={sync!=='已同步'}
 onToast={toast}
 onOpenMetro={target=>tool('metro',target)}
/>}
{modal==='atlas'&&<DayMap {...mapProps} big/>}
{modal==='pinList'&&!isReadOnly&&<><h2>標記地點</h2><p>選擇當日行程或三餐，搜尋地名、貼上座標或在地圖點選。</p>{schedule.map(x=><button key={x.id} className="lineItem" onClick={()=>edit(x)}>{pin(x)||<MapPin/>}<span className="grow">{x.kind==='meal'?mealTitles[x.slot!]+' · ':''}{x.title}<small>{locate(x)?'已定位':'待定位'}</small></span><ChevronRight/></button>)}{meals.map((x,i)=>!x&&<button key={i} className="lineItem" onClick={()=>meal(i)}><Plus/>安排{mealTitles[i]}</button>)}{quick(0)}</>}
{modal==='time'&&!isReadOnly&&<form className="editform" onSubmit={submit}>
 <h2>{d.title}</h2><small>{dateOf(d.day)} · 日本當地時間</small>
 <TimeFields item={d} change={patch}/>
 <div className="inline"><button type="submit" className="primary" disabled={busy}>儲存時段</button><button type="button" className="outline" disabled={busy} onClick={()=>save([{...d,time:'',endTime:'',endsNextDay:false}])}>改為待安排</button></div>
 </form>}
{modal==='dayEdit' &&!isReadOnly&&<form className="editform" onSubmit={e=>{e.preventDefault();save([d])}}><h2>編輯 {dateOf(day)}</h2><label>當日標題<input value={d.title} onChange={e=>patch({title:e.target.value})} required maxLength={8}/></label><button className="primary" disabled={busy}>儲存標題</button>{day>=1&&day<=3&&<><h3 className="rule">對調東京自由日</h3><label>將這一天與哪天對調？<select value={swapTo} onChange={e=>setSwap(+e.target.value)}><option value={-1}>選擇日期</option>{[1,2,3].filter(i=>i!==day).map(i=><option key={i} value={i}>{dateOf(i)} {places[i]}</option>)}</select></label><button type="button" className="outline" disabled={swapTo<0||busy} onClick={()=>show('swap')}>檢查對調內容</button></>}</form>}
{(modal==='swap'||modal==='swapIdea')&&!isReadOnly&&<><h2>對調兩天的行程？</h2><p>{dateOf(day)} 改為 {places[swapTo]}<br/>{dateOf(swapTo)} 改為 {places[day]}</p><p>當日標題、行程、三餐與相關提案會一起移動。留言保留，支出、待辦及實際預訂不變。</p><button className="primary" disabled={busy} onClick={()=>swap(modal==='swapIdea'?chosen:undefined)}>確認對調</button></>}
{modal==='detail'&&(chosen?<><div className="kicker">{chosen.favorite&&!chosen.done?"收藏 · 待排日期":<>DAY {chosen.day+1} · {dateOf(chosen.day)}</>}　{chosen.kind==='meal'?mealTitles[chosen.slot!]:chosen.cat}</div><h2>{chosen.title}</h2>
<div className="inline"><span className="tag">{chosen.done?'已採納':chosen.state}</span>{timeLabel(chosen)}<span className="grow"/>{!chosen.done&&!chosen.skipped&&!isReadOnly&&<button className="ink" onClick={()=>edit(chosen)}><Pencil/>編輯</button>}</div>
{!isReadOnly&&foodRow(chosen)&&<><RestaurantDetail key={chosen.id} item={chosen} area={foodArea(chosen)} offline={sync!=='已同步'}/>{locate(chosen)&&<button type="button" className="outline wide" onClick={()=>findFood(chosen)}><MapPin/>在餐廳地圖查看</button>}</>}
<p className="pre">{chosen.note}</p>
{!isShareMode&&me>=0&&['event','meal'].includes(chosen.kind)&&<LocalFiles key={me+chosen.id} owner={me+':'+chosen.id}/>}
{!isReadOnly&&chosen.kind==='idea'&&!chosen.done&&<button className="ink" disabled={locked||chosen.favorite} onClick={()=>save([{...chosen,favorite:true}],true)}><Bookmark/>{chosen.favorite?'已加入景點收藏':'加入景點收藏'}</button>}
{chosen.backup&&<p className="rain"><CloudRain/>備案　{chosen.backup}</p>}
{(chosen.place||chosen.fromPlace||locate(chosen))&&<div className="chosenPin"><a className="map" target="_blank" rel="noreferrer" href={mapUrl(chosen)}><MapIcon/>{chosen.cat==='交通'&&transportTitle(chosen)?transportTitle(chosen):chosen.place?.startsWith('http')?'查看地圖':chosen.place||'已標記地點'}</a>{locate(chosen)&&<a className="ink" target="_blank" rel="noreferrer" href={mapUrl(chosen,true)}><Navigation/>{chosen.cat==='交通'&&(chosen.fromPlace||locateFrom(chosen))?'路線':'導航'}</a>}</div>}
{['meal','event','idea'].includes(chosen.kind)&&<button className="ink transitFromItem" onClick={()=>tool('metro',chosen)}><TrainFront/>搭大眾運輸到這裡</button>}
{!isReadOnly&&['meal','event'].includes(chosen.kind)&&(!fixed(chosen)||chosen.skipped)&&<button className="ink skipAction" disabled={locked} onClick={()=>requestSkip(chosen)}>{chosen.skipped?'恢復這一站':'略過這一站'}</button>}
{chosen.kind==='event'&&!isReadOnly&&<button className="outline" disabled={busy} onClick={()=>billFor(chosen)}><Wallet/>記一筆</button>}
{chosen.kind==='meal'&&!isReadOnly&&<div className="heading mealBill"><span>{chosen.amount?'每人預算 '+chosen.cur+' '+chosen.amount.toLocaleString():'每人預算未填'}</span><button className="outline" disabled={busy} onClick={()=>billFor(chosen)}><Wallet/>{kind('expense').some(x=>x.parent===chosen.id)?'查看這筆帳':'記這餐'}</button></div>}
{chosen.kind==='idea'&&<>{ideaActions(chosen,true)}{!chosen.done&&!isReadOnly&&<div className="inline">{['可配合','先不要'].map(t=><button key={t} className={'tiny '+(votes(chosen).some(v=>v.member===me&&v.state===t)?'on':'')} onClick={()=>vote(chosen,true,t)}>{t}</button>)}</div>}<p>{ids.map(i=>names[i]+'・'+(votes(chosen).find(x=>x.member===i)?.state||'未投票')).join('　')}</p></>}
{['meal','event'].includes(chosen.kind)&&chosen.parent&&<button className="ink" onClick={()=>{const a=live.find(x=>x.id===chosen.parent);if(a)see(a)}}>查看原提案討論</button>}
<h3 className="rule">留言討論</h3>
{comments(chosen).map(x=><div className="comment" key={x.id}>{ava(x.member!)}<div><small>{names[x.member!]} · {fmt(x.when!)}</small>{x.title}</div>{!isReadOnly&&me===x.member&&<button className="bare" aria-label="移除留言" onClick={()=>remove(x)}><X/></button>}</div>)}
{!isReadOnly?<form className="inline" onSubmit={e=>{e.preventDefault();if(reply.trim())save([row('comment',newId(),reply,chosen.day,{member:me,parent:chosen.id})],true)}}><input aria-label="撰寫留言" placeholder={'以 '+names[me]+' 留言'} value={reply} maxLength={100} onChange={e=>R(e.target.value)}/><button className="primary" disabled={!reply.trim()||busy}>送出</button></form>:<p className="muted sub">唯讀模式不可留言或修改。</p>}</>:<p>此項目已移除。</p>)}
{(modal==='edit'||modal==='adopt')&&!isReadOnly&&<form className="editform" onSubmit={submit}><h2>{modal==='adopt'?'排進行程':(all.some(x=>x.id===d.id)?'編輯':transfer?'登記':'新增')+actLabel}</h2>
{!transfer&&<label>{d.kind==='meal'?'吃什麼／餐廳名稱':actLabel+'名稱'}<input required maxLength={80} value={d.title} onChange={e=>patch({title:e.target.value})} placeholder={isCost?'例如：三人晚餐':d.kind==='meal'?'例如：壽喜燒、飯店早餐、各自用餐':'輸入名稱'}/></label>}
{!isCost&&!d.favorite&&d.kind!=='task'&&<div className="two"><label>日期<select value={d.day} onChange={e=>patch({day:+e.target.value})}>{places.map((p,i)=><option value={i} key={i}>{dateOf(i)} {p}</option>)}</select></label></div>}
{(d.kind==='event'||d.kind==='meal')&&<TimeFields item={d} change={patch}/>}
{modal==='adopt'&&chosen?.cat==='餐飲'&&<label>加入哪裡？<select value={d.kind==='meal'?d.slot:'event'} onChange={e=>patch(e.target.value==='event'?{kind:'event',slot:undefined,state:'已定案',amount:undefined,cur:undefined}:{kind:'meal',slot:+e.target.value,cat:'餐飲',state:'已決定',cur:'JPY'})}><option value="event">一般行程</option>{mealTitles.map((t,i)=><option key={i} value={i}>{t}</option>)}</select></label>}
{modal==='adopt'&&proposalConflict.length>0&&<div className="focusWarn" role="alert">與「{proposalConflict.map(x=>x.title).join('、')}」重疊。{proposalConflict.some(fixed)?'請避開固定時段，或先不填時間。':'請確認是否要同時安排。'}</div>}
{modal==='adopt'&&<small>可先不填時間，排入後仍能從行程查看原提案和留言。</small>}
{(foodRow(d)||d.tabelog)&&<RestaurantEditor key={d.id} item={d} patch={patch} area={foodArea(d)} offline={sync!=='已同步'}/>}
<ExtraFields fold={modal==='adopt'}>
{d.kind==='meal'&&<>
<div className="two"><label>用餐狀態<select value={d.state} onChange={e=>patch({state:e.target.value})}>{mealStates.map(t=><option key={t}>{t}</option>)}</select></label><label>每人預算幣別<select value={d.cur||'JPY'} onChange={e=>patch({cur:e.target.value})}><option value="JPY">日圓 JPY</option><option value="TWD">台幣 TWD</option></select></label></div>
<label>每人預算（選填，不計入帳本）<input type="number" min="1" max="100000000" inputMode="numeric" value={d.amount||''} onChange={e=>patch({amount:+e.target.value||undefined})}/></label></>}
<div className="two">{!transfer&&d.kind!=='meal'&&<label>分類<select value={d.cat} onChange={e=>patch({cat:e.target.value})}>{(d.kind==='task'?groups:cats).map(t=><option key={t}>{t}</option>)}</select></label>}
{d.kind==='event'&&<label>狀態<select value={d.state} onChange={e=>patch({state:e.target.value})}>{states.map(t=><option key={t}>{t}</option>)}</select></label>}
{(d.kind==='task'||d.kind==='event'&&d.state==='已訂待核')&&<label>負責人<select value={d.member??''} onChange={e=>patch({member:e.target.value===''?undefined:+e.target.value})}><option value="">未指派</option>{memberOpts}</select></label>}
{(d.kind==='task'||d.kind==='event'&&d.state==='已訂待核')&&<><label>確認期限<input type="date" value={d.due||''} onChange={e=>patch({due:e.target.value||undefined})}/></label><label>待補資料<input placeholder="例：航廈、報到時間" maxLength={120} value={d.missing||''} onChange={e=>patch({missing:e.target.value||undefined})}/></label></>}
{isCost&&<label>付款日<input type="date" required value={d.date} onChange={e=>patch({date:e.target.value})}/></label>}</div>
{!isCost&&d.kind!=='task'&&<>{d.cat==='交通'?<><PlaceInput x={d} patch={patchPlace} label={places[d.day]} field="fromPlace" heading="起點"/><PlaceInput x={d} patch={patchPlace} label={places[d.day]} heading="終點"/></>:<PlaceInput x={d} patch={patchPlace} label={places[d.day]}/>}<label>{d.kind==='meal'?'備選餐廳或餐點':'下雨或臨時改變的備案'}<input maxLength={180} value={d.backup||''} placeholder={d.kind==='meal'?'客滿時的第二選擇':'選填'} onChange={e=>patch({backup:e.target.value})}/></label></>}
{isCost&&<>
<div className="two"><label>{transfer?'還款人':'誰先付？'}<select value={d.member} onChange={e=>patch({member:+e.target.value})}>{memberOpts}</select></label>{transfer?<label>收款人<select value={d.shares![0]} onChange={e=>patch({shares:[+e.target.value]})}>{memberOpts}</select></label>:<label>幣別<select value={d.cur} onChange={e=>patch({cur:e.target.value,rate:'',twd:undefined})}><option value="TWD">新台幣 TWD</option><option value="JPY">日圓 JPY</option></select></label>}</div>
<label>{transfer?'已還款金額（NT$）':'付款金額（'+d.cur+'）'}<input type="number" required min="1" max="100000000" step="1" inputMode="numeric" placeholder="0" value={d.amount||''} onChange={e=>patch({amount:+e.target.value})}/></label>
{d.cur==='JPY'&&<><p className="advice">{d.twd&&!d.rate?'將以實付台幣結算，清空可改用自動匯率。':fxLabel({...fxQuote,rate:d.rate||fxQuote.rate})+(d.amount?'，換算 NT$'+convert(d.amount,d.rate||fxQuote.rate).toLocaleString():'')+'，將列入結算，不用自己輸入匯率。'}</p><label>實付台幣（選填，刷卡實際金額）<input type="number" min="1" max="100000000" inputMode="numeric" placeholder={d.amount?'自動換算 NT$'+convert(d.amount,d.rate||fxQuote.rate).toLocaleString():'選填'} value={d.rate?'':d.twd||''} onChange={e=>patch({twd:+e.target.value||undefined,rate:''})}/></label></>}
{!transfer&&<SplitAmounts item={d} patch={patch} names={names}/>}
{!transfer&&!d.parts&&<div>誰要分攤？<div className="split">{ids.map(i=><label key={i}><input type="checkbox" checked={d.shares!.includes(i)} onChange={e=>patch({shares:e.target.checked?[...d.shares!,i]:d.shares!.filter(v=>v!==i)})}/>{names[i]}<small>{d.cur==='JPY'&&!d.rate&&!d.twd?'待補':cash(shares(d,(d.cur==='TWD'?d.amount:d.rate?convert(d.amount||0,d.rate):d.twd)||0)[i])}</small></label>)}</div></div>}
{transfer&&<p>請確認款項已轉交，此處只登記還款。</p>}</>}
<label>備註<textarea maxLength={1200} rows={3} value={d.note||''} onChange={e=>patch({note:e.target.value})} placeholder="加入細節、想法或要注意的事"/></label></ExtraFields>
<div className="inline">{all.some(x=>x.id===d.id)&&<button type="button" className="ink red" onClick={()=>remove(d)}><Trash2/>移除</button>}<span className="grow"/><button className="primary" disabled={busy||modal==='adopt'&&proposalConflict.some(fixed)}>{busy?'同步中…':modal==='adopt'?'排進 1/'+(14+d.day)+' 並查看':transfer?'確認已還款':'儲存'+actLabel}</button></div></form>}
{modal==='remove'&&!isReadOnly&&<><h2>移除這筆紀錄？</h2><p>{d.title} 將從清單移除，可從異動紀錄還原。</p><button className="primary" onClick={()=>{const orig=all.find(x=>x.id===d.id)!;const parent=['meal','event'].includes(orig.kind)&&live.find(x=>x.id===orig.parent);save([{...orig,v:d.v,removed:true},...(parent?[{...parent,done:false}]:[])])}}>確認移除</button></>}
{modal==='setting'&&(isShareMode||me<0?<div className="phoneSheet">
 <h2>旅伴與設定</h2>
 <p>{isShareMode?'目前為公開唯讀瀏覽模式，僅三位認領席位的旅伴可編輯暱稱、團體預算或管理公開連結。':'尚未認領旅伴席位（目前為唯讀瀏覽）。'}</p>
 {!isShareMode&&book.unclaimed&&<button type="button" className="primary wide" onClick={()=>show('claim')}>確認認領旅伴席位</button>}
 <button type="button" className="outline wide" onClick={exportBook}><Download/>匯出唯讀行程</button>
</div>:<form className="editform" onSubmit={e=>{e.preventDefault();if(new Set(prefs.slice(0,3).map(x=>x.title.trim())).size!==3||prefs.some(x=>!x.title.trim()))return W('請使用三個不同的暱稱');const changed=prefs.filter(x=>x.title!==all.find(y=>y.id===x.id)?.title||x.amount!==all.find(y=>y.id===x.id)?.amount);if(changed.length)save(changed);else close()}}>
<h2>旅伴與設定</h2><p>每個登入帳號可各自確認對應的旅伴席位。改名會同步更新分帳及留言。</p>
{ids.map(i=><label key={i}>旅伴 {'ABC'[i]} {i===me?'（我）':''}<input value={prefs[i]?.title||''} required maxLength={12} onChange={e=>setPrefs(prefs.map((x,j)=>j===i?{...x,title:e.target.value}:x))}/></label>)}
<label>三人團體預算（NT$，可留空）<input type="number" min="1" max="100000000" placeholder="不含個人購物" value={prefs[3]?.amount||''} onChange={e=>setPrefs(prefs.map((x,i)=>i===3?{...x,amount:+e.target.value||undefined}:x))}/></label>
<button className="primary" disabled={busy}>儲存設定</button>
<div className="shareCard">
 <h3><Link2/>公開唯讀連結</h3>
 <small>任何人持此連結皆可唯讀瀏覽行程，但不可投票、留言、記帳、改行程或認領席位；已自動隱藏公帳與預算金額、行前待辦、異動紀錄、住宿精確地址座標與訂單／證件／付款字樣。</small>
 {book.shareToken?<>
  <input readOnly aria-label="公開唯讀連結" value={shareLink} onFocus={e=>e.currentTarget.select()}/>
  <div className="inline">
   <button type="button" className="outline" onClick={async()=>{try{await navigator.clipboard.writeText(shareLink);toast('已複製公開唯讀連結')}catch{window.prompt('複製公開唯讀連結',shareLink)}}}><Copy/>複製連結</button>
   <button type="button" className="outline" disabled={shareBusy} onClick={()=>manageShare('rotate')}><RefreshCw/>更換連結</button>
   <button type="button" className="ink red" disabled={shareBusy} onClick={()=>manageShare('revoke')}>撤銷連結</button>
  </div>
 </>:<>
  <small className="warn">目前未啟用公開唯讀連結（或已撤銷）。</small>
  <button type="button" className="outline" disabled={shareBusy} onClick={()=>manageShare('rotate')}><Share2/>產生公開唯讀連結</button>
 </>}
</div>
<div className="inline"><button type="button" className="ink" onClick={exportBook}><Download/>匯出手帳</button><button type="button" className="ink" onClick={()=>show('history')}><History/>異動紀錄</button></div><small>手帳匯出含行程、討論、待辦及收支，請只分享給同行旅伴。匯出後不會自動改寫專案文件。</small></form>)}
{modal==='history'&&!isShareMode&&<><h2>異動紀錄</h2><p>修訂 {book.rev} · 最近 100 筆（臺灣時間）</p>
{!isReadOnly&&all.filter(x=>x.removed&&(!['vote','comment'].includes(x.kind)||x.member===me)).map(x=><div className="lineItem" key={x.id}>{x.title}<button className="ink" onClick={()=>{const p=['meal','event'].includes(x.kind)?live.find(y=>y.id===x.parent):undefined;if(p?.done)return W('此提案已重新採納');if(x.kind==='meal'&&slot(live,x.day,x.slot!))return W('這一餐已有安排，無法直接還原');save([{...x,removed:false},...(p?[{...p,done:true}]:[])])}}><RotateCcw/>還原</button></div>)}
{!book.log.length&&<p>目前還沒有修改紀錄。</p>}{book.log.map((x,i)=><div key={i} className="lineItem">{ava(x.by)}<div><small>{names[x.by]} · {fmt(x.at)}</small>{x.label}</div></div>)}</>}
{modal==='conflict'&&conflict&&!isReadOnly&&<><h2>這筆需要核對</h2><p>你的內容尚未覆蓋共用版本，請核對後再編輯。</p>{conflict.rows.map(x=>{const y=all.find(t=>t.id===x.id)??(x.kind==='meal'?slot(live,x.day,x.slot!):x.kind==='expense'&&x.parent?kind('expense').find(z=>z.parent===x.parent):undefined);const desc=(t:Row)=>[t.title,t.date||dateOf(t.day),t.state,restaurantURL(t.tabelog),t.tScore,t.foodMemo,t.seatNote&&('3 人 '+t.seatNote.time+' 查詢紀錄'),t.kind==='task'?(t.done?'已完成':'未完成'):'',t.kind!=='meal'&&t.cur==='JPY'&&t.amount?'¥'+t.amount.toLocaleString():'',t.removed?'已移除':'',timeLabel(t),t.note,t.place,locate(t)?.join(', '),t.backup,t.kind==='meal'&&t.amount?'每人預算 '+t.cur+' '+t.amount.toLocaleString():'',t.cat,t.twd?cash(t.twd):'',t.parts?.map((v,i)=>names[i]+' '+cash(v)).join('、'),names[t.member!],t.shares?.map(i=>names[i]).join('、')].filter(Boolean).join(' · ');return <div className="pre" key={x.id}><p>最新　{y?desc(y):'無此項目'}</p><p>我的　{desc(x)}</p>{!y&&!x.v&&!x.removed&&conflict.rows.length===1&&['task','expense','idea','event','meal'].includes(x.kind)&&<button className="ink" onClick={()=>{edit(x);dirty.current=true}}>重新檢查並儲存</button>}{y&&!y.removed&&['task','expense','transfer','event','idea','meal'].includes(x.kind)&&!x.removed&&(y.kind!=='idea'||!y.done)&&conflict.rows.length===1&&<button className="ink" onClick={()=>{edit({...x,id:y.id,v:y.v,parent:y.parent});dirty.current=true}}>以我的內容重新編輯</button>}</div>})}<button className="outline" onClick={()=>{
 const item=review.find(x=>x.op===conflict.op)
 if(item&&!archive(item))return
 close()
}}>保留共用版本，封存這筆草稿</button></>}
{warn&&modal!=='quickBill'&&<div role="alert" className="alert">{warn}</div>}
</div></Modal>}
{taskUndo&&!modal&&!isReadOnly&&all.some(x=>x.id===taskUndo.id&&x.v===taskUndo.v&&x.done===taskUndo.done)?<div className="toast undoToast" role="status"><span>{taskUndo.done?'已勾選':'已取消勾選'} · {taskUndo.title}</span><button disabled={busy} onClick={()=>toggleTask(taskUndo,true)}><Undo2/>復原</button></div>:msg?<div className="toast" role="status">{msg}</div>:undo&&!modal&&!isReadOnly&&canUndo(undo,book.rev,me,all)&&<div className="toast undoToast" role="status">
 <span>{undo.label} · 已同步</span><button disabled={locked} onClick={restoreAction}><Undo2/>復原</button>
</div>}
</>
}
