const j=require('jiti').createJiti(__filename)
const {connections,clock,weekend,runs}=j('../app/railClock.ts')
const {findRoute,lines,allNames,estimateRoute}=j('../app/transit.ts')
const tables={},day=Date.UTC(2027,0,14)/60000
for(const stops of lines){const line=stops[0].line;tables[line]=require('../public/rail18/'+(line==='m'?'branch':line)+'.json')}
const {compare,modes,shareTrain}=j('../app/compare.ts')
const {routeCandidates,bracket}=j('../app/transit.ts')
const {lastStatus,businessDay,transfersOf}=j('../app/railClock.ts')
{
 let seed=3426
 const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n)
 let cnt={tests:0,paths:0,scheduled:0,same:0,following:0,errors:0,badOrder:0,complex:0,unreachable:0},msgs=[]
 function fail(...args){cnt.errors++;if(msgs.length<6)msgs.push(args)}
 for(let i=0;i<240;i++){
  const from=allNames[rand(allNames.length)],to=allNames[rand(allNames.length)];if(from===to)continue
  const at=day+[0,1440*2,1440*4][rand(3)]+[rand(1440),1380+rand(60),rand(150),rand(100)+420][i%4],buf=rand(16),change=[3,5,10,15][rand(4)]
  cnt.tests++;
  const paths=routeCandidates(from,to)
  if(!paths.length){fail('no paths',from,to);continue}
  const cs=compare(paths,tables,at,buf,change)
  const sample=paths.map(legs=>{
   cnt.paths++;
   const est=estimateRoute(legs)
   const key=legs.map(x=>x.from.name+'('+x.from.line+')'+x.to.name).join('/')
   if(!legs.every((x,k)=>x.from.name===(legs[k-1]?.to.name||from))||legs.at(-1).to.name!==to)fail('leg',from,to,key)
   if(!Number.isFinite(est.icMin)||est.icMin<0||!est.stops&&est.icMin!==0||est.stops&&est.icMin<178)fail('fare',from,to,key)
   if(!est.stops)return {fast:at+9,cheap:0,few:0,next:false}
   if(est.complex)cnt.complex++;
   const board=connections(legs,tables,at,buf,change)
   if(board.following)cnt.following++
   if(!board.options.length){cnt.unreachable++;fail('no scheduled trains',from,to,key);return {fast:Infinity,cheap:Infinity,few:Infinity,next:true}}
   cnt.scheduled++
   for(const path of [...board.options,board.fastest,board.fewest]){
    if(path[0].start<at+buf+(legs[0].walk?9:0))fail('buffer',key)
    if(path.length!==board.parts.length)fail('parts length',key)
    for(let k=0;k<path.length;k++){
     const t=path[k],l=board.parts[k].l
     if(k&&!t.through&&t.start<path[k-1].end+board.parts[k].walk)fail('short transfer',key,k)
     if(t.through&&(path[k-1].number!==t.number||path[k-1].dest!==t.dest||t.start<path[k-1].end||t.start>path[k-1].end+2))fail('invalid through',key,k)
     if(t.stops.at(-1)!==l.to.name||!t.stops.every(n=>l.via.some(v=>v.name===n)))fail('wrong dir',key,k,t.stops)
    }
   }
   let last=Infinity
   for(let k=board.parts.length-1;k>=0;k--){
    const {times}=board.parts[k]
    const valid=times.filter(t=>t.end<=last)
    if(!valid.length){last=-Infinity;break}
    last=valid.at(-1).start-(k===0?0:board.parts[k].walk)
   }
   if((board.final?.[0].start??-Infinity)<last)fail('last missed',key)
   let soon=at+buf
   for(const {times,tomorrow,walk} of board.parts){
    soon=Math.min(...(board.following?tomorrow:times).filter(t=>t.start>=soon+walk).map(t=>t.end))
   }
   if(board.fastest.at(-1).end>soon)fail('later train missed',key)
   return {fast:board.fastest.at(-1).end+board.tail,cheap:est.complex?Infinity:est.icMin,few:transfersOf(board.fewest),next:board.following}
  })
  const eligible=sample.some(x=>!x.next)?sample.filter(x=>!x.next):sample
  if(cs[1].transfers!==Math.min(...eligible.map(x=>x.few))||cs[2].end!==Math.min(...eligible.map(x=>x.fast))||(cs[3].est.complex?Infinity:cs[3].est.icMin)!==Math.min(...eligible.map(x=>x.cheap)))fail('sort',from,to,eligible)
  if(new Set(cs.map(o=>o.signature)).size===1)cnt.same++
  for(const x of cs){
    if(x.path&&shareTrain(x.legs,x.board,x.path,buf).includes('¥'))fail('share',from,to);
  }
 }
 if(cnt.errors)throw new Error(JSON.stringify(msgs))
 console.log('PASS sample',cnt.tests,'queries',cnt.paths,'candidates',cnt.following,'next service')
}
