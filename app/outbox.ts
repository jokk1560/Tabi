import {fixed,type Row,type Book} from './model'
export type Action={op:string,rows:Row[],baseRev?:number,purpose?:'order'|'restore',requires?:string[]}
export type Entry=Action&{owner:string,at:number,issue?:string}
export function identity(b:Book){
 return b.rev>0&&!b.readOnly&&!b.shareMode&&!b.unclaimed&&b.me>=0&&b.me<3&&b.actor?b.me+'-'+b.actor:''
}
export function canStage(a:Action,rows:Row[]){
 return !a.purpose&&a.baseRev===undefined&&a.rows.every(x=>{
  const old=rows.find(y=>y.id===x.id)
  if(x.removed||old?.removed||old?.skipped!==x.skipped)return false
  if(x.kind==='expense')return !old
  if(['event','meal'].includes(x.kind))return !fixed(x)&&!(old&&fixed(old))
  return ['task','idea','vote','comment'].includes(x.kind)
 })
}
const prefix='tabi27-outbox-v2-'
const key=(owner:string,op:string)=>prefix+owner+':'+op
export function readBox(s:Storage,owner:string):Entry[]{
 if(!owner)return []
 const records:Entry[]=[]
 for(let i=0;i<s.length;i++){
  const k=s.key(i)
  if(!k?.startsWith(key(owner,'')))continue
  const a=JSON.parse(s.getItem(k)||'null') as Entry
  if(!a||a.owner!==owner||k!==key(owner,a.op)||!a.rows?.length)throw Error('invalid record')
  records.push(a)
 }
 return records.sort((a,b)=>a.at-b.at||a.op.localeCompare(b.op))
}
export function stage(s:Storage,owner:string,a:Action,now=Date.now()){
 if(!owner)throw Error('missing seat')
 const list=readBox(s,owner)
 const duplicate=list.find(x=>x.op===a.op)
 if(duplicate)return duplicate
 const requires=list.filter(x=>!x.issue&&x.rows.some(y=>a.rows.some(z=>z.id===y.id||z.parent===y.id))).map(x=>x.op)
 const entry={...a,owner,at:Math.max(now,(list.at(-1)?.at||0)+1),requires}
 s.setItem(key(owner,a.op),JSON.stringify(entry))
 return entry
}
export function markIssue(s:Storage,a:Entry,issue:string){
 if(s.getItem(key(a.owner,a.op)))s.setItem(key(a.owner,a.op),JSON.stringify({...a,issue}))
}
export function confirm(s:Storage,a:Entry,b:Book){
 if(a.owner!==identity(b)||b.ack!==a.op||!b.rows)throw Error('missing confirmation')
 s.removeItem(key(a.owner,a.op))
}
export function preview(rows:Row[],list:Entry[]){
 if(!list.length)return rows
 const data=new Map(rows.map(x=>[x.id,x]))
 for(const a of list){
  if(a.issue||a.rows.some(x=>(data.get(x.id)?.v??0)!==x.v))continue
  for(const x of a.rows)data.set(x.id,{...x,v:x.v+1})
 }
 return Array.from(data.values())
}
