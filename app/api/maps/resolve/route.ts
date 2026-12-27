import {resolveMapsShortLink} from '../../../mapsResolve'
export const dynamic='force-dynamic'
const send=(obj:unknown,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(req:Request){
 const user=req.headers.get('oai-authenticated-user-id')||(process.env.NODE_ENV==='development'?'preview':'')
 if(!user)return send({error:'請先登入旅伴帳號'},401)
 if(!req.headers.get('content-type')?.startsWith('application/json')||req.headers.get('sec-fetch-site')==='cross-site')return send({},403)
 const body=await req.json().catch(()=>null) as {url?:unknown}|null
 const url=typeof body?.url==='string'?body.url.trim():''
 if(!url||url.length>2000)return send({error:'連結格式不正確'},400)
 try{
  return send({url:await resolveMapsShortLink(url)})
 }catch{
  return send({error:'無法解析此 Google 地圖連結'},400)
 }
}
