import {readFileSync,writeFileSync} from 'node:fs'
// Only static station facts and the lookup UI; never cache shared trip records.
const {build}=await import('vite')
const output=await build({configFile:false,mode:'production',publicDir:false,logLevel:'error',define:{'process.env.NODE_ENV':'"production"'},build:{write:false,minify:true,lib:{entry:'scripts/train-fallback.tsx',formats:['iife'],name:'Rail'}}})
const js=(Array.isArray(output)?output[0]:output).output.find(x=>x.type==='chunk').code
const css=['app/globals.css','app/mobile.css'].map(p=>readFileSync(p,'utf8')).join('\n')
writeFileSync('public/tokyo-rail.html','<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>旅伴手帳｜離線地鐵查詢</title><style>'+css+'body{padding:16px;width:min(100%,560px);margin:auto}#subway{padding:16px}a.ink{margin:10px auto}</style></head><body><a class="ink" href="/">離線地鐵查詢 · 重新連線開啟手帳</a><main id="subway" class="panel"></main><script>'+js.replaceAll('</script','<\\/script')+'</script></body></html>')
