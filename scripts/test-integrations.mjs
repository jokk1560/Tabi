// Sentry / Resend 整合隔離測試（假 DSN、假 fetch，不打真實服務）
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { parseSentryDsn, sanitizeRequestUrl, reportSentryError } from '../worker/sentry.ts'
import { sendResendEmail, buildSeatInviteEmail } from '../lib/resend.ts'

assert.equal(parseSentryDsn(''), null)
assert.equal(parseSentryDsn(undefined), null)
assert.equal(parseSentryDsn('not-a-url'), null)
const parsed = parseSentryDsn('https://abc123@o0.ingest.sentry.io/456')
assert.equal(parsed.endpoint, 'https://o0.ingest.sentry.io/api/456/envelope/')
assert.equal(sanitizeRequestUrl('https://x.example/login?token=SECRET'), 'https://x.example/login')

let called = 0
const fakeFetch = async (url, opts) => { called++; fakeFetch.last = { url, opts }; return { ok: true } }
const req = new Request('https://tabi.example/api/trip?token=SECRET')
assert.equal(await reportSentryError({ req, status: 500, detail: 'boom?token=SECRET Bearer abc.def' }, fakeFetch), false)
assert.equal(called, 0)
assert.equal(await reportSentryError({ dsn: 'https://abc123@o0.ingest.sentry.io/456', req, status: 500, detail: 'boom?token=SECRET Bearer abc.def' }, fakeFetch), true)
assert.equal(called, 1)
assert.ok(!fakeFetch.last.opts.body.includes('SECRET'), 'token must be redacted')
assert.ok(!fakeFetch.last.opts.body.includes('abc.def'), 'bearer must be redacted')

const mail = buildSeatInviteEmail({ recipientEmail: 'a@b.c', loginUrl: 'https://x/login?token=t', claimCode: 'code', seatName: '<b>x</b>' })
assert.ok(mail.html.includes('&lt;b&gt;'), 'seat name escaped')
let sentBody
const okFetch = async (url, opts) => { sentBody = JSON.parse(opts.body); return { ok: true, json: async () => ({ id: '1' }) } }
const r = await sendResendEmail({ apiKey: 're_fake', from: 'onboarding@resend.dev', to: 'A@B.C', subject: 's', html: 'h', text: 't' }, okFetch)
assert.equal(r.ok, true)
assert.deepEqual(sentBody.to, ['a@b.c'])
assert.equal(sentBody.from, 'onboarding@resend.dev')
const noKey = await sendResendEmail({ apiKey: '', from: 'x', to: 'a@b.c', subject: 's', html: 'h', text: 't' }, okFetch)
assert.equal(noKey.ok, false)

const route = readFileSync('app/api/invite/route.ts', 'utf8')
assert.ok(route.includes('auth.isTestSeat') && route.includes('auth.seat > 2'))
assert.ok(route.includes('onRoster(targetEmail'))
assert.ok(route.includes("'onboarding@resend.dev'"))

console.log('test-integrations PASS')
