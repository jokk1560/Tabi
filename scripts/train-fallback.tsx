import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Metro} from '../app/Metro'

function OfflineTools(){
 const params=new URLSearchParams(location.search)
 let initial=params.get('tool')||''
 if(!initial&&params.has('home')){try{initial=localStorage.getItem('tabi-start')||''}catch{}}
 const [tab,setTab]=useState<'metro'|'expense'>(initial==='expense'?'expense':'metro')
 return <div>
  <div className="seg" style={{marginBottom:'14px'}}>
   <button type="button" aria-pressed={tab==='metro'} onClick={()=>setTab('metro')}>離線地鐵</button>
   <button type="button" aria-pressed={tab==='expense'} onClick={()=>setTab('expense')}>離線記帳說明</button>
  </div>
  {tab==='metro'&&<Metro offline/>}
  {tab==='expense'&&<div className="phoneSheet">
   <h2>目前離線，尚未載入共用帳本</h2>
   <p className="advice">此裝置尚未於離線前同步過共用資料，無法建立待同步的記帳分攤。請在恢復連線後點「重新連線開啟手帳」，即可直接記帳或自動補送待同步紀錄。</p>
   <a className="primary wide" href="/?tool=expense">重新連線開啟記帳</a>
   <button type="button" className="outline wide" onClick={()=>setTab('metro')}>先查離線地鐵</button>
  </div>}
 </div>
}

createRoot(document.getElementById('subway')!).render(<OfflineTools/>)
