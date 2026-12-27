import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { jsonReply, requireSeat } from '@/lib/seat-auth'
import { buildSeatInviteEmail, buildTripReminderEmail, sendResendEmail } from '@/lib/resend'
import { onRoster, signToken } from '@/worker/session'

export const dynamic = 'force-dynamic'

const bodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('invite'),
    email: z.string().email().max(200),
    seatName: z.string().trim().max(24).optional(),
  }),
  z.object({
    action: z.literal('reminder'),
    email: z.string().email().max(200),
    title: z.string().trim().min(1).max(80),
    message: z.string().trim().min(1).max(1000),
  }),
])

export async function POST(req: Request) {
  const auth = await requireSeat(req)
  if (!auth.ok) return auth.response
  if (auth.isTestSeat || auth.seat < 0 || auth.seat > 2) {
    return jsonReply({ error: '僅限三位已認領席位的旅伴使用寄信功能。' }, 403)
  }
  if (!req.headers.get('content-type')?.startsWith('application/json')) {
    return jsonReply({ error: '請使用 JSON 格式' }, 400)
  }

  const raw = await req.json().catch(() => null)
  const parsed = bodySchema.safeParse(raw)
  if (!parsed.success) {
    return jsonReply({ error: '請檢查寄信參數格式' }, 400)
  }

  const e = env as {
    RESEND_API_KEY?: string
    RESEND_FROM?: string
    TABI_ROSTER_SHA256?: string
    TABI_SESSION_SECRET?: string
    TABI_ORIGIN?: string
  }

  const targetEmail = parsed.data.email.trim().toLowerCase()
  if (!(await onRoster(targetEmail, e.TABI_ROSTER_SHA256))) {
    return jsonReply({ error: '僅可寄信給白名單內的三位旅伴帳號。' }, 403)
  }

  const apiKey = (e.RESEND_API_KEY || '').trim()
  const from = (e.RESEND_FROM || '').trim() || 'onboarding@resend.dev'
  if (!apiKey) {
    return jsonReply(
      {
        error: '尚未設定 RESEND_API_KEY。',
        resendUnconfigured: true,
      },
      503
    )
  }

  const origin = (e.TABI_ORIGIN || '').trim() || new URL(req.url).origin

  if (parsed.data.action === 'invite') {
    const sessionSecret = (e.TABI_SESSION_SECRET || '').trim()
    if (!sessionSecret) {
      return jsonReply({ error: '系統尚未設定 TABI_SESSION_SECRET，無法簽發認領連結。' }, 503)
    }
    const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600
    const claimCode = await signToken({ email: targetEmail, exp }, sessionSecret)
    const loginUrl = `${origin}/login?token=${encodeURIComponent(claimCode)}`
    const mail = buildSeatInviteEmail({
      recipientEmail: targetEmail,
      loginUrl,
      claimCode,
      seatName: parsed.data.seatName,
      expiresInDays: 7,
    })
    const result = await sendResendEmail({
      apiKey,
      from,
      to: targetEmail,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    })
    if (!result.ok) {
      return jsonReply({ error: result.error }, result.status)
    }
    return jsonReply({ ok: true, id: result.id, action: 'invite' })
  }

  const mail = buildTripReminderEmail({
    title: parsed.data.title,
    message: parsed.data.message,
    appUrl: origin,
  })
  const result = await sendResendEmail({
    apiKey,
    from,
    to: targetEmail,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
  })
  if (!result.ok) {
    return jsonReply({ error: result.error }, result.status)
  }
  return jsonReply({ ok: true, id: result.id, action: 'reminder' })
}
