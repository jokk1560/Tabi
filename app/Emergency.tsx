import {useState} from 'react'
import {Phone,ShieldCheck,MapPin,Pencil,FileCheck2} from 'lucide-react'
import type {Row} from './model'
import {LocalFiles} from './Extras'
const fields=[
 ['hotel','住宿名稱與日文地址','可分行填寫多間住宿、日期及地址'],
 ['policy','旅平險與保單號碼','保險公司、保單末碼與理賠注意事項'],
 ['phone','海外救援電話','含國碼，如 +886…'],
 ['booking','訂位與取票代碼','日期、預約名稱、確認碼或取票方式']
] as const
type Card=Partial<Record<(typeof fields)[number][0],string>>
function read(key:string):{data:Card,problem:string}{
 try{
  const data=JSON.parse(localStorage.getItem(key)||'{}')
  if(!data||fields.some(([k])=>k in data&&typeof data[k]!=='string'))throw Error()
  return {data,problem:''}
 }catch{return {data:{},problem:'本機資料讀取失敗，請檢查瀏覽器儲存設定。'}}
}
function Call({number,title}:{number:string,title:string}){
 return <a href={'tel:'+number.replace(/[^+0-9]/g,'')}><Phone/><span>{title}<b>{number}</b></span></a>
}
export function Emergency({owner,hotels,dirty}:{owner:string,hotels:Row[],dirty:(v:boolean)=>void}){
 const [driver,display]=useState(false),[revealed,reveal]=useState(false)
 const key='tabi27-sos-v1-'+owner
 const [initial]=useState(()=>read(key))
 const [data,set]=useState<Card>(initial.data),[edit,toggle]=useState(false),[draft,change]=useState(data),[status,tell]=useState('')
 function update(k:keyof Card,v:string){
  const a={...draft,[k]:v};change(a);dirty(fields.some(([name])=>(a[name]||'')!==(data[name]||'')))
 }
 if(driver)return <section className="driver23"><h2 lang="ja">ここまでお願いします。</h2><p lang="ja">{data.hotel}</p><button className="primary" onClick={()=>display(false)}>返回急用卡</button></section>
 return <section className="emerg23">
  <h2><ShieldCheck/>日本急用卡</h2>
  {data.hotel&&!edit&&<button className="primary" onClick={()=>display(true)}><MapPin/>只顯示住宿地址給司機</button>}
  <div className="calls23"><Call number="110" title="警察"/><Call number="119" title="消防・救護"/></div>
  <small>日本境內撥號，通話需要電信訊號。急救時可出示下方文字。</small>
  <div className="ja23" lang="ja">救急車を呼んでください。<small lang="zh-TW">請幫我叫救護車。</small></div>
  <h3>台北駐日經濟文化代表處</h3><small>限國人重大急難，在日本境內直撥。</small>
  <div className="calls23 consular"><Call title="急難專線" number="080-1009-7179"/><Call title="備用專線" number="080-1009-7436"/></div>
  <div className="heading"><h3><MapPin/>我的資料</h3>{!edit&&!initial.problem&&<button className="outline" onClick={()=>{toggle(true);tell('')}}><Pencil/>{Object.values(data).some(Boolean)?'編輯資料':'填寫資料'}</button>}</div>
  <small>只保存在這台裝置的瀏覽器，不會同步給旅伴。共用裝置請勿填敏感資料，清除網站資料後會失去本機內容。</small>
  {initial.problem&&<p role="alert">{initial.problem}</p>}
  {status&&<p role="status">{status}</p>}
  {edit?<form className="editform" onSubmit={e=>{
   e.preventDefault()
   try{localStorage.setItem(key,JSON.stringify(draft));set(draft);dirty(false);toggle(false);tell('已儲存在本機，可離線查看。')}
   catch{tell('儲存失敗，請保留此畫面並檢查本機空間。')}
  }}>
  {fields.map(([k,label,placeholder])=><label key={k}>{label}{k==='phone'?<input type="tel" maxLength={40} value={draft[k]||''} placeholder={placeholder} onChange={e=>update(k,e.target.value)}/>:<textarea rows={3} maxLength={1400} value={draft[k]||''} placeholder={placeholder} onChange={e=>update(k,e.target.value)}/>}</label>)}
  <button type="submit" className="primary">儲存至本機</button>
  </form>:<dl>{(data.policy||data.booking)&&<button className="ink" type="button" onClick={()=>reveal(!revealed)}>{revealed?'隱藏':'顯示'}保單與訂位碼</button>}{fields.map(([k,label])=><div key={k}><dt>{label}</dt><dd>{(k==='policy'||k==='booking')&&data[k]&&!revealed?'••••••':k==='phone'&&/^\+?[0-9 -]{5,35}$/.test(data[k]||'')?<Call title="海外救援" number={data[k]!}/>:data[k]||'尚未填寫'}</dd></div>)}</dl>}
  {!!hotels.length&&<details><summary>行程中的住宿資料 · 請核對訂單</summary>{hotels.map(x=><p key={x.id}>1/{14+x.day}　{x.title}<br/>{x.place||'地址未填'}</p>)}</details>}
  <h3><FileCheck2/>訂位 QR 碼與憑證</h3><LocalFiles owner={'sos-'+owner}/>
  <small>電話來源　<a href="https://www.japan.travel/en/plan/hotline/" target="_blank" rel="noreferrer">日本政府觀光局</a>　<a href="https://www.boca.gov.tw/sp-foof-countrycp-03-29-77969-03-1.html" target="_blank" rel="noreferrer">外交部領事事務局</a></small>
 </section>
}
