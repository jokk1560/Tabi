import { jsonReply, requireImportToken, requireSeat } from '@/lib/seat-auth'
import {
  findDuplicateId,
  guessCategory,
  parseExpenseText,
  resolveDefaultCurrency,
  sanitizePaymentLabel,
  type LedgerSource,
} from '@/lib/personal-parser'

export const dynamic = 'force-dynamic'

const VALID_SOURCES = new Set<LedgerSource>(['wallet_tap', 'bank_notification', 'voice', 'screenshot', 'csv', 'paste', 'manual'])

export async function POST(req: Request) {
  // 允許 iOS 捷徑使用 Bearer Token，或已登入席位使用 Session
  const hasAuthHeader = Boolean(req.headers.get('authorization') || req.headers.get('x-tabi-token'))
  const auth = hasAuthHeader ? await requireImportToken(req) : await requireSeat(req)
  if (!auth.ok) return auth.response
  const { seat, db } = auth

  const body = (await req.json().catch(() => null)) as Record<string, any> | null
  if (!body) return jsonReply({ error: '無效的 JSON 內容。' }, 400)

  const source: LedgerSource = VALID_SOURCES.has(body.source) ? body.source : 'paste'
  const defaultCurrency = await resolveDefaultCurrency(db, seat)
  const now = new Date().toISOString()

  // 1. 銀行推播（title + body）：解析不到金額直接忽略並 log，不進待確認洗版
  if (source === 'bank_notification') {
    const combined = `${body.title || ''} ${body.body || ''} ${body.text || ''}`.trim()
    const parsed = parseExpenseText(combined, defaultCurrency, now)
    if (!parsed) {
      console.log('[personal/import] bank_notification ignored (no amount):', combined.slice(0, 80))
      return jsonReply({ ok: true, ignored: true, reason: '解析不到金額，已忽略' })
    }
    const id = crypto.randomUUID()
    const duplicateOf = await findDuplicateId(db, seat, {
      id,
      amount: parsed.amount,
      currency: parsed.currency,
      merchant: parsed.merchant,
      occurredAt: parsed.occurredAt,
      source,
    })
    const incomplete = parsed.amount <= 0 || !parsed.merchant ? 1 : 0
    await db
      .prepare(
        `INSERT INTO personal_ledger(
          id, seat, status, entry_type, source, occurred_at, amount, currency,
          category, merchant, note, payment_label, raw_text, incomplete, duplicate_of, created_at, updated_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        id, seat, 'pending', parsed.entryType, source, parsed.occurredAt, parsed.amount, parsed.currency,
        parsed.category, parsed.merchant, '', parsed.paymentLabel, combined.slice(0, 300), incomplete, duplicateOf, now, now
      )
      .run()
    return jsonReply({ ok: true, id, status: 'pending', currency: parsed.currency, duplicateOf })
  }

  // 2. 語音「記帳」（Dictate Text）：解析失敗保留原文進待確認手動補，不遺失
  if (source === 'voice') {
    const rawText = String(body.text ?? body.rawText ?? '').trim()
    if (!rawText) return jsonReply({ error: '語音內容為空，請確認捷徑已傳入 text 欄位。' }, 400)
    const parsed = parseExpenseText(rawText, defaultCurrency, now, { allowBareTrailingAmount: true })
    const amount = parsed?.amount || 0
    const currency = parsed?.currency || defaultCurrency
    const merchant = parsed?.merchant || ''
    const category = parsed?.category || guessCategory(rawText)
    const entryType = parsed?.entryType || 'expense'
    const paymentLabel = parsed?.paymentLabel || ''
    const incomplete = amount <= 0 || !merchant ? 1 : 0
    const id = crypto.randomUUID()
    const duplicateOf = await findDuplicateId(db, seat, { id, amount, currency, merchant, occurredAt: now, source })
    await db
      .prepare(
        `INSERT INTO personal_ledger(
          id, seat, status, entry_type, source, occurred_at, amount, currency,
          category, merchant, note, payment_label, raw_text, incomplete, duplicate_of, created_at, updated_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        id, seat, 'pending', entryType, source, now, amount, currency,
        category, merchant, '', paymentLabel, rawText.slice(0, 300), incomplete, duplicateOf, now, now
      )
      .run()
    return jsonReply({
      ok: true,
      id,
      status: 'pending',
      amount,
      currency,
      merchant,
      category,
      rawText: rawText.slice(0, 300),
      incomplete: Boolean(incomplete),
      duplicateOf,
    })
  }

  // 3. 批次匯入（CSV / 貼上多行 / 截圖確認前暫存）
  if (Array.isArray(body.items)) {
    const created: string[] = []
    for (const raw of body.items.slice(0, 100)) {
      const amount = Math.max(0, Number(raw.amount) || 0)
      const currency = raw.currency === 'TWD' || raw.currency === 'JPY' ? raw.currency : defaultCurrency
      const merchant = String(raw.merchant || '').trim().slice(0, 80)
      const category = String(raw.category || guessCategory(merchant)).slice(0, 20)
      const entryType = raw.entryType === 'suica_topup' ? 'suica_topup' : 'expense'
      const paymentLabel = sanitizePaymentLabel(String(raw.paymentLabel || ''))
      const occurredAt = typeof raw.occurredAt === 'string' && raw.occurredAt ? raw.occurredAt : now
      const incomplete = amount <= 0 || !merchant ? 1 : 0
      const id = crypto.randomUUID()
      const duplicateOf = await findDuplicateId(db, seat, { id, amount, currency, merchant, occurredAt, source })
      await db
        .prepare(
          `INSERT INTO personal_ledger(
            id, seat, status, entry_type, source, occurred_at, amount, currency,
            category, merchant, note, payment_label, raw_text, incomplete, duplicate_of, created_at, updated_at
          ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(
          id, seat, 'pending', entryType, source, occurredAt, amount, currency,
          category, merchant, '', paymentLabel, '', incomplete, duplicateOf, now, now
        )
        .run()
      created.push(id)
    }
    return jsonReply({ ok: true, count: created.length, ids: created })
  }

  // 4. Apple Pay / Wallet 感應自動化（wallet_tap）或單筆貼上
  const amount = Math.max(0, Number(body.amount) || 0)
  const currency = body.currency === 'TWD' || body.currency === 'JPY' ? body.currency : defaultCurrency
  const merchant = String(body.merchant || '').trim().slice(0, 80)
  const paymentLabel = sanitizePaymentLabel(String(body.paymentLabel || body.card || ''))
  const occurredAt = typeof body.occurredAt === 'string' && body.occurredAt ? body.occurredAt : now
  const entryType = body.entryType === 'suica_topup' ? 'suica_topup' : 'expense'
  const category = String(body.category || guessCategory(merchant)).slice(0, 20)
  const incomplete = amount <= 0 || !merchant ? 1 : 0
  const id = crypto.randomUUID()
  const duplicateOf = await findDuplicateId(db, seat, { id, amount, currency, merchant, occurredAt, source })

  await db
    .prepare(
      `INSERT INTO personal_ledger(
        id, seat, status, entry_type, source, occurred_at, amount, currency,
        category, merchant, note, payment_label, raw_text, incomplete, duplicate_of, created_at, updated_at
      ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id, seat, 'pending', entryType, source, occurredAt, amount, currency,
      category, merchant, '', paymentLabel, String(body.rawText || '').slice(0, 300), incomplete, duplicateOf, now, now
    )
    .run()

  return jsonReply({ ok: true, id, status: 'pending', currency, incomplete: Boolean(incomplete), duplicateOf })
}
