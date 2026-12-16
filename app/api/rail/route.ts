import names from '../../toeiNames.json'
export const dynamic='force-dynamic'
const source='https://api-public.odpt.org/api/v4/odpt:'
const title=(s:string)=>(names as Record<string,string>)[String(s).replace('odpt.Station:','')]||''
async function data(k:string){
 try{
 const r=await fetch(source+k+'?odpt:operator=odpt.Operator:Toei',{signal:AbortSignal.timeout(8000)})
 if(!r.ok)return []
 const a=await r.json() as Record<string,any>[]
 return a.filter(x=>{const age=Date.now()-Date.parse(x['dc:date']);return age>=-30000&&age<(k==='Train'?120000:300000)&&(!x['dct:valid']||Date.parse(x['dct:valid'])>Date.now())})
 }catch{return []}
}
export async function GET(){
 const [positions,info]=await Promise.all([data('Train'),data('TrainInformation')])
 return Response.json({trains:positions.map(x=>({line:x['odpt:railway'],number:x['odpt:trainNumber'],at:x['dc:date'],from:title(x['odpt:fromStation']),to:title(x['odpt:toStation']),delay:x['odpt:delay']})),info:info.map(x=>({line:x['odpt:railway'],text:x['odpt:trainInformationText']?.ja,at:x['dc:date']}))},{headers:{'Cache-Control':'private, max-age=20'}})
}
