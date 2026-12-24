import {useEffect,useState} from 'react'
import {fetchFx,fxStale,readFxCache,writeFxCache,type FxQuote} from './fx'

// Live JPY->TWD quote for expense entry. Starts from the cached quote so the
// form works instantly and offline; refreshes in the background when the
// cache is missing or older than 12 hours. Returns null until either a cache
// or a fetch lands, in which case callers use fallbackFx().
export function useAutoFx(enabled:boolean):FxQuote|null{
 const [quote,setQuote]=useState<FxQuote|null>(null)
 useEffect(()=>{
  if(!enabled)return
  let live=true
  let cache:FxQuote|null=null
  try{cache=readFxCache(localStorage)}catch{/* storage unavailable */}
  if(cache)setQuote(cache)
  if(cache&&!fxStale(cache))return
  fetchFx().then(fresh=>{
   if(!live||!fresh)return
   setQuote(fresh)
   writeFxCache(localStorage,fresh)
  })
  return ()=>{live=false}
 },[enabled])
 return quote
}
