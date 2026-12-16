import type {Row} from './model'
import {locate} from './geo'
import {checkItems} from './focus'

// These lists drive both the four totals and the rows shown by each shortcut.
export const needsLocation=(x:Row)=>!x.removed&&!x.skipped&&(x.kind==='event'||x.kind==='meal')&&
 (x.cat!=='交通'||!!x.place?.trim())&&!locate(x)
export function tripStatus(rows:Row[]){
 const active=rows.filter(x=>!x.removed)
 const checks=checkItems(active)
 return {
  reservations:checks.filter(x=>x.kind==='event'),
  bills:active.filter(x=>x.kind==='expense'&&x.cur==='JPY'&&(x.amount||0)>0&&!x.twd).sort((a,b)=>(a.date||'').localeCompare(b.date||'')),
  locations:active.filter(needsLocation)
    .sort((a,b)=>a.day-b.day||(a.time||'99').localeCompare(b.time||'99')),
  tasks:checks.filter(x=>x.kind==='task')
 }
}

export type UndoChange={rev:number,seat:number,rows:Row[],action:'order'|'delay'|'skip',label:string}
export function undoChange(before:Row[],sent:Row[],after:Row[],rev:number,seat:number,action:UndoChange['action']):UndoChange|undefined{
 const rows:Row[]=[]
 for(const item of sent){
  const prev=before.find(x=>x.id===item.id)
  const saved=after.find(x=>x.id===item.id)
  if(!prev||!saved||prev.removed||saved.removed||prev.v!==item.v||saved.v!==item.v+1||
   !['event','meal'].includes(item.kind)||item.kind!==prev.kind||saved.by!==seat)return
  // Restore only the fields affected by the action, using the acknowledged row version.
  if(action==='skip')rows.push({...saved,skipped:!!prev.skipped})
  else if(action==='order')rows.push({...saved,rank:prev.rank})
  else rows.push({...saved,time:prev.time,endTime:prev.endTime,endsNextDay:prev.endsNextDay})
 }
 if(!rows.length)return
 const label=action==='skip'?(sent[0].skipped?'已略過':'已恢復')+'「'+sent[0].title+'」':
  '1/'+(sent[0].day+14)+(action==='order'?' 已調整行程順序':' 已調整 '+rows.length+' 個時段')
 return {rev,seat,rows,action,label}
}
export function canUndo(change:UndoChange,rev:number,me:number,all:Row[]){
 return change.seat===me&&change.rev===rev&&change.rows.every(x=>all.some(y=>y.id===x.id&&!y.removed&&x.v===y.v))
}
