"use client"
import {useState} from 'react'
import {lines,operatorOf} from './transit'

export function RailDirectory({target,onPick}:{target:string,onPick:(name:string)=>void}){
 const [operator,selectOperator]=useState<'metro'|'toei'>('metro')
 const [line,selectLine]=useState('G')
 const routes=lines.filter(route=>operatorOf(route[0].line)===operator)
 const stops=routes.find(route=>route[0].line===line)||routes[0]
 return <details className="railDirectory">
  <summary>按路線選站 <small>東京 Metro 9 線・都營 4 線</small></summary>
  <div className="seg">{(['metro','toei'] as const).map(op=><button key={op} type="button" aria-pressed={operator===op} onClick={()=>{selectOperator(op);selectLine(op==='metro'?'G':'A')}}>{op==='metro'?'東京 Metro':'都營地鐵'}</button>)}</div>
  <label>選擇路線<select value={stops[0].line} onChange={e=>selectLine(e.target.value)}>{routes.map(([s])=><option key={s.line} value={s.line}>{s.line==='m'?'Mb':s.line}　{s.title}</option>)}</select></label>
  <label>{target}<select value="" onChange={e=>{if(e.target.value)onPick(e.target.value)}}><option value="">依行車順序選站</option>{stops.map(s=><option key={s.idx} value={s.name}>{s.code}　{s.name}</option>)}</select></label>
 </details>
}
