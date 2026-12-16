import {VectorTile} from '@mapbox/vector-tile'
import Pbf from 'pbf'
import {Z,placeType,tilesFor,type View,type Place} from './foodPlaces'

// Only the public map tile coordinates leave the browser. Never send names, trip IDs or credentials.
const source='https://tiles.openfreemap.org/planet'
const options=()=>({credentials:'omit' as const,referrerPolicy:'no-referrer' as const,signal:AbortSignal.timeout(14000)})
let manifest:Promise<string>|undefined
async function template(){
 if(!manifest)manifest=(async()=>{
  const res=await fetch(source,options())
  if(!res.ok)throw Error()
  const data=await res.json() as {tiles:string[]}
  const url=data.tiles[0]
  if(!/^https:\/\/tiles\.openfreemap\.org\/planet\/[a-zA-Z0-9_-]+\/\{z\}\/\{x\}\/\{y\}\.pbf$/.test(url))throw Error()
  return url
 })().catch(e=>{manifest=undefined;throw e})
 return manifest
}
export function unpack(bytes:Uint8Array,x:number,y:number){
 const layer=new VectorTile(new Pbf(bytes)).layers.poi
 const list:Place[]=[]
 if(!layer)return list
 for(let i=0;i<layer.length;i++){
  const feature=layer.feature(i)
  const props=feature.properties
  const kind=placeType(props)
  if(!kind||feature.type!==1)continue
  const name=String(props['name:ja']||props.name||props['name:en']||'').trim().slice(0,80)
  if(!name)continue
  const p=feature.loadGeometry()[0]?.[0]
  if(!p||p.x<0||p.y<0||p.x>=feature.extent||p.y>=feature.extent)continue
  const lng=(x+p.x/feature.extent)/2**Z*360-180
  const lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+p.y/feature.extent)/2**Z)))*180/Math.PI
  list.push({id:'shop-'+x+'-'+y+'-'+i,xy:[+lat.toFixed(6),+lng.toFixed(6)],name,kind})
 }
 return list
}
const cache=new Map<string,Promise<Place[]>>()
async function tile(x:number,y:number){
 const k=x+','+y
 if(!cache.has(k)){
  const pending=(async()=>{
   const url=(await template()).replace('{z}',String(Z)).replace('{x}',String(x)).replace('{y}',String(y))
   const r=await fetch(url,options())
   if(!r.ok)throw Error()
   const data=await r.arrayBuffer()
   if(data.byteLength>6000000)throw Error()
   return unpack(new Uint8Array(data),x,y)
  })().catch(e=>{cache.delete(k);throw e})
  if(cache.size>=18)cache.delete(cache.keys().next().value!)
  cache.set(k,pending)
 }
 return cache.get(k)!
}
export async function shopsInView(v:View){
 const todo=tilesFor(v),items:Place[]=[]
 let failures=0
 if(!todo.length)throw Error('zoom')
 async function worker(){
  while(todo.length){
   const pair=todo.shift()!
   try{items.push(...await tile(...pair))}catch{failures++}
  }
 }
 await Promise.all([worker(),worker(),worker()])
 return {items,partial:failures>0}
}
