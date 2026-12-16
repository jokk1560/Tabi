import {env} from 'cloudflare:workers'
export const dynamic='force-dynamic'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function handle(req:Request){
 const user=req.headers.get('oai-authenticated-user-id')
 if(!user||new URL(req.url).searchParams.has('share'))return reply({},403)
 const db=env.DB
 const row=await db.prepare('SELECT content FROM journal WHERE id=1').first<{content:string}>()
 const seat=row?JSON.parse(row.content).users.indexOf(user):-1
 if(seat<0||seat>2)return reply({},403)
 await db.prepare("CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, seat INTEGER, area TEXT, body TEXT, created INTEGER, phase TEXT DEFAULT '待轉交', UNIQUE(area,body))").run()
 if(req.method==='POST'){
  if(req.headers.get('content-type')!=='application/json'||req.headers.get('sec-fetch-site')==='cross-site')return reply({},403)
  const data=await req.json().catch(()=>null) as any
  const body=typeof data?.body==='string'?data.body.trim().replace(/\s+/g,' '):''
  if(!body||body.length>500||!['每日行程','提案討論','旅行分帳','行前待辦','其他'].includes(data?.area))return reply({},400)
  const result=await db.prepare('INSERT OR IGNORE INTO feedback(id,seat,area,body,created) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),seat,data.area,body,Date.now()).run()
  return reply({duplicate:!result.meta.changes})
 }
 return reply((await db.prepare('SELECT * FROM feedback ORDER BY created DESC LIMIT 40').all()).results)
}
export const GET=handle
export const POST=handle
