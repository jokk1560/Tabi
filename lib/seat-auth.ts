import { env } from 'cloudflare:workers'

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function ensurePersonalTables(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS personal_ledger (
      id TEXT PRIMARY KEY, seat INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed',
      entry_type TEXT NOT NULL DEFAULT 'expense', source TEXT NOT NULL DEFAULT 'manual',
      occurred_at TEXT NOT NULL, amount REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'JPY',
      twd_override REAL, category TEXT NOT NULL DEFAULT '其他', merchant TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '', payment_label TEXT NOT NULL DEFAULT '', raw_text TEXT NOT NULL DEFAULT '',
      incomplete INTEGER NOT NULL DEFAULT 0, duplicate_of TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_personal_ledger_seat_status ON personal_ledger(seat, status, occurred_at DESC)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS personal_settings (
      seat INTEGER PRIMARY KEY, budget_twd REAL NOT NULL DEFAULT 0, travel_mode INTEGER NOT NULL DEFAULT 0,
      travel_mode_end TEXT NOT NULL DEFAULT '2027-01-21', suica_balance_jpy REAL NOT NULL DEFAULT 0,
      import_token_hash TEXT, token_updated_at TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ai_usage_log (
      id TEXT PRIMARY KEY, seat INTEGER NOT NULL, feature TEXT NOT NULL, provider TEXT NOT NULL,
      model TEXT NOT NULL, status TEXT NOT NULL, error TEXT, created_at TEXT NOT NULL
    )`),
  ])
  // v30.7 記帳升級：歸屬/小分類/收入方向 + 固定收支 + 自訂小分類（冪等遷移）
  for (const sql of [
    "ALTER TABLE personal_ledger ADD COLUMN attribution TEXT NOT NULL DEFAULT '個人'",
    "ALTER TABLE personal_ledger ADD COLUMN sub_attribution TEXT NOT NULL DEFAULT ''",
    `CREATE TABLE IF NOT EXISTS personal_recurring (
      id TEXT PRIMARY KEY, seat INTEGER NOT NULL, title TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'TWD',
      direction TEXT NOT NULL DEFAULT 'expense', attribution TEXT NOT NULL DEFAULT '個人',
      sub_attribution TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '其他',
      day_of_month INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS personal_attribution_subs (
      id TEXT PRIMARY KEY, seat INTEGER NOT NULL, attribution TEXT NOT NULL,
      name TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(seat, attribution, name))`,
  ]) { try { await db.prepare(sql).run() } catch {} }
}

export const AI_TEST_SEAT = 99

function extractBearerOrTabiToken(req: Request): string {
  const auth = req.headers.get('authorization') || ''
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : ''
  return bearer || (req.headers.get('x-tabi-token') || '').trim()
}

async function isValidAiTestToken(req: Request): Promise<boolean> {
  const expected = ((env as { AI_TEST_TOKEN?: string }).AI_TEST_TOKEN || '').trim()
  if (!expected) return false
  const provided = extractBearerOrTabiToken(req)
  if (!provided) return false
  const [a, b] = await Promise.all([sha256Hex(provided), sha256Hex(expected)])
  return a === b
}

export function jsonReply(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function requireSeat(req: Request): Promise<{ ok: true; seat: number; db: D1Database; isTestSeat: boolean } | { ok: false; response: Response }> {
  if (new URL(req.url).searchParams.has('share')) {
    return { ok: false, response: jsonReply({ error: '公開唯讀連結不可存取個人功能。' }, 403) }
  }
  if (req.headers.get('sec-fetch-site') === 'cross-site') {
    return { ok: false, response: jsonReply({ error: '禁止跨站請求。' }, 403) }
  }
  const db = env.DB
  if (await isValidAiTestToken(req)) {
    await ensurePersonalTables(db)
    return { ok: true, seat: AI_TEST_SEAT, db, isTestSeat: true }
  }
  const user = req.headers.get('oai-authenticated-user-id')
  if (!user) {
    return { ok: false, response: jsonReply({ error: '請先登入旅伴帳號。' }, 401) }
  }
  const row = await db.prepare('SELECT content FROM journal WHERE id=1').first<{ content: string }>()
  const seat = row ? JSON.parse(row.content).users.indexOf(user) : -1
  if (seat < 0 || seat > 2) {
    return { ok: false, response: jsonReply({ error: '僅限三位已認領席位的旅伴使用。' }, 403) }
  }
  await ensurePersonalTables(db)
  return { ok: true, seat, db, isTestSeat: false }
}

export async function requireImportToken(req: Request): Promise<{ ok: true; seat: number; db: D1Database; isTestSeat: boolean } | { ok: false; response: Response }> {
  const token = extractBearerOrTabiToken(req)
  if (!token) {
    return { ok: false, response: jsonReply({ error: '缺少個人匯入 Token。' }, 401) }
  }
  const db = env.DB
  await ensurePersonalTables(db)
  if (await isValidAiTestToken(req)) {
    return { ok: true, seat: AI_TEST_SEAT, db, isTestSeat: true }
  }
  const hash = await sha256Hex(token)
  const row = await db.prepare('SELECT seat FROM personal_settings WHERE import_token_hash=?').bind(hash).first<{ seat: number }>()
  if (!row || row.seat < 0 || row.seat > 2) {
    return { ok: false, response: jsonReply({ error: '個人匯入 Token 無效或已撤銷。' }, 401) }
  }
  return { ok: true, seat: row.seat, db, isTestSeat: false }
}
