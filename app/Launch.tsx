"use client"
import {useState,useEffect} from "react"
import {TrainFront,Smartphone,SquarePlus,Check,Share,Copy,EllipsisVertical,Download} from 'lucide-react'
export type InstallPrompt=Event&{prompt:()=>Promise<void>,userChoice:Promise<{outcome:string}>}
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true
export function useLaunch(open:(tool:string)=>void){
 const [prompt,P]=useState<InstallPrompt|null>(null),[installed,I]=useState(false),[askPref,setAskPref]=useState(false)
 useEffect(()=>{
  const isStandalone=standalone()
  I(isStandalone)
  const hook=(e:Event)=>{e.preventDefault();P(e as InstallPrompt)}
  const done=()=>{P(null);I(true)}
  window.addEventListener('beforeinstallprompt',hook);window.addEventListener('appinstalled',done)
  if('serviceWorker' in navigator&&process.env.NODE_ENV==='production')navigator.serviceWorker.register('/tabi-sw.js',{scope:'/',updateViaCache:'none'})
   .then(()=>navigator.serviceWorker.ready).then(async registration=>{
    if(new URLSearchParams(location.search).has('share'))return
    const assets=performance.getEntriesByType('resource').map(x=>x.name).filter(url=>url.startsWith(location.origin+'/')&&/\.(?:css|m?js|woff2?)(?:[?]|$)/.test(url))
    const cache=await caches.open('tabi-shell-v23')
    if(await cache.match('/')&&(await Promise.all(assets.map(url=>cache.match(url)))).every(Boolean))return
    registration.active?.postMessage({type:'tabi-warm',assets})
   }).catch(()=>{})
  const params=new URLSearchParams(location.search)
  let dest=params.get('tool')
  let pref=''
  try{pref=localStorage.getItem('tabi-start')||'';if(pref==='photo'){localStorage.removeItem('tabi-start');pref=''}}catch{}
  if(!dest&&(isStandalone||params.has('home'))){
   dest=pref
   let asked=false
   try{asked=localStorage.getItem('tabi-start-asked')==='1'}catch{}
   if(!dest&&!asked)setAskPref(true)
  }
  if(dest&&['metro','expense'].includes(dest))open(dest)
  return ()=>{window.removeEventListener('beforeinstallprompt',hook);window.removeEventListener('appinstalled',done)}
 },[])
 const install=async()=>{if(prompt){try{await prompt.prompt();if((await prompt.userChoice).outcome==='accepted')I(true)}catch{}finally{P(null)}}}
 function savePref(v:string){
  try{localStorage.setItem('tabi-start',v);localStorage.setItem('tabi-start-asked','1')}catch{}
  setAskPref(false)
 }
 function dismissAskPref(){
  try{localStorage.setItem('tabi-start-asked','1')}catch{}
  setAskPref(false)
 }
 return {prompt,installed,install,askPref,savePref,dismissAskPref}
}
export function LaunchBar({open,installed}:{open:(tool:string)=>void,installed:boolean}){
 return <div className="quickTools" aria-label="隨身工具"><button onClick={()=>open('metro')}><TrainFront/>東京交通</button><button onClick={()=>open('install')}>{installed?<Smartphone/>:<SquarePlus/>}{installed?'啟動設定':'加到主畫面'}</button></div>
}
export function Install({prompt,installed,install}:ReturnType<typeof useLaunch>){
 const [system,A]=useState(0),[QR,Q]=useState(''),[saved,S]=useState(''),[warn,W]=useState(''),[copied,C]=useState(false)
 useEffect(()=>{
  A(/Android/i.test(navigator.userAgent)?1:0)
  try{S(localStorage.getItem('tabi-start')||'')}catch{}
  if(!matchMedia('(pointer: coarse)').matches)import('qrcode').then(async ({default:qr})=>Q(await qr.toDataURL(location.origin+'/',{width:300,margin:3,color:{dark:'#142e47',light:'#ffffff'}}))).catch(()=>{})
 },[])
 function set(v:string){try{localStorage.setItem('tabi-start',v);localStorage.setItem('tabi-start-asked','1');S(v);W('已儲存於這台裝置')}catch{W('請開啟裝置儲存權限。')}}
 async function copy(){try{await navigator.clipboard.writeText(location.origin+'/');C(true);setTimeout(()=>C(false),2000)}catch{window.prompt('複製網址',location.origin+'/')}}
 return <div className="phoneSheet installSheet"><div className="kicker"><Smartphone/> HOME SCREEN</div><h2>{installed?'啟動設定':'加到主畫面'}</h2>
 <div className="deviceHero"><img width="62" height="62" alt="" src="/tabi-180.png"/><div><strong>旅伴手帳</strong><div>東京・富士山</div></div>{installed&&<Check/>}</div>
 {QR&&!installed&&<div className="desktopQR"><img src={QR} width={144} height={144} alt="掃描開啟旅伴手帳"/><div><b>用手機掃描</b><p>登入有權限的帳號，再依下方步驟加入。掃碼不會取得新權限。</p></div></div>}
 {prompt&&!installed&&<button className="primary wide" onClick={install}><Download/>安裝旅伴手帳</button>}
 {!installed&&<><div className="seg fullseg">{['iPhone ／ iPad','Android'].map((s,i)=><button key={i} aria-pressed={system===i} onClick={()=>A(i)}>{s}</button>)}</div>
 {system?<ol><li>用 <b>Chrome</b> 開啟這個頁面。</li><li>點右上角 <EllipsisVertical/>，選「加到主畫面」或「安裝並建立捷徑」。</li><li>選「安裝」或「建立捷徑」，再確認加入。</li></ol>:<ol><li>用 <b>Safari</b> 開啟這個頁面。</li><li>點「分享」<Share/>，選「加入主畫面」。</li><li>若看到「打開為網頁 App」，請開啟後按「加入」。</li></ol>}
 <button className="outline wide" onClick={copy}>{copied?<Check/>:<Copy/>}{copied?'已複製網址':'複製手帳網址'}</button></>}
 <label className="prefill"><b>從主畫面啟動時</b><select value={saved} onChange={e=>set(e.target.value)}><option value="">開啟每日行程</option><option value="metro">直接查東京交通</option><option value="expense">直接記一筆</option></select></label>
 <small>{warn||'若主畫面 App 使用獨立儲存空間，請在加入後從「啟動設定」選擇。'}</small>
 </div>
}
export function LaunchPrefBanner({savePref,dismissAskPref}:{savePref:(v:string)=>void,dismissAskPref:()=>void}){
 return <div className="alert launchPref" role="region" aria-label="主畫面啟動設定">
  <div><b>設定主畫面預設入口</b><p>從主畫面開啟時，要直接進入哪個工具？（之後可隨時於「啟動設定」修改）</p></div>
  <div className="inline">
   <button type="button" className="outline" onClick={()=>savePref('')}>每日行程</button>
   <button type="button" className="outline" onClick={()=>savePref('metro')}>查地鐵</button>
   <button type="button" className="outline" onClick={()=>savePref('expense')}>記一筆</button>
   <button type="button" className="ink" onClick={dismissAskPref}>略過</button>
  </div>
 </div>
}
