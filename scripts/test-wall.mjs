import assert from 'node:assert/strict'
import {createJiti} from 'jiti'
const j=createJiti(import.meta.url)
const {init,parse,update}=await j.import('../app/store.ts')
const {sanitizeRowsForPublic}=await j.import('../app/sanitize.ts')
let s=init()
const save=(member,x)=>update(s,member,2,parse.parse({op:crypto.randomUUID(),rows:[x]}))
const mark={kind:'stamp_mark',member:0,id:'mark_stamp_preset_0_0',title:'check',parent:'stamp_preset_0',day:0,done:true,v:0}
assert.equal(save(1,mark),403)
for(let i=0;i<3;i++)assert.equal(save(i,{...mark,id:'mark_stamp_preset_0_'+i,member:i}),200)
const photo={kind:'photo',id:'u'+crypto.randomUUID(),member:1,title:'test',date:'2027-01-14',photoData:'data:image/jpeg;base64,/9j/2Q==',day:0,v:0}
assert.equal(save(1,photo),200)
assert.equal(save(2,{...photo,v:1,removed:true}),403)
for(let i=1;i<=12;i++)assert.equal(save(1,{...photo,id:'u'+crypto.randomUUID()}),i===12?413:200)
assert(!sanitizeRowsForPublic(s.rows).some(x=>['stamp_mark','photo','stamp'].includes(x.kind)||x.photoData))
console.log('stamp, photo quota and access tests passed')
