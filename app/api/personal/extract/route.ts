import { jsonReply, requireSeat } from '@/lib/seat-auth'
import { extractReceiptWithFallback } from '@/lib/ai-fallback'
import { findDuplicateId, resolveDefaultCurrency, sanitizePaymentLabel } from '@/lib/personal-parser'

export const dynamic = 'force-dynamic'
const MAX_BYTES = 6 * 1024 * 1024

export async function POST(req: Request) {
  const auth = await requireSeat(req)
  if (!auth.ok) return auth.response
  const { seat, db } = auth

  const type = (req.headers.get('content-type') || '').split(';')[0].trim()
  if (type !== 'image/jpeg' && type !== 'image/png') {
    return jsonReply({ error: '請選擇 JPEG 或 PNG 截圖。' }, 415)
  }

  const buf = await req.arrayBuffer()
  if (!buf.byteLength) return jsonReply({ error: '沒有收到截圖。' }, 400)
  if (buf.byteLength > MAX_BYTES) return jsonReply({ error: '截圖太大，請改選 6MB 以下的 JPEG 或 PNG。' }, 413)

  const bytes = new Uint8Array(buf)
  let base64 = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    base64 += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  base64 = btoa(base64)

  const defaultCurrency = await resolveDefaultCurrency(db, seat)
  const forceGeminiFail = req.headers.get('x-force-gemini-fail') === '1'

  const result = await extractReceiptWithFallback({
    db,
    seat,
    mimeType: type,
    base64,
    bytes,
    defaultCurrency,
    forceGeminiFail,
  })

  if (!result.ok) {
    return jsonReply({ error: result.error }, result.status)
  }

  if (!result.items.length) {
    return jsonReply({ error: '截圖中沒有辨識到消費紀錄，請改用貼上文字或手動輸入。', provider: result.provider, isBackup: result.isBackup }, 422)
  }

  const now = new Date().toISOString()
  const createdIds: string[] = []
  for (const item of result.items) {
    const id = crypto.randomUUID()
    const paymentLabel = sanitizePaymentLabel(item.paymentLabel)
    const incomplete = item.amount <= 0 || !item.merchant ? 1 : 0
    const duplicateOf = await findDuplicateId(db, seat, {
      id,
      amount: item.amount,
      currency: item.currency,
      merchant: item.merchant,
      occurredAt: item.occurredAt,
      source: 'screenshot',
    })
    await db
      .prepare(
        `INSERT INTO personal_ledger(
          id, seat, status, entry_type, source, occurred_at, amount, currency,
          category, merchant, note, payment_label, raw_text, incomplete, duplicate_of, created_at, updated_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        id, seat, 'pending', item.entryType, 'screenshot', item.occurredAt, item.amount, item.currency,
        item.category, item.merchant, '', paymentLabel, '', incomplete, duplicateOf, now, now
      )
      .run()
    createdIds.push(id)
  }

  return jsonReply({
    ok: true,
    count: createdIds.length,
    ids: createdIds,
    provider: result.provider,
    model: result.model,
    isBackup: result.isBackup,
  })
}
