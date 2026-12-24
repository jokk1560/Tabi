// 驗證 worker/session.ts：白名單、簽章 token、過期、竄改、不在名單內皆正確處理。
import assert from 'node:assert/strict'
const { createSessionToken, verifySessionToken, signToken, verifyToken, sha256Hex } = await import('../worker/session.ts')

const emails = ['b101113038@tmu.edu.tw', 'b101113040@tmu.edu.tw', 'b101113127@tmu.edu.tw']
const hashes = (await Promise.all(emails.map((e) => sha256Hex(e)))).join(',')
const env = { TABI_SESSION_SECRET: 'test-secret-key', TABI_ROSTER_SHA256: hashes }

const tok = await createSessionToken(' B101113038@TMU.edu.tw ', env.TABI_SESSION_SECRET)
const claims = await verifySessionToken(tok, env)
assert.ok(claims && claims.email === 'b101113038@tmu.edu.tw' && claims.sub.length === 32)

// 竄改簽章
assert.equal(await verifySessionToken(tok.slice(0, -4) + 'AAAA', env), null)
// 過期
const expired = await createSessionToken('b101113038@tmu.edu.tw', env.TABI_SESSION_SECRET, -10)
assert.equal(await verifySessionToken(expired, env), null)
// 不在白名單
const outsider = await createSessionToken('outsider@tmu.edu.tw', env.TABI_SESSION_SECRET)
assert.equal(await verifySessionToken(outsider, env), null)
// 缺少 secret
assert.equal(await verifySessionToken(tok, { TABI_ROSTER_SHA256: hashes }), null)

// 認領連結 token
const invite = await signToken({ email: emails[1], exp: Math.floor(Date.now() / 1000) + 3600 }, env.TABI_SESSION_SECRET)
const verifiedInvite = await verifyToken(invite, env.TABI_SESSION_SECRET)
assert.equal(verifiedInvite?.email, emails[1])

console.log('session tests passed')
