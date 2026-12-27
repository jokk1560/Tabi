export const places=["抵達東京","東京市區","鎌倉・江之島","東京市區","前往河口湖","富士山周邊","返回東京","回到臺灣"]
export const days=["四","五","六","日","一","二","三","四"]
export const cats=["交通","景點","餐飲","住宿","購物","攝影","其他"]
export const states=["已定案","已訂待核","暫定","待討論"]
export const ids=[0,1,2]
export type SeatInfo={index:number,name:string,occupied:boolean}
export type Row={id:string,kind:string,title:string,day:number,v:number,note?:string,tabelog?:string,tScore?:number,scoredAt?:number,foodMemo?:string,seatNote?:import('./foodRecords').SeatNote,lat?:number,lng?:number,slot?:number,backup?:string,cat?:string,time?:string,endTime?:string,endsNextDay?:boolean,state?:string,place?:string,fromPlace?:string,fromLat?:number,fromLng?:number,member?:number,due?:string,missing?:string,parent?:string,done?:boolean,amount?:number,twd?:number,rate?:string,cur?:string,parts?:number[],shares?:number[],date?:string,skipped?:boolean,removed?:boolean,photoData?:string,photoBytes?:number,photoW?:number,photoH?:number,favorite?:boolean,rank?:number,legMin?:number,legFrom?:string,seq?:number,when?:number,by?:number}
export type Book={actor?:string,ack?:string,rows:Row[],rev:number,me:number,log:{at:number,by:number,label:string}[],unclaimed?:boolean,seats?:SeatInfo[],full?:boolean,readOnly?:boolean,shareMode?:boolean,shareEnabled?:boolean,shareToken?:string,shareInvalid?:boolean}
export const row=(kind:string,id:string,title:string,day=0,rest:Partial<Row>={}):Row=>({kind,id,title,day,v:0,...rest})
export function seed():Row[]{
 const rows=ids.map(i=>row('member','m'+i,['小晴','小海','阿佑'][i],0,{member:i}))
 function add(day:number,title:string,cat:string,time:string,endTime:string,info:Partial<Row>={}){
  rows.push(row('event','e'+rows.length,title,day,{cat,time,endTime,state:'暫定',...info}))
 }
 add(0,'機場快線','交通','12:00','13:00',{state:'已定案'})
 add(0,'寄放行李','住宿','14:00','14:30',{state:'已定案',place:'新宿駅'})
 rows.push(row('meal','breakfast','巷口咖啡店',1,{slot:0,time:'08:00',endTime:'08:40',cat:'餐飲',cur:'JPY',state:'討論中',member:0,place:'浅草駅'}))
 add(1,'淺草寺散步','景點','09:00','10:00',{place:'浅草寺',backup:'美術館',note:'從雷門出發。'})
 add(1,'老街拍照','攝影','10:20','11:10',{place:'仲見世通り',lat:35.71246,lng:139.79647})
 add(1,'午餐預約','餐飲','11:50','12:50',{state:'已訂待核',member:1,due:'2027-01-15',missing:'確認三人訂位時間'})
 add(1,'上野散步','景點','14:00','15:00',{place:'上野駅'})
 add(1,'晚上自由活動','購物','','',{state:'待討論'})
 add(2,'海邊散步','景點','10:00','11:30',{place:'江の島'})
 add(2,'鎌倉老街','景點','14:00','15:15',{place:'鎌倉駅'})
 add(3,'澀谷逛街','購物','14:00','17:30',{place:'渋谷駅'})
 add(4,'湖邊旅館入住','住宿','15:00','15:30',{state:'已訂待核',due:'2027-01-14',missing:'確認行李寄放'})
 add(5,'湖畔拍攝','攝影','08:00','09:30',{place:'大石公園',backup:'雨天到室內咖啡館'})
 add(6,'回到東京','交通','11:00','13:00',{place:'東京駅'})
 add(7,'回程航班','交通','18:00','21:00',{state:'已訂待核',due:'2027-01-19',member:0,missing:'確認航廈及行李額度'})
 rows.push(row('task','t1','確認租車文件',0,{cat:'優先核對',member:0,due:'2027-01-14'}),row('task','t2','準備保暖衣物',0,{cat:'行前準備',member:2}),row('task','t3','選擇聚餐餐廳',0,{cat:'行程決策'}))
 rows.push(row('idea','demo1','雨天改逛美術館',1,{cat:'景點',state:'待討論',note:'午餐後改去室內。'}),row('idea','demo2','去海邊看夕陽',2,{cat:'攝影',state:'暫定'}))
 rows.push(row('expense','testyen','三人晚餐',0,{date:'2027-01-14',amount:9000,cur:'JPY',cat:'餐飲',shares:[0,1,2],member:0}),row('expense','testtwd','三人門票',1,{date:'2027-01-15',amount:600,twd:600,cur:'TWD',cat:'景點',shares:[0,1,2],member:1}))
 return rows
}
export function validParts(x:Row,amount=x.twd){
 return !x.parts||(x.kind==='expense'&&!!amount&&x.parts.length===3&&x.parts.every((v,i)=>Number.isSafeInteger(v)&&v>=0&&!!x.shares?.includes(i)===(v>0))&&x.parts.reduce((a,b)=>a+b,0)===amount)
}
export function shares(x:Row,amount=x.twd!){
 if(x.parts&&validParts(x,amount))return [...x.parts]
 const parts=[...(x.shares??[])].sort((a,b)=>Number(a===x.member)-Number(b===x.member)||a-b)
 return ids.map(i=>parts.includes(i)?Math.floor(amount/parts.length)+Number(parts.indexOf(i)<amount%parts.length):0)
}
export function ledger(rows:Row[]){
 const paid=[0,0,0],cost=[0,0,0],net=[0,0,0]
 let total=0,pendingTwdCount=0,pendingJpyTotal=0
 for(const x of rows){
 if(x.removed||!['expense','transfer'].includes(x.kind))continue
 if(x.kind==='expense'&&(!x.twd||x.twd<=0)){
  pendingTwdCount++
  if(x.cur==='JPY'&&x.amount)pendingJpyTotal+=x.amount
  continue
 }
 let a=x.member!,n=x.twd!
 net[a]+=n
 if(x.kind==='transfer'){net[x.shares![0]]-=n;continue}
 paid[a]+=n;total+=n
 shares(x).forEach((v,i)=>{cost[i]+=v;net[i]-=v})
 }
 const balance=[...net],pay:{a:number,b:number,n:number}[]=[]
 for(const a of ids)for(const b of ids)if(balance[a]<0&&balance[b]>0){
 const n=Math.min(-balance[a],balance[b]);pay.push({a,b,n});balance[a]+=n;balance[b]-=n}
 return {total,paid,cost,net,pay,pendingTwdCount,pendingJpyTotal}
}
export function convert(amount:number,rate:string){
 const [a,b=""]=rate.split(".");const scale=10**b.length
 return Math.round(amount*Number(a+b)/scale)
}

export function fixed(r:Row){
 return ['交通','住宿'].includes(r.cat||'')||['已定案','已訂待核','已訂位','已決定'].includes(r.state||'')||
 /已訂|已預約|已購票|預約制|航班|班機|搭機|末班|還車|取車|入住|退房/.test(r.title+' '+(r.note||''))
}
