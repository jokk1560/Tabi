// Cache the offline rail planner and app shell. Keep trip records out of Cache Storage.
const CACHE='tabi-rail-20261214-v8',SHELL_CACHE='tabi-shell-v24',FALLBACK='/tokyo-rail.html'

// Warm the production shell on the first visit. No API or share responses.
const staticFile=u=>u.origin===self.location.origin&&
 /^\/(?:assets|_next\/static|_vinext|static)\//.test(u.pathname)&&/\.(?:css|m?js|woff2?)$/.test(u.pathname)
async function warm(extra=[]){
 const cache=await caches.open(SHELL_CACHE)
 const res=await fetch('/',{cache:'no-cache',credentials:'include'})
 if(!res.ok||res.redirected||!res.headers.get('content-type')?.includes('text/html'))throw Error()
 const body=await res.clone().text()
 if(!body.includes('旅伴手帳')||!body.includes('<script'))throw Error()
 const refs=[...body.matchAll(/(?:src|href)=["']([^"'<>]+)["']/gi)].map(m=>m[1].replaceAll('&amp;','&'))
 const files=[...new Set([...refs,...extra].map(v=>new URL(v,self.location.origin)).filter(staticFile).map(u=>u.href))]
 if(!files.some(v=>/\.m?js(\?|$)/.test(v)))throw Error()
 await Promise.all(files.map(async file=>{
  if(await cache.match(file))return
  const asset=await fetch(file,{credentials:'include'})
  if(!asset.ok||asset.redirected||asset.headers.get('content-type')?.includes('text/html'))throw Error()
  await cache.put(file,asset)
 }))
 await cache.put('/',res)
}
self.addEventListener('message',e=>{
 if(e.data?.type!=='tabi-warm'||!Array.isArray(e.data.assets))return
 e.waitUntil(warm(e.data.assets.slice(0,140)).catch(()=>{}))
})

self.addEventListener('install',event=>event.waitUntil((async()=>{
 const res=await fetch(FALLBACK,{credentials:'include',cache:'reload'})
 if(!res.ok||res.redirected||!(await res.clone().text()).includes('id="subway"'))throw Error('No subway sheet')
 await (await caches.open(CACHE)).put(FALLBACK,res)
 await warm().catch(()=>{})
 await self.skipWaiting()
})()))

self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keep=new Set([CACHE,SHELL_CACHE])
 for(const id of await caches.keys())if((id.startsWith('tabi-rail-')||id.startsWith('tabi-shell-')||id.startsWith('tabi-reader-'))&&!keep.has(id))await caches.delete(id)
 await self.clients.claim()
})()))

self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url)
 if(u.origin!==location.origin||r.method!=='GET')return
 if(u.pathname.startsWith('/api/')||u.pathname.startsWith('/@')||u.pathname.startsWith('/node_modules/')||u.pathname.startsWith('/app/')||u.pathname.startsWith('/scripts/'))return

 // Static shell JS/CSS/images/manifest
 if(staticFile(u)||u.pathname.startsWith('/rail18/')||u.pathname.startsWith('/_next/static/')||u.pathname.startsWith('/assets/')||/\.(?:png|svg|css|js|webmanifest)$/.test(u.pathname)){
  event.respondWith((async()=>{
   const hit=await (await caches.open(SHELL_CACHE)).match(r)
   if(hit)return hit
   const res=await fetch(r)
   if(res.ok&&!res.redirected)await (await caches.open(SHELL_CACHE)).put(r,res.clone()).catch(()=>{})
   return res
  })().catch(async()=>await caches.match(r)||Response.error()))
  return
 }

 // Root navigation (/, /?home=1, /?tool=metro, /?tool=expense): network-first, fallback to cached shell or offline tool page.
 if(r.mode==='navigate'&&u.pathname==='/'){
  event.respondWith((async()=>{
   try{
    const res=await fetch(r)
    const ct=res.headers.get('content-type')||''
    if(!u.searchParams.has('share')&&res.ok&&!res.redirected&&ct.includes('text/html')){
     await (await caches.open(SHELL_CACHE)).put('/',res.clone()).catch(()=>{})
    }
    return res
   }catch{
    return (await caches.match('/'))||(await caches.match(FALLBACK))||Response.error()
   }
  })())
 }
})
