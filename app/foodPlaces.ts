import {distanceKm,locate,type Point} from './geo'
import {foodRow} from './dining'
import type {Row} from './model'

// Centres for the area picker only. Restaurant pins always require a real coordinate.
export const centres:Point[]=[
 [35.69056,139.69944],[35.69056,139.69944],[35.65851,139.70133],[35.7119,139.7974],
 [35.7105,139.7746],[35.7295,139.7109],[35.6717,139.7649],[35.68094,139.76773],
 [35.6984,139.7731],[35.6702,139.7027],[35.31907,139.55043],[35.3062,139.4835],
 [35.49833,138.76861],[35.4836,138.7957]
]
export type Place={id:string,name:string,xy:Point,kind:string,row?:Row}
export type View={north:number,south:number,east:number,west:number,center:Point,zoom:number}
export function pinsFor(rows:Row[]):Place[]{
 return rows.flatMap(row=>{
  const xy=locate(row)
  return foodRow(row)&&xy&&!row.done&&!row.skipped&&!row.removed?[{id:'saved-'+row.id,name:row.title,xy,kind:'手帳',row}]:[]
 })
}
export function within(xy:Point,v:View){
 return xy[0]>=v.south&&xy[0]<=v.north&&xy[1]>=v.west&&xy[1]<=v.east
}
export function byCentre(places:Place[],v:View,filter:string,q:string){
 const text=q.trim().normalize('NFKC').toLowerCase()
 return places.filter(p=>within(p.xy,v)&&(!filter||p.kind===filter)&&(!text||p.name.normalize('NFKC').toLowerCase().includes(text)))
 .map(p=>({...p,km:distanceKm(v.center,p.xy)}))
 .sort((a,b)=>Number(!!b.row)-Number(!!a.row)||a.km-b.km)
}
export function uniquePlaces(saved:Place[],near:Place[]){
 const set=new Set<string>(),items:Place[]=[]
 for(const p of [...saved,...near]){
  const key=p.name.normalize('NFKC').trim().toLowerCase()+p.xy.map(v=>v.toFixed(5)).join(',')
  if(set.has(key)&&!p.row)continue
  set.add(key);items.push(p)
 }
 return items
}
export const metres=(a:Point,b:Point)=>Math.round(distanceKm(a,b)*1000)
export const Z=14
export function tilesFor(v:View){
 if(v.zoom<15||![v.west,v.east,v.north,v.south].every(Number.isFinite))return []
 const n=2**Z
 const x=(lng:number)=>Math.floor((lng+180)/360*n)
 const y=(lat:number)=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*n/2)
 const left=x(v.west),right=x(v.east),top=y(v.north),bottom=y(v.south)
 if(left<0||top<0||right>=n||bottom>=n||right-left>2||bottom-top>2)return []
 const tiles:[number,number][]=[]
 for(let i=left;i<=right;i++)for(let k=top;k<=bottom;k++)tiles.push([i,k])
 return tiles
}
const types:Record<string,string>={
 restaurant:'餐廳',cafe:'咖啡',fast_food:'速食',food_court:'餐廳',ice_cream:'甜點',bakery:'甜點',confectionery:'甜點',
 pub:'酒吧',bar:'酒吧',biergarten:'酒吧',pastry:'甜點'
}
export function placeType(t:Record<string,unknown>){
 for(const k of ['subclass','class','amenity','shop']){
  const s=String(t[k]||'')
  if(Object.hasOwn(types,s))return types[s]
 }
 return ''
}
