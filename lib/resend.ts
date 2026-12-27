// Resend 寄信整合（供旅伴席位邀請與行程提醒使用；API key 僅從環境 secret 讀取）。
const RESEND_ENDPOINT = 'https://api.resend.com/emails'

export interface ResendSendInput {
  apiKey: string
  from: string
  to: string | string[]
  subject: string
  html: string
  text: string
}

export type ResendSendResult =
  | { ok: true; id: string }
  | { ok: false; status: number; error: string }

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export async function sendResendEmail(
  input: ResendSendInput,
  fetchImpl: typeof fetch = fetch
): Promise<ResendSendResult> {
  const apiKey = input.apiKey.trim()
  const from = input.from.trim()
  const recipients = (Array.isArray(input.to) ? input.to : [input.to])
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)

  if (!apiKey || !from || recipients.length === 0) {
    return { ok: false, status: 400, error: '缺少寄信設定或收件人 Email。' }
  }

  try {
    const res = await fetchImpl(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
      signal: AbortSignal.timeout(10000),
    })

    const data = (await res.json().catch(() => null)) as { id?: string; message?: string; error?: string } | null
    if (!res.ok) {
      return {
        ok: false,
        status: res.status || 502,
        error: data?.message || data?.error || `Resend 回應錯誤（HTTP ${res.status}）`,
      }
    }
    return { ok: true, id: data?.id || '' }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, status: 502, error: `Resend 連線失敗：${msg}` }
  }
}

export function buildSeatInviteEmail(opts: {
  recipientEmail: string
  loginUrl: string
  claimCode: string
  seatName?: string
  expiresInDays?: number
}) {
  const seatLabel = (opts.seatName || '旅伴').trim()
  const days = opts.expiresInDays ?? 7
  const subject = `【Tabi 旅伴手帳】${seatLabel} 專屬席位認領邀請`
  const safeSeat = escapeHtml(seatLabel)
  const safeEmail = escapeHtml(opts.recipientEmail)
  const safeUrl = escapeHtml(opts.loginUrl)
  const safeCode = escapeHtml(opts.claimCode)

  const text = [
    `${seatLabel} 你好，`,
    '',
    '這是 Tabi 旅伴手帳的專屬席位認領邀請（限白名單旅伴帳號使用）。',
    `請於 ${days} 天內開啟以下認領連結登入並認領席位：`,
    opts.loginUrl,
    '',
    '若連結無法直接開啟，也可前往登入頁手動輸入：',
    `Email：${opts.recipientEmail}`,
    `認領碼：${opts.claimCode}`,
  ].join('\n')

  const html = `<!doctype html><html lang="zh-Hant"><body style="font-family:system-ui,-apple-system,sans-serif;background:#f6f5f2;color:#1f2328;padding:24px;margin:0"><div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #e5e2dc;border-radius:14px;padding:24px"><h1 style="font-size:18px;margin:0 0 12px">Tabi 旅伴手帳 · 席位認領邀請</h1><p style="font-size:14px;line-height:1.6;margin:0 0 16px">${safeSeat} 你好，請於 <strong>${days} 天內</strong>點擊下方按鈕登入並認領你的旅伴席位：</p><p style="margin:0 0 20px"><a href="${safeUrl}" style="display:inline-block;background:#1f2328;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px">一鍵登入並認領席位</a></p><p style="font-size:12px;color:#57606a;line-height:1.6;margin:0">若按鈕無法開啟，請於登入頁輸入：<br>Email：<code>${safeEmail}</code><br>認領碼：<code style="word-break:break-all">${safeCode}</code></p></div></body></html>`

  return { subject, html, text }
}

export function buildTripReminderEmail(opts: {
  title: string
  message: string
  appUrl: string
}) {
  const cleanTitle = opts.title.trim().slice(0, 80) || '行程提醒'
  const cleanMsg = opts.message.trim().slice(0, 1000)
  const subject = `【Tabi 旅伴手帳】${cleanTitle}`

  const text = [cleanTitle, '', cleanMsg, '', `開啟旅伴手帳：${opts.appUrl}`].join('\n')
  const html = `<!doctype html><html lang="zh-Hant"><body style="font-family:system-ui,-apple-system,sans-serif;background:#f6f5f2;color:#1f2328;padding:24px;margin:0"><div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #e5e2dc;border-radius:14px;padding:24px"><h1 style="font-size:18px;margin:0 0 12px">${escapeHtml(cleanTitle)}</h1><p style="font-size:14px;line-height:1.6;white-space:pre-wrap;margin:0 0 20px">${escapeHtml(cleanMsg)}</p><p style="margin:0"><a href="${escapeHtml(opts.appUrl)}" style="display:inline-block;background:#1f2328;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px">開啟 Tabi 旅伴手帳</a></p></div></body></html>`

  return { subject, html, text }
}
