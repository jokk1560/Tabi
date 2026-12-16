import {useEffect} from 'react'
// One history entry for the whole sheet, including transitions between editors.
export function useSheetHistory(){
 useEffect(()=>{
  const tag=crypto.randomUUID()
  const sheet=()=>Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1)
  let back=false
  function update(){
   if(sheet()){
    if(history.state?.tabiSheet!==tag&&!back)history.pushState({...history.state,tabiSheet:tag},'')
   }else if(history.state?.tabiSheet===tag&&!back){
    back=true;history.back()
   }
  }
  function pop(){
   const d=sheet()
   if(back){back=false;update();return}
   if(!d)return
   if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close()
   requestAnimationFrame(update)
  }
  const observer=new MutationObserver(update)
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']})
  window.addEventListener('popstate',pop)
  update()
  return ()=>{window.removeEventListener('popstate',pop);observer.disconnect()}
 },[])
}
