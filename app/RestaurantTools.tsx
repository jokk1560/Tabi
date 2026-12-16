import {useState,type FormEvent} from 'react'
import {ExternalLink,Utensils,Link2,MapPin,Check,Copy,ChevronRight} from 'lucide-react'
import type {Row} from './model'
import {areaPage,areas,genres,foodRow,pastedRestaurant,restaurantURL,savedRestaurants,suggestArea,sharedTitle,restaurantKey} from './dining'
import {scoreHint} from './foodRecords'
import {FoodMap} from './FoodMap'
import {RecordView,RecordEditor} from './RestaurantRecord'
import {mealTitles,slot,locate} from './geo'

const ext={target:'_blank',rel:'noopener noreferrer',referrerPolicy:'no-referrer'} as const
type Change=(patch:Partial<Row>)=>void

export function StoreShortcut({item,offline,open}:{item:Row,offline:boolean,open:()=>void}){
 const href=restaurantURL(item.tabelog)
 if(!href)return null
 return <button type="button" className="foodShort" aria-label={'查看店家資料 '+item.title} onClick={open}>{item.tScore?'★ '+item.tScore.toFixed(2)+' 手記':'店家'}</button>
}

function Browse({area,choose,offline}:{area:number,choose:(i:number)=>void,offline:boolean}){
 const [type,pick]=useState(0)
 return <div className="foodBrowse">
  <label><MapPin/>找店地區<select aria-label="找店地區" value={area} onChange={e=>choose(+e.target.value)}>{areas.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select></label>
  <div className="cuisines">{genres.map(([name],i)=><button type="button" key={name} aria-pressed={type===i} onClick={()=>pick(i)}>{name}</button>)}</div>
  {offline?<small>已離線，連線後可開啟 Tabelog。</small>:<a {...ext} className="goFood" href={areaPage(area,type)}>在 Tabelog 看{areas[area][0]}{type?genres[type][0]:'餐廳'}<ExternalLink/></a>}
 </div>
}

function StoreInput({item,patch,required=false,offline=false}:{item:Row,patch:Change,required?:boolean,offline?:boolean}){
 const [invalid,setInvalid]=useState('')
 const [hint,setHint]=useState<number>()
 function apply(value:string,raw:string){
  const proposed=scoreHint(raw)
  setHint(value?proposed:undefined)
  const title=item.title.trim()?'':sharedTitle(raw.split(/\r?\n/).filter(line=>!scoreHint(line)).join('\n'))
  patch({...(title?{title}:{}),tabelog:value||undefined,...(item.tabelog&&restaurantKey(value)!==restaurantKey(item.tabelog)?{tScore:undefined,scoredAt:undefined,seatNote:undefined}:{})})
 }
 const url=restaurantURL(item.tabelog)
 return <div className="foodInput">
  <label><span><Link2/>Tabelog 店家連結{required?'':'（選填）'}</span>
   <input type="text" inputMode="url" autoComplete="off" maxLength={5000} spellCheck={false} autoCapitalize="none" required={required}
    placeholder="貼上店家網址或分享文字" value={invalid||url} aria-invalid={!!invalid}
    onChange={e=>{
     const v=e.currentTarget.value.trim(),canonical=pastedRestaurant(v),bad=v&&!canonical
     e.currentTarget.setCustomValidity(bad?'請貼上 tabelog.com 的單一店家網址':'')
     setInvalid(bad?v:'')
     if(!bad)apply(canonical,v)
    }}
    onPaste={e=>{
     const raw=e.clipboardData.getData('text'),canonical=pastedRestaurant(raw)
     if(!canonical){
      if(raw.includes('\n')){e.preventDefault();e.currentTarget.setCustomValidity('請改貼單一店家網址');setInvalid('無法辨識這段分享文字')}
      return
     }
     e.preventDefault()
     e.currentTarget.setCustomValidity('');setInvalid('');apply(canonical,raw)
    }}/>
  </label>
  {invalid?<small className="foodWarn" role="alert">請開啟單一店家再複製網址。區域頁、短網址及訂位連結無法使用。</small>:
   url?<div className="foodCheck"><span><Check/>已辨識店家網址</span>{!offline&&<a href={url} {...ext}>核對分店<ExternalLink/></a>}</div>:
   <small>可帶入店名。若另有一行「Tabelog 3.60」，可核對後套用分數。</small>}
  {!invalid&&url&&hint&&hint!==item.tScore&&<button className="applyHint" type="button" onClick={()=>{patch({tScore:hint,scoredAt:Date.now()});setHint(undefined)}}>使用貼文中的評分 {hint.toFixed(2)}（手動紀錄）</button>}
  {!invalid&&url&&item.tScore&&<small>已手動記錄 ★ {item.tScore.toFixed(2)} · 可於下方修改</small>}
 </div>
}

export function RestaurantEditor({item,patch,area,offline}:{item:Row,patch:Change,area:number,offline:boolean}){
 return <div className="foodEditor">
  <StoreInput item={item} patch={patch} offline={offline}/><RecordEditor item={item} patch={patch}/>
  {!offline&&<a {...ext} href={areaPage(area)}>去 Tabelog 找{areas[area][0]}餐廳<ExternalLink/></a>}
 </div>
}

export function RestaurantDetail({item,area,offline}:{item:Row,area:number,offline:boolean}){
 const url=restaurantURL(item.tabelog)
 const [copied,set]=useState('')
 return <div className="foodDetail"><RecordView item={item}/>
  {!offline&&<a className="goFood" {...ext} href={url||areaPage(area)}><Utensils/>{url?'Tabelog 官網（另開）':'Tabelog 找'+areas[area][0]+'餐廳'}<ExternalLink/></a>}
  {url&&<div className="foodRow">{offline?<span>已保留店家連結</span>:<a href={restaurantURL(url,true)} {...ext}>日文原頁<ExternalLink/></a>}
   <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(url);set('已複製店家連結')}catch{set('請手動複製下方連結')}}}><Copy/>{copied||'複製連結'}</button></div>}
  {url&&(offline||copied.startsWith('請'))&&<input readOnly aria-label="已保存的店家網址" value={url} onFocus={e=>e.target.select()}/>}
  <small>{offline?'外部網頁需要網路，連線後再查閱。':'營業時間與空位請至店家頁確認。'}</small>
 </div>
}

export function Dining({item,patch,rows,label,submit,busy,offline,see,returnMap,start}:{
 item:Row,patch:Change,rows:Row[],label:string,submit:(e:FormEvent)=>void,busy:boolean,offline:boolean,see:(x:Row)=>void,returnMap?:{current:(()=>boolean)|null},start?:Row
}){
 const [area,choose]=useState(()=>suggestArea(label,rows.filter(x=>x.day===item.day&&['event','meal'].includes(x.kind))))
 const [tab,setTab]=useState(0)
 const saved=[...savedRestaurants(rows),...rows.filter(r=>foodRow(r)&&!r.removed&&!r.skipped&&!r.done&&!r.tabelog)]
 const anchored=item.lat!=null&&item.lng!=null
 const dirty=!!(item.title||item.tabelog||item.foodMemo||item.seatNote||anchored)
 function switchTab(i:number){
  setTab(i)
  requestAnimationFrame(()=>document.querySelector('dialog[open]:has(.foodExplorer)')?.scrollTo({top:0}))
 }
 const link=restaurantURL(item.tabelog)
 const duplicate=rows.find(x=>!x.done&&!x.removed&&!x.skipped&&(x.kind==='idea'||x.day===item.day&&['meal','event'].includes(x.kind))&&((!!link&&restaurantKey(x.tabelog)===restaurantKey(link))||(anchored&&item.lat===x.lat&&item.lng===x.lng&&x.title===item.title)))
 const occupied=item.kind==='meal'&&!!slot(rows,item.day,item.slot!)
 return <section className="foodExplorer">
  <h2><Utensils/>找餐廳</h2>
  <p>1/{14+item.day} · {label}</p>
  <div className="foodTabs">{['餐廳地圖',anchored?'加入手帳':'Tabelog','已收錄 '+saved.length].map((str,i)=><button key={i} type="button" aria-pressed={tab===i} onClick={()=>switchTab(i)}>{str}</button>)}</div>
  <div hidden={tab!==0}>
   <FoodMap rows={rows} day={item.day} area={area} changeArea={choose} offline={offline} visible={tab===0} returnMap={returnMap} hasDraft={dirty} start={start}
    take={x=>{patch({title:x.name,lat:x.xy[0],lng:x.xy[1],place:x.name});switchTab(1)}} see={see}/>
  </div>
  <div hidden={tab!==1}>
  <form className="foodSheet" onSubmit={submit}>
  {!anchored&&<details className="extraFood"><summary>去 Tabelog 官網依地區及料理找店（另開）</summary><Browse area={area} choose={choose} offline={offline}/></details>}
  {anchored&&<div className="pickedSpot"><MapPin/>已帶入店家位置 · OpenStreetMap</div>}
  {offline&&<small>目前未連線，可先暫存連結，上網後再查看店家。</small>}
  <div className="foodImport">
   <h3>{anchored?'安排這家店':'貼上 Tabelog 店家資訊'}</h3>
   <StoreInput item={item} patch={patch} required={!anchored} offline={offline}/>
   <label>店名或分店名稱<input required value={item.title} maxLength={80} onChange={e=>patch({title:e.target.value})} placeholder="例如　新宿站東口店"/></label>
   <RecordEditor item={item} patch={patch}/>
   <div className="foodTargets">{['提案投票',...mealTitles].map((name,i)=>{
    const existing=i>0?slot(rows,item.day,i-1):undefined
    return <button key={name} type="button" disabled={!!existing} aria-pressed={i===0?item.kind==='idea':item.kind==='meal'&&item.slot===i-1}
     onClick={()=>patch(i===0?{kind:'idea',state:'待討論',slot:undefined,cur:undefined}:{kind:'meal',state:'討論中',slot:i-1,cur:'JPY'})}>
     {name}{existing&&<small>已安排</small>}</button>
   })}</div>
   {occupied&&<small role="alert">這一餐剛有安排，請改選其他餐次。</small>}
   {duplicate&&<small role="alert">「{duplicate.title}」{duplicate.kind==='idea'?'已有提案，可到提案討論投票或採納。':'已在當日行程。'}</small>}
   <button type="submit" className="primary" disabled={busy||(!link&&!anchored)||!item.title.trim()||occupied||!!duplicate}>{busy?'儲存中…':item.kind==='idea'?'加入提案討論':'加入 1/'+(14+item.day)+' '+mealTitles[item.slot!]}</button>
   <small>只會儲存到三人手帳，不會向店家訂位。</small>
  </div>
  </form></div>
  <div hidden={tab!==2}>
   <div className="foodSaved">
    {dirty&&<small>編輯中的餐廳仍保留在上個分頁，儲存後可查看其他店家。</small>}
    {!saved.length&&<p>地圖選店加入提案或三餐後，就能從這裡查看食記和空位紀錄。</p>}
   {saved.map(x=><div key={x.id}>
    <button type="button" disabled={dirty} onClick={()=>see(x)}>{x.title}<small>1/{14+x.day} · {x.kind==='idea'?'提案':x.kind==='meal'?mealTitles[x.slot!]:'行程'}{!locate(x)?' · 待定位':''}{x.tScore?' · 手動 ★ '+x.tScore.toFixed(2):''}</small></button>
    <ChevronRight/>
   </div>)}
   </div>
  </div>
 </section>
}
