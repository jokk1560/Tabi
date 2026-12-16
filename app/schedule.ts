import type {Row} from './model'

type Times=Pick<Row,'time'|'endTime'|'endsNextDay'>
export function timeLabel({time,endTime,endsNextDay}:Times){
 if(!time)return ''
 return endTime ? time+'–'+(endsNextDay?'隔日 ':'')+endTime : time
}

export function timeError({time,endTime,endsNextDay}:Times){
 if(endTime&&!time)return '請填寫開始時間。'
 if(endsNextDay&&!endTime)return '請填寫隔日的結束時間。'
 if(time&&endTime&&!endsNextDay&&endTime<=time)return '結束時間需晚於開始時間。若行程跨午夜，請勾選「隔日結束」。'
 return ''
}

function minutes(time:string){
 const [hour,minute]=time.split(':').map(Number)
 return hour*60+minute
}

// A start without an end occupies its starting minute. Adjacent ranges may touch.
export function overlappingRows(rows:Row[],day:number){
 const dayStart=day*1440,dayEnd=dayStart+1440
 const ranges=rows.flatMap(row=>{
  if(row.removed||row.skipped||!['event','meal'].includes(row.kind)||!row.time)return []
  const start=row.day*1440+minutes(row.time)
  const end=row.endTime?(row.day+(row.endsNextDay?1:0))*1440+minutes(row.endTime):start+1
  if(start>=dayEnd||end<=dayStart)return []
  return [{row,start,end}]
 }).sort((a,b)=>a.start-b.start)
 const marked=new Set<Row>()
 for(let i=0;i<ranges.length;i++){
  const current=ranges[i]
  for(let j=i+1;j<ranges.length&&ranges[j].start<current.end;j++){
   marked.add(current.row)
   marked.add(ranges[j].row)
  }
 }
 return [...marked]
}
