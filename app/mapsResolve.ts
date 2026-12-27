// Resolve Google Maps short links server-side without SSRF risk:
// manual redirects, HTTPS only, host allowlist checked on every hop.
export const MAPS_RESOLVE_HOSTS=new Set(['maps.app.goo.gl','goo.gl','www.google.com','maps.google.com'])
export function allowedMapsUrl(raw:string):URL|undefined{
 let u:URL
 try{u=new URL(raw)}catch{return undefined}
 if(u.protocol!=='https:'||!MAPS_RESOLVE_HOSTS.has(u.hostname))return undefined
 if(u.hostname==='goo.gl'&&!u.pathname.startsWith('/maps'))return undefined
 if(u.hostname==='www.google.com'&&!u.pathname.startsWith('/maps'))return undefined
 return u
}
type FetchFn=(url:string,init?:RequestInit)=>Promise<Response>
export async function resolveMapsShortLink(raw:string,fetchFn:FetchFn=fetch):Promise<string>{
 let current=allowedMapsUrl(raw)
 if(!current)throw new Error('forbidden')
 for(let hop=0;hop<=3;hop++){
  const res=await fetchFn(current.toString(),{redirect:'manual',signal:AbortSignal.timeout(5000),headers:{'user-agent':'Mozilla/5.0 Tabi'}})
  const loc=res.headers.get('location')
  if(res.status>=300&&res.status<400&&loc){
   if(hop===3)throw new Error('too-many-redirects')
   const next=allowedMapsUrl(new URL(loc,current).toString())
   if(!next)throw new Error('forbidden-redirect')
   current=next
   continue
  }
  return current.toString()
 }
 throw new Error('too-many-redirects')
}
