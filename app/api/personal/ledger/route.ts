import { requireSeat, jsonReply, sha256Hex } from '@/lib/seat-auth'
import { findDuplicateId, resolveDefaultCurrency, sanitizePaymentLabel } from '@/lib/personal-parser'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const auth = await requireSeat(req)
  if (!auth.ok) return auth.response
  const { seat, db, isTestSeat } = auth

  if (isTestSeat) {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    await db.prepare('DELETE FROM personal_ledger WHERE seat=? AND created_at<?').bind(seat, cutoff).run()
  }

  const defaultCurrency = await resolveDefaultCurrency(db, seat)
  const settings = await db
    .prepare('SELECT budget_twd, travel_mode, travel_mode_end, suica_balance_jpy, import_token_hash, token_updated_at FROM personal_settings WHERE seat=?')
    .bind(seat)
    .first<{
      budget_twd: number
      travel_mode: number
      travel_mode_end: string
      suica_balance_jpy: number
      import_token_hash: string | null
      token_updated_at: string | null
    }>()

  const rows = await db
    .prepare('SELECT * FROM personal_ledger WHERE seat=? ORDER BY occurred_at DESC, created_at DESC LIMIT 500')
    .bind(seat)
    .all()

  const recurring = (await db.prepare('SELECT * FROM personal_recurring WHERE seat=? ORDER BY day_of_month').bind(seat).all()).results || []
  const subs = (await db.prepare('SELECT * FROM personal_attribution_subs WHERE seat=? ORDER BY attribution, name').bind(seat).all()).results || []
  const all = rows.results || []
  return jsonReply({
    seat,
    defaultCurrency,
    settings: {
      budgetTwd: settings?.budget_twd || 0,
      travelMode: Boolean(settings?.travel_mode),
      travelModeEnd: settings?.travel_mode_end || '2027-01-21',
      suicaBalanceJpy: settings?.suica_balance_jpy || 0,
      hasImportToken: Boolean(settings?.import_token_hash),
      tokenUpdatedAt: settings?.token_updated_at || null,
    },
    confirmed: all.filter((r: any) => r.status === 'confirmed'),
    pending: all.filter((r: any) => r.status === 'pending'),
    recurring,
    subs,
  })
}

export async function POST(req: Request) {
  const auth = await requireSeat(req)
  if (!auth.ok) return auth.response
  const { seat, db } = auth

  const body = (await req.json().catch(() => null)) as Record<string, any> | null
  if (!body) return jsonReply({ error: '無效的 JSON 內容。' }, 400)

  const now = new Date().toISOString()

  if (body.action === 'clear_test_data') {
    if (!auth.isTestSeat) {
      return jsonReply({ error: '僅限 AI 測試席位清除測試資料。' }, 403)
    }
    await db.batch([
      db.prepare('DELETE FROM personal_ledger WHERE seat=?').bind(seat),
      db.prepare('DELETE FROM personal_settings WHERE seat=?').bind(seat),
      db.prepare('DELETE FROM personal_recurring WHERE seat=?').bind(seat),
      db.prepare('DELETE FROM personal_attribution_subs WHERE seat=?').bind(seat),
      db.prepare('DELETE FROM ai_usage_log WHERE seat=?').bind(seat),
    ])
    return jsonReply({ ok: true, clearedSeat: seat })
  }

  if (body.action === 'rotate_token') {
    const rawBytes = new Uint8Array(24)
    crypto.getRandomValues(rawBytes)
    const token = 'tabi_' + Array.from(rawBytes, (b) => b.toString(16).padStart(2, '0')).join('')
    const hash = await sha256Hex(token)
    await db
      .prepare(
        `INSERT INTO personal_settings(seat, import_token_hash, token_updated_at) VALUES(?,?,?)
         ON CONFLICT(seat) DO UPDATE SET import_token_hash=excluded.import_token_hash, token_updated_at=excluded.token_updated_at`
      )
      .bind(seat, hash, now)
      .run()
    return jsonReply({ token, tokenUpdatedAt: now })
  }

  if (body.action === 'revoke_token') {
    await db
      .prepare('UPDATE personal_settings SET import_token_hash=NULL, token_updated_at=? WHERE seat=?')
      .bind(now, seat)
      .run()
    return jsonReply({ ok: true })
  }

  if (body.action === 'save_settings') {
    const budgetTwd = Math.max(0, Number(body.budgetTwd) || 0)
    const travelMode = body.travelMode ? 1 : 0
    const travelModeEnd = typeof body.travelModeEnd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.travelModeEnd) ? body.travelModeEnd : '2027-01-21'
    await db
      .prepare(
        `INSERT INTO personal_settings(seat, budget_twd, travel_mode, travel_mode_end) VALUES(?,?,?,?)
         ON CONFLICT(seat) DO UPDATE SET budget_twd=excluded.budget_twd, travel_mode=excluded.travel_mode, travel_mode_end=excluded.travel_mode_end`
      )
      .bind(seat, budgetTwd, travelMode, travelModeEnd)
      .run()
    return jsonReply({ ok: true })
  }

  if (body.action === 'confirm') {
    const ids: string[] = Array.isArray(body.ids) ? body.ids.map(String) : body.id ? [String(body.id)] : []
    if (!ids.length) return jsonReply({ error: '未指定要確認的項目。' }, 400)

    let suicaDelta = 0
    for (const id of ids) {
      const item = await db
        .prepare('SELECT * FROM personal_ledger WHERE id=? AND seat=? AND status=?')
        .bind(id, seat, 'pending')
        .first<any>()
      if (!item) continue
      if (Number(item.amount) <= 0) {
        return jsonReply({ error: '金額為 0 的項目不可直接入帳，請先補齊金額。' }, 400)
      }
      await db.prepare('UPDATE personal_ledger SET status=?, incomplete=0, updated_at=? WHERE id=? AND seat=?').bind('confirmed', now, id, seat).run()
      if (item.entry_type === 'suica_topup') {
        suicaDelta += Number(item.amount) || 0
      } else if (String(item.payment_label || '').toLowerCase().includes('suica')) {
        suicaDelta -= Number(item.amount) || 0
      }
    }

    if (suicaDelta !== 0) {
      await db
        .prepare(
          `INSERT INTO personal_settings(seat, suica_balance_jpy) VALUES(?,?)
           ON CONFLICT(seat) DO UPDATE SET suica_balance_jpy=suica_balance_jpy+?`
        )
        .bind(seat, suicaDelta, suicaDelta)
        .run()
    }
    return jsonReply({ ok: true, suicaDelta })
  }


  if (body.action === 'save_recurring') {
    const title = String(body.title || '').trim().slice(0, 60)
    const amount = Math.max(0, Number(body.amount) || 0)
    if (!title || amount <= 0) return jsonReply({ error: '固定收支需填名稱與金額。' }, 400)
    const id = body.id ? String(body.id) : crypto.randomUUID()
    await db.prepare(`INSERT INTO personal_recurring(id,seat,title,amount,currency,direction,attribution,sub_attribution,category,day_of_month,active,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,amount=excluded.amount,currency=excluded.currency,
      direction=excluded.direction,attribution=excluded.attribution,sub_attribution=excluded.sub_attribution,category=excluded.category,
      day_of_month=excluded.day_of_month,active=excluded.active,updated_at=excluded.updated_at WHERE personal_recurring.seat=excluded.seat`)
      .bind(id, seat, title, amount, body.currency === 'JPY' ? 'JPY' : 'TWD',
        body.direction === 'income' ? 'income' : 'expense',
        String(body.attribution || '個人').slice(0, 20), String(body.subAttribution || '').slice(0, 30),
        String(body.category || '其他').slice(0, 20),
        Math.min(31, Math.max(1, Number(body.dayOfMonth) || 1)), body.active === false ? 0 : 1, now, now).run()
    return jsonReply({ ok: true, id })
  }
  if (body.action === 'delete_recurring') {
    await db.prepare('DELETE FROM personal_recurring WHERE id=? AND seat=?').bind(String(body.id || ''), seat).run()
    return jsonReply({ ok: true })
  }
  if (body.action === 'add_sub') {
    const attribution = String(body.attribution || '').trim().slice(0, 20)
    const name = String(body.name || '').trim().slice(0, 30)
    if (!attribution || !name) return jsonReply({ error: '小分類需填歸屬與名稱。' }, 400)
    await db.prepare('INSERT OR IGNORE INTO personal_attribution_subs(id,seat,attribution,name,created_at) VALUES(?,?,?,?,?)')
      .bind(crypto.randomUUID(), seat, attribution, name, now).run()
    return jsonReply({ ok: true })
  }
  if (body.action === 'delete_sub') {
    await db.prepare('DELETE FROM personal_attribution_subs WHERE id=? AND seat=?').bind(String(body.id || ''), seat).run()
    return jsonReply({ ok: true })
  }

  if (body.action === 'merge') {
    const keepId = String(body.keepId || '')
    const dropId = String(body.dropId || '')
    if (!keepId || !dropId || keepId === dropId) return jsonReply({ error: '合併參數無效。' }, 400)
    await db.prepare('DELETE FROM personal_ledger WHERE id=? AND seat=?').bind(dropId, seat).run()
    await db.prepare('UPDATE personal_ledger SET duplicate_of=NULL, updated_at=? WHERE id=? AND seat=?').bind(now, keepId, seat).run()
    return jsonReply({ ok: true })
  }

  // 新增單筆或批次（manual 直接 confirmed，其餘進 pending）
  const status = body.status === 'pending' ? 'pending' : 'confirmed'
  const entryType = body.entryType === 'suica_topup' ? 'suica_topup' : body.entryType === 'income' ? 'income' : 'expense'
  const source = typeof body.source === 'string' ? body.source : 'manual'
  const amount = Math.max(0, Number(body.amount) || 0)
  const currency = body.currency === 'TWD' ? 'TWD' : 'JPY'
  const merchant = typeof body.merchant === 'string' ? body.merchant.trim().slice(0, 80) : ''
  const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim().slice(0, 20) : '其他'
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : ''
  const paymentLabel = sanitizePaymentLabel(String(body.paymentLabel || ''))
  const occurredAt = typeof body.occurredAt === 'string' && body.occurredAt ? body.occurredAt : now
  const twdOverride = body.twdOverride !== undefined && body.twdOverride !== null && body.twdOverride !== '' ? Number(body.twdOverride) : null

  if (status === 'confirmed' && amount <= 0) {
    return jsonReply({ error: '金額必須大於 0。' }, 400)
  }

  const id = crypto.randomUUID()
  const incomplete = amount <= 0 || !merchant ? 1 : 0
  const duplicateOf = await findDuplicateId(db, seat, { id, amount, currency, merchant, occurredAt, source })

  await db
    .prepare(
      `INSERT INTO personal_ledger(
        id, seat, status, entry_type, source, occurred_at, amount, currency, twd_override,
        category, merchant, note, payment_label, raw_text, incomplete, duplicate_of, created_at, updated_at, attribution, sub_attribution
      ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id, seat, status, entryType, source, occurredAt, amount, currency, twdOverride,
      category, merchant, note, paymentLabel, '', incomplete, duplicateOf, now, now,
      String(body.attribution || '個人').slice(0, 20), String(body.subAttribution || '').slice(0, 30)
    )
    .run()

  if (status === 'confirmed') {
    let suicaDelta = 0
    if (entryType === 'suica_topup') suicaDelta = amount
    else if (paymentLabel.toLowerCase().includes('suica')) suicaDelta = -amount
    if (suicaDelta !== 0) {
      await db
        .prepare(
          `INSERT INTO personal_settings(seat, suica_balance_jpy) VALUES(?,?)
           ON CONFLICT(seat) DO UPDATE SET suica_balance_jpy=suica_balance_jpy+?`
        )
        .bind(seat, suicaDelta, suicaDelta)
        .run()
    }
  }

  return jsonReply({ ok: true, id, duplicateOf, incomplete: Boolean(incomplete) })
}

export async function PATCH(req: Request) {
  const auth = await requireSeat(req)
  if (!auth.ok) return auth.response
  const { seat, db } = auth

  const body = (await req.json().catch(() => null)) as Record<string, any> | null
  const id = String(body?.id || '')
  if (!id) return jsonReply({ error: '缺少紀錄 ID。' }, 400)

  const existing = await db.prepare('SELECT * FROM personal_ledger WHERE id=? AND seat=?').bind(id, seat).first<any>()
  if (!existing) return jsonReply({ error: '找不到該筆紀錄。' }, 404)

  const amount = body?.amount !== undefined ? Math.max(0, Number(body.amount) || 0) : Number(existing.amount)
  const currency = body?.currency === 'TWD' || body?.currency === 'JPY' ? body.currency : existing.currency
  const merchant = body?.merchant !== undefined ? String(body.merchant).trim().slice(0, 80) : existing.merchant
  const category = body?.category !== undefined ? String(body.category).trim().slice(0, 20) : existing.category
  const note = body?.note !== undefined ? String(body.note).trim().slice(0, 120) : existing.note
  const paymentLabel = body?.paymentLabel !== undefined ? sanitizePaymentLabel(String(body.paymentLabel)) : existing.payment_label
  const occurredAt = body?.occurredAt ? String(body.occurredAt) : existing.occurred_at
  const entryType = ['suica_topup','expense','income'].includes(body?.entryType) ? body!.entryType : existing.entry_type
  const attribution = body?.attribution !== undefined ? String(body.attribution).slice(0, 20) : (existing.attribution || '個人')
  const subAttribution = body?.subAttribution !== undefined ? String(body.subAttribution).slice(0, 30) : (existing.sub_attribution || '')
  const twdOverride = body?.twdOverride !== undefined ? (body.twdOverride === null || body.twdOverride === '' ? null : Number(body.twdOverride)) : existing.twd_override
  const incomplete = amount <= 0 || !merchant ? 1 : 0
  const now = new Date().toISOString()

  await db
    .prepare(
      `UPDATE personal_ledger SET amount=?, currency=?, merchant=?, category=?, note=?, payment_label=?,
       occurred_at=?, entry_type=?, twd_override=?, incomplete=?, updated_at=?, attribution=?, sub_attribution=? WHERE id=? AND seat=?`
    )
    .bind(amount, currency, merchant, category, note, paymentLabel, occurredAt, entryType, twdOverride, incomplete, now, attribution, subAttribution, id, seat)
    .run()

  return jsonReply({ ok: true })
}

export async function DELETE(req: Request) {
  const auth = await requireSeat(req)
  if (!auth.ok) return auth.response
  const { seat, db } = auth

  const id = new URL(req.url).searchParams.get('id') || ''
  if (!id) return jsonReply({ error: '缺少紀錄 ID。' }, 400)

  const existing = await db.prepare('SELECT * FROM personal_ledger WHERE id=? AND seat=?').bind(id, seat).first<any>()
  if (!existing) return jsonReply({ ok: false }, 404)

  await db.prepare('DELETE FROM personal_ledger WHERE id=? AND seat=?').bind(id, seat).run()

  if (existing.status === 'confirmed') {
    let suicaRollback = 0
    if (existing.entry_type === 'suica_topup') suicaRollback = -(Number(existing.amount) || 0)
    else if (String(existing.payment_label || '').toLowerCase().includes('suica')) suicaRollback = Number(existing.amount) || 0
    if (suicaRollback !== 0) {
      await db.prepare('UPDATE personal_settings SET suica_balance_jpy=suica_balance_jpy+? WHERE seat=?').bind(suicaRollback, seat).run()
    }
  }

  return jsonReply({ ok: true })
}
