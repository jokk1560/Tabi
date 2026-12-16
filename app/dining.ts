import type {Row} from './model'

const root='https://tabelog.com/'
export const areas=[
 ['東京全區','tokyo/',/東京/],
 ['新宿','tokyo/A1304/A130401/',/新宿|歌舞伎町|Shinjuku/i],
 ['澀谷','tokyo/A1303/A130301/',/澀谷|渋谷|涉谷|Shibuya/i],
 ['淺草','tokyo/A1311/A131102/',/淺草|浅草|Asakusa/i],
 ['上野・御徒町','tokyo/A1311/A131101/',/上野|御徒町|湯島|Ueno/i],
 ['池袋','tokyo/A1305/A130501/',/池袋|Ikebukuro/i],
 ['銀座','tokyo/A1301/A130101/',/銀座|Ginza/i],
 ['東京站・丸之內','tokyo/A1302/A130201/',/東京[車駅站]|丸[之の]内|丸之內|大手町|Tokyo Station/i],
 ['秋葉原','tokyo/A1310/A131001/',/秋葉原|Akihabara/i],
 ['原宿','tokyo/A1306/A130601/',/原宿|Harajuku/i],
 ['鎌倉','kanagawa/A1404/A140402/',/鎌倉|鐮倉|Kamakura/i],
 ['江之島','kanagawa/A1404/A140403/',/江[のノ之]島|Enoshima/i],
 ['河口湖・鳴澤','yamanashi/A1903/A190303/',/河口湖|富士山|鳴澤|鳴沢|Kawaguchi|大石公園/i],
 ['富士吉田','yamanashi/A1903/A190301/',/富士吉田|下吉田|新倉山|忠靈塔|忠霊塔|Fujiyoshida/i],
] as const
export const genres=[['全部',''],['拉麵','ramen'],['壽司','sushi'],['燒肉','yakiniku'],['居酒屋','izakaya'],['咖啡廳','cafe']] as const
export function areaPage(area:number,genre=0){
 const path=(areas[area]||areas[0])[1],type=genres[genre]?.[1]
 return root+'tw/'+path+(type?'rstLst/'+type+'/':'')
}
export function suggestArea(label:string,stops:Row[],item?:Row){
 // Never forward raw labels, precise coordinates or the schedule.
 const match=(s:string)=>areas.findIndex(([, ,pattern],i)=>i>0&&pattern.test(s))
 const own=item?match((item.place||'')+' '+item.title):-1
 if(own>0)return own
 const byDay=match(label)
 if(byDay>0)return byDay
 for(const x of stops){
  if(x.removed||x.skipped||x.cat==='交通'||x.cat==='住宿')continue
  const i=match((x.place||'')+' '+x.title)
  if(i>0)return i
 }
 return 0
}
export function foodRow(x:Row){
 return x.kind==='meal'||(x.kind==='event'||x.kind==='idea')&&x.cat==='餐飲'
}
// Only persist a canonical restaurant detail. Do not fetch, follow shorteners or store query strings.
const regions='hokkaido aomori iwate miyagi akita yamagata fukushima ibaraki tochigi gunma saitama chiba tokyo kanagawa niigata toyama ishikawa fukui yamanashi nagano gifu shizuoka aichi mie shiga kyoto osaka hyogo nara wakayama tottori shimane okayama hiroshima yamaguchi tokushima kagawa ehime kochi fukuoka saga nagasaki kumamoto oita miyazaki kagoshima okinawa'.split(' ')
export function restaurantURL(value?:string,japanese=false){
 if(!value||value.length>2500)return ''
 const raw=value.trim()
 try{
  const parsed=new URL(raw)
  if(!['http:','https:'].includes(parsed.protocol)||!['s.tabelog.com','tabelog.com'].includes(parsed.hostname)||parsed.username||parsed.password||parsed.port)return ''
 }catch{return ''}
 const m=raw.match(/^https?:\/\/(?:s\.)?tabelog\.com\/(?:(?:tw|cn|en|kr|ko|ja)\/)?([a-z]+)\/(A\d{4})\/(A\d{6})\/(\d{7,8})(?:\/(?:dtl[a-z0-9_-]{1,32}(?:\/[a-z0-9_-]{1,40}){0,4}\/?)?)?(?:[?#][^\s]*)?$/i)
 if(!m||!regions.includes(m[1].toLowerCase())||!m[3].toUpperCase().startsWith(m[2].toUpperCase())||m[4].startsWith('0'))return ''
 return root+(japanese?'':'tw/')+m[1].toLowerCase()+'/'+m[2].toUpperCase()+'/'+m[3].toUpperCase()+'/'+m[4]+'/'
}
export function pastedRestaurant(text:string){
 if(text.length>5000)return ''
 const links=text.match(/https?:\/\/[^\s<>"「」【】]+/gi)
 if(!links||links.length!==1)return ''
 const link=links[0].replace(/[、。.,）)]*$/,'')
 const before=text.slice(0,text.indexOf(links[0])).trim()
 if(before&&!/[\s：:「【]$/.test(text.slice(0,text.indexOf(links[0]))))return ''
 return restaurantURL(link)
}
export function savedRestaurants(rows:Row[]){
 const unique=new Map<string,Row>()
 for(const x of rows){
  if(!foodRow(x)||x.removed||x.skipped||x.done)continue
  const key=restaurantKey(x.tabelog)
  if(key&&(!unique.has(key)||x.kind==='meal'))unique.set(key,x)
 }
 return Array.from(unique.values()).sort((a,b)=>a.day-b.day)
}
// Use only a short name supplied in share text. Never import addresses, phone numbers or the remainder.
export function sharedTitle(raw:string){
 if(!pastedRestaurant(raw))return ''
 const first=raw.trim().split(/\r?\n/,1)[0]
 const name=first.replace(/\s+https?:\/\/.*$/i,'').replace(/\s*[|｜]\s*(?:食べログ|Tabelog).*$/i,'').replace(/\s+-\s+.*$/,'').trim()
 if(name.length<2||name.length>80||/https?:|[<>@〒#]|[0-9０-９]{3,}|(?:\d[- .]){2}|訂位|電話|予約|訂單|確認碼|保單|認証|丁目|番地|地址|^食べログ$|^Tabelog$/i.test(name))return ''
 return name
}
export function restaurantKey(value?:string){
 return restaurantURL(value).split('/').at(-2)||''
}
