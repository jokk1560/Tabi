import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import ts from 'typescript'
const sql=new DatabaseSync(':memory:')
sql.exec(`create table journal(id integer,content text); insert into journal values(1,'{"users":["a","b","c"]}')`)
const DB={prepare(q){const s=sql.prepare(q);let args=[];return {bind(...a){args=a;return this},first(){return s.get(...args)},all(){return {results:s.all(...args)}},run(){return {meta:s.run(...args)}}}}}
const route={}
new Function('exports','require',ts.transpile(readFileSync('app/api/feedback/route.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(route,()=>({env:{DB}}))
function call(u,b,path=''){return route.GET(new Request('https://test.local/api/feedback'+path,{headers:{'oai-authenticated-user-id':u,'content-type':'application/json'},method:b?'POST':'GET',body:b?JSON.stringify({area:'其他',body:b}):undefined}))}
assert.equal((await call('z','bad')).status,403)
assert.equal((await call('a',null,'?share=x')).status,403)
assert.equal((await call('a',' ')).status,400)
assert.equal((await (await call('a','test')).json()).duplicate,false)
assert.equal((await (await call('b',' test ')).json()).duplicate,true)
assert.equal((await (await call('c')).json()).length,1)
console.log('feedback tests passed')
