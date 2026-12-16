import {createJiti} from 'jiti'
import assert from 'node:assert/strict'
const j=createJiti(import.meta.url)
const {init,parse,update}=await j.import('../app/store.ts')
const {sanitizeRowsForPublic}=await j.import('../app/sanitize.ts')
const s=init(), ride={kind:'ride',id:'ride_1',day:1,v:0,title:'Test',time:'09:35',note:'Test platform'}
const submit=(i,r)=>update(s,i,1,parse.parse({rows:[r],op:crypto.randomUUID()}))
assert.equal(submit(0,ride),200)
assert.equal(submit(1,ride),409)
assert.equal(submit(2,{...ride,v:1,time:'10:10'}),200)
assert.equal(submit(1,{...ride,id:'ride_3'}),400)
assert(!sanitizeRowsForPublic(s.rows).some(r=>r.kind==='ride'))
assert.equal(s.rows.filter(r=>r.kind==='ride').length,1)
console.log('PASS')
