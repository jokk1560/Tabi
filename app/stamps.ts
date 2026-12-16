import type {Row} from './model'

export const MAX_WALL_PHOTOS=12
export const MAX_PHOTO_DATA_CHARS=56000
export const MAX_WALL_TOTAL_CHARS=480000
export const MAX_RAW_PHOTO_BYTES=15*1024*1024
export const PHOTO_DATA_RE=/^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/]+=*$/

export interface PresetStamp{
 id:string
 day:number
 area:string
 title:string
 place:string
 note:string
}

export const PRESET_STAMPS:PresetStamp[]=[
 {id:'stamp_preset_0',day:0,area:'東京抵達',title:'抵達東京・第一站集合',place:'東京市區／飯店周邊',note:'三人匯合完成入境與入住，展開 8 天之旅'},
 {id:'stamp_preset_1',day:1,area:'浅草・上野',title:'浅草寺雷門・老城散步',place:'浅草寺（雷門）',note:'經典大燈籠、仲見世通與下町散步集章'},
 {id:'stamp_preset_2',day:2,area:'鎌倉・江之島',title:'鎌倉大佛・江之電海線',place:'長谷・鎌倉高校前・江ノ電',note:'搭乘江之電看湘南海岸與路面電車風景'},
 {id:'stamp_preset_3',day:2,area:'鎌倉・江之島',title:'江之島夕陽海風',place:'江の島シーキャンドル周邊',note:'傍晚海邊散步與海岸日落紀念打卡'},
 {id:'stamp_preset_4',day:3,area:'澀谷・原宿',title:'澀谷・原宿東京街拍',place:'渋谷・原宿',note:'分頭逛街採買與街景攝影紀錄'},
 {id:'stamp_preset_5',day:4,area:'河口湖',title:'河口湖站・示範旅宿 入住',place:'河口湖駅・示範旅宿',note:'領取冬季雪胎租車並入住富士山基地'},
 {id:'stamp_preset_6',day:5,area:'富士山周邊',title:'大石公園・富士山逆富士',place:'大石公園・富士五湖',note:'清晨守候順光富士山與湖面倒影'},
 {id:'stamp_preset_7',day:6,area:'東京收尾',title:'東京最後一晚乾杯',place:'東京市區',note:'平安還車回東京，紀錄旅程最後一晚紀念'}
]

export const PRESET_STAMP_IDS=new Set(PRESET_STAMPS.map(s=>s.id))

export interface StampView{
 id:string
 day:number
 area:string
 title:string
 place:string
 note:string
 isPreset:boolean
 row?:Row
}

export interface WallQuota{
 count:number
 maxCount:number
 totalChars:number
 maxChars:number
 totalBytesEst:number
 remainingCount:number
 percent:number
 isFull:boolean
}

export function estimateDataUrlBytes(dataUrl:string|undefined):number{
 if(!dataUrl)return 0
 const comma=dataUrl.indexOf(',')
 if(comma<0)return 0
 const b64=dataUrl.slice(comma+1)
 const pad=b64.endsWith('==')?2:b64.endsWith('=')?1:0
 return Math.max(0,Math.floor(b64.length*3/4)-pad)
}

export function validatePhotoDataUrl(dataUrl:unknown):{ok:true,chars:number,bytes:number}|{ok:false,reason:string}{
 if(typeof dataUrl!=='string'||!dataUrl)return {ok:false,reason:'缺少壓縮後的相片內容'}
 if(dataUrl.length>MAX_PHOTO_DATA_CHARS)return {ok:false,reason:`單張相片過大（上限約 ${Math.round(MAX_PHOTO_DATA_CHARS*0.75/1024)} KB）`}
 if(!PHOTO_DATA_RE.test(dataUrl))return {ok:false,reason:'僅接受本機壓縮的 JPEG 或 WebP 相片格式'}
 return {ok:true,chars:dataUrl.length,bytes:estimateDataUrlBytes(dataUrl)}
}

export function computeWallQuota(rows:Row[]):WallQuota{
 const activePhotos=rows.filter(x=>!x.removed&&x.kind==='photo'&&typeof x.photoData==='string'&&x.photoData.length>0)
 const count=activePhotos.length
 const totalChars=activePhotos.reduce((sum,x)=>sum+(x.photoData?.length||0),0)
 const totalBytesEst=activePhotos.reduce((sum,x)=>sum+(x.photoBytes||estimateDataUrlBytes(x.photoData)),0)
 const countPct=Math.round(count/MAX_WALL_PHOTOS*100)
 const charPct=Math.round(totalChars/MAX_WALL_TOTAL_CHARS*100)
 const percent=Math.min(100,Math.max(countPct,charPct))
 return {
  count,
  maxCount:MAX_WALL_PHOTOS,
  totalChars,
  maxChars:MAX_WALL_TOTAL_CHARS,
  totalBytesEst,
  remainingCount:Math.max(0,MAX_WALL_PHOTOS-count),
  percent,
  isFull:count>=MAX_WALL_PHOTOS||totalChars>=MAX_WALL_TOTAL_CHARS
 }
}

export function listAllStamps(rows:Row[]):StampView[]{
 const custom=rows
  .filter(x=>!x.removed&&x.kind==='stamp'&&!PRESET_STAMP_IDS.has(x.id))
  .map(x=>({
   id:x.id,
   day:x.day,
   area:x.cat||'自訂集章',
   title:x.title,
   place:x.place||'',
   note:x.note||'',
   isPreset:false,
   row:x
  }))
 const presets:StampView[]=PRESET_STAMPS.map(p=>({
  id:p.id,
  day:p.day,
  area:p.area,
  title:p.title,
  place:p.place,
  note:p.note,
  isPreset:true
 }))
 return [...presets,...custom].sort((a,b)=>a.day-b.day||Number(a.isPreset===false)-Number(b.isPreset===false))
}

export function getStampCheckState(stampId:string,rows:Row[],pendingRows:Row[]=[]):{
 members:[boolean,boolean,boolean]
 dates:[string|undefined,string|undefined,string|undefined]
 pendingMember:number|null
}{
 const members:[boolean,boolean,boolean]=[false,false,false]
 const dates:[string|undefined,string|undefined,string|undefined]=[undefined,undefined,undefined]
 for(const i of [0,1,2] as const){
  const markId=`mark_${stampId}_${i}`
  const r=rows.find(x=>!x.removed&&x.kind==='stamp_mark'&&x.id===markId)
  if(r?.done){
   members[i]=true
   dates[i]=r.date
  }
 }
 let pendingMember:number|null=null
 for(const p of pendingRows){
  if(p.kind==='stamp_mark'&&p.parent===stampId&&typeof p.member==='number'&&p.member>=0&&p.member<=2){
   members[p.member]=Boolean(p.done)
   dates[p.member]=p.done?p.date:undefined
   pendingMember=p.member
  }
 }
 return {members,dates,pendingMember}
}

export function formatBytes(bytes:number):string{
 if(bytes<1024)return `${bytes} B`
 if(bytes<1024*1024)return `${Math.round(bytes/1024)} KB`
 return `${(bytes/(1024*1024)).toFixed(1)} MB`
}

export interface CompressedPhoto{
 dataUrl:string
 width:number
 height:number
 originalBytes:number
 compressedBytes:number
 mime:'image/webp'|'image/jpeg'
}

export async function compressPhotoFile(file:File):Promise<CompressedPhoto>{
 if(!file.type.startsWith('image/'))throw new Error('請選擇圖片檔案（JPG / PNG / WebP / HEIC）')
 if(file.size>MAX_RAW_PHOTO_BYTES)throw new Error('原始檔案超過 15 MB，請改選較小的照片')

 const url=URL.createObjectURL(file)
 try{
  const img=await new Promise<HTMLImageElement>((resolve,reject)=>{
   const el=new Image()
   el.onload=()=>resolve(el)
   el.onerror=()=>reject(new Error('無法讀取這張相片，請改選 JPG 或 PNG 格式'))
   el.src=url
  })
  const natW=img.naturalWidth||img.width
  const natH=img.naturalHeight||img.height
  if(!natW||!natH)throw new Error('相片尺寸無效')

  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  if(!ctx)throw new Error('瀏覽器不支援本機相片壓縮')

  const maxDims=[720,560,440,340]
  const qualities=[0.78,0.64,0.5,0.38]

  for(const maxDim of maxDims){
   const scale=Math.min(1,maxDim/Math.max(natW,natH))
   const w=Math.max(1,Math.round(natW*scale))
   const h=Math.max(1,Math.round(natH*scale))
   canvas.width=w
   canvas.height=h
   ctx.clearRect(0,0,w,h)
   ctx.fillStyle='#ffffff'
   ctx.fillRect(0,0,w,h)
   ctx.drawImage(img,0,0,w,h)

   for(const mime of ['image/webp','image/jpeg'] as const){
    for(const q of qualities){
     const dataUrl=canvas.toDataURL(mime,q)
     if(mime==='image/webp'&&!dataUrl.startsWith('data:image/webp;base64,'))break
     if(dataUrl.length<=MAX_PHOTO_DATA_CHARS&&PHOTO_DATA_RE.test(dataUrl)){
      return {
       dataUrl,
       width:w,
       height:h,
       originalBytes:file.size,
       compressedBytes:estimateDataUrlBytes(dataUrl),
       mime
      }
     }
    }
   }
  }
  throw new Error('相片壓縮後仍超過單張容量上限（約 40 KB），請改選解析度較低的照片')
 }finally{
  URL.revokeObjectURL(url)
 }
}
