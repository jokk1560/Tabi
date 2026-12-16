import {createJiti} from 'jiti'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const j=createJiti(import.meta.url)
const {connections,clock,weekend,runs}=await j.import('../app/railClock.ts')
const {findRoute,lines}=await j.import('../app/transit.ts')
const tables={},day=Date.UTC(2027,0,14)/60000
let tested=0,fail=[]
for(const stops of lines){
 const line=stops[0].line
 tables[line]=JSON.parse(readFileSync('public/rail18/'+(line==='m'?'branch':line)+'.json'))
 for(const list of [stops,[...stops].reverse()]){
 for(let i=0;i<list.length-1;i++){
 const l={from:list[i],to:list[i+1],via:[list[i+1]]}
 for(const base of [day,day+2880]){
 const t=runs(l,tables,base)
 if(!t.length)fail.push([line,l.from.name,l.to.name])
 tested++
 }
 }}
}
console.log(tested,fail.slice(0,10),fail.length)
for(const [a,b] of [['新宿','東京'],['浅草','六本木'],['都庁前','新宿'],['方南町','銀座'],['浅草','押上']]){
 const legs=findRoute(a,b)
 const r=connections(legs,tables,day+510,3)
 console.log(a,b,r.options[0]?.map(t=>[clock(t.start),clock(t.end),t.dest]))
 assert(r.options.length===3&&r.options[0][0].start>=day+513)
}
assert(weekend(day-3*1440))
assert(!weekend(day))
assert(connections(findRoute('新宿','東京'),tables,day+120,0).options[0][0].start>day+180)
assert.equal(fail.length,0)
