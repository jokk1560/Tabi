// 驗證 worker/access.ts：合法 JWT 通過；錯 aud、錯 iss、過期、竄改簽章皆拒絕。
import assert from 'node:assert/strict'
const {verifyAccessJwt}=await import('../worker/access.ts')
const team='demo.cloudflareaccess.com',aud='demo-aud'
const {publicKey,privateKey}=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
const jwk={...await crypto.subtle.exportKey('jwk',publicKey),kid:'k1'}
globalThis.fetch=async url=>{assert.equal(String(url),`https://${team}/cdn-cgi/access/certs`);return Response.json({keys:[jwk]})}
const b64=b=>Buffer.from(b).toString('base64url')
async function sign(claims,kid='k1'){
 const h=b64(JSON.stringify({alg:'RS256',kid})),p=b64(JSON.stringify(claims))
 const s=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',privateKey,new TextEncoder().encode(h+'.'+p))
 return h+'.'+p+'.'+b64(new Uint8Array(s))
}
const now=Math.floor(Date.now()/1000),env={ACCESS_TEAM_DOMAIN:team,ACCESS_AUD:aud}
const good={aud:[aud],iss:`https://${team}`,sub:'u1',email:'a@example.com',exp:now+600,nbf:now}
assert.deepEqual(await verifyAccessJwt(await sign(good),env),{sub:'u1',email:'a@example.com',exp:now+600})
assert.equal(await verifyAccessJwt(await sign({...good,aud:['other']}),env),null)
assert.equal(await verifyAccessJwt(await sign({...good,iss:'https://evil.cloudflareaccess.com'}),env),null)
assert.equal(await verifyAccessJwt(await sign({...good,exp:now-1}),env),null)
assert.equal(await verifyAccessJwt(await sign(good,'nokey'),env),null)
const t=await sign(good);assert.equal(await verifyAccessJwt(t.slice(0,-4)+'AAAA',env),null)
const parts=t.split('.');assert.equal(await verifyAccessJwt(parts[0]+'.'+b64(JSON.stringify({...good,email:'b@example.com'}))+'.'+parts[2],env),null)
assert.equal(await verifyAccessJwt(t,{}),null)
console.log('access jwt tests passed')
